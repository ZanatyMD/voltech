import { auth } from '../firebase';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

/**
 * Performs a JSON request against the backend API, automatically attaching
 * the signed-in user's Firebase ID Token when available.
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, requireAuthToken = false } = options;

  const finalHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };

  const currentUser = auth.currentUser;
  if (currentUser) {
    const idToken = await currentUser.getIdToken();
    finalHeaders.Authorization = `Bearer ${idToken}`;
  } else if (requireAuthToken) {
    throw new Error('Authentication required');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: finalHeaders,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const message = payload?.error || `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }

  return payload;
}
