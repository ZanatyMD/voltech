import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  sendEmailVerification,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { apiRequest } from './apiClient';

let pendingVerificationUser = null;
let pendingGoogleUser = null;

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
      return 'This sign-in provider is not enabled in Firebase Authentication yet.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'permission-denied':
      return 'Missing or insufficient permissions while accessing your profile.';
    default:
      return error?.message || 'Authentication failed.';
  }
}

function buildCustomerObject(fbUser, profile = {}) {
  return {
    id: fbUser.uid,
    uid: fbUser.uid,
    name: profile.name || fbUser.displayName || '',
    email: profile.email || fbUser.email || '',
    phone: profile.phone || '',
    username: profile.name || profile.email || fbUser.email || fbUser.uid,
    emailVerified: Boolean(fbUser.emailVerified || profile.emailVerified),
    provider: profile.provider || 'password',
    role: profile.role || 'user',
  };
}

/**
 * Admin / staff login via backend API (custom token with admin claims).
 * Kept completely separate from customer authentication.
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
  pendingGoogleUser = null;
  await signInWithCustomToken(auth, data.customToken);
  return data.user;
}

/**
 * Registers a new customer using Firebase Auth (Email/Password), sets displayName,
 * stores full customer profile in `users/{uid}`, sends verification email,
 * and signs out until email is verified.
 */
export async function registerCustomer({ name, email, password, phone }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();

  try {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const fbUser = credential.user;

    await updateProfile(fbUser, { displayName: cleanName });
    // Ensure Firestore SDK receives the fresh authenticated ID token
    await fbUser.getIdToken(true);

    await setDoc(
      doc(db, 'users', fbUser.uid),
      {
        uid: fbUser.uid,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        emailVerified: false,
        provider: 'password',
        role: 'user',
        createdAt: new Date().toISOString(),
      },
      { merge: true }
    );

    await sendEmailVerification(fbUser);
    await signOut(auth);
    pendingVerificationUser = null;
    pendingGoogleUser = null;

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
    pendingGoogleUser = null;
    await fbUser.getIdToken(true);

    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);

    let profileData = snap.exists() ? snap.data() : {};
    const mergedProfile = {
      uid: fbUser.uid,
      name: profileData.name || fbUser.displayName || cleanEmail.split('@')[0],
      email: profileData.email || fbUser.email || cleanEmail,
      phone: profileData.phone || '',
      emailVerified: true,
      provider: profileData.provider || 'password',
      role: profileData.role || 'user',
      createdAt: profileData.createdAt || new Date().toISOString(),
    };

    if (!snap.exists() || !profileData.emailVerified || !profileData.uid) {
      await setDoc(userRef, mergedProfile, { merge: true });
    }

    return buildCustomerObject(fbUser, mergedProfile);
  } catch (error) {
    if (error?.code === 'EMAIL_NOT_VERIFIED') {
      throw error;
    }
    throw new Error(mapFirebaseAuthError(error));
  }
}

/**
 * Signs in a customer using GoogleAuthProvider + signInWithPopup.
 * Automatically treats email as verified (`emailVerified: true`).
 * If `users/{uid}` does not exist or lacks `phone`, holds the flow and requests phone input.
 */
export async function loginWithGoogle() {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const credential = await signInWithPopup(auth, provider);
    const fbUser = credential.user;
    await fbUser.getIdToken(true);

    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);
    const existing = snap.exists() ? snap.data() : {};
    const savedPhone = String(existing.phone || '').trim();

    if (!snap.exists() || !savedPhone) {
      pendingGoogleUser = fbUser;
      return {
        success: true,
        needsPhone: true,
        profilePreview: {
          uid: fbUser.uid,
          name: existing.name || fbUser.displayName || '',
          email: existing.email || fbUser.email || '',
        },
      };
    }

    pendingGoogleUser = null;
    const syncedProfile = {
      uid: fbUser.uid,
      name: existing.name || fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Customer'),
      email: existing.email || fbUser.email || '',
      phone: savedPhone,
      emailVerified: true,
      provider: existing.provider || 'google',
      role: existing.role || 'user',
      createdAt: existing.createdAt || new Date().toISOString(),
    };

    if (!existing.emailVerified || !existing.uid || !existing.provider) {
      await setDoc(userRef, syncedProfile, { merge: true });
    }

    return {
      success: true,
      needsPhone: false,
      user: buildCustomerObject(fbUser, syncedProfile),
    };
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

/**
 * Completes Google sign-in by saving the mandatory contact phone number in `users/{uid}`.
 */
export async function completeGoogleRegistration({ phone }) {
  const fbUser = pendingGoogleUser || auth.currentUser;
  if (!fbUser) {
    throw new Error('Google sign-in session expired. Please sign in again.');
  }

  const cleanPhone = String(phone || '').trim();
  if (!cleanPhone) {
    throw new Error('Phone number is required.');
  }

  try {
    await fbUser.getIdToken(true);
    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);
    const existing = snap.exists() ? snap.data() : {};

    const profileData = {
      uid: fbUser.uid,
      name: existing.name || fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Customer'),
      email: existing.email || fbUser.email || '',
      phone: cleanPhone,
      emailVerified: true,
      provider: 'google',
      role: existing.role || 'user',
      createdAt: existing.createdAt || new Date().toISOString(),
    };

    await setDoc(userRef, profileData, { merge: true });
    pendingGoogleUser = null;

    return buildCustomerObject(fbUser, profileData);
  } catch (error) {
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
 * Clears any unverified or incomplete Google-phone temporary session when modal closes/cancels.
 */
export async function clearPendingVerification() {
  pendingVerificationUser = null;
  pendingGoogleUser = null;
  if (auth.currentUser) {
    const providerIds = (auth.currentUser.providerData || []).map((p) => p.providerId);
    if (providerIds.includes('password') && !auth.currentUser.emailVerified) {
      await signOut(auth);
    }
  }
}

/**
 * Signs out an incomplete Google sign-in if the user cancels adding a phone number.
 */
export async function cancelIncompleteGoogleSignIn() {
  pendingGoogleUser = null;
  await signOut(auth);
}

/**
 * Signs out the active Firebase Auth user.
 */
export async function logoutUser() {
  pendingVerificationUser = null;
  pendingGoogleUser = null;
  await signOut(auth);
}

/**
 * Subscribes to Firebase Auth state/token changes:
 * - Blocks unverified Email/Password accounts.
 * - Blocks Google accounts that haven't saved their mandatory phone number yet.
 * - Loads full customer profile fields from `users/{uid}`.
 */
export function subscribeToAuthState(callback) {
  return onIdTokenChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) {
      callback(null);
      return;
    }

    try {
      const providerIds = (firebaseUser.providerData || []).map((p) => p.providerId);
      if (providerIds.includes('password') && !firebaseUser.emailVerified) {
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

      // If Google user still has no saved phone in Firestore, keep them out of logged-in state
      // until they complete the mandatory phone step.
      if (providerIds.includes('google.com') && !String(profile.phone || '').trim()) {
        pendingGoogleUser = firebaseUser;
        callback(null);
        return;
      }

      callback(buildCustomerObject(firebaseUser, profile));
    } catch (err) {
      console.error('Failed to read auth state:', err);
      callback(null);
    }
  });
}
