/**
 * Reusable Idempotent Firebase Admin SDK Seed Script for TeamFinder Demo Data.
 *
 * Usage (requires GOOGLE_APPLICATION_CREDENTIALS pointing to a service account key):
 *   npx tsx scripts/seedDemoData.ts          # Seed / upsert 20 demo students, 12 demo projects & teams
 *   npx tsx scripts/seedDemoData.ts --reset  # Delete ONLY isDemo === true docs, then re-seed cleanly
 *
 * Safety guarantees:
 * - Never overwrites, modifies, or deletes real user accounts or real user projects.
 * - Uses deterministic IDs (demo_student_01..20, demo_project_01..12) so repeated runs never create duplicates.
 * - Marks every seeded document with isDemo: true.
 */

import 'dotenv/config';
import { initializeApp, getApps, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { DEMO_PROJECTS, DEMO_STUDENTS, DEMO_TEAMS } from '../src/data/demoSeedData.ts';

const projectId = process.env.FIREBASE_PROJECT_ID || 'team-finder-40b40';

if (!getApps().length) {
  initializeApp({
    credential: applicationDefault(),
    projectId,
  });
}

const db = getFirestore();

async function deleteDemoDocsInCollection(collectionName: string) {
  const snap = await db.collection(collectionName).where('isDemo', '==', true).get();
  if (snap.empty) return 0;
  const batch = db.batch();
  snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
  await batch.commit();
  return snap.size;
}

async function seedDemoData() {
  const shouldReset = process.argv.includes('--reset');

  if (shouldReset) {
    console.log('Resetting existing isDemo === true documents only (real user data untouched)...');
    const deletedUsers = await deleteDemoDocsInCollection('users');
    const deletedProjects = await deleteDemoDocsInCollection('projects');
    const deletedTeams = await deleteDemoDocsInCollection('teams');
    console.log(
      `Removed ${deletedUsers} demo users, ${deletedProjects} demo projects, ${deletedTeams} demo teams.`
    );
  }

  console.log(`Seeding ${DEMO_STUDENTS.length} demo students, ${DEMO_PROJECTS.length} demo projects, and ${DEMO_TEAMS.length} demo teams into project "${projectId}"...`);

  const batch = db.batch();

  for (const student of DEMO_STUDENTS) {
    const ref = db.collection('users').doc(student.uid);
    batch.set(
      ref,
      {
        ...student,
        isDemo: true,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  for (const project of DEMO_PROJECTS) {
    const ref = db.collection('projects').doc(project.projectId);
    batch.set(
      ref,
      {
        ...project,
        isDemo: true,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  for (const team of DEMO_TEAMS) {
    const ref = db.collection('teams').doc(team.teamId);
    batch.set(
      ref,
      {
        ...team,
        isDemo: true,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  await batch.commit();
  console.log('Demo data seed complete! Re-running is idempotent and safe.');
}

seedDemoData().catch((err) => {
  console.error('Demo seed failed (ensure GOOGLE_APPLICATION_CREDENTIALS is set):', err.message || err);
  process.exit(1);
});
