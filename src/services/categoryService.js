import {
  collection,
  onSnapshot,
  deleteDoc,
  doc,
  setDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';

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
  await setDoc(doc(db, 'categories', trimmed), { name: trimmed });
}

/**
 * Atomically renames a category and cascades the category change across all
 * matching products using `writeBatch`.
 */
export async function renameCategory(oldName, newName) {
  const trimmed = String(newName || '').trim();
  if (!trimmed || oldName === trimmed) return;

  const productsSnap = await getDocs(
    query(collection(db, 'products'), where('category', '==', oldName))
  );

  const ops = [
    { type: 'set', ref: doc(db, 'categories', trimmed), data: { name: trimmed } },
    { type: 'delete', ref: doc(db, 'categories', oldName) },
    ...productsSnap.docs.map((productDoc) => ({
      type: 'update',
      ref: doc(db, 'products', productDoc.id),
      data: { category: trimmed, updatedAt: new Date().toISOString() },
    })),
  ];

  // Commit in chunks of 450 (Firestore limit is 500 writes per batch)
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 450)) {
      if (op.type === 'set') batch.set(op.ref, op.data);
      else if (op.type === 'delete') batch.delete(op.ref);
      else if (op.type === 'update') batch.update(op.ref, op.data);
    }
    await batch.commit();
  }
}

export async function removeCategory(name) {
  await deleteDoc(doc(db, 'categories', name));
}
