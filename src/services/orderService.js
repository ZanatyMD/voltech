import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { apiRequest } from './apiClient';

/**
 * Subscribes to `settings/rates` for shipping fees.
 */
export function subscribeToShippingRates(onRate, onError) {
  return onSnapshot(
    doc(db, 'settings', 'rates'),
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.damiettaShippingFee !== undefined) {
          onRate(Number(data.damiettaShippingFee));
        }
      }
    },
    (err) => {
      console.warn('Firestore settings listen warning:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Subscribes to store orders (all orders for admins, own orders for users).
 */
export function subscribeToOrders(user, onData, onError) {
  if (!user) {
    onData([]);
    return () => {};
  }

  const ordersRef = collection(db, 'orders');
  const q = user.role === 'admin' ? ordersRef : query(ordersRef, where('userId', '==', user.id));

  return onSnapshot(
    q,
    (snapshot) => {
      const fetchedOrders = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));

      fetchedOrders.sort((a, b) => {
        if (!a.orderDate) return 1;
        if (!b.orderDate) return -1;
        return new Date(b.orderDate) - new Date(a.orderDate);
      });

      onData(fetchedOrders);
    },
    (error) => {
      console.error('Error fetching orders:', error);
      if (onError) onError(error);
    }
  );
}

/**
 * Subscribes to custom project orders (all for admins, own for users).
 */
export function subscribeToProjectOrders(user, onData, onError) {
  if (!user) {
    onData([]);
    return () => {};
  }

  const projectOrdersRef = collection(db, 'projectOrders');
  const q =
    user.role === 'admin'
      ? projectOrdersRef
      : query(projectOrdersRef, where('userId', '==', user.id));

  return onSnapshot(
    q,
    (snapshot) => {
      const fetched = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));

      fetched.sort((a, b) => {
        if (!a.createdAt) return 1;
        if (!b.createdAt) return -1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

      onData(fetched);
    },
    (error) => {
      console.error('Error fetching project orders:', error);
      if (onError) onError(error);
    }
  );
}

// --- Backend-enforced Order Mutations ---

export async function createOrder(orderData) {
  const res = await apiRequest('/orders', {
    method: 'POST',
    body: orderData,
    requireAuthToken: true,
  });
  return res.order;
}

export async function cancelOrderByUser(orderId, cancelReason) {
  const res = await apiRequest(`/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    body: { cancelReason },
    requireAuthToken: true,
  });
  return res.order;
}

export async function updateOrderById(orderId, updates) {
  const res = await apiRequest(`/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    body: updates,
    requireAuthToken: true,
  });
  return res.order;
}

export async function deleteOrderById(orderId) {
  return apiRequest(`/orders/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
    requireAuthToken: true,
  });
}

export async function deleteAllOrdersConfirmed() {
  return apiRequest('/orders', {
    method: 'DELETE',
    body: { confirm: 'DELETE' },
    requireAuthToken: true,
  });
}

// --- Backend-enforced Project Order Mutations ---

export async function createProjectOrder(projectData) {
  const res = await apiRequest('/projects', {
    method: 'POST',
    body: projectData,
    requireAuthToken: true,
  });
  return res.projectOrder;
}

export async function saveProjectPricing(projectId, pricingPayload) {
  const res = await apiRequest(`/projects/${encodeURIComponent(projectId)}/pricing`, {
    method: 'PATCH',
    body: pricingPayload,
    requireAuthToken: true,
  });
  return res.projectOrder;
}

export async function updateProjectOrderById(projectId, updates) {
  const res = await apiRequest(`/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    body: updates,
    requireAuthToken: true,
  });
  return res.projectOrder;
}

export async function deleteProjectOrderById(projectId) {
  return apiRequest(`/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
    requireAuthToken: true,
  });
}

// --- Shipping Rate Settings ---

export async function saveDamiettaShippingFee(fee) {
  return apiRequest('/admin/settings/rates', {
    method: 'PUT',
    body: { damiettaShippingFee: fee },
    requireAuthToken: true,
  });
}
