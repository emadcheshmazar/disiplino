/** Mirrors the server rule in `backend/app/modules/media/images.py`. */
const ALLOWED_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * A camera file is far bigger than what is uploaded, because only the square
 * crop is sent. This ceiling just keeps an unreasonable file out of memory.
 */
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

/** A picked file the server would reject, so the user is told before the upload. */
export class UnsupportedImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedImageError";
  }
}

/** A picked file, decoded and ready to be cropped. */
export interface CropSource {
  image: HTMLImageElement;
  release: () => void;
}

export async function loadImageForCrop(file: File): Promise<CropSource> {
  if (!ALLOWED_CONTENT_TYPES.has(file.type)) {
    throw new UnsupportedImageError(`${file.type || "unknown"} is not a supported image type.`);
  }
  if (!file.size || file.size > MAX_SOURCE_BYTES) {
    throw new UnsupportedImageError(`${file.size} bytes is outside the allowed image size.`);
  }
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.src = objectUrl;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw new UnsupportedImageError(error instanceof Error ? error.message : "Unreadable image.");
  }
  return { image, release: () => URL.revokeObjectURL(objectUrl) };
}
