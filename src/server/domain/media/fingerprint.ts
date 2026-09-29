// Pure fingerprint math for near-duplicate detection (no I/O).
// dHash: 9×8 grayscale → 64 bits, each bit = "pixel brighter than its right neighbour".

export function dhashFromGray(pixels: Uint8Array | Buffer, width = 9, height = 8): string {
  if (pixels.length !== width * height)
    throw new Error(`expected ${width * height} grayscale pixels`);
  let bits = 0n;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) {
      const left = pixels[y * width + x]!;
      const right = pixels[y * width + x + 1]!;
      bits = (bits << 1n) | (left > right ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart(16, "0");
}

function popcount32(n: number): number {
  n = n - ((n >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

type Split = { hi: number; lo: number };
const split = (hex: string): Split => ({
  hi: parseInt(hex.slice(0, 8), 16) >>> 0,
  lo: parseInt(hex.slice(8, 16), 16) >>> 0,
});

export function hamming(a: string, b: string): number {
  const x = split(a);
  const y = split(b);
  return popcount32((x.hi ^ y.hi) >>> 0) + popcount32((x.lo ^ y.lo) >>> 0);
}

/**
 * In-memory index for "all fingerprints within distance ≤ t". Uses the pigeonhole principle:
 * split the 64 bits into t+1 chunks; any hash within distance t shares at least one chunk exactly.
 * This keeps lookups far below O(n) for large libraries.
 */
export class FingerprintIndex {
  private readonly chunks: { shift: bigint; mask: bigint }[] = [];
  private readonly buckets: Map<string, number[]>[] = [];
  private readonly hashes = new Map<number, string>();

  constructor(readonly maxDistance: number) {
    const n = Math.min(maxDistance + 1, 64);
    let start = 0;
    for (let i = 0; i < n; i++) {
      const size = Math.floor(64 / n) + (i < 64 % n ? 1 : 0);
      this.chunks.push({ shift: BigInt(64 - start - size), mask: (1n << BigInt(size)) - 1n });
      this.buckets.push(new Map());
      start += size;
    }
  }

  private keys(hex: string): string[] {
    const v = BigInt(`0x${hex}`);
    return this.chunks.map((c) => ((v >> c.shift) & c.mask).toString(36));
  }

  add(id: number, hex: string): void {
    if (this.hashes.has(id)) return;
    this.hashes.set(id, hex);
    this.keys(hex).forEach((k, i) => {
      const b = this.buckets[i]!;
      const list = b.get(k);
      if (list) list.push(id);
      else b.set(k, [id]);
    });
  }

  /** Ids within maxDistance of `hex` (excluding `excludeId`), with their distances. */
  query(hex: string, excludeId?: number): { id: number; distance: number }[] {
    const seen = new Set<number>();
    const out: { id: number; distance: number }[] = [];
    this.keys(hex).forEach((k, i) => {
      for (const id of this.buckets[i]!.get(k) ?? []) {
        if (id === excludeId || seen.has(id)) continue;
        seen.add(id);
        const d = hamming(hex, this.hashes.get(id)!);
        if (d <= this.maxDistance) out.push({ id, distance: d });
      }
    });
    return out.sort((a, b) => a.distance - b.distance || a.id - b.id);
  }

  get size(): number {
    return this.hashes.size;
  }
}
