import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { loadLocalEnv } from './env.js';

loadLocalEnv();

function buildCredential() {
  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawServiceAccount) {
    const decoded = rawServiceAccount.trim().startsWith('{')
      ? rawServiceAccount
      : Buffer.from(rawServiceAccount, 'base64').toString('utf8');
    return cert(JSON.parse(decoded));
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY
    ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    : undefined;

  if (projectId && clientEmail && privateKey) {
    return cert({ projectId, clientEmail, privateKey });
  }

  return applicationDefault();
}

const projectId = process.env.FIREBASE_PROJECT_ID || 'voltech-e26bd';
const storageBucket = process.env.FIREBASE_STORAGE_BUCKET || undefined;

let firebaseApp;
if (getApps().length > 0) {
  firebaseApp = getApp();
} else {
  firebaseApp = initializeApp({
    credential: buildCredential(),
    projectId,
    ...(storageBucket ? { storageBucket } : {}),
  });
}

export const adminApp = firebaseApp;
export const adminAuth = getAuth(firebaseApp);
export const adminDb = getFirestore(firebaseApp);
export { FieldValue };
