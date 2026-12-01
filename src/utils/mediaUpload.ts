/**
 * Client-side image compression and resilient server file upload utilities.
 * Supports fast binary uploads (/api/upload) with automatic chunked JSON upload
 * (/api/upload/chunk) fallback and retries so uploads never fail behind proxies.
 */

export interface UploadResult {
  url: string;
  uploadedToServer: boolean;
}

const CHUNK_SIZE = 512 * 1024; // 512 KB raw (~683 KB base64 JSON, safe under all proxy limits)

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx !== -1 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(blob);
  });

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Error al leer imagen procesada.'));
    reader.readAsDataURL(blob);
  });

const loadImageFromFile = (file: File): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
};

/**
 * Uploads any Blob or File in 512KB JSON chunks with per-chunk retries.
 */
export const uploadViaChunks = async (
  blob: Blob,
  fileName: string,
  mimeType: string,
  onProgress?: (percent: number) => void
): Promise<string> => {
  const totalChunks = Math.max(1, Math.ceil(blob.size / CHUNK_SIZE));
  const uploadId = `up_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  let lastUrl = '';

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * CHUNK_SIZE;
    const end = Math.min(blob.size, start + CHUNK_SIZE);
    const slice = blob.slice(start, end);
    const dataBase64 = await blobToBase64(slice);

    let chunkSuccess = false;
    let lastError = 'Error de conexión con el servidor.';

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch('/api/upload/chunk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uploadId,
            chunkIndex,
            totalChunks,
            dataBase64,
            fileName,
            mimeType,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          if (data.url) lastUrl = data.url;
          chunkSuccess = true;
          break;
        }
        lastError = data?.error || `Error HTTP ${res.status}`;
        if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
          break;
        }
      } catch (err: any) {
        lastError = err?.message || 'Sin respuesta del servidor.';
      }
      await sleep(350 * (attempt + 1));
    }

    if (!chunkSuccess) {
      throw new Error(lastError);
    }

    if (onProgress) {
      onProgress(Math.round(((chunkIndex + 1) / totalChunks) * 100));
    }
  }

  if (!lastUrl) {
    throw new Error('El servidor no devolvió la URL del archivo.');
  }

  return lastUrl;
};

/**
 * Uploads a Blob/File using fast binary POST /api/upload for small files,
 * falling back seamlessly to chunked JSON upload if needed.
 */
const uploadBlobResilient = async (
  blob: Blob,
  fileName: string,
  mimeType: string,
  onProgress?: (percent: number) => void
): Promise<string> => {
  const safeName = encodeURIComponent(fileName);

  // For files <= 1 MB try single-request raw binary upload first
  if (blob.size <= 1024 * 1024) {
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': mimeType || 'application/octet-stream',
          'X-File-Name': safeName,
        },
        body: blob,
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.url) {
          onProgress?.(100);
          return data.url;
        }
      }
    } catch {
      // Fall back to chunked upload below
    }
  }

  // Fallback or > 1MB: chunked JSON upload with retries
  return await uploadViaChunks(blob, fileName, mimeType, onProgress);
};

/**
 * Compresses and resizes an image file on an offscreen canvas.
 * Keeps output small (typically 30KB - 220KB) so UI never freezes.
 */
export const compressImageToBlob = async (
  file: File,
  maxDimension: number = 1280,
  squareCrop: boolean = false,
  quality: number = 0.84
): Promise<{ blob: Blob; mimeType: string; dataUrl: string }> => {
  const img = await loadImageFromFile(file);

  const srcWidth = img.naturalWidth || img.width || maxDimension;
  const srcHeight = img.naturalHeight || img.height || maxDimension;

  let targetWidth = srcWidth;
  let targetHeight = srcHeight;
  let sx = 0;
  let sy = 0;
  let sWidth = srcWidth;
  let sHeight = srcHeight;

  if (squareCrop) {
    const minSide = Math.min(srcWidth, srcHeight);
    sx = Math.floor((srcWidth - minSide) / 2);
    sy = Math.floor((srcHeight - minSide) / 2);
    sWidth = minSide;
    sHeight = minSide;
    const finalSize = Math.min(maxDimension, minSide);
    targetWidth = finalSize;
    targetHeight = finalSize;
  } else if (srcWidth > maxDimension || srcHeight > maxDimension) {
    if (srcWidth >= srcHeight) {
      targetWidth = maxDimension;
      targetHeight = Math.max(1, Math.round((srcHeight * maxDimension) / srcWidth));
    } else {
      targetHeight = maxDimension;
      targetWidth = Math.max(1, Math.round((srcWidth * maxDimension) / srcHeight));
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, targetWidth);
  canvas.height = Math.max(1, targetHeight);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el procesador de imágenes.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);

  // Keep PNG for square logos/icons so transparency stays intact; use JPEG for large banners
  const preferPng = file.type === 'image/png' && maxDimension <= 640;
  let outputMime = preferPng ? 'image/png' : 'image/jpeg';

  let blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Error al comprimir la imagen.'));
      },
      outputMime,
      outputMime === 'image/png' ? undefined : quality
    );
  });

  // If PNG is still large (> 400KB), re-encode as JPEG to keep uploads instant
  if (outputMime === 'image/png' && blob.size > 400 * 1024) {
    outputMime = 'image/jpeg';
    blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Error al optimizar imagen.'))),
        'image/jpeg',
        quality
      );
    });
  }

  const dataUrl = await blobToDataUrl(blob);
  return { blob, mimeType: outputMime, dataUrl };
};

/**
 * Compresses an image and uploads it to the server (/api/upload or /api/upload/chunk).
 * Falls back to the compressed data URL only if the server is completely unreachable.
 */
export const processAndUploadImage = async (
  file: File,
  options: { maxDimension?: number; squareCrop?: boolean } = {}
): Promise<UploadResult> => {
  const { maxDimension = 1280, squareCrop = false } = options;

  // Preserve animated GIFs and vector SVGs directly without flattening on canvas
  const isPreservedFormat =
    (file.type === 'image/gif' || file.type === 'image/svg+xml') && file.size <= 5 * 1024 * 1024;
  if (isPreservedFormat) {
    const cleanFileName = (file.name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_');
    try {
      const url = await uploadBlobResilient(file, cleanFileName, file.type);
      return { url, uploadedToServer: true };
    } catch {
      if (file.size <= 1.5 * 1024 * 1024) {
        const dataUrl = await blobToDataUrl(file);
        return { url: dataUrl, uploadedToServer: false };
      }
    }
  }

  try {
    const { blob, mimeType, dataUrl } = await compressImageToBlob(
      file,
      maxDimension,
      squareCrop
    );

    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const cleanFileName =
      (file.name.replace(/\.[^/.]+$/, '') || 'image').replace(/[^a-zA-Z0-9_-]/g, '_') + `.${ext}`;

    try {
      const url = await uploadBlobResilient(blob, cleanFileName, mimeType);
      return { url, uploadedToServer: true };
    } catch {
      return { url: dataUrl, uploadedToServer: false };
    }
  } catch {
    // If canvas compression fails (e.g. SVG / special codec), upload raw file directly
    const cleanFileName = (file.name || 'image.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
    try {
      const url = await uploadBlobResilient(file, cleanFileName, file.type || 'image/jpeg');
      return { url, uploadedToServer: true };
    } catch {
      if (file.size <= 1.5 * 1024 * 1024) {
        const dataUrl = await blobToDataUrl(file);
        return { url: dataUrl, uploadedToServer: false };
      }
      throw new Error('No se pudo procesar ni subir la imagen al servidor.');
    }
  }
};

/**
 * Uploads an audio file reliably via /api/upload or chunked /api/upload/chunk.
 * Never fails due to proxy body size limits.
 */
export const uploadAudioFile = async (
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> => {
  const mimeType = file.type || 'audio/mpeg';
  const cleanName = (file.name || 'audio.mp3').replace(/[^a-zA-Z0-9._-]/g, '_');

  try {
    const url = await uploadBlobResilient(file, cleanName, mimeType, onProgress);
    return { url, uploadedToServer: true };
  } catch (err: any) {
    // Only fall back to data URL if file is small (<= 2MB) and server is offline
    if (file.size <= 2 * 1024 * 1024) {
      try {
        const dataUrl = await blobToDataUrl(file);
        return { url: dataUrl, uploadedToServer: false };
      } catch {
        // fall through
      }
    }
    throw new Error(err?.message || 'No se pudo subir el archivo de audio al servidor.');
  }
};
