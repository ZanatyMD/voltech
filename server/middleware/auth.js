import { adminAuth } from '../config/firebaseAdmin.js';

/**
 * Verifies the Firebase ID Token sent via `Authorization: Bearer <token>`.
 * Attaches decoded user claims to `req.user`.
 */
export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid authorization header' });
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      return res.status(401).json({ error: 'Empty authorization token' });
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const provider = decoded.firebase?.sign_in_provider;
    if (provider === 'password' && !decoded.email_verified) {
      return res.status(403).json({ error: 'Please verify your email address before continuing' });
    }

    req.user = {
      uid: decoded.uid,
      role: decoded.role || 'user',
      username: decoded.username || decoded.email || decoded.uid,
    };
    return next();
  } catch (error) {
    console.error('Auth verification failed:', error.message);
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

/**
 * Requires an authenticated user with the `admin` custom claim.
 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin privileges required' });
  }
  return next();
}
