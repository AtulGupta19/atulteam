# TeamFinder Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: Private user data (`email`, notification toggles) resides exclusively in `/users/{uid}/private/account` and is readable/writable strictly by `uid == request.auth.uid`. Public student profiles in `/users/{uid}` never contain email addresses or private PII.
2. **Verified Write Gate**: Every document creation, update, and deletion requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Project & Team Relational Integrity**: A team document (`/teams/{projectId}`) and its group chat (`/conversations/team_{projectId}`) cannot exist without a corresponding `/projects/{projectId}` owned by `request.auth.uid` (verified atomically with `existsAfter`/`getAfter`).
4. **Invitation & Application Terminal State Lock**: Once an invitation or application transitions out of `'Pending'` (`Accepted`, `Rejected`, `Cancelled`, `Withdrawn`), no further modifications are permitted.
5. **Atomic Team Joining**: A non-owner student can add themselves to `/projects/{projectId}`, `/teams/{projectId}`, and `/conversations/team_{projectId}` ONLY inside an atomic transaction where `/invitations/{projectId}_{uid}` transitions from `'Pending'` to `'Accepted'`, respecting `maxTeamSize`.
6. **Master Gate on Messages**: Every read/create on `/conversations/{conversationId}/messages/{messageId}` verifies via `get()` that `request.auth.uid` is a current member of `/conversations/{conversationId}.participantIds`.
7. **Strict Temporal & Schema Boundaries**: Every string and list has explicit `.size()` bounds, every document ID passes `isValidId()`, `createdAt == request.time` on create, `updatedAt == request.time` on update, and all ownership/ID fields are immutable.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified User Write**: User with `email_verified: false` attempts to create `/projects/proj1` -> `PERMISSION_DENIED`.
2. **PII Cross-User Read**: User B attempts `get` on `/users/userA/private/account` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: User A updates `/users/userA` with extra ghost field `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Project Create**: User B creates `/projects/proj2` with `ownerId: "userA"` -> `PERMISSION_DENIED`.
5. **Orphaned Team Creation**: User A creates `/teams/fakeProject` where `/projects/fakeProject` does not exist -> `PERMISSION_DENIED`.
6. **Unauthorized Self-Join Without Invitation**: User B attempts to append themselves to `/projects/proj1.memberIds` without a Pending invitation -> `PERMISSION_DENIED`.
7. **Terminal State Mutation**: Receiver attempts to change an `'Accepted'` invitation back to `'Pending'` -> `PERMISSION_DENIED`.
8. **Timestamp Spoofing**: User A creates a project with backdated `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Resource Poisoning (Oversized ID / String)**: User A writes `/projects/proj1` with a 3,000-character `description` or invalid ID `../evil` -> `PERMISSION_DENIED`.
10. **Cross-Participant Chat Read**: User C (not in `participantIds`) attempts to read `/conversations/dm_userA_userB/messages/m1` -> `PERMISSION_DENIED`.
11. **Sender Spoofing in Chat**: User B (participant) posts a message to `dm_userA_userB` with `senderId: "userA"` -> `PERMISSION_DENIED`.
12. **Profile Views Tampering**: User B attempts to increment User A's `profileViews` by +500 or modify `bio` alongside `profileViews` -> `PERMISSION_DENIED`.
