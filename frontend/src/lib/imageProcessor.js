/**
 * Client-side image compression & EXIF orientation fix before mobile upload.
 * - Max long edge: 2500px
 * - JPEG quality: 0.85
 */
export async function compressAndFixOrientation(
  fileOrBlob,
  { maxEdge = 2500, quality = 0.85 } = {}
) {
  let bitmap;
  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(fileOrBlob, {
        imageOrientation: 'from-image',
      });
    }
  } catch {
    bitmap = null;
  }

  let width;
  let height;
  let drawSource;
  let cleanup = () => {};

  if (bitmap) {
    width = bitmap.width;
    height = bitmap.height;
    drawSource = bitmap;
    cleanup = () => bitmap.close?.();
  } else {
    const objectUrl = URL.createObjectURL(fileOrBlob);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    width = img.naturalWidth;
    height = img.naturalHeight;
    drawSource = img;
    cleanup = () => URL.revokeObjectURL(objectUrl);
  }

  try {
    const longEdge = Math.max(width, height);
    const scale = longEdge > maxEdge ? maxEdge / longEdge : 1;
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    const compressedBlob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Image compression failed.'));
        },
        'image/jpeg',
        quality
      );
    });

    // Also create tiny data-URL thumbnail for instant IndexedDB preview display
    const thumbCanvas = document.createElement('canvas');
    const thumbScale = Math.min(1, 160 / Math.max(targetW, targetH));
    thumbCanvas.width = Math.max(1, Math.round(targetW * thumbScale));
    thumbCanvas.height = Math.max(1, Math.round(targetH * thumbScale));
    thumbCanvas.getContext('2d').drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
    const thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.65);

    return {
      blob: compressedBlob,
      thumbDataUrl,
      width: targetW,
      height: targetH,
      size: compressedBlob.size,
    };
  } finally {
    cleanup();
  }
}
