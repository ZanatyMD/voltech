import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { apiRequest } from './apiClient';

/**
 * Subscribes to the `categories` collection without auto-seeding defaults.
 */
export function subscribeToCategories(onData, onError) {
  return onSnapshot(
    collection(db, 'categories'),
    (snapshot) => {
      const fetched = snapshot.docs.map((d) => d.data().name).filter(Boolean);
      onData(fetched.sort());
    },
    (error) => {
      console.error('Error fetching categories:', error);
      if (onError) onError(error);
    }
  );
}

export async function createCategory(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return;
  await apiRequest('/admin/categories', {
    method: 'POST',
    body: { name: trimmed },
    requireAuthToken: true,
  });
}

/**
 * Atomically renames a category and cascades the category change across all
 * matching products on the server using `writeBatch`.
 */
export async function renameCategory(oldName, newName) {
  const trimmed = String(newName || '').trim();
  if (!trimmed || oldName === trimmed) return;
  await apiRequest(`/admin/categories/${encodeURIComponent(oldName)}`, {
    method: 'PATCH',
    body: { newName: trimmed },
    requireAuthToken: true,
  });
}

export async function removeCategory(name) {
  await apiRequest(`/admin/categories/${encodeURIComponent(name)}`, {
    method: 'DELETE',
    requireAuthToken: true,
  });
}
