#!/usr/bin/env node
/**
 * Bootstrap the FIRST admin. There is deliberately no way to become admin from the app or a public endpoint.
 * After this, existing admins promote others from Admin → Users (setUserRole), which is audit-logged.
 *
 * Usage (from a trusted machine, never CI):
 *   gcloud auth application-default login
 *   node scripts/grant-admin.mjs you@example.com
 * The account must already exist, have a verified email, and enrol a second factor (Firebase MFA) before
 * admin actions will work.
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const email = process.argv[2];
if (!email) { console.error('Usage: node scripts/grant-admin.mjs <email>'); process.exit(1); }
initializeApp({ credential: applicationDefault(), projectId: process.env.GCLOUD_PROJECT ?? 'the-cookout-92ffe' });
const user = await getAuth().getUserByEmail(email);
if (!user.emailVerified) { console.error('Verify the email address first.'); process.exit(1); }
await getAuth().setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), admin: true, role: 'admin' });
await getFirestore().doc(`users/${user.uid}`).set({ role: 'admin' }, { merge: true });
await getFirestore().collection('auditLog').add({ at: new Date().toISOString(), by: 'bootstrap-script', action: 'user.role', target: user.uid, role: 'admin' });
await getAuth().revokeRefreshTokens(user.uid);
console.log(`Granted admin to ${user.uid}. They must sign in again with two-step verification.`);
