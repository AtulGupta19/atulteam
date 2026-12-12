import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  increment,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { User } from 'firebase/auth';
import { db, storage, handleFirestoreError, OperationType } from '../config/firebase';
import {
  getDemoStudentById,
  getDemoStudents,
  incrementDemoProfileView,
  isDemoId,
} from './demoDataStore';
import type { AcademicYear, StudentProfile, UserPrivateAccount } from '../types';

export async function getStudentProfile(uid: string): Promise<StudentProfile | null> {
  if (isDemoId(uid)) {
    return getDemoStudentById(uid);
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return getDemoStudentById(uid);
    return snap.data() as StudentProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function getPrivateAccount(uid: string): Promise<UserPrivateAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (!snap.exists()) return null;
    return snap.data() as UserPrivateAccount;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/account`);
  }
}

export async function ensureUserDocuments(
  user: User,
  overrides?: Partial<{ fullName: string; college: string; academicYear: AcademicYear }>,
  returnMeta?: false
): Promise<StudentProfile>;
export async function ensureUserDocuments(
  user: User,
  overrides: Partial<{ fullName: string; college: string; academicYear: AcademicYear }>,
  returnMeta: true
): Promise<{ profile: StudentProfile; isNew: boolean }>;
export async function ensureUserDocuments(
  user: User,
  overrides: Partial<{ fullName: string; college: string; academicYear: AcademicYear }> = {},
  returnMeta = false
): Promise<StudentProfile | { profile: StudentProfile; isNew: boolean }> {
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'account');

  try {
    const existing = await getDoc(userRef);
    if (existing.exists()) {
      const profile = existing.data() as StudentProfile;
      return returnMeta ? { profile, isNew: false } : profile;
    }

    const newProfile: Omit<StudentProfile, 'createdAt' | 'updatedAt'> & {
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    } = {
      uid: user.uid,
      fullName: (overrides.fullName || user.displayName || 'Student Builder').slice(0, 100),
      photoURL: (user.photoURL || '').slice(0, 1000),
      college: (overrides.college || 'University Campus').slice(0, 120),
      branch: 'Computer Science & Engineering',
      academicYear: overrides.academicYear || '3rd Year',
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const privateData = {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      emailNotifications: true,
      inviteNotifications: true,
      messageNotifications: true,
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    await setDoc(privateRef, privateData);

    const hydrated: StudentProfile = {
      ...newProfile,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return returnMeta ? { profile: hydrated, isNew: true } : hydrated;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateStudentProfile(
  uid: string,
  updates: Partial<Omit<StudentProfile, 'uid' | 'createdAt' | 'updatedAt' | 'profileViews'>>
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.fullName !== undefined) clean.fullName = updates.fullName.trim().slice(0, 100);
    if (updates.photoURL !== undefined) clean.photoURL = updates.photoURL.trim().slice(0, 1000);
    if (updates.college !== undefined) clean.college = updates.college.trim().slice(0, 120);
    if (updates.branch !== undefined) clean.branch = updates.branch.trim().slice(0, 120);
    if (updates.academicYear !== undefined) clean.academicYear = updates.academicYear;
    if (updates.location !== undefined) clean.location = updates.location.trim().slice(0, 120);
    if (updates.bio !== undefined) clean.bio = updates.bio.trim().slice(0, 600);
    if (updates.skills !== undefined) clean.skills = updates.skills.slice(0, 25);
    if (updates.interests !== undefined) clean.interests = updates.interests.slice(0, 15);
    if (updates.experienceLevel !== undefined) clean.experienceLevel = updates.experienceLevel;
    if (updates.preferredRole !== undefined) clean.preferredRole = updates.preferredRole.trim().slice(0, 80);
    if (updates.collaborationType !== undefined) clean.collaborationType = updates.collaborationType.trim().slice(0, 80);
    if (updates.availability !== undefined) clean.availability = updates.availability;
    if (updates.githubUsername !== undefined) clean.githubUsername = updates.githubUsername.trim().replace(/^@/, '').slice(0, 60);
    if (updates.linkedinUrl !== undefined) clean.linkedinUrl = updates.linkedinUrl.trim().slice(0, 300);
    if (updates.portfolioUrl !== undefined) clean.portfolioUrl = updates.portfolioUrl.trim().slice(0, 300);
    if (updates.achievements !== undefined) clean.achievements = updates.achievements.slice(0, 10);
    if (updates.onboardingCompleted !== undefined) clean.onboardingCompleted = updates.onboardingCompleted;

    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updatePrivateAccountSettings(
  uid: string,
  settings: Partial<Pick<UserPrivateAccount, 'emailNotifications' | 'inviteNotifications' | 'messageNotifications'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/account`);
  }
}

export async function uploadProfileAvatar(uid: string, file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Profile image must be under 2 MB.');
  }
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storageRef = ref(storage, `avatars/${uid}/profile.${ext}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  const downloadUrl = await getDownloadURL(storageRef);
  await updateStudentProfile(uid, { photoURL: downloadUrl });
  return downloadUrl;
}

export async function listStudents(maxResults = 60): Promise<StudentProfile[]> {
  let realStudents: StudentProfile[] = [];
  try {
    const q = query(
      collection(db, 'users'),
      where('availability', 'in', ['Available', 'In a Team', 'Busy']),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    realStudents = snap.docs.map((d) => d.data() as StudentProfile);
  } catch (error) {
    const demoFallback = getDemoStudents();
    if (demoFallback.length > 0) {
      return demoFallback.slice(0, maxResults);
    }
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  const demoStudents = getDemoStudents();
  const seen = new Set(realStudents.map((s) => s.uid));
  const merged = [...realStudents, ...demoStudents.filter((d) => !seen.has(d.uid))];
  return merged.slice(0, Math.max(maxResults, merged.length));
}

export async function incrementProfileViews(targetUid: string): Promise<void> {
  if (isDemoId(targetUid)) {
    incrementDemoProfileView(targetUid);
    return;
  }
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      profileViews: increment(1),
    });
  } catch {
    // Silent non-blocking view counter increment
  }
}
