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

// --- Products CRUD (Admin SDK) ---

router.post('/products', async (req, res) => {
  try {
    const data = req.body || {};
    if (!data.name || !String(data.name).trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }

    const docRef = adminDb.collection('products').doc();
    const newProduct = {
      ...data,
      name: String(data.name).trim(),
      sku: data.sku || Math.floor(10000000 + Math.random() * 90000000).toString(),
      createdAt: new Date().toISOString(),
    };

    await docRef.set(newProduct);
    return res.status(201).json({ product: { id: docRef.id, ...newProduct } });
  } catch (error) {
    console.error('Create product error:', error);
    return res.status(500).json({ error: error.message || 'Failed to create product' });
  }
});

router.patch('/products/:id', async (req, res) => {
  try {
    const productId = String(req.params.id);
    const updates = { ...(req.body || {}), updatedAt: new Date().toISOString() };
    const ref = adminDb.collection('products').doc(productId);
    const snap = await ref.get();

    if (!snap.exists) {
      return res.status(404).json({ error: 'Product not found' });
    }

    await ref.update(updates);
    return res.json({ product: { id: productId, ...snap.data(), ...updates } });
  } catch (error) {
    console.error('Update product error:', error);
    return res.status(500).json({ error: error.message || 'Failed to update product' });
  }
});

router.delete('/products/:id', async (req, res) => {
  try {
    await adminDb.collection('products').doc(String(req.params.id)).delete();
    return res.json({ success: true });
  } catch (error) {
    console.error('Delete product error:', error);
    return res.status(500).json({ error: error.message || 'Failed to delete product' });
  }
});

// --- Categories CRUD (Admin SDK) ---

router.post('/categories', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    await adminDb.collection('categories').doc(name).set({ name });
    return res.status(201).json({ category: { name } });
  } catch (error) {
    console.error('Create category error:', error);
    return res.status(500).json({ error: 'Failed to create category' });
  }
});

router.patch('/categories/:name', async (req, res) => {
  try {
    const oldName = decodeURIComponent(req.params.name);
    const newName = String(req.body?.newName || '').trim();
    if (!newName || oldName === newName) {
      return res.status(400).json({ error: 'Valid new category name is required' });
    }

    const productsSnap = await adminDb
      .collection('products')
      .where('category', '==', oldName)
      .get();

    const ops = [
      { type: 'set', ref: adminDb.collection('categories').doc(newName), data: { name: newName } },
      { type: 'delete', ref: adminDb.collection('categories').doc(oldName) },
      ...productsSnap.docs.map((p) => ({
        type: 'update',
        ref: p.ref,
        data: { category: newName, updatedAt: new Date().toISOString() },
      })),
    ];

    for (let i = 0; i < ops.length; i += 450) {
      const batch = adminDb.batch();
      for (const op of ops.slice(i, i + 450)) {
        if (op.type === 'set') batch.set(op.ref, op.data);
        else if (op.type === 'delete') batch.delete(op.ref);
        else if (op.type === 'update') batch.update(op.ref, op.data);
      }
      await batch.commit();
    }

    return res.json({ success: true, name: newName });
  } catch (error) {
    console.error('Rename category error:', error);
    return res.status(500).json({ error: 'Failed to rename category' });
  }
});

router.delete('/categories/:name', async (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name);
    await adminDb.collection('categories').doc(name).delete();
    return res.json({ success: true });
  } catch (error) {
    console.error('Delete category error:', error);
    return res.status(500).json({ error: 'Failed to delete category' });
  }
});

export default router;
