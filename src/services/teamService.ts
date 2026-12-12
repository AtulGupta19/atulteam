import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import {
  getDemoTeamById,
  getDemoUserTeams,
  isDemoId,
  leaveDemoTeam,
  removeDemoTeamMember,
  updateDemoTeamMemberRole,
  updateDemoTeamProgress,
} from './demoDataStore';
import { deleteProjectAndTeam } from './projectService';
import type { Conversation, Team, TeamMember } from '../types';

export async function listRealUserTeams(uid: string): Promise<Team[]> {
  try {
    const q = query(
      collection(db, 'teams'),
      where('memberIds', 'array-contains', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Team)
      .filter((t) => !t.isDemo && !isDemoId(t.teamId));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teams');
  }
}

export async function listUserTeams(uid: string): Promise<Team[]> {
  let realTeams: Team[] = [];
  try {
    realTeams = await listRealUserTeams(uid);
  } catch (error) {
    const demoFallback = getDemoUserTeams(uid);
    if (demoFallback.length > 0) return demoFallback;
    throw error;
  }

  const demoTeams = getDemoUserTeams(uid);
  const seen = new Set(realTeams.map((t) => t.teamId));
  return [...realTeams, ...demoTeams.filter((d) => !seen.has(d.teamId))];
}

export async function getTeamById(teamId: string): Promise<Team | null> {
  if (isDemoId(teamId)) {
    return getDemoTeamById(teamId);
  }
  try {
    const snap = await getDoc(doc(db, 'teams', teamId));
    if (!snap.exists()) return getDemoTeamById(teamId);
    return snap.data() as Team;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `teams/${teamId}`);
  }
}

export async function updateTeamProgress(
  teamId: string,
  updates: Partial<Pick<Team, 'progress' | 'milestonesTotal' | 'completedTasks' | 'pendingTasks' | 'status'>>
): Promise<void> {
  if (isDemoId(teamId)) {
    updateDemoTeamProgress(teamId, updates);
    return;
  }
  try {
    await updateDoc(doc(db, 'teams', teamId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teams/${teamId}`);
  }
}

export async function updateTeamMemberRole(
  teamId: string,
  targetUid: string,
  newRole: string
): Promise<void> {
  if (isDemoId(teamId)) {
    updateDemoTeamMemberRole(teamId, targetUid, newRole);
    return;
  }
  try {
    await runTransaction(db, async (tx) => {
      const teamRef = doc(db, 'teams', teamId);
      const snap = await tx.get(teamRef);
      if (!snap.exists()) throw new Error('Team not found.');
      const team = snap.data() as Team;
      const updatedMembers: TeamMember[] = team.members.map((m) =>
        m.uid === targetUid ? { ...m, role: newRole.trim().slice(0, 80) } : m
      );
      tx.update(teamRef, {
        members: updatedMembers,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teams/${teamId}`);
  }
}

export async function removeTeamMember(teamId: string, targetUid: string): Promise<void> {
  if (isDemoId(teamId)) {
    removeDemoTeamMember(teamId, targetUid);
    return;
  }
  try {
    await runTransaction(db, async (tx) => {
      const teamRef = doc(db, 'teams', teamId);
      const projectRef = doc(db, 'projects', teamId);
      const [teamSnap, projSnap] = await Promise.all([tx.get(teamRef), tx.get(projectRef)]);
      if (!teamSnap.exists() || !projSnap.exists()) throw new Error('Team or project not found.');

      const team = teamSnap.data() as Team;
      if (targetUid === team.ownerId) {
        throw new Error('The team lead cannot be removed from the team.');
      }

      const nextMemberIds = team.memberIds.filter((id) => id !== targetUid);
      const nextMembers = team.members.filter((m) => m.uid !== targetUid);
      const maxTeamSize = Number(projSnap.data().maxTeamSize || 4);

      tx.update(teamRef, {
        memberIds: nextMemberIds,
        members: nextMembers,
        updatedAt: serverTimestamp(),
      });

      tx.update(projectRef, {
        memberIds: nextMemberIds,
        currentMemberCount: nextMemberIds.length,
        openPositionsCount: Math.max(0, maxTeamSize - nextMemberIds.length),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teams/${teamId}`);
  }
}

export async function leaveTeam(teamId: string, uid: string): Promise<void> {
  if (isDemoId(teamId)) {
    leaveDemoTeam(teamId, uid);
    return;
  }
  try {
    await runTransaction(db, async (tx) => {
      const teamRef = doc(db, 'teams', teamId);
      const projectRef = doc(db, 'projects', teamId);
      const [teamSnap, projSnap] = await Promise.all([tx.get(teamRef), tx.get(projectRef)]);
      if (!teamSnap.exists()) throw new Error('Team not found.');

      const team = teamSnap.data() as Team;
      if (team.ownerId === uid) {
        throw new Error(
          'As the project owner, you cannot leave your own team. Use "Delete Project & Team" instead.'
        );
      }
      if (!team.memberIds.includes(uid)) {
        throw new Error('You are no longer a member of this team.');
      }

      const nextMemberIds = team.memberIds.filter((id) => id !== uid);
      const nextMembers = team.members.filter((m) => m.uid !== uid);

      tx.update(teamRef, {
        memberIds: nextMemberIds,
        members: nextMembers,
        updatedAt: serverTimestamp(),
      });

      if (projSnap.exists()) {
        const projData = projSnap.data();
        const projMemberIds: string[] = Array.isArray(projData.memberIds)
          ? projData.memberIds.filter((id: string) => id !== uid)
          : nextMemberIds;
        const maxTeamSize = Number(projData.maxTeamSize || 4);

        tx.update(projectRef, {
          memberIds: projMemberIds,
          currentMemberCount: projMemberIds.length,
          openPositionsCount: Math.max(0, maxTeamSize - projMemberIds.length),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // Best-effort removal from the project group conversation if permitted
    try {
      const convRef = doc(db, 'conversations', `team_${teamId}`);
      const convSnap = await getDoc(convRef);
      if (convSnap.exists()) {
        const conv = convSnap.data() as Conversation;
        if (conv.participantIds.includes(uid)) {
          const leavingMeta = (conv.participantMeta || []).find((m) => m.uid === uid);
          await updateDoc(convRef, {
            participantIds: conv.participantIds.filter((id) => id !== uid),
            participantMeta: (conv.participantMeta || []).filter((m) => m.uid !== uid),
            lastMessage: `${leavingMeta?.name || 'A member'} left the team.`,
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch {
      // Non-blocking if group chat rules restrict self-removal or chat was removed
    }
  } catch (error) {
    if (error instanceof Error && (error.message.includes('owner') || error.message.includes('member'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `teams/${teamId}`);
  }
}

export async function deleteTeamAndProject(teamId: string): Promise<void> {
  await deleteProjectAndTeam(teamId);
}
