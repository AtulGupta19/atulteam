import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  type ActionCodeSettings,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';
import { ensureUserDocuments } from './userService';
import type { AcademicYear, StudentProfile } from '../types';

const PENDING_REG_KEY_PREFIX = 'teamfinder_pending_reg_';

export interface PendingRegistrationMeta {
  fullName: string;
  college: string;
  academicYear: AcademicYear;
}

export function savePendingRegistrationMeta(uid: string, meta: PendingRegistrationMeta): void {
  try {
    sessionStorage.setItem(`${PENDING_REG_KEY_PREFIX}${uid}`, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function consumePendingRegistrationMeta(uid: string): PendingRegistrationMeta | null {
  try {
    const raw = sessionStorage.getItem(`${PENDING_REG_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    sessionStorage.removeItem(`${PENDING_REG_KEY_PREFIX}${uid}`);
    return JSON.parse(raw) as PendingRegistrationMeta;
  } catch {
    return null;
  }
}

export function getFirebaseErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

export function getFriendlyAuthError(error: unknown): string {
  const code = getFirebaseErrorCode(error);
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing. Please try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service. Check your connection.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in Firebase Console. Enable it under Authentication → Sign-in method, or use Continue with Google.';
    case 'auth/too-many-requests':
      return 'Too many verification or sign-in requests. Please wait 60 seconds and check your inbox (and spam folder) before trying again.';
    case 'auth/unauthorized-domain':
      return 'This app domain is not authorized in Firebase Console. Add the current hostname under Authentication → Settings → Authorized domains.';
    case 'auth/unauthorized-continue-uri':
    case 'auth/invalid-continue-uri':
    case 'auth/missing-continue-uri':
      return 'The verification redirect domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/user-token-expired':
      return 'Your session expired. Please sign in again.';
    case 'auth/requires-recent-login':
      return 'Please sign out and sign back in to complete this action.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

function getVerificationActionCodeSettings(): ActionCodeSettings | undefined {
  if (typeof window === 'undefined' || !window.location?.origin) return undefined;
  const origin = window.location.origin;
  if (!origin.startsWith('http://') && !origin.startsWith('https://')) return undefined;
  return {
    url: `${origin}/login?verified=1`,
    handleCodeInApp: false,
  };
}

/**
 * Sends a Firebase email verification link.
 * Uses the app's return URL when authorized, and automatically falls back to
 * Firebase's default hosted action handler if the current preview domain is not
 * yet listed in Firebase Console -> Authorized domains.
 */
export async function sendVerificationEmailSafe(user: User): Promise<void> {
  const settings = getVerificationActionCodeSettings();
  try {
    if (settings) {
      await sendEmailVerification(user, settings);
    } else {
      await sendEmailVerification(user);
    }
  } catch (error) {
    const code = getFirebaseErrorCode(error);
    if (
      settings &&
      (code === 'auth/unauthorized-continue-uri' ||
        code === 'auth/invalid-continue-uri' ||
        code === 'auth/missing-continue-uri')
    ) {
      try {
        await sendEmailVerification(user);
        return;
      } catch (fallbackError) {
        throw new Error(getFriendlyAuthError(fallbackError));
      }
    }
    throw new Error(getFriendlyAuthError(error));
  }
}

/**
 * Reloads the current Firebase user and forces an ID token refresh so that
 * Firestore Security Rules immediately receive `request.auth.token.email_verified == true`.
 */
export async function reloadAndRefreshAuthUser(): Promise<{
  user: User | null;
  emailVerified: boolean;
}> {
  const current = auth.currentUser;
  if (!current) {
    return { user: null, emailVerified: false };
  }
  await current.reload();
  const refreshed = auth.currentUser;
  if (!refreshed) {
    return { user: null, emailVerified: false };
  }
  // Force-refresh the JWT ID token so Firestore Rules see updated email_verified claim
  await refreshed.getIdToken(true);
  return {
    user: refreshed,
    emailVerified: Boolean(refreshed.emailVerified),
  };
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await cred.user.reload().catch(() => undefined);
    if (cred.user.emailVerified) {
      await cred.user.getIdToken(true).catch(() => undefined);
    }
    return auth.currentUser || cred.user;
  } catch (error) {
    throw new Error(getFriendlyAuthError(error));
  }
}

export async function registerWithEmail(params: {
  fullName: string;
  email: string;
  password: string;
  college: string;
  academicYear: AcademicYear;
}): Promise<{ user: User; profile: StudentProfile; verificationSent: boolean; verificationError?: string }> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    await updateProfile(cred.user, { displayName: params.fullName.trim() });

    savePendingRegistrationMeta(cred.user.uid, {
      fullName: params.fullName.trim(),
      college: params.college.trim(),
      academicYear: params.academicYear,
    });

    let verificationSent = false;
    let verificationError: string | undefined;
    try {
      await sendVerificationEmailSafe(cred.user);
      verificationSent = true;
    } catch (err) {
      verificationError =
        err instanceof Error ? err.message : 'Unable to send verification email right now.';
    }

    let profile: StudentProfile;
    if (cred.user.emailVerified) {
      profile = await ensureUserDocuments(cred.user, {
        fullName: params.fullName.trim(),
        college: params.college.trim(),
        academicYear: params.academicYear,
      });
    } else {
      profile = {
        uid: cred.user.uid,
        fullName: params.fullName.trim().slice(0, 100),
        photoURL: cred.user.photoURL || '',
        college: params.college.trim().slice(0, 120),
        branch: 'Computer Science & Engineering',
        academicYear: params.academicYear,
        location: '',
        bio: '',
        skills: [],
        interests: [],
        experienceLevel: 'Intermediate',
        preferredRole: 'Full-Stack Developer',
        collaborationType: 'Hackathons & Startup MVPs',
        availability: 'Available',
        githubUsername: '',
        linkedinUrl: '',
        portfolioUrl: '',
        achievements: [],
        onboardingCompleted: false,
        profileViews: 0,
      };
    }
    return { user: cred.user, profile, verificationSent, verificationError };
  } catch (error) {
    throw new Error(getFriendlyAuthError(error));
  }
}

export async function loginWithGoogle(): Promise<{ user: User; profile: StudentProfile; isNew: boolean }> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    await cred.user.getIdToken(true).catch(() => undefined);
    const { profile, isNew } = await ensureUserDocuments(cred.user, {}, true);
    return { user: cred.user, profile, isNew };
  } catch (error) {
    throw new Error(getFriendlyAuthError(error));
  }
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function requestPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw new Error(getFriendlyAuthError(error));
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('You must be signed in to verify your email.');
  }
  await current.reload().catch(() => undefined);
  if (auth.currentUser?.emailVerified) {
    await auth.currentUser.getIdToken(true).catch(() => undefined);
    return;
  }
  await sendVerificationEmailSafe(auth.currentUser || current);
}
