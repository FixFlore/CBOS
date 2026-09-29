import crypto from "node:crypto";
import fs from "node:fs";
import { pipeline } from "node:stream/promises";

// Encrypted backup file format (AES-256-GCM, Node crypto — no dependency):
//   8 bytes  magic "BOSBKP01"
//  12 bytes  IV
//   n bytes  ciphertext
//  16 bytes  GCM auth tag
const MAGIC = Buffer.from("BOSBKP01", "ascii");
const IV_LEN = 12;
const TAG_LEN = 16;

export async function encryptFile(src: string, dest: string, key: Buffer): Promise<void> {
  if (key.length !== 32) throw new Error("Backup key must be 32 bytes");
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const out = fs.createWriteStream(dest, { flags: "wx" }); // never overwrite an existing backup
  out.write(Buffer.concat([MAGIC, iv]));
  await pipeline(fs.createReadStream(src), cipher, out, { end: false });
  await new Promise<void>((resolve, reject) => {
    out.end(cipher.getAuthTag(), () => resolve());
    out.on("error", reject);
  });
}

export async function decryptFile(src: string, dest: string, key: Buffer): Promise<void> {
  const { size } = fs.statSync(src);
  if (size < MAGIC.length + IV_LEN + TAG_LEN) throw new Error("Not a BertoOS backup (too small)");
  const fd = fs.openSync(src, "r");
  try {
    const head = Buffer.alloc(MAGIC.length + IV_LEN);
    fs.readSync(fd, head, 0, head.length, 0);
    if (!head.subarray(0, MAGIC.length).equals(MAGIC))
      throw new Error("Not a BertoOS backup (bad header)");
    const tag = Buffer.alloc(TAG_LEN);
    fs.readSync(fd, tag, 0, TAG_LEN, size - TAG_LEN);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, head.subarray(MAGIC.length));
    decipher.setAuthTag(tag);
    await pipeline(
      fs.createReadStream(src, { start: head.length, end: size - TAG_LEN - 1 }),
      decipher,
      fs.createWriteStream(dest, { flags: "wx" }), // never overwrite
    );
  } finally {
    fs.closeSync(fd);
  }
}

export async function sha256File(file: string): Promise<string> {
  const hash = crypto.createHash("sha256");
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest("hex");
}
