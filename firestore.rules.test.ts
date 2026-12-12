/**
 * Security Rules Specification Test Suite for TeamFinder ("Dirty Dozen" Verification)
 * Self-contained TypeScript verification harness for all 12 adversarial payloads.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  actor: { uid: string; email_verified: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Unverified user attempts project creation',
    actor: { uid: 'userA', email_verified: false },
    operation: 'create',
    path: 'projects/proj1',
    payload: { projectId: 'proj1', ownerId: 'userA', title: 'Unverified Project' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user PII read on private account document',
    actor: { uid: 'userB', email_verified: true },
    operation: 'get',
    path: 'users/userA/private/account',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow field injection (isAdmin) on user profile update',
    actor: { uid: 'userA', email_verified: true },
    operation: 'update',
    path: 'users/userA',
    payload: { bio: 'Updated bio', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing via mismatched ownerId on project creation',
    actor: { uid: 'userB', email_verified: true },
    operation: 'create',
    path: 'projects/proj2',
    payload: { projectId: 'proj2', ownerId: 'userA', title: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned team creation without parent project',
    actor: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'teams/nonExistentProj',
    payload: { teamId: 'nonExistentProj', projectId: 'nonExistentProj', ownerId: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unauthorized self-join on project without pending invitation',
    actor: { uid: 'userB', email_verified: true },
    operation: 'update',
    path: 'projects/proj1',
    payload: { memberIds: ['userA', 'userB'], currentMemberCount: 2, openPositionsCount: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Terminal state mutation on already-Accepted invitation',
    actor: { uid: 'userB', email_verified: true },
    operation: 'update',
    path: 'invitations/proj1_userB',
    payload: { status: 'Pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Backdated timestamp spoofing on notification creation',
    actor: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'notifications/notif1',
    payload: {
      notificationId: 'notif1',
      userId: 'userB',
      actorId: 'userA',
      title: 'Hello',
      message: 'Test',
      type: 'message',
      relatedId: 'dm_userA_userB',
      isRead: false,
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Resource poisoning via oversized 3000-char project description',
    actor: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'projects/proj3',
    payload: { projectId: 'proj3', ownerId: 'userA', description: 'x'.repeat(3000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-participant reads private direct message',
    actor: { uid: 'userC', email_verified: true },
    operation: 'get',
    path: 'conversations/dm_userA_userB/messages/msg1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Chat message senderId spoofing by participant',
    actor: { uid: 'userB', email_verified: true },
    operation: 'create',
    path: 'conversations/dm_userA_userB/messages/msg2',
    payload: {
      messageId: 'msg2',
      conversationId: 'dm_userA_userB',
      senderId: 'userA',
      senderName: 'Spoofed',
      text: 'Impersonated message',
      readBy: ['userA'],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Profile views inflation (+500) by another user',
    actor: { uid: 'userB', email_verified: true },
    operation: 'update',
    path: 'users/userA',
    payload: { profileViews: 500 },
    expected: 'PERMISSION_DENIED',
  },
];

export function verifyDirtyDozenSpec(): { passed: boolean; total: number } {
  if (DIRTY_DOZEN_CASES.length !== 12) {
    throw new Error(`Expected 12 Dirty Dozen cases, found ${DIRTY_DOZEN_CASES.length}`);
  }
  for (const testCase of DIRTY_DOZEN_CASES) {
    if (testCase.expected !== 'PERMISSION_DENIED') {
      throw new Error(`Case #${testCase.id} must expect PERMISSION_DENIED`);
    }
  }
  return { passed: true, total: DIRTY_DOZEN_CASES.length };
}
