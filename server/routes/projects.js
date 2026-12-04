import { Router } from 'express';
import { adminDb } from '../config/firebaseAdmin.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { clampDiscountPercent } from '../utils/stockHelpers.js';

const router = Router();

/**
 * Authenticated user submits a new custom project order.
 * Server enforces `userId`, `status: 'Under Review'`, and `pricePending: true`.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const projectName = String(body.projectName || '').trim();
    const customerName = String(body.customerName || '').trim();
    const customerPhone = String(body.customerPhone || '').trim();
    const description = String(body.description || '').trim();

    if (!projectName || !customerName || !customerPhone || !description) {
      return res.status(400).json({ error: 'Project name, customer info, and description are required' });
    }

    const projectNumber = 'PRJ-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const now = new Date().toISOString();

    const newProject = {
      projectName,
      category: body.category || 'other',
      categoryName: body.categoryName || body.category || 'Other',
      customerName,
      customerPhone,
      deadline: body.deadline || null,
      description,
      projectLinks: body.projectLinks || null,
      notes: body.notes || null,
      userId: req.user.uid,
      userPhone: req.user.username || null,
      userEmail: body.userEmail || null,
      submittedAt: body.submittedAt || now,
      projectNumber,
      status: 'Under Review',
      price: null,
      pricePending: true,
      createdAt: now,
    };

    const docRef = await adminDb.collection('projectOrders').add(newProject);
    return res.status(201).json({ projectOrder: { id: docRef.id, ...newProject } });
  } catch (error) {
    console.error('Create project order error:', error);
    return res.status(500).json({ error: 'Failed to create project order' });
  }
});

/**
 * Admin saves project pricing, discount, matched cost, store share, and partner split.
 * Sensitive financial calculations are validated & computed on the server.
 */
router.patch('/:id/pricing', requireAuth, requireAdmin, async (req, res) => {
  try {
    const projectId = req.params.id;
    const body = req.body || {};

    const rawBasePrice = Number.parseFloat(body.basePrice);
    if (Number.isNaN(rawBasePrice) || rawBasePrice <= 0) {
      return res.status(400).json({ error: 'Valid base price (> 0) is required' });
    }

    const discountPercent = clampDiscountPercent(body.discountPercent);
    const discountAmount = Math.round(rawBasePrice * (discountPercent / 100) * 100) / 100;
    const price = Math.max(0, Math.round((rawBasePrice - discountAmount) * 100) / 100);
    const projectCost = Math.max(0, Number.parseFloat(body.projectCost) || 0);
    const extraProfit = Math.max(0, price - projectCost);

    const hasExplicitShare =
      body.storeShare !== undefined &&
      body.storeShare !== null &&
      body.storeShare !== '' &&
      !Number.isNaN(Number.parseFloat(body.storeShare));

    const storeShare = hasExplicitShare
      ? Math.max(0, Math.round(Number.parseFloat(body.storeShare) * 100) / 100)
      : Math.round(extraProfit * 0.5 * 100) / 100;

    const updated = await adminDb.runTransaction(async (transaction) => {
      const projRef = adminDb.collection('projectOrders').doc(projectId);
      const projSnap = await transaction.get(projRef);

      if (!projSnap.exists) {
        const err = new Error('Project order not found');
        err.statusCode = 404;
        throw err;
      }

      const existing = projSnap.data();
      let linkedOrderId = body.linkedOrderId || null;
      let linkedOrderNumber = body.linkedOrderNumber || null;

      if (linkedOrderId) {
        const ordSnap = await transaction.get(adminDb.collection('orders').doc(String(linkedOrderId)));
        if (ordSnap.exists) {
          const ord = ordSnap.data();
          linkedOrderNumber = ord.orderNumber || ordSnap.id.slice(-6).toUpperCase();
        }
      }

      const now = new Date().toISOString();
      const patchData = {
        basePrice: rawBasePrice,
        discountPercent,
        discountAmount,
        price,
        projectCost,
        storeShare,
        linkedOrderId,
        linkedOrderNumber,
        assignedPartnerIds: Array.isArray(body.assignedPartnerIds) ? body.assignedPartnerIds : (existing.assignedPartnerIds || []),
        pricePending: false,
        pricedAt: existing.pricedAt || now,
        status: existing.status === 'Under Review' ? 'Priced' : existing.status,
        ...(existing.status === 'Completed' && !existing.completedAt ? { completedAt: now } : {}),
        updatedAt: now,
      };

      transaction.update(projRef, patchData);
      return { id: projectId, ...existing, ...patchData };
    });

    return res.json({ projectOrder: updated });
  } catch (error) {
    console.error('Price project order error:', error);
    return res.status(error.statusCode || 500).json({ error: error.message || 'Failed to save project pricing' });
  }
});

/**
 * Admin general update (status, assignedPartnerIds, etc.).
 */
router.patch('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const projectId = req.params.id;
    const updates = { ...(req.body || {}), updatedAt: new Date().toISOString() };
    const projRef = adminDb.collection('projectOrders').doc(projectId);
    const snap = await projRef.get();

    if (!snap.exists) {
      return res.status(404).json({ error: 'Project order not found' });
    }

    await projRef.update(updates);
    return res.json({ projectOrder: { id: projectId, ...snap.data(), ...updates } });
  } catch (error) {
    console.error('Update project order error:', error);
    return res.status(500).json({ error: 'Failed to update project order' });
  }
});

/**
 * Admin deletes a project order.
 */
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await adminDb.collection('projectOrders').doc(req.params.id).delete();
    return res.json({ success: true });
  } catch (error) {
    console.error('Delete project order error:', error);
    return res.status(500).json({ error: 'Failed to delete project order' });
  }
});

export default router;
