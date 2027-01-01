export interface CompressedPhotoResult {
  dataUrl: string;
  byteLength: number;
}

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw upload cap
const TARGET_MAX_WIDTH = 1100;
const TARGET_MAX_HEIGHT = 700;
const JPEG_QUALITY = 0.72;
const MAX_STORED_DATA_URL_LENGTH = 380_000; // ~380 KB max per leaf photo for fast upload and storage

const ALLOWED_IMAGE_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export async function compressChequePhoto(file: File): Promise<CompressedPhotoResult> {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please choose a valid photo (JPG, PNG, WebP, or HEIC).');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image is larger than 15 MB. Choose a smaller photo.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, TARGET_MAX_WIDTH / img.naturalWidth, TARGET_MAX_HEIGHT / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to process photo in this browser.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = JPEG_QUALITY;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > MAX_STORED_DATA_URL_LENGTH && quality > 0.42) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > MAX_STORED_DATA_URL_LENGTH) {
      throw new Error('Compressed cheque image still exceeds the 380 KB upload limit.');
    }

    return {
      dataUrl,
      byteLength: dataUrl.length,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}
