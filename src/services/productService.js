import {
  collection,
  onSnapshot,
  doc,
  runTransaction,
} from 'firebase/firestore';
import { db } from '../firebase';
import { apiRequest } from './apiClient';
import {
  assertFirestoreDocumentSize,
  compressImageToDataUrl,
  deleteStorageFile,
} from './storageService';

function extractTargetVariant(item) {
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
 * Subscribes to the Firestore `products` collection without any automatic seeding.
 * Deleted products never reappear automatically.
 */
export function subscribeToProducts(onData, onError) {
  return onSnapshot(
    collection(db, 'products'),
    (snapshot) => {
      const fetchedProducts = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));

      fetchedProducts.sort((a, b) => {
        if (!a.createdAt) return 1;
        if (!b.createdAt) return -1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

      onData(fetchedProducts);
    },
    (error) => {
      console.error('Error fetching products:', error);
      if (onError) onError(error);
    }
  );
}

/**
 * Normalizes and compresses product images as lightweight Data URLs for Firestore
 * storage on the Firebase Spark free plan (without Firebase Storage).
 */
async function resolveProductMedia(productData, existingProduct = null) {
  let imageUrl = productData.imageUrl || '';
  if (imageUrl && imageUrl.startsWith('data:image')) {
    imageUrl = await compressImageToDataUrl(imageUrl);
  }

  const rawGallery = Array.isArray(productData.galleryImages)
    ? productData.galleryImages
    : (Array.isArray(existingProduct?.galleryImages) ? existingProduct.galleryImages : []);

  const galleryImages = [];
  for (const entry of rawGallery) {
    if (typeof entry === 'string' && entry.trim()) {
      galleryImages.push(
        entry.startsWith('data:image') ? await compressImageToDataUrl(entry) : entry
      );
    }
  }

  return {
    imageUrl,
    galleryImages,
  };
}

export async function createProduct(productData) {
  const {
    pendingMainImageBlob: _ignoredBlob,
    galleryItems: _ignoredItems,
    imagePath: _ignoredPath,
    galleryImagePaths: _ignoredPaths,
    ...cleanFields
  } = productData;

  const media = await resolveProductMedia(cleanFields, null);
  const newProductData = {
    ...cleanFields,
    ...media,
    sku: cleanFields.sku || Math.floor(10000000 + Math.random() * 90000000).toString(),
  };

  assertFirestoreDocumentSize(newProductData);
  const res = await apiRequest('/admin/products', {
    method: 'POST',
    body: newProductData,
    requireAuthToken: true,
  });
  return res.product;
}

export async function updateProductById(id, updates, existingProduct = null) {
  const {
    pendingMainImageBlob: _ignoredBlob,
    galleryItems: _ignoredItems,
    imagePath: _ignoredPath,
    galleryImagePaths: _ignoredPaths,
    ...cleanUpdates
  } = updates;

  const hasMediaUpdates =
    typeof updates.imageUrl === 'string' || Array.isArray(updates.galleryImages);

  const mediaPatch = hasMediaUpdates
    ? await resolveProductMedia(cleanUpdates, existingProduct)
    : {};

  const finalUpdates = {
    ...cleanUpdates,
    ...mediaPatch,
  };

  assertFirestoreDocumentSize({ ...(existingProduct || {}), ...finalUpdates });
  const res = await apiRequest(`/admin/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: finalUpdates,
    requireAuthToken: true,
  });
  return res.product;
}

export async function deleteProductById(id, existingProduct = null) {
  await apiRequest(`/admin/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuthToken: true,
  });

  // Safely ignore non-Storage images (Data URLs / external URLs / empty paths)
  if (existingProduct?.imagePath || existingProduct?.imageUrl) {
    await deleteStorageFile(existingProduct.imagePath || existingProduct.imageUrl);
  }
  if (Array.isArray(existingProduct?.galleryImagePaths)) {
    await Promise.all(
      existingProduct.galleryImagePaths.filter(Boolean).map((p) => deleteStorageFile(p))
    );
  }
}

/**
 * Atomically adjusts stock (deduct when direction = -1, restore when direction = 1)
 * using Firestore `runTransaction`. All reads occur before writes.
 */
async function adjustStockTransactionally(items, direction) {
  if (!Array.isArray(items) || items.length === 0) return;

  const grouped = new Map();
  for (const item of items) {
    if (!item?.id) continue;
    const pid = String(item.id);
    const qty = Number.parseInt(item.quantity, 10) || 1;
    if (!grouped.has(pid)) grouped.set(pid, []);
    grouped.get(pid).push({
      delta: direction * qty,
      targetVariant: extractTargetVariant(item),
      itemName: item.name || '',
    });
  }

  if (grouped.size === 0) return;

  await runTransaction(db, async (transaction) => {
    const snapshots = [];
    for (const pid of grouped.keys()) {
      const ref = doc(db, 'products', pid);
      const snap = await transaction.get(ref);
      snapshots.push({ pid, ref, snap });
    }

    for (const { pid, ref, snap } of snapshots) {
      if (!snap.exists()) continue;
      const prod = snap.data();

      let totalStock = Number.parseInt(prod.stock, 10) || 0;
      let updatedVariants = Array.isArray(prod.variants)
        ? prod.variants.map((v) => ({ ...v }))
        : null;

      for (const change of grouped.get(pid)) {
        totalStock = Math.max(0, totalStock + change.delta);

        if (updatedVariants && updatedVariants.length > 0 && change.targetVariant) {
          const targetClean = change.targetVariant.toLowerCase();
          updatedVariants = updatedVariants.map((v) => {
            const vName = (v.name || '').trim().toLowerCase();
            if (
              vName === targetClean ||
              (change.itemName && change.itemName.toLowerCase().includes(`(${vName})`))
            ) {
              const currentVarStock =
                Number.parseInt(v.stock !== undefined ? v.stock : prod.stock, 10) || 0;
              return {
                ...v,
                stock: Math.max(0, currentVarStock + change.delta),
              };
            }
            return v;
          });
        }
      }

      transaction.update(ref, {
        stock: totalStock,
        ...(updatedVariants ? { variants: updatedVariants } : {}),
        updatedAt: new Date().toISOString(),
      });
    }
  });
}

export function deductStockInTransaction(items) {
  return adjustStockTransactionally(items, -1);
}

export function restoreStockInTransaction(items) {
  return adjustStockTransactionally(items, 1);
}

/**
 * Explicit manual admin action to seed sample demo products via the backend.
 */
export function seedDemoProductsManually() {
  return apiRequest('/admin/products/seed-demo', {
    method: 'POST',
    requireAuthToken: true,
  });
}
