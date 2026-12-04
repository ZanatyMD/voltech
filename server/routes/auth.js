import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { adminAuth, adminDb, FieldValue } from '../config/firebaseAdmin.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

async function ensureAuthUserWithClaims(uid, claims) {
  try {
    await adminAuth.getUser(uid);
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      await adminAuth.createUser({
        uid,
        displayName: claims.username,
      });
    } else {
      throw err;
    }
  }
  await adminAuth.setCustomUserClaims(uid, claims);
  return adminAuth.createCustomToken(uid, claims);
}

async function verifyAdminCredentials(username, password) {
  const configuredUser = process.env.ADMIN_USERNAME;
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;
  const configuredPass = process.env.ADMIN_PASSWORD;

  if (!configuredUser || (!configuredHash && !configuredPass)) {
    return { configured: false, matched: false };
  }

  if (username !== configuredUser) {
    return { configured: true, matched: false };
  }

  if (configuredHash) {
    const ok = await bcrypt.compare(password, configuredHash);
    return { configured: true, matched: ok };
  }

  return { configured: true, matched: password === configuredPass };
}

router.post('/login', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    // 1. Check server-configured admin credentials (never hardcoded in client)
    const adminCheck = await verifyAdminCredentials(username, password);
    if (adminCheck.matched) {
      const adminUid = `admin_${username.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      const claims = { role: 'admin', username };

      await adminDb.collection('users').doc(adminUid).set(
        {
          username,
          role: 'admin',
          name: 'Admin',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      const customToken = await ensureAuthUserWithClaims(adminUid, claims);
      return res.json({
        success: true,
        customToken,
        user: { id: adminUid, username, role: 'admin', name: 'Admin' },
      });
    }

    // 2. Check customer/staff accounts in Firestore
    const snap = await adminDb
      .collection('users')
      .where('username', '==', username)
      .limit(1)
      .get();

    if (snap.empty) {
      return res.status(401).json({ error: 'User not found' });
    }

    const userDoc = snap.docs[0];
    const userData = userDoc.data();
    const uid = userDoc.id;

    // Prefer isolated userSecrets collection; transparently migrate legacy passwordHash
    const secretRef = adminDb.collection('userSecrets').doc(uid);
    const secretSnap = await secretRef.get();
    const passwordHash = secretSnap.exists
      ? secretSnap.data().passwordHash
      : userData.passwordHash;

    if (!passwordHash) {
      return res.status(401).json({ error: 'Account credentials are invalid' });
    }

    const isPasswordValid = await bcrypt.compare(password, passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Migrate legacy passwordHash out of public users doc if still present
    if (userData.passwordHash) {
      await secretRef.set({ passwordHash, migratedAt: new Date().toISOString() }, { merge: true });
      await userDoc.ref.update({ passwordHash: FieldValue.delete() });
    }

    const role = userData.role || 'user';
    const claims = { role, username };
    const customToken = await ensureAuthUserWithClaims(uid, claims);

    return res.json({
      success: true,
      customToken,
      user: {
        id: uid,
        username,
        role,
        ...(userData.name ? { name: userData.name } : {}),
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    if (error?.code === 'auth/configuration-not-found') {
      return res.status(503).json({
        error: 'Firebase Authentication is not enabled for this project. Open Firebase Console -> Build -> Authentication -> Get started.',
      });
    }
    return res.status(500).json({ error: 'Authentication failed on server' });
  }
});

router.post('/register', async (req, res) => {
  try {
    const username = String(req.body?.username || req.body?.phone || '').trim();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    if (process.env.ADMIN_USERNAME && username === process.env.ADMIN_USERNAME) {
      return res.status(409).json({ error: 'Username already taken' });
    }

    const existing = await adminDb
      .collection('users')
      .where('username', '==', username)
      .limit(1)
      .get();

    if (!existing.empty) {
      return res.status(409).json({ error: 'Username already taken' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const userRef = adminDb.collection('users').doc();
    const uid = userRef.id;
    const now = new Date().toISOString();

    const batch = adminDb.batch();
    batch.set(userRef, {
      username,
      role: 'user',
      createdAt: now,
    });
    batch.set(adminDb.collection('userSecrets').doc(uid), {
      passwordHash,
      createdAt: now,
    });
    await batch.commit();

    const claims = { role: 'user', username };
    const customToken = await ensureAuthUserWithClaims(uid, claims);

    return res.status(201).json({
      success: true,
      customToken,
      user: { id: uid, username, role: 'user' },
    });
  } catch (error) {
    console.error('Register error:', error);
    if (error?.code === 'auth/configuration-not-found') {
      return res.status(503).json({
        error: 'Firebase Authentication is not enabled for this project. Open Firebase Console -> Build -> Authentication -> Get started.',
      });
    }
    return res.status(500).json({ error: 'Registration failed on server' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({
    user: {
      id: req.user.uid,
      username: req.user.username,
      role: req.user.role,
    },
  });
});

export default router;
