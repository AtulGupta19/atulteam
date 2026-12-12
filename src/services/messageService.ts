import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { createNotification } from './notificationService';
import {
  getDemoConversations,
  getDemoMessages,
  isDemoId,
  markDemoConversationRead,
  sendDemoMessage,
  startOrGetDemoDirectConversation,
  subscribeDemoStore,
} from './demoDataStore';
import type { ChatMessage, Conversation, StudentProfile } from '../types';

function toEpochMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function getDirectConversationId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return `dm_${sorted[0]}_${sorted[1]}`;
}

export async function startOrGetDirectConversation(
  currentUser: StudentProfile,
  otherUser: StudentProfile
): Promise<Conversation> {
  if (currentUser.uid === otherUser.uid) {
    throw new Error('You cannot start a conversation with yourself.');
  }

  // Simulated Demo Mode conversation when messaging a demo student
  if (otherUser.isDemo || isDemoId(otherUser.uid)) {
    return startOrGetDemoDirectConversation(currentUser, otherUser);
  }

  const conversationId = getDirectConversationId(currentUser.uid, otherUser.uid);
  const convRef = doc(db, 'conversations', conversationId);
  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return snap.data() as Conversation;
    }

    const newConv = {
      conversationId,
      participantIds: [currentUser.uid, otherUser.uid],
      participantMeta: [
        { uid: currentUser.uid, name: currentUser.fullName.slice(0, 100), avatar: (currentUser.photoURL || '').slice(0, 1000) },
        { uid: otherUser.uid, name: otherUser.fullName.slice(0, 100), avatar: (otherUser.photoURL || '').slice(0, 1000) },
      ],
      conversationType: 'direct' as const,
      title: `${currentUser.fullName} & ${otherUser.fullName}`.slice(0, 120),
      lastMessage: 'Started a conversation',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(convRef, newConv);
    return {
      ...newConv,
      lastMessageAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}`);
  }
}

export function subscribeConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  let realConvs: Conversation[] = [];

  const emitMerged = () => {
    const demoConvs = getDemoConversations(uid);
    const seen = new Set(realConvs.map((c) => c.conversationId));
    const merged = [...realConvs, ...demoConvs.filter((d) => !seen.has(d.conversationId))].sort(
      (a, b) => toEpochMs(b.lastMessageAt) - toEpochMs(a.lastMessageAt)
    );
    onData(merged);
  };

  // Emit immediately so demo conversations render right away
  emitMerged();
  const unsubDemo = subscribeDemoStore(emitMerged);

  const q = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    limit(40)
  );
  const unsubFirestore = onSnapshot(
    q,
    (snap) => {
      realConvs = snap.docs.map((d) => d.data() as Conversation);
      emitMerged();
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'conversations');
    }
  );

  return () => {
    unsubDemo();
    unsubFirestore();
  };
}

export function subscribeMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (isDemoId(conversationId)) {
    markDemoConversationRead(conversationId);
    const emitDemo = () => {
      onData(getDemoMessages(conversationId));
    };
    emitDemo();
    return subscribeDemoStore(emitDemo);
  }

  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => d.data() as ChatMessage);
      onData(msgs);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, `conversations/${conversationId}/messages`);
    }
  );
}

export async function sendMessage(
  conversation: Conversation,
  sender: StudentProfile,
  rawText: string
): Promise<void> {
  const text = rawText.trim().slice(0, 2000);
  if (!text) return;

  if (conversation.isDemo || isDemoId(conversation.conversationId)) {
    sendDemoMessage(conversation, sender, text);
    return;
  }

  const msgRef = doc(collection(db, 'conversations', conversation.conversationId, 'messages'));
  const convRef = doc(db, 'conversations', conversation.conversationId);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      messageId: msgRef.id,
      conversationId: conversation.conversationId,
      senderId: sender.uid,
      senderName: sender.fullName.slice(0, 100),
      senderAvatar: (sender.photoURL || '').slice(0, 1000),
      text,
      readBy: [sender.uid],
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      lastMessage: `${sender.fullName.split(' ')[0]}: ${text}`.slice(0, 500),
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    // Notify other participants (bounded to max 5 to stay quota-friendly)
    const recipients = conversation.participantIds.filter((id) => id !== sender.uid).slice(0, 5);
    await Promise.all(
      recipients.map((uid) =>
        createNotification({
          userId: uid,
          actorId: sender.uid,
          title: `New message from ${sender.fullName}`,
          message: text.slice(0, 120),
          type: 'message',
          relatedId: conversation.conversationId,
        }).catch(() => undefined)
      )
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${conversation.conversationId}/messages/${msgRef.id}`
    );
  }
}
