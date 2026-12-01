/**
 * Shared cost, discount, and profit calculation helpers for orders, products, and projects.
 */

function parseNumeric(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = parseFloat(val);
  return Number.isNaN(num) ? null : num;
}

export function clampDiscountPercent(val) {
  const num = parseFloat(val);
  if (Number.isNaN(num) || num <= 0) return 0;
  return Math.min(100, num);
}

/**
 * Computes the total real cost for a single order line item (unit cost * quantity).
 */
export function getItemRealCost(item, products = []) {
  if (!item) return 0;
  const qty = parseInt(item.quantity, 10) || 1;

  // 1. Explicit object variant with realPrice
  if (item.selectedVariant && typeof item.selectedVariant === 'object') {
    const varCost = parseNumeric(
      item.selectedVariant.realPrice ??
      item.selectedVariant.costPrice ??
      item.selectedVariant.buyPrice ??
      item.selectedVariant.realCost
    );
    if (varCost !== null) {
      return varCost * qty;
    }
  }

  const variantName =
    typeof item.selectedVariant === 'string'
      ? item.selectedVariant
      : item.selectedVariant?.name || null;

  // 2. Lookup matched product in catalogue
  const matchedProd = products.find(
    (p) =>
      p.id === item.id ||
      (item.productName && p.name === item.productName) ||
      p.name === item.name
  );

  if (matchedProd) {
    if (variantName && Array.isArray(matchedProd.variants)) {
      const targetVar = variantName.trim().toLowerCase();
      const mv = matchedProd.variants.find(
        (v) => (v.name || '').trim().toLowerCase() === targetVar
      );
      if (mv) {
        const mvCost = parseNumeric(mv.realPrice ?? mv.costPrice ?? mv.buyPrice ?? mv.realCost);
        if (mvCost !== null) {
          return mvCost * qty;
        }
      }
    }

    // Use cost batches weighted average if available and non-empty
    if (Array.isArray(matchedProd.costBatches) && matchedProd.costBatches.length > 0) {
      const totalBatchQty = matchedProd.costBatches.reduce(
        (s, b) => s + (parseFloat(b.qty) || 0),
        0
      );
      const totalBatchCost = matchedProd.costBatches.reduce(
        (s, b) => s + (parseFloat(b.qty) || 0) * (parseFloat(b.cost) || 0),
        0
      );
      if (totalBatchQty > 0) {
        return (totalBatchCost / totalBatchQty) * qty;
      }
    }

    const prodCost = parseNumeric(
      matchedProd.realPrice ?? matchedProd.costPrice ?? matchedProd.buyPrice ?? matchedProd.realCost
    );
    if (prodCost !== null) {
      return prodCost * qty;
    }
  }

  // 3. Fallback to realPrice/cost saved directly on the order item
  const itemDirectCost = parseNumeric(
    item.realPrice ?? item.costPrice ?? item.buyPrice ?? item.realCost
  );
  if (itemDirectCost !== null) {
    return itemDirectCost * qty;
  }

  return 0;
}

/**
 * Computes items subtotal, discount, discounted items revenue, real component cost, and real profit for an order.
 */
export function getOrderFinancials(order, products = []) {
  let itemsSubtotal = 0;
  let realCost = 0;

  (order?.items || []).forEach((it) => {
    const price = parseFloat(it.price) || 0;
    const qty = parseInt(it.quantity, 10) || 1;
    itemsSubtotal += price * qty;
    realCost += getItemRealCost(it, products);
  });

  const discountPercent = clampDiscountPercent(order?.discountPercent);
  const discountAmount =
    discountPercent > 0
      ? Math.round(itemsSubtotal * (discountPercent / 100) * 100) / 100
      : (parseFloat(order?.discountAmount) || 0);
  const itemsRevenue = Math.max(0, itemsSubtotal - discountAmount);

  return {
    itemsSubtotal,
    discountPercent,
    discountAmount,
    itemsRevenue,
    realCost,
    realProfit: itemsRevenue - realCost,
  };
}

/**
 * Determines which date a project belongs to for monthly accounting.
 * Prefers completion/pricing date over initial submission date so projects
 * submitted in a prior month count in the month they are completed/priced.
 */
export function getProjectAccountingDate(proj) {
  if (!proj) return null;
  return (
    proj.completedAt ||
    proj.pricedAt ||
    proj.orderDate ||
    (proj.status && proj.status !== 'Under Review' ? proj.updatedAt : null) ||
    proj.createdAt ||
    proj.submittedAt ||
    null
  );
}

/**
 * Returns the project's matched order cost (total order cost when linked to a store order,
 * or the manually entered projectCost). Used to compute Extra Profit = Project Price - Total Order Cost.
 */
export function getProjectMatchedCost(proj, orders = []) {
  const rawSavedCost = parseNumeric(proj?.projectCost ?? proj?.cost);
  if (rawSavedCost !== null) {
    return rawSavedCost;
  }
  if (proj?.linkedOrderId) {
    const linkedOrd = orders.find((o) => o.id === proj.linkedOrderId);
    if (linkedOrd) {
      return parseFloat(linkedOrd.total) || 0;
    }
  }
  return parseNumeric(proj?.realCost) ?? 0;
}

/**
 * Returns the real component cost of a project for the Income menu's Cost of Goods (Real Price).
 * When linked to a store order, uses that order's real component cost instead of the whole order total.
 */
export function getProjectRealGoodsCost(proj, orders = [], products = []) {
  if (proj?.linkedOrderId) {
    const linkedOrd = orders.find((o) => o.id === proj.linkedOrderId);
    if (linkedOrd) {
      return getOrderFinancials(linkedOrd, products).realCost;
    }
  }
  return parseNumeric(proj?.realCost ?? proj?.projectCost ?? proj?.cost) ?? 0;
}

/**
 * Computes full financial breakdown for a custom project order.
 */
export function getProjectFinancials(proj, orders = [], products = [], partners = []) {
  const rev = parseFloat(proj?.price) || 0;
  const discountPercent = clampDiscountPercent(proj?.discountPercent);
  const basePrice =
    parseNumeric(proj?.basePrice) ??
    (discountPercent > 0 && discountPercent < 100
      ? Math.round((rev / (1 - discountPercent / 100)) * 100) / 100
      : rev);
  const discountAmount =
    parseNumeric(proj?.discountAmount) ??
    Math.max(0, Math.round((basePrice - rev) * 100) / 100);

  const cost = getProjectMatchedCost(proj, orders);
  const realGoodsCost = getProjectRealGoodsCost(proj, orders, products);
  const extraProfit = Math.max(0, rev - cost);

  let storeShare = 0;
  if (proj?.storeShare !== undefined && proj?.storeShare !== null && proj?.storeShare !== '') {
    storeShare = parseFloat(proj.storeShare) || 0;
  } else if (
    proj?.storeSharePercent !== undefined &&
    proj?.storeSharePercent !== null &&
    proj?.storeSharePercent !== ''
  ) {
    storeShare = extraProfit * ((parseFloat(proj.storeSharePercent) || 0) / 100);
  } else {
    storeShare = extraProfit > 0 ? extraProfit * 0.5 : 0;
  }

  const partnerShareTotal = Math.max(0, extraProfit - storeShare);
  const assignedIds = Array.isArray(proj?.assignedPartnerIds) ? proj.assignedPartnerIds : [];
  const assignedPartners = partners.filter((p) => assignedIds.includes(p.id));
  const splitCount = assignedPartners.length;
  const perPartnerShare = splitCount > 0 ? partnerShareTotal / splitCount : partnerShareTotal;

  return {
    rev,
    basePrice,
    discountPercent,
    discountAmount,
    cost,
    realGoodsCost,
    extraProfit,
    storeShare,
    partnerShareTotal,
    assignedPartners,
    splitCount,
    perPartnerShare,
  };
}
