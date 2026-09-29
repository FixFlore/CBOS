import fs from "node:fs";
import path from "node:path";
import exifr from "exifr";
import sharp from "sharp";
import { dhashFromGray } from "../domain/media/fingerprint";
import type { RenditionKind } from "../db/schema";
import { contentPath, type MediaDirs } from "./files";

// Image analysis. Works on an in-memory copy of the original's bytes — sharp and exifr never
// receive a path, so nothing here can write to an original.

sharp.cache(false);

export type Technical = {
  format: string;
  width: number;
  height: number;
  colorSpace: string | null;
  channels: number | null;
  hasAlpha: boolean;
  orientation: number | null;
};

export type Extracted = {
  technical: Technical;
  metadata: Record<string, unknown>;
  hasLocation: boolean;
  capturedAt: string | null;
};

export class PixelLimitError extends Error {}

export async function readTechnical(buffer: Buffer, maxPixels: number): Promise<Technical> {
  const m = await sharp(buffer, { limitInputPixels: maxPixels }).metadata();
  if (!m.width || !m.height || !m.format) throw new Error("no image dimensions");
  if (m.width * m.height > maxPixels)
    throw new PixelLimitError(`${m.width}x${m.height} exceeds pixel limit`);
  return {
    format: m.format,
    width: m.width,
    height: m.height,
    colorSpace: m.space ?? null,
    channels: m.channels ?? null,
    hasAlpha: !!m.hasAlpha,
    orientation: m.orientation ?? null,
  };
}

const LOCATION_KEY = /^(gps|latitude|longitude)/i;

/** JSON-safe copy of exifr output: primitives kept, binary/huge values dropped, no revived dates. */
function sanitize(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v == null) continue;
    if (typeof v === "string") {
      if (v.length <= 2000) out[k] = v;
    } else if (typeof v === "number" || typeof v === "boolean") {
      if (Number.isFinite(v as number) || typeof v === "boolean") out[k] = v;
    } else if (Array.isArray(v)) {
      if (v.length <= 32 && v.every((x) => typeof x === "number" || typeof x === "string"))
        out[k] = v;
    } else if (typeof v === "object" && !(v instanceof Uint8Array) && !ArrayBuffer.isView(v)) {
      const nested = sanitize(v as Record<string, unknown>);
      if (Object.keys(nested).length) out[k] = nested;
    }
  }
  return out;
}

/** EXIF "YYYY:MM:DD HH:MM:SS" → "YYYY-MM-DDTHH:MM:SS". No timezone is invented (EXIF has none). */
export function exifDateToIsoLocal(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(v.trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null;
}

export async function extractMetadata(buffer: Buffer, technical: Technical): Promise<Extracted> {
  let raw: Record<string, unknown> = {};
  try {
    raw =
      ((await exifr.parse(buffer, {
        tiff: true,
        exif: true,
        gps: true,
        iptc: true,
        xmp: true,
        icc: false,
        makerNote: false,
        userComment: false,
        reviveValues: false,
        mergeOutput: true,
      })) as Record<string, unknown> | undefined) ?? {};
  } catch {
    raw = {}; // images without (or with broken) metadata are still valid images
  }
  const metadata = sanitize(raw);
  const hasLocation = Object.keys(metadata).some((k) => LOCATION_KEY.test(k));
  const capturedAt = exifDateToIsoLocal(metadata.DateTimeOriginal ?? metadata.CreateDate ?? null);
  return { technical, metadata, hasLocation, capturedAt };
}

/** Remove location data from a metadata object (for non-owner views). */
export function withoutLocation(metadata: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(metadata).filter(([k]) => !LOCATION_KEY.test(k)));
}

/** dHash of the auto-oriented image (full decode — also proves the image decodes). */
export async function computeDhash(buffer: Buffer, maxPixels: number): Promise<string> {
  const { data } = await sharp(buffer, { limitInputPixels: maxPixels, failOn: "error" })
    .rotate()
    .grayscale()
    .resize(9, 8, { fit: "fill", kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return dhashFromGray(data);
}

export type RenditionFile = {
  kind: RenditionKind;
  path: string;
  width: number;
  height: number;
  byteSize: number;
  format: string;
};

const RENDITION_SPECS: { kind: RenditionKind; size: number; quality: number }[] = [
  { kind: "thumb", size: 400, quality: 78 },
  { kind: "preview", size: 1600, quality: 82 },
];

/**
 * Renditions for display (media-library.md): auto-oriented, resized WebP, metadata stripped
 * (sharp drops EXIF/GPS unless asked to keep it). Written only under the renditions directory.
 */
export async function generateRenditions(
  buffer: Buffer,
  sha: string,
  dirs: MediaDirs,
  maxPixels: number,
): Promise<RenditionFile[]> {
  const out: RenditionFile[] = [];
  for (const spec of RENDITION_SPECS) {
    const rel = contentPath(sha, `${spec.kind}.webp`);
    const abs = path.join(/*turbopackIgnore: true*/ dirs.renditions, rel);
    await fs.promises.mkdir(path.dirname(abs), { recursive: true });
    const info = await sharp(buffer, { limitInputPixels: maxPixels })
      .rotate()
      .resize(spec.size, spec.size, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: spec.quality })
      .toFile(abs);
    out.push({
      kind: spec.kind,
      path: rel,
      width: info.width,
      height: info.height,
      byteSize: info.size,
      format: "webp",
    });
  }
  return out;
}
