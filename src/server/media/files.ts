import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// File access for the image library. Originals are ONLY ever opened read-only here; the only
// write paths are the managed store (write-once, new files) and renditions (BertoOS-owned).

export type MediaDirs = { originals: string; renditions: string };

export function mediaDirs(dataDir: string): MediaDirs {
  return {
    originals: path.join(/*turbopackIgnore: true*/ dataDir, "media", "originals"),
    renditions: path.join(/*turbopackIgnore: true*/ dataDir, "media", "renditions"),
  };
}

/** Read an original without any possibility of modifying it (flag "r", no handles kept). */
export async function readOriginal(file: string): Promise<Buffer> {
  return fs.promises.readFile(file, { flag: "r" });
}

export function sha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function isInside(child: string, parent: string): boolean {
  const rel = path.relative(
    /*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ parent),
    path.resolve(/*turbopackIgnore: true*/ child),
  );
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** Content-addressed relative path: aa/bb/<sha256>.<ext> */
export function contentPath(sha: string, ext: string): string {
  return path.join(/*turbopackIgnore: true*/ sha.slice(0, 2), sha.slice(2, 4), `${sha}.${ext}`);
}

/**
 * Managed store (ADR-025/027): write-once copy of an original. Refuses to overwrite, marks the
 * file read-only and verifies the stored bytes by hash. Returns the relative path.
 */
export async function putManagedOriginal(
  dirs: MediaDirs,
  buffer: Buffer,
  sha: string,
  ext: string,
): Promise<string> {
  const rel = contentPath(sha, ext);
  const abs = path.join(/*turbopackIgnore: true*/ dirs.originals, rel);
  await fs.promises.mkdir(path.dirname(abs), { recursive: true });
  try {
    await fs.promises.writeFile(abs, buffer, { flag: "wx" });
    await fs.promises.chmod(abs, 0o444);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  const stored = await readOriginal(abs);
  if (sha256(stored) !== sha) throw new Error(`Managed original hash mismatch for ${sha}`);
  return rel;
}

export type ScannedFile = {
  absPath: string;
  relDir: string;
  fileName: string;
  size: number;
  mtimeMs: number;
};

/**
 * Recursive, streaming directory walk. Does not follow symbolic links (no loops, no escaping the
 * root) and skips everything inside `excludeDir` (BertoOS's own data directory).
 */
export async function* walkFiles(root: string, excludeDir: string): AsyncGenerator<ScannedFile> {
  const stack = [path.resolve(/*turbopackIgnore: true*/ root)];
  while (stack.length) {
    const dir = stack.pop()!;
    if (isInside(dir, excludeDir)) continue;
    let handle: fs.Dir;
    try {
      handle = await fs.promises.opendir(dir);
    } catch {
      continue; // unreadable directory — skipped (reported by caller via counts if needed)
    }
    const subdirs: string[] = [];
    for await (const entry of handle) {
      const abs = path.join(/*turbopackIgnore: true*/ dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) subdirs.push(abs);
      else if (entry.isFile()) {
        const st = await fs.promises.stat(abs);
        yield {
          absPath: abs,
          relDir: path
            .relative(/*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ root), dir)
            .split(path.sep)
            .join("/"),
          fileName: entry.name,
          size: st.size,
          mtimeMs: Math.floor(st.mtimeMs),
        };
      }
    }
    stack.push(...subdirs.sort().reverse());
  }
}
