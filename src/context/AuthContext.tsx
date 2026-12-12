import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../config/firebase';
import {
  consumePendingRegistrationMeta,
  reloadAndRefreshAuthUser,
} from '../services/authService';
import { ensureUserDocuments, getPrivateAccount, getStudentProfile } from '../services/userService';
import { subscribeNotifications } from '../services/notificationService';
import { listReceivedInvitations } from '../services/invitationService';
import { setActiveDemoUserContext, subscribeDemoStore } from '../services/demoDataStore';
import type { AppNotification, StudentProfile, UserPrivateAccount } from '../types';

interface AuthContextValue {
  user: User | null;
  emailVerified: boolean;
  profile: StudentProfile | null;
  privateAccount: UserPrivateAccount | null;
  authReady: boolean;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  pendingInvitationsCount: number;
  refreshProfile: () => Promise<boolean>;
  refreshBadges: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [pendingInvitationsCount, setPendingInvitationsCount] = useState(0);

  const loadUserDocs = useCallback(async (firebaseUser: User, isVerified: boolean) => {
    try {
      let existing = await getStudentProfile(firebaseUser.uid).catch(() => null);
      if (!existing && isVerified) {
        const pendingMeta = consumePendingRegistrationMeta(firebaseUser.uid) || {};
        existing = await ensureUserDocuments(firebaseUser, pendingMeta);
      }
      setProfile(existing);
      const priv = await getPrivateAccount(firebaseUser.uid).catch(() => null);
      setPrivateAccount(priv);
    } catch (err) {
      console.error('Error loading user profile:', err);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    try {
      const { user: refreshed, emailVerified: isVerified } = await reloadAndRefreshAuthUser();
      setUser(refreshed);
      setEmailVerified(isVerified);
      if (refreshed) {
        await loadUserDocs(refreshed, isVerified);
      }
      return isVerified;
    } catch (err) {
      console.error('Error refreshing authentication state:', err);
      const fallbackVerified = Boolean(auth.currentUser?.emailVerified);
      setEmailVerified(fallbackVerified);
      return fallbackVerified;
    }
  }, [loadUserDocs]);

  const refreshBadges = useCallback(async () => {
    if (!auth.currentUser) {
      setPendingInvitationsCount(0);
      return;
    }
    try {
      const received = await listReceivedInvitations(auth.currentUser.uid);
      setPendingInvitationsCount(received.filter((i) => i.status === 'Pending').length);
    } catch {
      // Non-blocking badge refresh
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        let verifiedNow = Boolean(firebaseUser.emailVerified);
        // If user returns after clicking verification email link, reload + refresh token once
        if (!verifiedNow) {
          try {
            await firebaseUser.reload();
            verifiedNow = Boolean(auth.currentUser?.emailVerified);
            if (verifiedNow && auth.currentUser) {
              await auth.currentUser.getIdToken(true);
            }
          } catch {
            // Keep current status if offline
          }
        }
        const activeUser = auth.currentUser || firebaseUser;
        setUser(activeUser);
        setEmailVerified(verifiedNow);
        await loadUserDocs(activeUser, verifiedNow);
      } else {
        setUser(null);
        setEmailVerified(false);
        setProfile(null);
        setPrivateAccount(null);
        setNotifications([]);
        setPendingInvitationsCount(0);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserDocs]);

  // Automatically re-check email verification when user returns to this browser tab
  useEffect(() => {
    if (!authReady || !user || emailVerified) return;
    const handleFocus = () => {
      refreshProfile().catch(() => undefined);
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [authReady, user, emailVerified, refreshProfile]);

  // Keep demoDataStore synchronized with signed-in user context (never touches real Firestore records)
  useEffect(() => {
    if (user?.uid) {
      setActiveDemoUserContext({
        uid: user.uid,
        fullName: profile?.fullName || user.displayName || 'Student Builder',
        photoURL: profile?.photoURL || user.photoURL || '',
        skills: profile?.skills?.length ? profile.skills : ['React', 'JavaScript', 'Python'],
        preferredRole: profile?.preferredRole || 'Full-Stack Developer',
      });
    } else {
      setActiveDemoUserContext(null);
    }
  }, [user?.uid, user?.displayName, user?.photoURL, profile?.fullName, profile?.photoURL, profile?.skills, profile?.preferredRole]);

  useEffect(() => {
    if (!authReady || !user?.uid) return;
    refreshBadges();
    const unsubNotifs = subscribeNotifications(
      user.uid,
      (items) => setNotifications(items),
      () => undefined
    );
    const unsubDemo = subscribeDemoStore(() => {
      refreshBadges();
    });
    return () => {
      unsubNotifs();
      unsubDemo();
    };
  }, [authReady, user?.uid, emailVerified, refreshBadges]);

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        emailVerified,
        profile,
        privateAccount,
        authReady,
        notifications,
        unreadNotificationsCount,
        pendingInvitationsCount,
        refreshProfile,
        refreshBadges,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
