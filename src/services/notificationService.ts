import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import {
  getDemoNotifications,
  isDemoId,
  markAllDemoNotificationsRead,
  markDemoNotificationRead,
  subscribeDemoStore,
} from './demoDataStore';
import type { AppNotification, NotificationType } from '../types';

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

export async function createNotification(params: {
  userId: string;
  actorId: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedId: string;
}): Promise<void> {
  if (isDemoId(params.userId)) return;
  const notifRef = doc(collection(db, 'notifications'));
  try {
    await setDoc(notifRef, {
      notificationId: notifRef.id,
      userId: params.userId,
      actorId: params.actorId,
      title: params.title.trim().slice(0, 140),
      message: params.message.trim().slice(0, 500),
      type: params.type,
      relatedId: params.relatedId.slice(0, 128),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifRef.id}`);
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  let realItems: AppNotification[] = [];

  const emitMerged = () => {
    const demoItems = getDemoNotifications(uid);
    const seen = new Set(realItems.map((n) => n.notificationId));
    const merged = [...realItems, ...demoItems.filter((d) => !seen.has(d.notificationId))].sort(
      (a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt)
    );
    onData(merged);
  };

  emitMerged();
  const unsubDemo = subscribeDemoStore(emitMerged);

  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', uid),
    limit(40)
  );
  const unsubFirestore = onSnapshot(
    q,
    (snap) => {
      realItems = snap.docs.map((d) => d.data() as AppNotification);
      emitMerged();
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  );

  return () => {
    unsubDemo();
    unsubFirestore();
  };
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  if (isDemoId(notificationId)) {
    markDemoNotificationRead(notificationId);
    return;
  }
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  markAllDemoNotificationsRead(uid);
  try {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      where('isRead', '==', false),
      limit(50)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.update(d.ref, { isRead: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}
