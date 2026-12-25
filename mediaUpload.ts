/**
 * Compresses a user-selected image file from device camera or gallery
 * via HTML5 Canvas so it loads fast on mobile networks and stays strictly
 * under Firestore / Storage safe bounds.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 960,
  maxDataUrlBytes = 165000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  let width = Math.max(1, Math.round(bitmap.width * scale));
  let height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }

  let quality = 0.8;
  let result = '';

  for (let attempt = 0; attempt < 6; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    result = canvas.toDataURL('image/jpeg', quality);
    if (result.length <= maxDataUrlBytes) {
      return result;
    }

    quality = Math.max(0.45, quality - 0.1);
    width = Math.max(240, Math.round(width * 0.8));
    height = Math.max(240, Math.round(height * 0.8));
  }

  if (result.length > maxDataUrlBytes) {
    throw new Error('Image is still too large after compression. Please choose a smaller photo.');
  }
  return result;
}
