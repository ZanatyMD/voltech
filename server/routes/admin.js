import { Router } from 'express';
import { adminDb } from '../config/firebaseAdmin.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import demoProducts from '../../src/data/demoProducts.js';

const router = Router();

router.use(requireAuth, requireAdmin);

/**
 * Explicit manual action to seed demo products (never triggered automatically).
 */
router.post('/products/seed-demo', async (_req, res) => {
  try {
    const existingSnap = await adminDb.collection('products').limit(1).get();
    if (!existingSnap.empty) {
      return res.status(409).json({
        error: 'Products collection is not empty. Clear existing products before seeding demo catalog.',
      });
    }

    const batch = adminDb.batch();
    const now = new Date().toISOString();

    for (const product of demoProducts) {
      const ref = adminDb.collection('products').doc(String(product.id));
      batch.set(ref, {
        ...product,
        sku: product.sku || Math.floor(10000000 + Math.random() * 90000000).toString(),
        createdAt: now,
      });
    }

    await batch.commit();
    return res.status(201).json({ success: true, seededCount: demoProducts.length });
  } catch (error) {
    console.error('Seed demo products error:', error);
    return res.status(500).json({ error: 'Failed to seed demo products' });
  }
});

/**
 * Atomically updates shipping rate settings.
 */
router.put('/settings/rates', async (req, res) => {
  try {
    const fee = Number.parseFloat(req.body?.damiettaShippingFee);
    if (Number.isNaN(fee) || fee < 0) {
      return res.status(400).json({ error: 'Valid non-negative shipping fee is required' });
    }

    const ratesRef = adminDb.collection('settings').doc('rates');
    await adminDb.runTransaction(async (transaction) => {
      const snap = await transaction.get(ratesRef);
      const data = {
        ...(snap.exists ? snap.data() : {}),
        damiettaShippingFee: fee,
        updatedAt: new Date().toISOString(),
        updatedBy: req.user.uid,
      };
      transaction.set(ratesRef, data, { merge: true });
    });

    return res.json({ success: true, damiettaShippingFee: fee });
  } catch (error) {
    console.error('Update rates error:', error);
    return res.status(500).json({ error: 'Failed to update shipping rates' });
  }
});

/**
 * Atomically updates partners and expenses settings.
 */
router.put('/settings/partners', async (req, res) => {
  try {
    const partnersList = Array.isArray(req.body?.partnersList) ? req.body.partnersList : null;
    const expensesList = Array.isArray(req.body?.expensesList) ? req.body.expensesList : null;

    if (!partnersList && !expensesList) {
      return res.status(400).json({ error: 'partnersList or expensesList is required' });
    }

    const partnersRef = adminDb.collection('settings').doc('partners');
    const updated = await adminDb.runTransaction(async (transaction) => {
      const snap = await transaction.get(partnersRef);
      const current = snap.exists ? snap.data() : {};
      const nextData = {
        partnersList: partnersList ?? (current.partnersList || []),
        expensesList: expensesList ?? (current.expensesList || []),
        updatedAt: new Date().toISOString(),
        updatedBy: req.user.uid,
      };
      transaction.set(partnersRef, nextData, { merge: true });
      return nextData;
    });

    return res.json({ success: true, settings: updated });
  } catch (error) {
    console.error('Update partners settings error:', error);
    return res.status(500).json({ error: 'Failed to update partners settings' });
  }
});

export default router;
