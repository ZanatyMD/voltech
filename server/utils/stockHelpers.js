/**
 * Server-side transactional stock & pricing helpers.
 * All Firestore reads happen before writes inside `runTransaction`.
 */

export function clampDiscountPercent(val) {
  const num = Number.parseFloat(val);
  if (Number.isNaN(num) || num <= 0) return 0;
  return Math.min(100, num);
}

export function extractTargetVariant(item) {
  if (!item) return null;
  if (typeof item.selectedVariant === 'string' && item.selectedVariant.trim()) {
    return item.selectedVariant.trim();
  }
  if (item.selectedVariant && typeof item.selectedVariant === 'object' && item.selectedVariant.name) {
    return String(item.selectedVariant.name).trim();
  }
  if (item.name && item.name.includes('(') && item.name.includes(')')) {
    return item.name.slice(item.name.indexOf('(') + 1, item.name.lastIndexOf(')')).trim();
  }
  return null;
}

/**
 * Applies positive (restore) or negative (deduct) stock deltas inside a Firestore transaction.
 * Groups deltas by productId so multiple variants of the same product in one order never clash.
 */
export async function applyStockDeltasInTransaction(transaction, adminDb, deltas, options = {}) {
  const { enforceAvailability = false } = options;
  if (!Array.isArray(deltas) || deltas.length === 0) return new Map();

  // Group requested deltas by productId
  const grouped = new Map();
  for (const entry of deltas) {
    if (!entry?.id) continue;
    const productId = String(entry.id);
    const delta = Number.parseInt(entry.delta, 10) || 0;
    if (delta === 0) continue;

    if (!grouped.has(productId)) {
      grouped.set(productId, []);
    }
    grouped.get(productId).push({
      delta,
      targetVariant: extractTargetVariant(entry),
      itemName: entry.name || '',
    });
  }

  if (grouped.size === 0) return new Map();

  // 1. Read all product documents first (Firestore transaction requirement)
  const productEntries = [];
  for (const productId of grouped.keys()) {
    const ref = adminDb.collection('products').doc(productId);
    const snap = await transaction.get(ref);
    productEntries.push({ productId, ref, snap });
  }

  const productDataMap = new Map();

  // 2. Compute updated stocks & apply writes
  for (const { productId, ref, snap } of productEntries) {
    if (!snap.exists) continue;
    const prod = snap.data();
    productDataMap.set(productId, prod);

    let totalStock = Number.parseInt(prod.stock, 10) || 0;
    let updatedVariants = Array.isArray(prod.variants)
      ? prod.variants.map((v) => ({ ...v }))
      : null;

    for (const change of grouped.get(productId)) {
      if (enforceAvailability && change.delta < 0 && totalStock + change.delta < 0) {
        const err = new Error(`Insufficient stock for "${prod.name || productId}"`);
        err.statusCode = 400;
        err.code = 'INSUFFICIENT_STOCK';
        throw err;
      }
      totalStock = Math.max(0, totalStock + change.delta);

      if (updatedVariants && updatedVariants.length > 0 && change.targetVariant) {
        const targetClean = change.targetVariant.toLowerCase();
        updatedVariants = updatedVariants.map((v) => {
          const vName = (v.name || '').trim().toLowerCase();
          const matchesName =
            vName === targetClean ||
            (change.itemName && change.itemName.toLowerCase().includes(`(${vName})`));

          if (!matchesName) return v;

          const currentVarStock = Number.parseInt(
            v.stock !== undefined ? v.stock : prod.stock,
            10
          ) || 0;

          if (enforceAvailability && change.delta < 0 && currentVarStock + change.delta < 0) {
            const err = new Error(
              `Insufficient stock for "${prod.name || productId} (${v.name})"`
            );
            err.statusCode = 400;
            err.code = 'INSUFFICIENT_STOCK';
            throw err;
          }

          return {
            ...v,
            stock: Math.max(0, currentVarStock + change.delta),
          };
        });
      }
    }

    transaction.update(ref, {
      stock: totalStock,
      ...(updatedVariants ? { variants: updatedVariants } : {}),
      updatedAt: new Date().toISOString(),
    });
  }

  return productDataMap;
}

/**
 * Computes stock deltas needed when an admin edits an order's items list.
 * Positive delta restores stock; negative delta deducts stock.
 */
export function computeItemEditDeltas(originalItems = [], newItems = []) {
  const keyOf = (item) => `${item.id}::${extractTargetVariant(item) || ''}`;
  const origMap = new Map();
  const newMap = new Map();

  for (const item of originalItems) {
    if (!item?.id) continue;
    const key = keyOf(item);
    const prev = origMap.get(key) || { ...item, quantity: 0 };
    origMap.set(key, { ...prev, quantity: prev.quantity + (Number.parseInt(item.quantity, 10) || 1) });
  }

  for (const item of newItems) {
    if (!item?.id) continue;
    const key = keyOf(item);
    const prev = newMap.get(key) || { ...item, quantity: 0 };
    newMap.set(key, { ...prev, quantity: prev.quantity + (Number.parseInt(item.quantity, 10) || 1) });
  }

  const deltas = [];
  const allKeys = new Set([...origMap.keys(), ...newMap.keys()]);

  for (const key of allKeys) {
    const oldItem = origMap.get(key);
    const newItem = newMap.get(key);
    const oldQty = oldItem ? oldItem.quantity : 0;
    const newQty = newItem ? newItem.quantity : 0;
    const diff = oldQty - newQty; // > 0 restores, < 0 deducts

    if (diff !== 0) {
      const refItem = newItem || oldItem;
      deltas.push({
        id: refItem.id,
        name: refItem.name,
        selectedVariant: refItem.selectedVariant || null,
        delta: diff,
      });
    }
  }

  return deltas;
}

/**
 * Authoritative server-side order total calculation.
 */
export function computeOrderTotals({
  items = [],
  discountPercent = 0,
  isDelivery = false,
  deliveryFee = 0,
  paymentMethod = 'cash',
}) {
  const itemsSubtotal = items.reduce((sum, item) => {
    const price = Number.parseFloat(item.price) || 0;
    const qty = Number.parseInt(item.quantity, 10) || 1;
    return sum + price * qty;
  }, 0);

  const clampedPct = clampDiscountPercent(discountPercent);
  const discountAmount =
    clampedPct > 0
      ? Math.round(itemsSubtotal * (clampedPct / 100) * 100) / 100
      : 0;
  const discountedItemsTotal = Math.max(0, itemsSubtotal - discountAmount);
  const effectiveDeliveryFee = isDelivery ? Math.max(0, Number.parseFloat(deliveryFee) || 0) : 0;
  const baseTotal = discountedItemsTotal + effectiveDeliveryFee;
  const paymentFee =
    paymentMethod === 'vodafone_cash'
      ? Math.round(baseTotal * 0.01 * 100) / 100
      : 0;
  const total = Math.round((baseTotal + paymentFee) * 100) / 100;

  return {
    itemsSubtotal: Math.round(itemsSubtotal * 100) / 100,
    discountPercent: clampedPct,
    discountAmount,
    deliveryFee: effectiveDeliveryFee,
    paymentFee,
    total,
  };
}
