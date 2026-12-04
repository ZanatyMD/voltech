import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { apiRequest } from './apiClient';

/**
 * Subscribes to `settings/partners` for real-time partner list updates.
 */
export function subscribeToPartnersSettings(onData, onError) {
  return onSnapshot(
    doc(db, 'settings', 'partners'),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data());
      } else {
        onData({ partnersList: [], expensesList: [] });
      }
    },
    (err) => {
      console.error('Error subscribing to partners:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Reads `settings/partners` once.
 */
export async function fetchPartnersSettings() {
  const snap = await getDoc(doc(db, 'settings', 'partners'));
  if (!snap.exists()) {
    return { partnersList: [], expensesList: [] };
  }
  return snap.data();
}

/**
 * Atomically persists partners and expenses via the admin backend endpoint.
 */
export async function savePartnersSettings(partnersList, expensesList) {
  const res = await apiRequest('/admin/settings/partners', {
    method: 'PUT',
    body: { partnersList, expensesList },
    requireAuthToken: true,
  });
  return res.settings;
}
