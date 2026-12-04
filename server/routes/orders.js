import { Router } from 'express';
import { adminDb } from '../config/firebaseAdmin.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  applyStockDeltasInTransaction,
  computeItemEditDeltas,
  computeOrderTotals,
  extractTargetVariant,
} from '../utils/stockHelpers.js';

const router = Router();

function generateOrderNumber() {
  return 'VT-' + Math.random().toString(36).substring(2, 8).toUpperCase();
}

/**
 * Create a new order atomically:
 * - Validates and deducts stock inside a Firestore transaction
 * - Looks up authoritative product prices & shipping fees for customer checkouts
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const body = req.body || {};
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item' });
    }

    const customerName = String(body.customerName || '').trim();
    const customerPhone = String(body.customerPhone || '').trim();
    if (!customerName || !customerPhone) {
      return res.status(400).json({ error: 'Customer name and phone are required' });
    }

    const isDelivery = Boolean(body.isDelivery);
    const deliveryType = body.deliveryType || (body.deliveryZone === 'Outside New Damietta' ? 'outside' : 'damietta');
    const isOutside = isDelivery && deliveryType === 'outside';
    const paymentMethod = body.paymentMethod || 'cash';
    const requestedStatus = isAdmin && body.status ? String(body.status) : 'Pending';
    const shouldDeductStock = requestedStatus !== 'Cancelled';

    const createdOrder = await adminDb.runTransaction(async (transaction) => {
      // Read shipping rates
      const ratesSnap = await transaction.get(adminDb.collection('settings').doc('rates'));
      const damiettaRate = ratesSnap.exists && ratesSnap.data().damiettaShippingFee !== undefined
        ? Number(ratesSnap.data().damiettaShippingFee)
        : 40;

      // Read products & deduct stock if active order
      const deltas = shouldDeductStock
        ? rawItems.map((it) => ({
            id: it.id,
            name: it.name,
            selectedVariant: it.selectedVariant || null,
            delta: -(Number.parseInt(it.quantity, 10) || 1),
          }))
        : [];

      let productMap = new Map();
      if (deltas.length > 0) {
        productMap = await applyStockDeltasInTransaction(transaction, adminDb, deltas, {
          enforceAvailability: !isAdmin,
        });
      } else {
        // Still read products to resolve authoritative prices
        const uniqueIds = [...new Set(rawItems.map((i) => String(i.id)).filter(Boolean))];
        for (const pid of uniqueIds) {
          const snap = await transaction.get(adminDb.collection('products').doc(pid));
          if (snap.exists) productMap.set(pid, snap.data());
        }
      }

      // Normalize items with authoritative pricing (admins may supply custom item prices)
      const normalizedItems = rawItems.map((item) => {
        const prod = productMap.get(String(item.id));
        let unitPrice = Number.parseFloat(item.price) || 0;

        if (!isAdmin && prod) {
          const targetVar = extractTargetVariant(item);
          if (targetVar && Array.isArray(prod.variants)) {
            const matchedVar = prod.variants.find(
              (v) => (v.name || '').trim().toLowerCase() === targetVar.toLowerCase()
            );
            unitPrice = matchedVar
              ? Number(matchedVar.currentPrice ?? prod.currentPrice ?? 0)
              : Number(prod.currentPrice ?? 0);
          } else {
            unitPrice = Number(prod.currentPrice ?? 0);
          }
        }

        const qty = Math.max(1, Number.parseInt(item.quantity, 10) || 1);
        return {
          id: String(item.id),
          sku: item.sku || prod?.sku || 'N/A',
          name: item.name || (item.selectedVariant ? `${prod?.name || ''} (${item.selectedVariant})` : prod?.name || ''),
          productName: item.productName || prod?.name || item.name || '',
          selectedVariant: item.selectedVariant || null,
          customSpecification: item.customSpecification ? String(item.customSpecification).trim() : null,
          price: unitPrice,
          quantity: qty,
          ...(item.imageUrl || prod?.imageUrl ? { imageUrl: item.imageUrl || prod?.imageUrl } : {}),
        };
      });

      const resolvedDeliveryFee = isAdmin && body.deliveryFee !== undefined
        ? Number.parseFloat(body.deliveryFee) || 0
        : (isDelivery ? (isOutside ? 0 : damiettaRate) : 0);

      const discountPercent = isAdmin ? (body.discountPercent || 0) : 0;

      const totals = computeOrderTotals({
        items: normalizedItems,
        discountPercent,
        isDelivery,
        deliveryFee: resolvedDeliveryFee,
        paymentMethod,
      });

      const orderRef = adminDb.collection('orders').doc();
      const newOrder = {
        userId: isAdmin && body.userId ? body.userId : req.user.uid,
        customerName,
        customerPhone,
        isDelivery,
        deliveryZone: isDelivery
          ? (body.deliveryZone || (isOutside ? 'Outside New Damietta' : 'New Damietta'))
          : 'Store Pickup',
        deliveryLocation: isDelivery ? String(body.deliveryLocation || '').trim() : 'Store Pickup',
        deliveryFee: totals.deliveryFee,
        paymentFee: isAdmin && body.paymentFee !== undefined ? Number(body.paymentFee) : totals.paymentFee,
        shippingPending: isAdmin && body.shippingPending !== undefined ? Boolean(body.shippingPending) : isOutside,
        paymentMethod,
        items: normalizedItems,
        itemsSubtotal: totals.itemsSubtotal,
        discountPercent: totals.discountPercent,
        discountAmount: totals.discountAmount,
        total: isAdmin && body.paymentFee !== undefined
          ? Math.round((totals.itemsSubtotal - totals.discountAmount + totals.deliveryFee + Number(body.paymentFee)) * 100) / 100
          : totals.total,
        orderNumber: generateOrderNumber(),
        orderDate: new Date().toISOString(),
        status: requestedStatus,
        stockDeducted: shouldDeductStock,
        stockRestored: !shouldDeductStock,
      };

      transaction.set(orderRef, newOrder);
      return { id: orderRef.id, ...newOrder };
    });

    return res.status(201).json({ order: createdOrder });
  } catch (error) {
    console.error('Create order error:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to create order' });
  }
});

/**
 * Customer (or Admin) cancels an order atomically, restoring stock.
 */
router.post('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const orderId = req.params.id;
    const cancelReason = String(req.body?.cancelReason || '').trim() || 'No reason provided';
    const isAdmin = req.user.role === 'admin';

    const updatedOrder = await adminDb.runTransaction(async (transaction) => {
      const orderRef = adminDb.collection('orders').doc(orderId);
      const orderSnap = await transaction.get(orderRef);

      if (!orderSnap.exists) {
        const err = new Error('Order not found');
        err.statusCode = 404;
        throw err;
      }

      const order = orderSnap.data();
      if (!isAdmin && order.userId !== req.user.uid) {
        const err = new Error('Not authorized to cancel this order');
        err.statusCode = 403;
        throw err;
      }

      if (!isAdmin && !['Pending', 'Delayed', 'Processing'].includes(order.status)) {
        const err = new Error('Order can no longer be cancelled');
        err.statusCode = 400;
        throw err;
      }

      if (!order.stockRestored && Array.isArray(order.items) && order.items.length > 0) {
        const deltas = order.items.map((it) => ({
          id: it.id,
          name: it.name,
          selectedVariant: it.selectedVariant || null,
          delta: Number.parseInt(it.quantity, 10) || 1,
        }));
        await applyStockDeltasInTransaction(transaction, adminDb, deltas);
      }

      const updates = {
        status: 'Cancelled',
        cancelReason,
        stockRestored: true,
        stockDeducted: false,
        updatedAt: new Date().toISOString(),
      };

      transaction.update(orderRef, updates);
      return { id: orderId, ...order, ...updates };
    });

    return res.json({ order: updatedOrder });
  } catch (error) {
    console.error('Cancel order error:', error);
    return res.status(error.statusCode || 500).json({ error: error.message || 'Failed to cancel order' });
  }
});

/**
 * Admin updates an order (status change, item edits, shipping fee, discount) atomically.
 */
router.patch('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const orderId = req.params.id;
    const updates = req.body || {};

    const result = await adminDb.runTransaction(async (transaction) => {
      const orderRef = adminDb.collection('orders').doc(orderId);
      const orderSnap = await transaction.get(orderRef);

      if (!orderSnap.exists) {
        const err = new Error('Order not found');
        err.statusCode = 404;
        throw err;
      }

      const existing = orderSnap.data();
      const nextStatus = updates.status !== undefined ? updates.status : existing.status;
      const nextItems = Array.isArray(updates.items) ? updates.items : existing.items || [];

      const wasInactive = existing.status === 'Cancelled' || existing.status === 'Returned';
      const isNowInactive = nextStatus === 'Cancelled' || nextStatus === 'Returned';

      let deltas = [];
      let stockDeducted = existing.stockDeducted !== false;
      let stockRestored = Boolean(existing.stockRestored);

      if (!wasInactive && isNowInactive) {
        if (!existing.stockRestored) {
          deltas = (existing.items || []).map((it) => ({
            id: it.id,
            name: it.name,
            selectedVariant: it.selectedVariant || null,
            delta: Number.parseInt(it.quantity, 10) || 1,
          }));
        }
        stockDeducted = false;
        stockRestored = true;
      } else if (wasInactive && !isNowInactive) {
        if (existing.stockRestored || !existing.stockDeducted) {
          deltas = nextItems.map((it) => ({
            id: it.id,
            name: it.name,
            selectedVariant: it.selectedVariant || null,
            delta: -(Number.parseInt(it.quantity, 10) || 1),
          }));
        }
        stockDeducted = true;
        stockRestored = false;
      } else if (!isNowInactive) {
        if (Array.isArray(updates.items)) {
          deltas = computeItemEditDeltas(existing.items || [], nextItems);
        } else if (nextStatus === 'Delivered' && !existing.stockDeducted) {
          deltas = nextItems.map((it) => ({
            id: it.id,
            name: it.name,
            selectedVariant: it.selectedVariant || null,
            delta: -(Number.parseInt(it.quantity, 10) || 1),
          }));
        }
        stockDeducted = true;
        stockRestored = false;
      }

      if (deltas.length > 0) {
        await applyStockDeltasInTransaction(transaction, adminDb, deltas);
      }

      const isDelivery = updates.isDelivery !== undefined ? Boolean(updates.isDelivery) : Boolean(existing.isDelivery);
      const deliveryFee = updates.deliveryFee !== undefined ? Number(updates.deliveryFee) : Number(existing.deliveryFee || 0);
      const discountPercent = updates.discountPercent !== undefined ? updates.discountPercent : (existing.discountPercent || 0);
      const paymentMethod = updates.paymentMethod || existing.paymentMethod || 'cash';

      const totals = computeOrderTotals({
        items: nextItems,
        discountPercent,
        isDelivery,
        deliveryFee,
        paymentMethod,
      });

      const explicitPaymentFee = updates.paymentFee !== undefined
        ? Number(updates.paymentFee)
        : (updates.paymentMethod !== undefined ? totals.paymentFee : Number(existing.paymentFee ?? totals.paymentFee));

      const finalTotal = Math.round(
        (totals.itemsSubtotal - totals.discountAmount + totals.deliveryFee + explicitPaymentFee) * 100
      ) / 100;

      const useCustomTotal = Boolean(updates.useCustomTotal) && updates.total !== undefined;
      const resolvedTotal = useCustomTotal
        ? Number(updates.total)
        : (updates.total !== undefined &&
          updates.items === undefined &&
          updates.discountPercent === undefined &&
          updates.deliveryFee === undefined
            ? Number(updates.total)
            : finalTotal);

      const { useCustomTotal: _ignoredFlag, ...cleanUpdates } = updates;

      const patchData = {
        ...cleanUpdates,
        status: nextStatus,
        items: nextItems,
        isDelivery,
        deliveryFee: totals.deliveryFee,
        discountPercent: totals.discountPercent,
        discountAmount: totals.discountAmount,
        itemsSubtotal: totals.itemsSubtotal,
        paymentFee: explicitPaymentFee,
        total: resolvedTotal,
        stockDeducted,
        stockRestored,
        updatedAt: new Date().toISOString(),
      };

      transaction.update(orderRef, patchData);
      return { id: orderId, ...existing, ...patchData };
    });

    return res.json({ order: result });
  } catch (error) {
    console.error('Update order error:', error);
    return res.status(error.statusCode || 500).json({ error: error.message || 'Failed to update order' });
  }
});

/**
 * Admin deletes a single order (restoring un-restored stock atomically).
 */
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const orderId = req.params.id;
    await adminDb.runTransaction(async (transaction) => {
      const orderRef = adminDb.collection('orders').doc(orderId);
      const orderSnap = await transaction.get(orderRef);

      if (!orderSnap.exists) {
        const err = new Error('Order not found');
        err.statusCode = 404;
        throw err;
      }

      const order = orderSnap.data();
      if (!order.stockRestored && order.status !== 'Cancelled' && order.status !== 'Returned') {
        const deltas = (order.items || []).map((it) => ({
          id: it.id,
          name: it.name,
          selectedVariant: it.selectedVariant || null,
          delta: Number.parseInt(it.quantity, 10) || 1,
        }));
        await applyStockDeltasInTransaction(transaction, adminDb, deltas);
      }

      transaction.delete(orderRef);
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Delete order error:', error);
    return res.status(error.statusCode || 500).json({ error: error.message || 'Failed to delete order' });
  }
});

/**
 * Admin deletes all orders in batches after restoring un-restored stock.
 */
router.delete('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const confirm = req.body?.confirm || req.headers['x-confirm-delete'];
    if (confirm !== 'DELETE') {
      return res.status(400).json({ error: 'Confirmation token "DELETE" is required' });
    }

    const snap = await adminDb.collection('orders').get();
    if (snap.empty) {
      return res.json({ success: true, deletedCount: 0 });
    }

    // Restore stock in chunks via transaction if needed
    const restoreDeltas = [];
    for (const d of snap.docs) {
      const ord = d.data();
      if (!ord.stockRestored && ord.status !== 'Cancelled' && ord.status !== 'Returned') {
        for (const it of ord.items || []) {
          restoreDeltas.push({
            id: it.id,
            name: it.name,
            selectedVariant: it.selectedVariant || null,
            delta: Number.parseInt(it.quantity, 10) || 1,
          });
        }
      }
    }

    if (restoreDeltas.length > 0) {
      await adminDb.runTransaction(async (transaction) => {
        await applyStockDeltasInTransaction(transaction, adminDb, restoreDeltas);
      });
    }

    // Batch delete (max 450 per Firestore batch)
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 450) {
      const batch = adminDb.batch();
      docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    return res.json({ success: true, deletedCount: docs.length });
  } catch (error) {
    console.error('Delete all orders error:', error);
    return res.status(500).json({ error: 'Failed to delete all orders' });
  }
});

export default router;
