import {
  collection,
  doc,
  getDoc,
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
  getDemoIncomingApplications,
  getDemoMyApplications,
  isDemoId,
  respondToDemoApplication,
  submitDemoApplication,
  withdrawDemoApplication,
} from './demoDataStore';
import type { Application, Project, StudentProfile, Team } from '../types';

export async function submitApplication(params: {
  applicant: StudentProfile;
  project: Project;
  desiredRole: string;
  message: string;
}): Promise<Application> {
  const { applicant, project, desiredRole, message } = params;

  if (project.ownerId === applicant.uid) {
    throw new Error('You own this project and are already the Team Lead.');
  }
  if (project.memberIds.includes(applicant.uid)) {
    throw new Error('You are already a member of this project team.');
  }
  if (project.status !== 'Published' || project.openPositionsCount <= 0 || project.currentMemberCount >= project.maxTeamSize) {
    throw new Error('This project is not currently accepting applications.');
  }

  if (project.isDemo || isDemoId(project.projectId)) {
    return submitDemoApplication(params);
  }

  const applicationId = `${project.projectId}_${applicant.uid}`;
  const appRef = doc(db, 'applications', applicationId);

  try {
    const existing = await getDoc(appRef);
    if (existing.exists()) {
      const existingData = existing.data() as Application;
      if (existingData.status === 'Pending') {
        throw new Error('You have already applied to this project.');
      }
      if (existingData.status === 'Accepted') {
        throw new Error('Your application was already accepted.');
      }
    }

    const appData = {
      applicationId,
      applicantId: applicant.uid,
      applicantName: applicant.fullName.slice(0, 100),
      applicantAvatar: (applicant.photoURL || '').slice(0, 1000),
      applicantSkills: (applicant.skills || []).slice(0, 15),
      projectId: project.projectId,
      projectName: project.title.slice(0, 120),
      ownerId: project.ownerId,
      desiredRole: desiredRole.trim().slice(0, 80),
      message: message.trim().slice(0, 600),
      status: 'Pending' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(appRef, appData);

    await createNotification({
      userId: project.ownerId,
      actorId: applicant.uid,
      title: 'New Project Application',
      message: `${applicant.fullName} applied for ${desiredRole} on ${project.title}.`,
      type: 'application',
      relatedId: project.projectId,
    });

    return {
      ...appData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('accepting') || error.message.includes('own'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `applications/${applicationId}`);
  }
}

export async function listIncomingApplications(ownerUid: string): Promise<Application[]> {
  let realList: Application[] = [];
  try {
    const q = query(
      collection(db, 'applications'),
      where('ownerId', '==', ownerUid),
      limit(50)
    );
    const snap = await getDocs(q);
    realList = snap.docs.map((d) => d.data() as Application);
  } catch (error) {
    const demoFallback = getDemoIncomingApplications(ownerUid);
    if (demoFallback.length > 0) return demoFallback;
    handleFirestoreError(error, OperationType.LIST, 'applications');
  }
  const demoList = getDemoIncomingApplications(ownerUid);
  const seen = new Set(realList.map((a) => a.applicationId));
  return [...realList, ...demoList.filter((d) => !seen.has(d.applicationId))];
}

export async function listMyApplications(applicantUid: string): Promise<Application[]> {
  let realList: Application[] = [];
  try {
    const q = query(
      collection(db, 'applications'),
      where('applicantId', '==', applicantUid),
      limit(50)
    );
    const snap = await getDocs(q);
    realList = snap.docs.map((d) => d.data() as Application);
  } catch (error) {
    const demoFallback = getDemoMyApplications(applicantUid);
    if (demoFallback.length > 0) return demoFallback;
    handleFirestoreError(error, OperationType.LIST, 'applications');
  }
  const demoList = getDemoMyApplications(applicantUid);
  const seen = new Set(realList.map((a) => a.applicationId));
  return [...realList, ...demoList.filter((d) => !seen.has(d.applicationId))];
}

export async function respondToApplication(
  application: Application,
  ownerUid: string,
  decision: 'Accepted' | 'Rejected'
): Promise<void> {
  if (application.ownerId !== ownerUid) {
    throw new Error('Only the project owner can review this application.');
  }

  if (application.isDemo || isDemoId(application.applicationId) || isDemoId(application.projectId)) {
    respondToDemoApplication(application, ownerUid, decision);
    return;
  }

  const appRef = doc(db, 'applications', application.applicationId);
  const projRef = doc(db, 'projects', application.projectId);
  const teamRef = doc(db, 'teams', application.projectId);
  const convRef = doc(db, 'conversations', `team_${application.projectId}`);

  try {
    if (decision === 'Rejected') {
      await updateDoc(appRef, {
        status: 'Rejected',
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        userId: application.applicantId,
        actorId: ownerUid,
        title: 'Application Update',
        message: `Your application to ${application.projectName} was not selected at this time.`,
        type: 'application_rejected',
        relatedId: application.projectId,
      });
      return;
    }

    await runTransaction(db, async (tx) => {
      const [appSnap, projSnap, teamSnap, convSnap] = await Promise.all([
        tx.get(appRef),
        tx.get(projRef),
        tx.get(teamRef),
        tx.get(convRef),
      ]);

      if (!appSnap.exists()) throw new Error('Application no longer exists.');
      const curApp = appSnap.data() as Application;
      if (curApp.status !== 'Pending') {
        throw new Error(`This application is already ${curApp.status.toLowerCase()}.`);
      }
      if (!projSnap.exists() || !teamSnap.exists()) {
        throw new Error('Project or team not found.');
      }

      const proj = projSnap.data() as Project;
      const team = teamSnap.data() as Team;

      if (proj.memberIds.includes(application.applicantId)) {
        throw new Error('Applicant is already a member of this team.');
      }
      if (proj.currentMemberCount >= proj.maxTeamSize || proj.openPositionsCount <= 0) {
        throw new Error('Project team has reached its maximum size.');
      }

      const nextMemberIds = [...proj.memberIds, application.applicantId];
      const nextCount = nextMemberIds.length;
      const nextOpen = Math.max(0, proj.maxTeamSize - nextCount);

      tx.update(appRef, {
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
            uid: application.applicantId,
            name: application.applicantName.slice(0, 100),
            avatar: (application.applicantAvatar || '').slice(0, 1000),
            role: application.desiredRole.slice(0, 80),
            skills: (application.applicantSkills || []).slice(0, 5),
            joinedAt: new Date().toISOString(),
          },
        ],
        updatedAt: serverTimestamp(),
      });

      if (convSnap.exists()) {
        const conv = convSnap.data();
        const existingPids: string[] = conv.participantIds || [];
        if (!existingPids.includes(application.applicantId)) {
          tx.update(convRef, {
            participantIds: [...existingPids, application.applicantId],
            participantMeta: [
              ...(conv.participantMeta || []),
              {
                uid: application.applicantId,
                name: application.applicantName.slice(0, 100),
                avatar: (application.applicantAvatar || '').slice(0, 1000),
              },
            ],
            lastMessage: `${application.applicantName} joined the team!`,
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    await createNotification({
      userId: application.applicantId,
      actorId: ownerUid,
      title: 'Application Accepted!',
      message: `Welcome aboard! You have been accepted into ${application.projectName} as ${application.desiredRole}.`,
      type: 'application_accepted',
      relatedId: application.projectId,
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('maximum'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `applications/${application.applicationId}`);
  }
}

export async function withdrawApplication(applicationId: string): Promise<void> {
  if (isDemoId(applicationId)) {
    withdrawDemoApplication(applicationId);
    return;
  }
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      status: 'Withdrawn',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `applications/${applicationId}`);
  }
}
