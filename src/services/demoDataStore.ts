import {
  buildInitialDemoState,
  DEMO_PROJECTS,
  DEMO_STUDENTS,
  getDemoDirectConversationId,
  type DemoState,
  type DemoUserContext,
} from '../data/demoSeedData';
import type {
  AppNotification,
  Application,
  ChatMessage,
  Conversation,
  Invitation,
  Project,
  StudentProfile,
  Team,
} from '../types';

const DEMO_ENABLED_KEY = 'teamfinder_demo_mode_enabled_v1';
const DEMO_EVENT_NAME = 'teamfinder:demo-updated';
const STATE_VERSION = 1;

let activeUserContext: DemoUserContext | null = null;
const memoryCache = new Map<string, DemoState>();

function stateStorageKey(uid: string): string {
  return `teamfinder_demo_state_${uid}_v${STATE_VERSION}`;
}

export function isDemoId(id?: string | null): boolean {
  if (!id) return false;
  return (
    id.startsWith('demo_') ||
    id.startsWith('team_demo_') ||
    id.includes('_demo_')
  );
}

export function isDemoModeEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(DEMO_ENABLED_KEY);
    if (raw === null) return true; // Enabled by default so new sessions are immediately testable
    return raw === 'true';
  } catch {
    return true;
  }
}

export function emitDemoUpdate(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DEMO_EVENT_NAME));
  }
}

export function subscribeDemoStore(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = () => callback();
  window.addEventListener(DEMO_EVENT_NAME, handler);
  return () => window.removeEventListener(DEMO_EVENT_NAME, handler);
}

export function setDemoModeEnabled(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEMO_ENABLED_KEY, enabled ? 'true' : 'false');
    } catch {
      // Ignore storage quota errors
    }
  }
  emitDemoUpdate();
}

export function setActiveDemoUserContext(ctx: DemoUserContext | null): void {
  activeUserContext = ctx;
}

function getEffectiveUser(uid?: string): DemoUserContext {
  if (activeUserContext && (!uid || activeUserContext.uid === uid)) {
    return activeUserContext;
  }
  return {
    uid: uid || activeUserContext?.uid || 'guest_demo_viewer',
    fullName: activeUserContext?.fullName || 'Student Builder',
    photoURL: activeUserContext?.photoURL || '',
    skills: activeUserContext?.skills || ['React', 'JavaScript', 'Python'],
    preferredRole: activeUserContext?.preferredRole || 'Full-Stack Developer',
  };
}

function saveState(uid: string, state: DemoState): void {
  memoryCache.set(uid, state);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(stateStorageKey(uid), JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }
  emitDemoUpdate();
}

export function getDemoState(uid?: string): DemoState {
  const userCtx = getEffectiveUser(uid);
  const cached = memoryCache.get(userCtx.uid);
  if (cached) return cached;

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(stateStorageKey(userCtx.uid));
      if (raw) {
        const parsed = JSON.parse(raw) as DemoState;
        if (parsed && parsed.version === STATE_VERSION && Array.isArray(parsed.students)) {
          memoryCache.set(userCtx.uid, parsed);
          return parsed;
        }
      }
    } catch {
      // Fall through to clean re-seed
    }
  }

  const fresh = buildInitialDemoState(userCtx);
  memoryCache.set(userCtx.uid, fresh);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(stateStorageKey(userCtx.uid), JSON.stringify(fresh));
    } catch {
      // Ignore storage quota errors
    }
  }
  return fresh;
}

export function resetDemoState(uid?: string): DemoState {
  const userCtx = getEffectiveUser(uid);
  const fresh = buildInitialDemoState(userCtx);
  saveState(userCtx.uid, fresh);
  return fresh;
}

export function getDemoSummaryStats(uid?: string) {
  const state = getDemoState(uid);
  return {
    students: state.students.length,
    projects: state.projects.length,
    teams: state.teams.filter((t) => t.memberIds.includes(getEffectiveUser(uid).uid)).length,
    invitations: state.invitations.length,
    applications: state.applications.length,
    conversations: state.conversations.length,
    notifications: state.notifications.length,
  };
}

// ============================================================================
// READ HELPERS
// ============================================================================

export function getDemoStudents(uid?: string): StudentProfile[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(uid).students;
}

export function getDemoStudentById(targetUid: string, currentUid?: string): StudentProfile | null {
  if (!isDemoModeEnabled()) return null;
  const fromState = getDemoState(currentUid).students.find((s) => s.uid === targetUid);
  if (fromState) return fromState;
  return DEMO_STUDENTS.find((s) => s.uid === targetUid) || null;
}

export function incrementDemoProfileView(targetUid: string, currentUid?: string): void {
  if (!isDemoModeEnabled()) return;
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const idx = state.students.findIndex((s) => s.uid === targetUid);
  if (idx === -1) return;
  const nextStudents = [...state.students];
  nextStudents[idx] = {
    ...nextStudents[idx],
    profileViews: (nextStudents[idx].profileViews || 0) + 1,
  };
  saveState(userCtx.uid, { ...state, students: nextStudents });
}

export function getDemoProjects(uid?: string): Project[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(uid).projects;
}

export function getDemoProjectById(projectId: string, currentUid?: string): Project | null {
  if (!isDemoModeEnabled()) return null;
  const fromState = getDemoState(currentUid).projects.find((p) => p.projectId === projectId);
  if (fromState) return fromState;
  return DEMO_PROJECTS.find((p) => p.projectId === projectId) || null;
}

export function getDemoUserTeams(uid: string): Team[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(uid).teams.filter((t) => t.memberIds.includes(uid));
}

export function getDemoTeamById(teamId: string, currentUid?: string): Team | null {
  if (!isDemoModeEnabled()) return null;
  return getDemoState(currentUid).teams.find((t) => t.teamId === teamId) || null;
}

export function updateDemoTeamProgress(
  teamId: string,
  updates: Partial<Pick<Team, 'progress' | 'milestonesTotal' | 'completedTasks' | 'pendingTasks' | 'status'>>,
  currentUid?: string
): void {
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const nextTeams = state.teams.map((t) =>
    t.teamId === teamId ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t
  );
  saveState(userCtx.uid, { ...state, teams: nextTeams });
}

export function updateDemoTeamMemberRole(
  teamId: string,
  targetUid: string,
  newRole: string,
  currentUid?: string
): void {
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const now = new Date().toISOString();
  const nextTeams = state.teams.map((t) =>
    t.teamId === teamId
      ? {
          ...t,
          members: t.members.map((m) =>
            m.uid === targetUid ? { ...m, role: newRole.trim().slice(0, 80) } : m
          ),
          updatedAt: now,
        }
      : t
  );
  saveState(userCtx.uid, { ...state, teams: nextTeams });
}

export function removeDemoTeamMember(
  teamId: string,
  targetUid: string,
  currentUid?: string
): void {
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const targetTeam = state.teams.find((t) => t.teamId === teamId);
  if (!targetTeam) return;
  if (targetUid === targetTeam.ownerId) {
    throw new Error('The team lead cannot be removed from the team.');
  }
  const now = new Date().toISOString();
  const nextMemberIds = targetTeam.memberIds.filter((id) => id !== targetUid);
  const nextMembers = targetTeam.members.filter((m) => m.uid !== targetUid);

  const nextTeams = state.teams.map((t) =>
    t.teamId === teamId
      ? { ...t, memberIds: nextMemberIds, members: nextMembers, updatedAt: now }
      : t
  );
  const nextProjects = state.projects.map((p) =>
    p.projectId === teamId
      ? {
          ...p,
          memberIds: nextMemberIds,
          currentMemberCount: nextMemberIds.length,
          openPositionsCount: Math.max(0, p.maxTeamSize - nextMemberIds.length),
          updatedAt: now,
        }
      : p
  );
  const nextConversations = state.conversations.map((c) =>
    c.conversationId === `team_${teamId}`
      ? {
          ...c,
          participantIds: c.participantIds.filter((id) => id !== targetUid),
          participantMeta: c.participantMeta.filter((m) => m.uid !== targetUid),
          updatedAt: now,
        }
      : c
  );

  saveState(userCtx.uid, {
    ...state,
    teams: nextTeams,
    projects: nextProjects,
    conversations: nextConversations,
  });
}

export function leaveDemoTeam(teamId: string, uid: string): void {
  const state = getDemoState(uid);
  const targetTeam = state.teams.find((t) => t.teamId === teamId);
  if (!targetTeam) throw new Error('Team not found.');
  if (targetTeam.ownerId === uid) {
    throw new Error('Team leads cannot leave their own team. Delete the project & team instead.');
  }
  removeDemoTeamMember(teamId, uid, uid);
}

export function deleteDemoProjectAndTeam(projectId: string, currentUid?: string): void {
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const convId = `team_${projectId}`;
  const nextMessagesByConv = { ...state.messagesByConv };
  delete nextMessagesByConv[convId];

  saveState(userCtx.uid, {
    ...state,
    projects: state.projects.filter((p) => p.projectId !== projectId),
    teams: state.teams.filter((t) => t.teamId !== projectId && t.projectId !== projectId),
    conversations: state.conversations.filter(
      (c) => c.conversationId !== convId && c.projectId !== projectId
    ),
    invitations: state.invitations.filter((i) => i.projectId !== projectId),
    applications: state.applications.filter((a) => a.projectId !== projectId),
    messagesByConv: nextMessagesByConv,
  });
}

// ============================================================================
// INVITATIONS (DEMO)
// ============================================================================

export function getDemoReceivedInvitations(uid: string): Invitation[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(uid).invitations.filter((inv) => inv.receiverId === uid);
}

export function getDemoSentInvitations(uid: string): Invitation[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(uid).invitations.filter((inv) => inv.senderId === uid);
}

export function sendDemoInvitation(params: {
  sender: StudentProfile;
  receiver: StudentProfile;
  project: Project;
  proposedRole: string;
  message: string;
}): Invitation {
  const { sender, receiver, project, proposedRole, message } = params;
  const state = getDemoState(sender.uid);
  const invitationId = `demo_inv_${project.projectId}_${receiver.uid}`;

  const existing = state.invitations.find((i) => i.invitationId === invitationId);
  if (existing && existing.status === 'Pending') {
    throw new Error(`An invitation to ${receiver.fullName} for ${project.title} is already pending.`);
  }

  const now = new Date().toISOString();
  const inv: Invitation = {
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
    status: 'Pending',
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  const filtered = state.invitations.filter((i) => i.invitationId !== invitationId);
  const notif: AppNotification = {
    notificationId: `demo_notif_${Date.now()}`,
    userId: sender.uid,
    actorId: receiver.uid,
    title: 'Demo Invitation Sent',
    message: `Sent an invitation to ${receiver.fullName} (Demo) for ${project.title} as ${proposedRole}.`,
    type: 'invitation',
    relatedId: project.projectId,
    isRead: false,
    isDemo: true,
    createdAt: now,
  };

  saveState(sender.uid, {
    ...state,
    invitations: [inv, ...filtered],
    notifications: [notif, ...state.notifications],
  });
  return inv;
}

export function respondToDemoInvitation(
  invitation: Invitation,
  receiverProfile: StudentProfile,
  decision: 'Accepted' | 'Rejected'
): void {
  const state = getDemoState(receiverProfile.uid);
  const now = new Date().toISOString();

  const existing = state.invitations.find((i) => i.invitationId === invitation.invitationId);
  if (!existing) throw new Error('Invitation no longer exists.');
  if (existing.status !== 'Pending') {
    throw new Error(`This invitation has already been ${existing.status.toLowerCase()}.`);
  }

  const nextInvitations = state.invitations.map((i) =>
    i.invitationId === invitation.invitationId ? { ...i, status: decision, updatedAt: now } : i
  );

  if (decision === 'Rejected') {
    saveState(receiverProfile.uid, { ...state, invitations: nextInvitations });
    return;
  }

  let nextProjects = state.projects;
  let nextTeams = state.teams;
  let nextConversations = state.conversations;
  const nextMessagesByConv = { ...state.messagesByConv };

  const targetProj = state.projects.find((p) => p.projectId === invitation.projectId);
  if (targetProj) {
    if (targetProj.currentMemberCount >= targetProj.maxTeamSize && !targetProj.memberIds.includes(receiverProfile.uid)) {
      throw new Error('This project team is already full.');
    }
    const nextMemberIds = targetProj.memberIds.includes(receiverProfile.uid)
      ? targetProj.memberIds
      : [...targetProj.memberIds, receiverProfile.uid];

    nextProjects = state.projects.map((p) =>
      p.projectId === invitation.projectId
        ? {
            ...p,
            memberIds: nextMemberIds,
            currentMemberCount: nextMemberIds.length,
            openPositionsCount: Math.max(0, p.maxTeamSize - nextMemberIds.length),
            updatedAt: now,
          }
        : p
    );

    nextTeams = state.teams.map((t) => {
      if (t.teamId !== invitation.projectId) return t;
      if (t.memberIds.includes(receiverProfile.uid)) return t;
      return {
        ...t,
        memberIds: nextMemberIds,
        members: [
          ...t.members,
          {
            uid: receiverProfile.uid,
            name: receiverProfile.fullName,
            avatar: receiverProfile.photoURL,
            role: invitation.proposedRole,
            skills: (receiverProfile.skills || []).slice(0, 5),
            joinedAt: now,
          },
        ],
        updatedAt: now,
      };
    });

    const teamConvId = `team_${invitation.projectId}`;
    const existingConv = state.conversations.find((c) => c.conversationId === teamConvId);
    const joinText = `${receiverProfile.fullName} joined ${invitation.projectName} as ${invitation.proposedRole}!`;

    if (existingConv) {
      nextConversations = state.conversations.map((c) =>
        c.conversationId === teamConvId
          ? {
              ...c,
              participantIds: c.participantIds.includes(receiverProfile.uid)
                ? c.participantIds
                : [...c.participantIds, receiverProfile.uid],
              participantMeta: c.participantMeta.some((pm) => pm.uid === receiverProfile.uid)
                ? c.participantMeta
                : [
                    ...c.participantMeta,
                    {
                      uid: receiverProfile.uid,
                      name: receiverProfile.fullName,
                      avatar: receiverProfile.photoURL,
                    },
                  ],
              lastMessage: joinText,
              lastMessageAt: now,
              updatedAt: now,
            }
          : c
      );
    } else {
      const targetTeam = nextTeams.find((t) => t.teamId === invitation.projectId);
      const newConv: Conversation = {
        conversationId: teamConvId,
        participantIds: nextMemberIds,
        participantMeta: (targetTeam?.members || []).map((m) => ({
          uid: m.uid,
          name: m.name,
          avatar: m.avatar,
        })),
        conversationType: 'project',
        projectId: invitation.projectId,
        title: `${invitation.projectName} (Group)`,
        lastMessage: joinText,
        lastMessageAt: now,
        unreadCount: 0,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      };
      nextConversations = [newConv, ...state.conversations];
    }

    const existingMsgs = nextMessagesByConv[teamConvId] || [];
    nextMessagesByConv[teamConvId] = [
      ...existingMsgs,
      {
        messageId: `demo_msg_${Date.now()}`,
        conversationId: teamConvId,
        senderId: invitation.senderId,
        senderName: invitation.senderName,
        senderAvatar: invitation.senderAvatar,
        text: `Welcome to ${invitation.projectName}, ${receiverProfile.fullName.split(' ')[0]}! Glad to have you on board as ${invitation.proposedRole}.`,
        readBy: [invitation.senderId],
        isDemo: true,
        createdAt: now,
      },
    ];
  }

  const notif: AppNotification = {
    notificationId: `demo_notif_${Date.now()}`,
    userId: receiverProfile.uid,
    actorId: invitation.senderId,
    title: 'Joined Demo Team!',
    message: `You joined ${invitation.projectName} as ${invitation.proposedRole}. Team workspace & chat are ready.`,
    type: 'invitation_accepted',
    relatedId: invitation.projectId,
    isRead: false,
    isDemo: true,
    createdAt: now,
  };

  saveState(receiverProfile.uid, {
    ...state,
    projects: nextProjects,
    teams: nextTeams,
    invitations: nextInvitations,
    conversations: nextConversations,
    messagesByConv: nextMessagesByConv,
    notifications: [notif, ...state.notifications],
  });
}

export function cancelDemoInvitation(invitationId: string, currentUid?: string): void {
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const nextInvitations = state.invitations.map((i) =>
    i.invitationId === invitationId
      ? { ...i, status: 'Cancelled' as const, updatedAt: new Date().toISOString() }
      : i
  );
  saveState(userCtx.uid, { ...state, invitations: nextInvitations });
}

// ============================================================================
// APPLICATIONS (DEMO)
// ============================================================================

export function getDemoIncomingApplications(ownerUid: string): Application[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(ownerUid).applications.filter((a) => a.ownerId === ownerUid);
}

export function getDemoMyApplications(applicantUid: string): Application[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(applicantUid).applications.filter((a) => a.applicantId === applicantUid);
}

export function submitDemoApplication(params: {
  applicant: StudentProfile;
  project: Project;
  desiredRole: string;
  message: string;
}): Application {
  const { applicant, project, desiredRole, message } = params;
  const state = getDemoState(applicant.uid);

  if (project.memberIds.includes(applicant.uid)) {
    throw new Error('You are already a member of this project team.');
  }
  if (project.openPositionsCount <= 0 || project.currentMemberCount >= project.maxTeamSize) {
    throw new Error('This project is not currently accepting applications.');
  }

  const applicationId = `demo_app_${project.projectId}_${applicant.uid}`;
  const existing = state.applications.find((a) => a.applicationId === applicationId);
  if (existing && existing.status === 'Pending') {
    throw new Error('You have already applied to this project.');
  }
  if (existing && existing.status === 'Accepted') {
    throw new Error('Your application was already accepted.');
  }

  const now = new Date().toISOString();
  const app: Application = {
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
    status: 'Pending',
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  const filtered = state.applications.filter((a) => a.applicationId !== applicationId);
  const notif: AppNotification = {
    notificationId: `demo_notif_${Date.now()}`,
    userId: applicant.uid,
    actorId: project.ownerId,
    title: 'Application Submitted (Demo)',
    message: `Your application for ${desiredRole} on ${project.title} was recorded in Demo Mode.`,
    type: 'application',
    relatedId: project.projectId,
    isRead: false,
    isDemo: true,
    createdAt: now,
  };

  saveState(applicant.uid, {
    ...state,
    applications: [app, ...filtered],
    notifications: [notif, ...state.notifications],
  });
  return app;
}

export function respondToDemoApplication(
  application: Application,
  ownerUid: string,
  decision: 'Accepted' | 'Rejected'
): void {
  const state = getDemoState(ownerUid);
  const now = new Date().toISOString();

  const existing = state.applications.find((a) => a.applicationId === application.applicationId);
  if (!existing) throw new Error('Application no longer exists.');
  if (existing.status !== 'Pending') {
    throw new Error(`This application is already ${existing.status.toLowerCase()}.`);
  }

  const nextApplications = state.applications.map((a) =>
    a.applicationId === application.applicationId ? { ...a, status: decision, updatedAt: now } : a
  );

  if (decision === 'Rejected') {
    saveState(ownerUid, { ...state, applications: nextApplications });
    return;
  }

  let nextProjects = state.projects;
  let nextTeams = state.teams;
  let nextConversations = state.conversations;

  const targetProj = state.projects.find((p) => p.projectId === application.projectId);
  if (targetProj) {
    if (
      targetProj.currentMemberCount >= targetProj.maxTeamSize &&
      !targetProj.memberIds.includes(application.applicantId)
    ) {
      throw new Error('Project team has reached its maximum size.');
    }
    const nextMemberIds = targetProj.memberIds.includes(application.applicantId)
      ? targetProj.memberIds
      : [...targetProj.memberIds, application.applicantId];

    nextProjects = state.projects.map((p) =>
      p.projectId === application.projectId
        ? {
            ...p,
            memberIds: nextMemberIds,
            currentMemberCount: nextMemberIds.length,
            openPositionsCount: Math.max(0, p.maxTeamSize - nextMemberIds.length),
            updatedAt: now,
          }
        : p
    );

    nextTeams = state.teams.map((t) => {
      if (t.teamId !== application.projectId) return t;
      if (t.memberIds.includes(application.applicantId)) return t;
      return {
        ...t,
        memberIds: nextMemberIds,
        members: [
          ...t.members,
          {
            uid: application.applicantId,
            name: application.applicantName,
            avatar: application.applicantAvatar,
            role: application.desiredRole,
            skills: (application.applicantSkills || []).slice(0, 5),
            joinedAt: now,
          },
        ],
        updatedAt: now,
      };
    });

    const teamConvId = `team_${application.projectId}`;
    nextConversations = state.conversations.map((c) =>
      c.conversationId === teamConvId
        ? {
            ...c,
            participantIds: c.participantIds.includes(application.applicantId)
              ? c.participantIds
              : [...c.participantIds, application.applicantId],
            participantMeta: c.participantMeta.some((pm) => pm.uid === application.applicantId)
              ? c.participantMeta
              : [
                  ...c.participantMeta,
                  {
                    uid: application.applicantId,
                    name: application.applicantName,
                    avatar: application.applicantAvatar,
                  },
                ],
            lastMessage: `${application.applicantName} joined the team!`,
            lastMessageAt: now,
            updatedAt: now,
          }
        : c
    );
  }

  const notif: AppNotification = {
    notificationId: `demo_notif_${Date.now()}`,
    userId: ownerUid,
    actorId: application.applicantId,
    title: 'Teammate Added to Project',
    message: `${application.applicantName} joined ${application.projectName} as ${application.desiredRole}.`,
    type: 'application_accepted',
    relatedId: application.projectId,
    isRead: false,
    isDemo: true,
    createdAt: now,
  };

  saveState(ownerUid, {
    ...state,
    projects: nextProjects,
    teams: nextTeams,
    applications: nextApplications,
    conversations: nextConversations,
    notifications: [notif, ...state.notifications],
  });
}

export function withdrawDemoApplication(applicationId: string, currentUid?: string): void {
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const nextApps = state.applications.map((a) =>
    a.applicationId === applicationId
      ? { ...a, status: 'Withdrawn' as const, updatedAt: new Date().toISOString() }
      : a
  );
  saveState(userCtx.uid, { ...state, applications: nextApps });
}

// ============================================================================
// MESSAGING (SIMULATED DEMO MODE)
// ============================================================================

export function getDemoConversations(uid: string): Conversation[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(uid).conversations.filter((c) => c.participantIds.includes(uid));
}

export function getDemoMessages(conversationId: string, currentUid?: string): ChatMessage[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(currentUid).messagesByConv[conversationId] || [];
}

export function startOrGetDemoDirectConversation(
  currentUser: StudentProfile,
  otherUser: StudentProfile
): Conversation {
  const state = getDemoState(currentUser.uid);
  const conversationId = getDemoDirectConversationId(currentUser.uid, otherUser.uid);
  const existing = state.conversations.find((c) => c.conversationId === conversationId);
  if (existing) return existing;

  const now = new Date().toISOString();
  const newConv: Conversation = {
    conversationId,
    participantIds: [currentUser.uid, otherUser.uid],
    participantMeta: [
      { uid: currentUser.uid, name: currentUser.fullName, avatar: currentUser.photoURL },
      { uid: otherUser.uid, name: otherUser.fullName, avatar: otherUser.photoURL },
    ],
    conversationType: 'direct',
    title: `${currentUser.fullName} & ${otherUser.fullName}`,
    lastMessage: 'Started a simulated demo conversation',
    lastMessageAt: now,
    unreadCount: 0,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  saveState(currentUser.uid, {
    ...state,
    conversations: [newConv, ...state.conversations],
    messagesByConv: {
      ...state.messagesByConv,
      [conversationId]: state.messagesByConv[conversationId] || [],
    },
  });

  return newConv;
}

export function markDemoConversationRead(conversationId: string, currentUid?: string): void {
  if (!isDemoModeEnabled()) return;
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const conv = state.conversations.find((c) => c.conversationId === conversationId);
  if (!conv || !conv.unreadCount) return;

  const nextConversations = state.conversations.map((c) =>
    c.conversationId === conversationId ? { ...c, unreadCount: 0 } : c
  );
  const msgs = state.messagesByConv[conversationId] || [];
  const nextMsgs = msgs.map((m) =>
    m.readBy.includes(userCtx.uid) ? m : { ...m, readBy: [...m.readBy, userCtx.uid] }
  );

  saveState(userCtx.uid, {
    ...state,
    conversations: nextConversations,
    messagesByConv: {
      ...state.messagesByConv,
      [conversationId]: nextMsgs,
    },
  });
}

const DEMO_SIMULATED_REPLIES = [
  'Sounds great! I am free this evening to sync on the milestones and split tasks.',
  'Love that approach — let me share my repo notes and we can start prototyping right away.',
  'Count me in! Let us finalize the architecture and open roles before the weekend sprint.',
  'Awesome update! I will test my part locally and post a quick demo link here soon.',
];

export function sendDemoMessage(
  conversation: Conversation,
  sender: StudentProfile,
  rawText: string
): void {
  const text = rawText.trim().slice(0, 2000);
  if (!text) return;

  const state = getDemoState(sender.uid);
  const now = new Date().toISOString();
  const msg: ChatMessage = {
    messageId: `demo_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    conversationId: conversation.conversationId,
    senderId: sender.uid,
    senderName: sender.fullName,
    senderAvatar: sender.photoURL,
    text,
    readBy: [sender.uid],
    isDemo: true,
    createdAt: now,
  };

  const existingMsgs = state.messagesByConv[conversation.conversationId] || [];
  const nextConversations = state.conversations.map((c) =>
    c.conversationId === conversation.conversationId
      ? {
          ...c,
          lastMessage: `${sender.fullName.split(' ')[0]}: ${text}`.slice(0, 500),
          lastMessageAt: now,
          unreadCount: 0,
          updatedAt: now,
        }
      : c
  );

  saveState(sender.uid, {
    ...state,
    conversations: nextConversations,
    messagesByConv: {
      ...state.messagesByConv,
      [conversation.conversationId]: [...existingMsgs, msg],
    },
  });

  // Schedule a clearly simulated demo student reply so users can verify incoming messages & notifications
  const demoPeer = (conversation.participantMeta || []).find(
    (p) => p.uid !== sender.uid && isDemoId(p.uid)
  );
  if (demoPeer && typeof window !== 'undefined') {
    window.setTimeout(() => {
      if (!isDemoModeEnabled()) return;
      const latestState = getDemoState(sender.uid);
      const replyTime = new Date().toISOString();
      const replyText =
        DEMO_SIMULATED_REPLIES[existingMsgs.length % DEMO_SIMULATED_REPLIES.length];
      const replyMsg: ChatMessage = {
        messageId: `demo_msg_reply_${Date.now()}`,
        conversationId: conversation.conversationId,
        senderId: demoPeer.uid,
        senderName: demoPeer.name,
        senderAvatar: demoPeer.avatar,
        text: `[Demo Reply] ${replyText}`,
        readBy: [demoPeer.uid],
        isDemo: true,
        createdAt: replyTime,
      };
      const curMsgs = latestState.messagesByConv[conversation.conversationId] || [];
      const updatedConvs = latestState.conversations.map((c) =>
        c.conversationId === conversation.conversationId
          ? {
              ...c,
              lastMessage: `${demoPeer.name.split(' ')[0]}: ${replyText}`.slice(0, 500),
              lastMessageAt: replyTime,
              updatedAt: replyTime,
            }
          : c
      );
      const replyNotif: AppNotification = {
        notificationId: `demo_notif_msg_${Date.now()}`,
        userId: sender.uid,
        actorId: demoPeer.uid,
        title: `New message from ${demoPeer.name} (Demo)`,
        message: replyText,
        type: 'message',
        relatedId: conversation.conversationId,
        isRead: false,
        isDemo: true,
        createdAt: replyTime,
      };

      saveState(sender.uid, {
        ...latestState,
        conversations: updatedConvs,
        messagesByConv: {
          ...latestState.messagesByConv,
          [conversation.conversationId]: [...curMsgs, replyMsg],
        },
        notifications: [replyNotif, ...latestState.notifications],
      });
    }, 1400);
  }
}

// ============================================================================
// NOTIFICATIONS (DEMO)
// ============================================================================

export function getDemoNotifications(uid: string): AppNotification[] {
  if (!isDemoModeEnabled()) return [];
  return getDemoState(uid).notifications.filter((n) => n.userId === uid);
}

export function markDemoNotificationRead(notificationId: string, currentUid?: string): void {
  const userCtx = getEffectiveUser(currentUid);
  const state = getDemoState(userCtx.uid);
  const next = state.notifications.map((n) =>
    n.notificationId === notificationId ? { ...n, isRead: true } : n
  );
  saveState(userCtx.uid, { ...state, notifications: next });
}

export function markAllDemoNotificationsRead(uid: string): void {
  const state = getDemoState(uid);
  const next = state.notifications.map((n) => ({ ...n, isRead: true }));
  saveState(uid, { ...state, notifications: next });
}
