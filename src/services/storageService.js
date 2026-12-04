// Safe ceiling below Firestore's hard 1,048,576-byte (1 MB) document limit
// to leave room for field names and Firestore metadata overhead.
export const FIRESTORE_SAFE_DOC_LIMIT_BYTES = 950 * 1024;
const SINGLE_IMAGE_TARGET_CHARS = 220 * 1024;

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image source'));
    img.src = src;
  });
}

function renderCompressedDataUrl(img, maxDimension, quality) {
  const canvas = document.createElement('canvas');
  let { width, height } = img;

  if (width > height && width > maxDimension) {
    height = Math.round((height * maxDimension) / width);
    width = maxDimension;
  } else if (height > maxDimension) {
    width = Math.round((width * maxDimension) / height);
    height = maxDimension;
  }

  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses an image File/Blob or existing Data URL into a lightweight
 * WebP (or JPEG fallback) Data URL suitable for storing in Firestore.
 * Automatically steps down dimensions/quality if the image is still large.
 */
export async function compressImageToDataUrl(
  fileOrDataUrl,
  maxDimension = 720,
  quality = 0.68
) {
  let src;
  if (typeof fileOrDataUrl === 'string') {
    if (!fileOrDataUrl.startsWith('data:image')) {
      return fileOrDataUrl;
    }
    src = fileOrDataUrl;
  } else {
    src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(fileOrDataUrl);
    });
  }

  const img = await loadImageElement(src);
  let dataUrl = renderCompressedDataUrl(img, maxDimension, quality);

  // Adaptive fallback pass if a single image is still bulky
  if (dataUrl.length > SINGLE_IMAGE_TARGET_CHARS) {
    const smallerUrl = renderCompressedDataUrl(
      img,
      Math.min(maxDimension, 560),
      Math.min(quality, 0.52)
    );
    if (smallerUrl.length < dataUrl.length) {
      dataUrl = smallerUrl;
    }
  }

  return dataUrl;
}

/**
 * Estimates serialized UTF-8 byte size of a Firestore document payload.
 */
export function estimateFirestoreDocBytes(data) {
  try {
    const json = JSON.stringify(data);
    return new TextEncoder().encode(json).length;
  } catch {
    return 0;
  }
}

/**
 * Validates that a product document stays safely under Firestore's 1 MB limit.
 */
export function assertFirestoreDocumentSize(data) {
  const bytes = estimateFirestoreDocBytes(data);
  if (bytes > FIRESTORE_SAFE_DOC_LIMIT_BYTES) {
    const mb = (bytes / (1024 * 1024)).toFixed(2);
    const err = new Error(
      `Product data and images (${mb} MB) exceed Firestore's 1 MB document limit. Please remove or use fewer gallery images.`
    );
    err.code = 'FIRESTORE_DOC_TOO_LARGE';
    err.bytes = bytes;
    throw err;
  }
  return bytes;
}

/**
 * Safe no-op image deletion helper when running on Firebase Spark without Storage.
 * Safely ignores Data URLs, external URLs, empty paths, and legacy Storage paths.
 */
export async function deleteStorageFile(pathOrUrl) {
  if (!pathOrUrl || typeof pathOrUrl !== 'string') return;
  if (pathOrUrl.startsWith('data:') || pathOrUrl.startsWith('http')) return;
  // Firebase Storage is disabled on Spark plan; ignore legacy storage paths cleanly.
}
