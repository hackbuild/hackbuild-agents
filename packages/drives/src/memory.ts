/**
 * A memory stream of events scored by recency, importance and relevance.
 */

import { assertReady } from "./load.js";
import * as w from "./wasm/drives.js";
import { PKG } from "./common.js";

/** Memories ranked by recency, importance and relevance (Park et al. 2023). */
export class MemoryStream {
  readonly inner: w.MemoryStream;
  constructor(o: { capacity?: number; decay?: number } = {}) {
    assertReady(PKG);
    this.inner = new w.MemoryStream(o.capacity ?? 60, o.decay ?? Number.NaN);
  }
  add(text: string, importance: number, hour: number): void {
    this.inner.add(text, importance, hour);
  }
  retrieve(hour: number, cues: string[], k: number): string[] {
    const t = this.inner.texts();
    return Array.from(this.inner.retrieve(hour, cues, k), (i) => t[i] as string);
  }
  get pendingImportance(): number {
    return this.inner.pendingImportance;
  }
  /** True once summed importance reaches the budget; resets the sum. */
  shouldReflect(budget: number): boolean {
    return this.inner.shouldReflect(budget);
  }
  get length(): number {
    return this.inner.length;
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
