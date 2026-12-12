import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { createNotification } from './notificationService';
import {
  cancelDemoInvitation,
  getDemoReceivedInvitations,
  getDemoSentInvitations,
  isDemoId,
  respondToDemoInvitation,
  sendDemoInvitation,
} from './demoDataStore';
import type { Invitation, Project, StudentProfile, Team } from '../types';

export async function sendInvitation(params: {
  sender: StudentProfile;
  receiver: StudentProfile;
  project: Project;
  proposedRole: string;
  message: string;
}): Promise<Invitation> {
  const { sender, receiver, project, proposedRole, message } = params;

  if (sender.uid === receiver.uid) {
    throw new Error('You cannot invite yourself to a project.');
  }
  if (project.ownerId !== sender.uid) {
    throw new Error('Only the project owner can send invitations.');
  }
  if (project.memberIds.includes(receiver.uid)) {
    throw new Error(`${receiver.fullName} is already a member of ${project.title}.`);
  }
  if (project.openPositionsCount <= 0 || project.currentMemberCount >= project.maxTeamSize) {
    throw new Error(`${project.title} currently has no open positions.`);
  }

  // Demo receivers or demo projects are handled safely in local Demo Mode without weakening Firestore rules
  if (receiver.isDemo || project.isDemo || isDemoId(receiver.uid) || isDemoId(project.projectId)) {
    return sendDemoInvitation(params);
  }

  // Deterministic composite ID prevents duplicate invitations for same project + receiver
  const invitationId = `${project.projectId}_${receiver.uid}`;
  const invRef = doc(db, 'invitations', invitationId);

  try {
    const existingQ = query(
      collection(db, 'invitations'),
      where('senderId', '==', sender.uid),
      where('projectId', '==', project.projectId),
      where('receiverId', '==', receiver.uid),
      limit(1)
    );
    const existingSnap = await getDocs(existingQ);
    if (!existingSnap.empty) {
      const existingInv = existingSnap.docs[0].data() as Invitation;
      if (existingInv.status === 'Pending') {
        throw new Error(`An invitation to ${receiver.fullName} for ${project.title} is already pending.`);
      }
    }

    const invData = {
      invitationId,
      senderId: sender.uid,
      senderName: sender.fullName.slice(0, 100),
      senderAvatar: (sender.photoURL || '').slice(0, 1000),
      receiverId: receiver.uid,
      receiverName: receiver.fullName.slice(0, 100),
      receiverAvatar: (receiver.photoURL || '').slice(0, 1000),
      projectId: project.projectId,
      projectName: project.title.slice(0, 120),
      projectDescription: project.description.slice(0, 500),
      proposedRole: proposedRole.trim().slice(0, 80),
      message: message.trim().slice(0, 600),
      status: 'Pending' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(invRef, invData);

    await createNotification({
      userId: receiver.uid,
      actorId: sender.uid,
      title: 'New Team Invitation',
      message: `${sender.fullName} invited you to join ${project.title} as ${proposedRole}.`,
      type: 'invitation',
      relatedId: project.projectId,
    });

    return {
      ...invData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('cannot'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `invitations/${invitationId}`);
  }
}

export async function listRealReceivedInvitations(uid: string): Promise<Invitation[]> {
  try {
    const q = query(
      collection(db, 'invitations'),
      where('receiverId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Invitation)
      .filter((i) => !i.isDemo && !isDemoId(i.invitationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'invitations');
  }
}

export async function listReceivedInvitations(uid: string): Promise<Invitation[]> {
  let realList: Invitation[] = [];
  try {
    realList = await listRealReceivedInvitations(uid);
  } catch (error) {
    const demoFallback = getDemoReceivedInvitations(uid);
    if (demoFallback.length > 0) return demoFallback;
    throw error;
  }
  const demoList = getDemoReceivedInvitations(uid);
  const seen = new Set(realList.map((i) => i.invitationId));
  return [...realList, ...demoList.filter((d) => !seen.has(d.invitationId))];
}

export async function listSentInvitations(uid: string): Promise<Invitation[]> {
  let realList: Invitation[] = [];
  try {
    const q = query(
      collection(db, 'invitations'),
      where('senderId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    realList = snap.docs.map((d) => d.data() as Invitation);
  } catch (error) {
    const demoFallback = getDemoSentInvitations(uid);
    if (demoFallback.length > 0) return demoFallback;
    handleFirestoreError(error, OperationType.LIST, 'invitations');
  }
  const demoList = getDemoSentInvitations(uid);
  const seen = new Set(realList.map((i) => i.invitationId));
  return [...realList, ...demoList.filter((d) => !seen.has(d.invitationId))];
}

export async function respondToInvitation(
  invitation: Invitation,
  receiverProfile: StudentProfile,
  decision: 'Accepted' | 'Rejected'
): Promise<void> {
  if (invitation.receiverId !== receiverProfile.uid) {
    throw new Error('You are not authorized to respond to this invitation.');
  }

  if (invitation.isDemo || isDemoId(invitation.invitationId) || isDemoId(invitation.projectId)) {
    respondToDemoInvitation(invitation, receiverProfile, decision);
    return;
  }

  const invRef = doc(db, 'invitations', invitation.invitationId);
  const projRef = doc(db, 'projects', invitation.projectId);
  const teamRef = doc(db, 'teams', invitation.projectId);
  const convRef = doc(db, 'conversations', `team_${invitation.projectId}`);

  try {
    if (decision === 'Rejected') {
      await updateDoc(invRef, {
        status: 'Rejected',
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        userId: invitation.senderId,
        actorId: receiverProfile.uid,
        title: 'Invitation Declined',
        message: `${receiverProfile.fullName} declined your invitation to ${invitation.projectName}.`,
        type: 'invitation_rejected',
        relatedId: invitation.projectId,
      });
      return;
    }

    // Atomic transaction: verify pending, check team capacity, add member to project + team + chat
    await runTransaction(db, async (tx) => {
      const [invSnap, projSnap, teamSnap, convSnap] = await Promise.all([
        tx.get(invRef),
        tx.get(projRef),
        tx.get(teamRef),
        tx.get(convRef),
      ]);

      if (!invSnap.exists()) throw new Error('Invitation no longer exists.');
      const curInv = invSnap.data() as Invitation;
      if (curInv.status !== 'Pending') {
        throw new Error(`This invitation has already been ${curInv.status.toLowerCase()}.`);
      }
      if (!projSnap.exists() || !teamSnap.exists()) {
        throw new Error('The associated project or team no longer exists.');
      }

      const proj = projSnap.data() as Project;
      const team = teamSnap.data() as Team;

      if (proj.memberIds.includes(receiverProfile.uid)) {
        throw new Error('You are already a member of this team.');
      }
      if (proj.currentMemberCount >= proj.maxTeamSize || proj.openPositionsCount <= 0) {
        throw new Error('This project team is already full.');
      }

      const nextMemberIds = [...proj.memberIds, receiverProfile.uid];
      const nextCount = nextMemberIds.length;
      const nextOpen = Math.max(0, proj.maxTeamSize - nextCount);

      tx.update(invRef, {
        status: 'Accepted',
        updatedAt: serverTimestamp(),
      });

      tx.update(projRef, {
        memberIds: nextMemberIds,
        currentMemberCount: nextCount,
        openPositionsCount: nextOpen,
        updatedAt: serverTimestamp(),
      });

      tx.update(teamRef, {
        memberIds: nextMemberIds,
        members: [
          ...team.members,
          {
            uid: receiverProfile.uid,
            name: receiverProfile.fullName.slice(0, 100),
            avatar: (receiverProfile.photoURL || '').slice(0, 1000),
            role: invitation.proposedRole.slice(0, 80),
            skills: (receiverProfile.skills || []).slice(0, 5),
            joinedAt: new Date().toISOString(),
          },
        ],
        updatedAt: serverTimestamp(),
      });

      if (convSnap.exists()) {
        const conv = convSnap.data();
        const existingPids: string[] = conv.participantIds || [];
        if (!existingPids.includes(receiverProfile.uid)) {
          tx.update(convRef, {
            participantIds: [...existingPids, receiverProfile.uid],
            participantMeta: [
              ...(conv.participantMeta || []),
              {
                uid: receiverProfile.uid,
                name: receiverProfile.fullName.slice(0, 100),
                avatar: (receiverProfile.photoURL || '').slice(0, 1000),
              },
            ],
            lastMessage: `${receiverProfile.fullName} joined the team!`,
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    await createNotification({
      userId: invitation.senderId,
      actorId: receiverProfile.uid,
      title: 'Invitation Accepted',
      message: `${receiverProfile.fullName} accepted your invitation and joined ${invitation.projectName}!`,
      type: 'invitation_accepted',
      relatedId: invitation.projectId,
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('full') || error.message.includes('longer'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `invitations/${invitation.invitationId}`);
  }
}

export async function cancelInvitation(invitationId: string): Promise<void> {
  if (isDemoId(invitationId)) {
    cancelDemoInvitation(invitationId);
    return;
  }
  try {
    await updateDoc(doc(db, 'invitations', invitationId), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invitations/${invitationId}`);
  }
}
