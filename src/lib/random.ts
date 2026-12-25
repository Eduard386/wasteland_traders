// Independent deterministic streams for each full scope key.
export class SeededRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed | 0;
  }

  next(): number {
    this.state = (this.state + 0x6D2B79F5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min)) + min;
  }

  choice<T>(array: readonly T[]): T {
    if (!array.length) throw new Error('Cannot choose from an empty array');
    return array[this.int(0, array.length)];
  }

  bool(probability: number): boolean {
    return this.next() < probability;
  }
}

export function createRNG(seed: number, tick: number, scopeKey: string): SeededRNG {
  // FNV-1a, over the complete seed, day and context, not just the first letter.
  const key = `${seed}:${tick}:${scopeKey}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  }
  return new SeededRNG(hash);
}
