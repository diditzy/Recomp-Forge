export const MAX_RAW_PHOTO_BYTES = 20 * 1024 * 1024;
export const MAX_DATAURL_CHARS = 700_000;
const SOFT_TARGET_BYTES = 320 * 1024;

const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp|heic|heif)$/i;

export interface CompressedPhotoResult {
  dataUrl: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
}

export function isSafeImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_DATAURL_CHARS &&
    SAFE_IMAGE_DATA_URL_REGEX.test(value)
  );
}

function estimateBase64Bytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  if (idx < 0) return dataUrl.length;
  return Math.floor((dataUrl.length - idx - 1) * 0.75);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca gambar yang dipilih.'));
    img.src = src;
  });
}

function renderScaledJpeg(
  img: HTMLImageElement,
  maxSide: number,
  quality: number,
): CompressedPhotoResult {
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas browser tidak tersedia untuk memproses foto.');
  }
  // Isi latar gelap agar PNG transparan tidak menjadi artefak hitam pekat
  ctx.fillStyle = '#0E1319';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    dataUrl,
    mimeType: 'image/jpeg',
    width,
    height,
    sizeBytes: estimateBase64Bytes(dataUrl),
  };
}

/** Compress user-selected camera/gallery image into a compact offline-friendly JPEG data URL */
export async function compressImageFileToDataUrl(file: File): Promise<CompressedPhotoResult> {
  const mime = (file.type || '').toLowerCase();
  const isSvg = mime === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (isSvg) {
    throw new Error('Format SVG tidak didukung untuk foto bukti.');
  }

  // Pada Android WebView / content:// URI, file.type kadang kosong — fallback ke ekstensi
  const isValidType = mime
    ? mime.startsWith('image/')
    : ALLOWED_EXT_REGEX.test(file.name);
  if (!isValidType) {
    throw new Error('Pilih file gambar yang valid (JPG, PNG, atau WebP).');
  }
  if (file.size > MAX_RAW_PHOTO_BYTES) {
    throw new Error('Ukuran foto terlalu besar (maksimal 20 MB sebelum kompresi).');
  }

  // Gunakan Object URL agar tidak mengalokasikan string base64 ~27 MB di heap WebView Android
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);

    let result = renderScaledJpeg(img, 1080, 0.78);
    if (result.sizeBytes > SOFT_TARGET_BYTES || !isSafeImageDataUrl(result.dataUrl)) {
      result = renderScaledJpeg(img, 800, 0.62);
    }
    if (result.sizeBytes > SOFT_TARGET_BYTES || !isSafeImageDataUrl(result.dataUrl)) {
      result = renderScaledJpeg(img, 640, 0.55);
    }
    if (!isSafeImageDataUrl(result.dataUrl)) {
      throw new Error('Foto hasil kompresi masih melebihi batas ukuran aman.');
    }
    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
