import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { isDemoId } from './demoDataStore';
import type { Project, StudentProfile, Team } from '../types';

export interface PlatformStats {
  studentsRegistered: number;
  projectsCreated: number;
  teamsFormed: number;
  collegesConnected: number;
  source: 'live' | 'cached' | 'restricted';
}

const STATS_CACHE_KEY = 'teamfinder_real_platform_stats_v1';
const QUERY_LIMIT = 500;

function readCachedStats(): Omit<PlatformStats, 'source'> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STATS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Omit<PlatformStats, 'source'>>;
    if (
      typeof parsed.studentsRegistered === 'number' &&
      typeof parsed.projectsCreated === 'number' &&
      typeof parsed.teamsFormed === 'number' &&
      typeof parsed.collegesConnected === 'number'
    ) {
      return {
        studentsRegistered: parsed.studentsRegistered,
        projectsCreated: parsed.projectsCreated,
        teamsFormed: parsed.teamsFormed,
        collegesConnected: parsed.collegesConnected,
      };
    }
  } catch {
    // Ignore invalid storage data
  }
  return null;
}

function writeCachedStats(stats: Omit<PlatformStats, 'source'>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STATS_CACHE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeCollegeName(raw?: string | null): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized || normalized === 'university campus') return null;
  return normalized;
}

function isRealRecord(id: string, data: { isDemo?: boolean }): boolean {
  return !data.isDemo && !isDemoId(id);
}

/**
 * Fetches live platform statistics strictly from real Cloud Firestore documents
 * (excluding local/seeded demo records and using rule-compliant bounded queries).
 */
export async function fetchRealPlatformStats(currentUid?: string | null): Promise<PlatformStats> {
  const usersQuery = query(
    collection(db, 'users'),
    where('availability', 'in', ['Available', 'In a Team', 'Busy']),
    limit(QUERY_LIMIT)
  );
  const publishedProjectsQuery = query(
    collection(db, 'projects'),
    where('status', '==', 'Published'),
    limit(QUERY_LIMIT)
  );

  try {
    const [usersSnap, publishedProjectsSnap, ownProjectsSnap, memberProjectsSnap, userTeamsSnap] =
      await Promise.all([
        getDocs(usersQuery),
        getDocs(publishedProjectsQuery),
        currentUid
          ? getDocs(
              query(collection(db, 'projects'), where('ownerId', '==', currentUid), limit(100))
            ).catch(() => null)
          : Promise.resolve(null),
        currentUid
          ? getDocs(
              query(
                collection(db, 'projects'),
                where('memberIds', 'array-contains', currentUid),
                limit(100)
              )
            ).catch(() => null)
          : Promise.resolve(null),
        currentUid
          ? getDocs(
              query(
                collection(db, 'teams'),
                where('memberIds', 'array-contains', currentUid),
                limit(100)
              )
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

    // 1. Real Students Registered & Unique Colleges Connected
    const colleges = new Set<string>();
    const realStudents: StudentProfile[] = [];
    for (const docSnap of usersSnap.docs) {
      const data = docSnap.data() as StudentProfile;
      if (!isRealRecord(docSnap.id, data)) continue;
      realStudents.push(data);
      const college = normalizeCollegeName(data.college);
      if (college) colleges.add(college);
    }

    let studentsRegistered = realStudents.length;
    if (usersSnap.size === QUERY_LIMIT) {
      try {
        const countSnap = await getCountFromServer(
          query(
            collection(db, 'users'),
            where('availability', 'in', ['Available', 'In a Team', 'Busy'])
          )
        );
        const demoInBatch = usersSnap.size - realStudents.length;
        studentsRegistered = Math.max(0, countSnap.data().count - demoInBatch);
      } catch {
        // Keep bounded snapshot count if server count aggregation is unavailable
      }
    }

    // 2. Real Projects Created (deduplicated published + current user's owned/member projects)
    const realProjectsMap = new Map<string, Project>();
    const collectProjects = (docs: typeof publishedProjectsSnap.docs) => {
      for (const docSnap of docs) {
        const data = docSnap.data() as Project;
        const pid = data.projectId || docSnap.id;
        if (!isRealRecord(pid, data)) continue;
        realProjectsMap.set(pid, data);
        const ownerCollege = normalizeCollegeName(data.ownerCollege);
        if (ownerCollege) colleges.add(ownerCollege);
      }
    };

    collectProjects(publishedProjectsSnap.docs);
    if (ownProjectsSnap) collectProjects(ownProjectsSnap.docs);
    if (memberProjectsSnap) collectProjects(memberProjectsSnap.docs);

    let projectsCreated = realProjectsMap.size;
    if (publishedProjectsSnap.size === QUERY_LIMIT) {
      try {
        const countSnap = await getCountFromServer(
          query(collection(db, 'projects'), where('status', '==', 'Published'))
        );
        const publishedRealIds = new Set(
          publishedProjectsSnap.docs
            .map((d) => ({ id: d.id, data: d.data() as Project }))
            .filter(({ id, data }) => isRealRecord(data.projectId || id, data))
            .map(({ id, data }) => data.projectId || id)
        );
        const extraOwnNonPublished = Array.from(realProjectsMap.keys()).filter(
          (id) => !publishedRealIds.has(id)
        ).length;
        const demoInBatch = publishedProjectsSnap.size - publishedRealIds.size;
        projectsCreated = Math.max(
          realProjectsMap.size,
          countSnap.data().count - demoInBatch + extraOwnNonPublished
        );
      } catch {
        // Keep bounded deduplicated count if server count aggregation is unavailable
      }
    }

    // 3. Real Teams Formed (projects/teams with 2+ real members)
    const formedTeamIds = new Set<string>();
    for (const [pid, project] of realProjectsMap.entries()) {
      const realMemberCount = Math.max(
        Array.isArray(project.memberIds) ? project.memberIds.filter((id) => !isDemoId(id)).length : 0,
        Number(project.currentMemberCount || 0)
      );
      if (realMemberCount >= 2) {
        formedTeamIds.add(pid);
      }
    }

    if (userTeamsSnap) {
      for (const docSnap of userTeamsSnap.docs) {
        const team = docSnap.data() as Team;
        const tid = team.teamId || team.projectId || docSnap.id;
        if (!isRealRecord(tid, team)) continue;
        const realMemberCount = Array.isArray(team.memberIds)
          ? team.memberIds.filter((id) => !isDemoId(id)).length
          : 0;
        if (realMemberCount >= 2) {
          formedTeamIds.add(tid);
        }
      }
    }

    const result = {
      studentsRegistered,
      projectsCreated,
      teamsFormed: formedTeamIds.size,
      collegesConnected: colleges.size,
    };

    writeCachedStats(result);

    return {
      ...result,
      source: 'live',
    };
  } catch (error) {
    console.warn(
      'Unable to fetch live Firestore platform stats (falling back to cached real snapshot if available):',
      error instanceof Error ? error.message : error
    );
    const cached = readCachedStats();
    if (cached) {
      return {
        ...cached,
        source: 'cached',
      };
    }
    return {
      studentsRegistered: 0,
      projectsCreated: 0,
      teamsFormed: 0,
      collegesConnected: 0,
      source: 'restricted',
    };
  }
}
