import {
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  sendEmailVerification,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { apiRequest } from './apiClient';

let pendingVerificationUser = null;

function mapFirebaseAuthError(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'This email address is already registered.';
    case 'auth/invalid-email':
      return 'Invalid email address format.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Authentication yet.';
    default:
      return error?.message || 'Authentication failed.';
  }
}

/**
 * Admin / staff login via backend API (custom token with admin claims).
 * Kept completely separate from customer Email/Password authentication.
 */
export async function loginWithCredentials(username, password) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: { username, password },
  });

  if (!data?.customToken) {
    throw new Error('Server did not return an authentication token');
  }

  pendingVerificationUser = null;
  await signInWithCustomToken(auth, data.customToken);
  return data.user;
}

/**
 * Registers a new customer using Firebase Auth (Email/Password), sets displayName,
 * sends email verification, stores full customer profile in `users/{uid}`,
 * and signs out until the email is verified.
 */
export async function registerCustomer({ name, email, password, phone }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();

  try {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const fbUser = credential.user;

    await updateProfile(fbUser, { displayName: cleanName });

    await setDoc(doc(db, 'users', fbUser.uid), {
      uid: fbUser.uid,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      emailVerified: false,
      role: 'user',
      createdAt: new Date().toISOString(),
    });

    await sendEmailVerification(fbUser);
    await signOut(auth);
    pendingVerificationUser = null;

    return {
      success: true,
      verificationSent: true,
      email: cleanEmail,
    };
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

/**
 * Signs in a customer via Firebase Auth (Email/Password).
 * Blocks unverified accounts (allowing verification email resend) and syncs
 * `emailVerified: true` to `users/{uid}` upon verified login.
 */
export async function loginCustomer({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();

  try {
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const fbUser = credential.user;
    await fbUser.reload();

    if (!fbUser.emailVerified) {
      pendingVerificationUser = fbUser;
      const err = new Error('Email address is not verified yet.');
      err.code = 'EMAIL_NOT_VERIFIED';
      err.email = fbUser.email || cleanEmail;
      throw err;
    }

    pendingVerificationUser = null;
    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);

    let profileData = {};
    if (snap.exists()) {
      profileData = snap.data();
      if (!profileData.emailVerified) {
        await updateDoc(userRef, { emailVerified: true });
        profileData.emailVerified = true;
      }
    } else {
      profileData = {
        uid: fbUser.uid,
        name: fbUser.displayName || cleanEmail.split('@')[0],
        email: fbUser.email || cleanEmail,
        phone: '',
        emailVerified: true,
        role: 'user',
        createdAt: new Date().toISOString(),
      };
      await setDoc(userRef, profileData);
    }

    return {
      id: fbUser.uid,
      uid: fbUser.uid,
      name: profileData.name || fbUser.displayName || '',
      email: profileData.email || fbUser.email || cleanEmail,
      phone: profileData.phone || '',
      username: profileData.name || profileData.email || cleanEmail,
      emailVerified: true,
      role: profileData.role || 'user',
    };
  } catch (error) {
    if (error?.code === 'EMAIL_NOT_VERIFIED') {
      throw error;
    }
    throw new Error(mapFirebaseAuthError(error));
  }
}

/**
 * Resends the Firebase email verification link for an unverified signed-in customer.
 */
export async function resendCustomerVerification() {
  const targetUser = pendingVerificationUser || auth.currentUser;
  if (!targetUser) {
    throw new Error('Please enter your email and password and try signing in first.');
  }

  try {
    await sendEmailVerification(targetUser);
    return { success: true };
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

/**
 * Clears any unverified temporary session when the auth modal closes.
 */
export async function clearPendingVerification() {
  pendingVerificationUser = null;
  if (auth.currentUser) {
    const isPasswordProvider = auth.currentUser.providerData?.some(
      (p) => p.providerId === 'password'
    );
    if (isPasswordProvider && !auth.currentUser.emailVerified) {
      await signOut(auth);
    }
  }
}

/**
 * Signs out the active Firebase Auth user.
 */
export async function logoutUser() {
  pendingVerificationUser = null;
  await signOut(auth);
}

/**
 * Subscribes to Firebase Auth state/token changes, blocks unverified Email/Password
 * accounts from entering authenticated app state, and loads customer profile fields.
 */
export function subscribeToAuthState(callback) {
  return onIdTokenChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) {
      callback(null);
      return;
    }

    try {
      const isPasswordProvider = firebaseUser.providerData?.some(
        (p) => p.providerId === 'password'
      );
      if (isPasswordProvider && !firebaseUser.emailVerified) {
        callback(null);
        return;
      }

      const tokenResult = await firebaseUser.getIdTokenResult();
      const claims = tokenResult.claims || {};

      if (claims.role === 'admin') {
        callback({
          id: firebaseUser.uid,
          uid: firebaseUser.uid,
          username: claims.username || firebaseUser.displayName || firebaseUser.uid,
          role: 'admin',
          name: 'Admin',
        });
        return;
      }

      let profile = {};
      try {
        const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (snap.exists()) {
          profile = snap.data();
        }
      } catch (profileErr) {
        console.warn('Could not fetch customer profile from Firestore:', profileErr);
      }

      callback({
        id: firebaseUser.uid,
        uid: firebaseUser.uid,
        name: profile.name || firebaseUser.displayName || '',
        email: profile.email || firebaseUser.email || '',
        phone: profile.phone || '',
        username: profile.name || profile.email || claims.username || firebaseUser.uid,
        emailVerified: Boolean(firebaseUser.emailVerified),
        role: claims.role || profile.role || 'user',
      });
    } catch (err) {
      console.error('Failed to read auth state:', err);
      callback(null);
    }
  });
}
