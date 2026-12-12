import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, handleFirestoreError, OperationType } from '../config/firebase';
import {
  deleteDemoProjectAndTeam,
  getDemoProjectById,
  getDemoProjects,
  isDemoId,
} from './demoDataStore';
import { STITCH_IMAGES } from '../utils/assets';
import type {
  ExperienceLevel,
  Project,
  ProjectRole,
  ProjectStatus,
  ProjectVisibility,
  StudentProfile,
} from '../types';

export interface CreateProjectInput {
  title: string;
  description: string;
  objectives: string;
  expectedOutcome: string;
  category: string;
  coverImage?: string;
  requiredSkills: string[];
  openRoles: ProjectRole[];
  experienceLevel: ExperienceLevel;
  duration: string;
  projectType: string;
  maxTeamSize: number;
  deadline: string;
  status: ProjectStatus;
  visibility: ProjectVisibility;
}

export async function createProjectWithTeam(
  owner: StudentProfile,
  input: CreateProjectInput
): Promise<Project> {
  const projectRef = doc(collection(db, 'projects'));
  const projectId = projectRef.id;
  const teamRef = doc(db, 'teams', projectId);
  const convRef = doc(db, 'conversations', `team_${projectId}`);

  const openPositions = Math.max(0, input.maxTeamSize - 1);
  const coverImage = input.coverImage?.trim() || STITCH_IMAGES.projectCoverAi;

  const projectDoc = {
    projectId,
    ownerId: owner.uid,
    ownerName: owner.fullName.slice(0, 100),
    ownerAvatar: (owner.photoURL || '').slice(0, 1000),
    ownerCollege: (owner.college || '').slice(0, 120),
    title: input.title.trim().slice(0, 120),
    description: input.description.trim().slice(0, 2000),
    objectives: (input.objectives || '').trim().slice(0, 600),
    expectedOutcome: (input.expectedOutcome || '').trim().slice(0, 600),
    category: input.category.trim().slice(0, 60),
    coverImage: coverImage.slice(0, 1000),
    requiredSkills: input.requiredSkills.slice(0, 15),
    openRoles: input.openRoles.slice(0, 10),
    experienceLevel: input.experienceLevel,
    duration: input.duration.slice(0, 80),
    projectType: input.projectType.slice(0, 80),
    maxTeamSize: Math.max(2, Math.min(10, Number(input.maxTeamSize) || 4)),
    currentMemberCount: 1,
    openPositionsCount: openPositions,
    deadline: input.deadline.slice(0, 40),
    status: input.status,
    visibility: input.visibility,
    memberIds: [owner.uid],
    timeline: [
      { phase: 'Week 1: Architecture & Setup', status: 'In Progress' as const },
      { phase: 'Week 2–3: Core Build', status: 'Upcoming' as const },
      { phase: 'Week 4: Demo & Launch', status: 'Upcoming' as const },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const teamDoc = {
    teamId: projectId,
    projectId,
    projectName: projectDoc.title,
    projectCover: projectDoc.coverImage,
    projectDescription: projectDoc.description.slice(0, 600),
    ownerId: owner.uid,
    ownerName: owner.fullName.slice(0, 100),
    memberIds: [owner.uid],
    members: [
      {
        uid: owner.uid,
        name: owner.fullName.slice(0, 100),
        avatar: (owner.photoURL || '').slice(0, 1000),
        role: 'Team Lead',
        skills: (owner.skills || []).slice(0, 5),
        joinedAt: new Date().toISOString(),
      },
    ],
    progress: 15,
    milestonesTotal: 4,
    completedTasks: 1,
    pendingTasks: 5,
    status: 'Active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const convDoc = {
    conversationId: `team_${projectId}`,
    participantIds: [owner.uid],
    participantMeta: [
      {
        uid: owner.uid,
        name: owner.fullName.slice(0, 100),
        avatar: (owner.photoURL || '').slice(0, 1000),
      },
    ],
    conversationType: 'project' as const,
    projectId,
    title: `${projectDoc.title} (Group)`,
    lastMessage: `${owner.fullName} created the team channel.`,
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(projectRef, projectDoc);
    batch.set(teamRef, teamDoc);
    batch.set(convRef, convDoc);
    await batch.commit();
    return {
      ...projectDoc,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function updateProject(
  projectId: string,
  updates: Partial<CreateProjectInput>
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) clean.title = updates.title.trim().slice(0, 120);
    if (updates.description !== undefined) clean.description = updates.description.trim().slice(0, 2000);
    if (updates.objectives !== undefined) clean.objectives = updates.objectives.trim().slice(0, 600);
    if (updates.expectedOutcome !== undefined) clean.expectedOutcome = updates.expectedOutcome.trim().slice(0, 600);
    if (updates.category !== undefined) clean.category = updates.category.trim().slice(0, 60);
    if (updates.coverImage !== undefined) clean.coverImage = updates.coverImage.trim().slice(0, 1000);
    if (updates.requiredSkills !== undefined) clean.requiredSkills = updates.requiredSkills.slice(0, 15);
    if (updates.openRoles !== undefined) clean.openRoles = updates.openRoles.slice(0, 10);
    if (updates.experienceLevel !== undefined) clean.experienceLevel = updates.experienceLevel;
    if (updates.duration !== undefined) clean.duration = updates.duration.slice(0, 80);
    if (updates.projectType !== undefined) clean.projectType = updates.projectType.slice(0, 80);
    if (updates.deadline !== undefined) clean.deadline = updates.deadline.slice(0, 40);
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.visibility !== undefined) clean.visibility = updates.visibility;

    await updateDoc(doc(db, 'projects', projectId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deleteProjectAndTeam(projectId: string): Promise<void> {
  if (isDemoId(projectId)) {
    deleteDemoProjectAndTeam(projectId);
    return;
  }
  try {
    const projectRef = doc(db, 'projects', projectId);
    const teamRef = doc(db, 'teams', projectId);
    const teamSnap = await getDoc(teamRef).catch(() => null);

    const batch = writeBatch(db);
    batch.delete(projectRef);
    if (teamSnap && teamSnap.exists()) {
      batch.delete(teamRef);
    }
    await batch.commit();
  } catch (error) {
    // Fallback: if batch fails because team doc wasn't readable/already gone, still delete project directly
    try {
      await deleteDoc(doc(db, 'projects', projectId));
      await deleteDoc(doc(db, 'teams', projectId)).catch(() => undefined);
    } catch {
      handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
    }
  }
}

export const deleteProject = deleteProjectAndTeam;

export async function getProjectById(projectId: string): Promise<Project | null> {
  if (isDemoId(projectId)) {
    return getDemoProjectById(projectId);
  }
  try {
    const snap = await getDoc(doc(db, 'projects', projectId));
    if (!snap.exists()) return getDemoProjectById(projectId);
    return snap.data() as Project;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `projects/${projectId}`);
  }
}

export async function listPublishedProjects(maxResults = 60): Promise<Project[]> {
  let realProjects: Project[] = [];
  try {
    const q = query(
      collection(db, 'projects'),
      where('status', '==', 'Published'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    realProjects = snap.docs.map((d) => d.data() as Project);
  } catch (error) {
    const demoFallback = getDemoProjects();
    if (demoFallback.length > 0) {
      return demoFallback.slice(0, maxResults);
    }
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }

  const demoProjects = getDemoProjects();
  const seen = new Set(realProjects.map((p) => p.projectId));
  return [...realProjects, ...demoProjects.filter((d) => !seen.has(d.projectId))];
}

export async function listMyProjects(ownerUid: string): Promise<Project[]> {
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', ownerUid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Project)
      .filter((p) => !p.isDemo && !isDemoId(p.projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function uploadProjectCover(ownerUid: string, projectId: string, file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Project cover must be JPG, PNG, or WebP.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Project cover image must be under 4 MB.');
  }
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storageRef = ref(storage, `projects/${ownerUid}/${projectId}_cover.${ext}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}
