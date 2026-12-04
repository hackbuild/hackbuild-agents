/**
 * A memory stream of events scored by recency, importance and relevance.
 */

import { assertReady } from "./load.js";
import * as w from "./wasm/drives.js";
import { PKG } from "./common.js";

/** One memory, newest first in `items()`, with whatever the host stored beside it. */
export interface MemoryItem<T> {
  text: string;
  importance: number;
  /** game hours since the start */
  hour: number;
  data: T;
}

/** Memories ranked by recency, importance and relevance (Park et al. 2023). */
export class MemoryStream<T = undefined> {
  readonly inner: w.MemoryStream;
  readonly capacity: number;
  // the host's data per memory, kept in the same order as the wasm list
  private data: T[] = [];
  constructor(o: { capacity?: number; decay?: number } = {}) {
    assertReady(PKG);
    this.capacity = o.capacity ?? 60;
    if (!Number.isInteger(this.capacity) || this.capacity < 0) throw new Error(`${PKG}: memory capacity ${String(this.capacity)} is not a whole number of memories`);
    this.inner = new w.MemoryStream(this.capacity, o.decay ?? Number.NaN);
  }
  /** Adds a memory at the front; the oldest past `capacity` is dropped. `data` rides along (a time, an event id). */
  add(text: string, importance: number, hour: number, data?: T): void {
    this.inner.add(text, importance, hour);
    this.data.unshift(data as T);
    if (this.data.length > this.capacity) this.data.length = this.capacity;
  }
  /** Texts of the best `k`, highest score first; ties keep the newer. */
  retrieve(hour: number, cues: string[], k: number): string[] {
    const t = this.inner.texts();
    return Array.from(this.inner.retrieve(hour, cues, k), (i) => t[i] as string);
  }
  /** Every memory, newest first. */
  items(): MemoryItem<T>[] {
    const t = this.inner.texts();
    const m = this.inner.meta();
    return t.map((text, i) => ({ text, importance: m[2 * i] as number, hour: m[2 * i + 1] as number, data: this.data[i] as T }));
  }
  /** The best `k` (default all) with their scores and places in `items()`, highest score first; ties keep the newer. */
  rank(hour: number, cues: string[], k = this.capacity): { index: number; score: number; item: MemoryItem<T> }[] {
    const all = this.items();
    const s = this.inner.scores(hour, cues);
    return Array.from(this.inner.retrieve(hour, cues, k), (i) => ({ index: i, score: s[i] as number, item: all[i] as MemoryItem<T> }));
  }
  /** Forgets the memory at `index` in `items()`; false when there is none. */
  remove(index: number): boolean {
    if (!Number.isInteger(index) || index < 0) return false;
    const ok = this.inner.remove(index);
    if (ok) this.data.splice(index, 1);
    return ok;
  }
  /** Forgets every memory; the importance sum stays. */
  clear(): void {
    this.inner.clear();
    this.data.length = 0;
  }
  /** Importance summed since the last reflection; set it to 0 when the host reflects on its own schedule. */
  get pendingImportance(): number {
    return this.inner.pendingImportance;
  }
  set pendingImportance(v: number) {
    this.inner.pendingImportance = v;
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
