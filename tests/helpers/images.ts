import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

// Synthetic test images only — tests never touch the real Ciao Berto library.

/** Deterministic "block pattern" image: an 8×6 grid of colours from a seeded PRNG. */
async function patternRaw(seed: number, width: number, height: number): Promise<Buffer> {
  let s = seed >>> 0 || 1;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const cols = 8;
  const rows = 6;
  const palette = Array.from({ length: cols * rows }, () =>
    [rnd() * 255, rnd() * 255, rnd() * 255].map(Math.round),
  );
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = palette[Math.floor((y * rows) / height) * cols + Math.floor((x * cols) / width)]!;
      raw.set(c, (y * width + x) * 3);
    }
  }
  return raw;
}

export async function makeJpeg(
  file: string,
  opts: {
    seed: number;
    width?: number;
    height?: number;
    quality?: number;
    gps?: boolean;
    exif?: boolean;
  },
): Promise<void> {
  const width = opts.width ?? 640;
  const height = opts.height ?? 480;
  let img = sharp(await patternRaw(opts.seed, width, height), {
    raw: { width, height, channels: 3 },
  }).jpeg({
    quality: opts.quality ?? 90,
  });
  if (opts.exif || opts.gps) {
    img = img.withExif({
      IFD0: { Make: "TestCam", Model: "X1", Copyright: "Test" },
      IFD2: { DateTimeOriginal: "2024:05:06 07:08:09" },
      ...(opts.gps
        ? {
            IFD3: {
              GPSLatitudeRef: "N",
              GPSLatitude: "42/1 39/1 30/1",
              GPSLongitudeRef: "E",
              GPSLongitude: "21/1 9/1 0/1",
            },
          }
        : {}),
    });
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await img.toFile(file);
}

export async function makePng(
  file: string,
  seed: number,
  width = 320,
  height = 240,
): Promise<void> {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(await patternRaw(seed, width, height), { raw: { width, height, channels: 3 } })
    .png()
    .toFile(file);
}

/** Snapshot of a directory tree: relative path → size, mtime, sha256. */
export function snapshotTree(
  root: string,
): Record<string, { size: number; mtimeMs: number; sha256: string }> {
  const out: Record<string, { size: number; mtimeMs: number; sha256: string }> = {};
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else {
        const st = fs.statSync(abs);
        out[path.relative(root, abs)] = {
          size: st.size,
          mtimeMs: st.mtimeMs,
          sha256: crypto.createHash("sha256").update(fs.readFileSync(abs)).digest("hex"),
        };
      }
    }
  };
  walk(root);
  return out;
}
