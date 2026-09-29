// Accepted formats V1 (media-library.md § Ingestion): JPEG and PNG, identified by magic bytes —
// never by file extension. Other formats (WebP/TIFF/HEIC/RAW/PSD) are pending decision M3 and are
// reported as rejections, not converted.

export type ImageFormat = "jpeg" | "png";

export const MIME: Record<ImageFormat, string> = { jpeg: "image/jpeg", png: "image/png" };
export const EXTENSION: Record<ImageFormat, string> = { jpeg: "jpg", png: "png" };

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function sniffFormat(head: Uint8Array): ImageFormat | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  if (head.length >= 8 && PNG_MAGIC.every((b, i) => head[i] === b)) return "png";
  return null;
}

/** OS/tool files that are never images and should not create rejection noise. */
const SYSTEM_FILES = new Set(["thumbs.db", "desktop.ini", ".ds_store", "icon\r"]);

export function isSystemFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return SYSTEM_FILES.has(lower) || lower.startsWith("._") || lower.startsWith(".");
}

export type RejectionReason =
  "unsupported_format" | "too_large" | "too_many_pixels" | "decode_failed" | "read_failed";
