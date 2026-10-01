import { describe, expect, it } from "vitest";
import { dhashFromGray, FingerprintIndex, hamming } from "@/server/domain/media/fingerprint";
import { isSystemFile, sniffFormat } from "@/server/domain/media/formats";
import { exifDateToIsoLocal } from "@/server/media/analyze";

describe("dHash fingerprint", () => {
  it("produces 16 hex chars and distance 0 for identical input", () => {
    const px = Uint8Array.from({ length: 72 }, (_, i) => (i * 37) % 256);
    const h = dhashFromGray(px);
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(hamming(h, h)).toBe(0);
  });
  it("computes Hamming distance", () => {
    expect(hamming("0000000000000000", "ffffffffffffffff")).toBe(64);
    expect(hamming("0000000000000000", "0000000000000003")).toBe(2);
    expect(hamming("8000000000000000", "0000000000000000")).toBe(1);
  });
});

describe("FingerprintIndex (pigeonhole search)", () => {
  it("finds exactly the hashes within the distance, like a brute-force scan", () => {
    let s = 42;
    const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const hex = () =>
      Array.from({ length: 16 }, () => Math.floor(rnd() * 16).toString(16)).join("");
    const flip = (h: string, bits: number) => {
      let v = BigInt(`0x${h}`);
      for (let i = 0; i < bits; i++) v ^= 1n << BigInt(Math.floor(rnd() * 64));
      return v.toString(16).padStart(16, "0");
    };
    const idx = new FingerprintIndex(8);
    const all: [number, string][] = [];
    for (let i = 1; i <= 400; i++) {
      const h = i % 4 === 0 ? flip(all[i - 2]![1], Math.floor(rnd() * 12)) : hex();
      all.push([i, h]);
      idx.add(i, h);
    }
    for (const [id, h] of all.slice(0, 60)) {
      const expected = all
        .filter(([o, oh]) => o !== id && hamming(h, oh) <= 8)
        .map(([o]) => o)
        .sort((a, b) => a - b);
      expect(
        idx
          .query(h, id)
          .map((m) => m.id)
          .sort((a, b) => a - b),
      ).toEqual(expected);
    }
  });
});

describe("format detection and helpers", () => {
  it("detects JPEG/PNG by magic bytes, not extension", () => {
    expect(sniffFormat(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniffFormat(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "png",
    );
    expect(sniffFormat(Buffer.from("<svg xmlns"))).toBeNull();
    expect(sniffFormat(Buffer.from("RIFF....WEBP"))).toBe("webp");
    expect(sniffFormat(Buffer.from("RIFF....WAVE"))).toBeNull();
  });
  it("skips OS system files", () => {
    expect(isSystemFile("Thumbs.db")).toBe(true);
    expect(isSystemFile("desktop.ini")).toBe(true);
    expect(isSystemFile("IMG_6061.JPG")).toBe(false);
  });
  it("converts EXIF dates without inventing a timezone", () => {
    expect(exifDateToIsoLocal("2024:05:06 07:08:09")).toBe("2024-05-06T07:08:09");
    expect(exifDateToIsoLocal("garbage")).toBeNull();
  });
});
