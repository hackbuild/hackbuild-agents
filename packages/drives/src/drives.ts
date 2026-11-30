/**
 * Homeostatic drives that rise and fall with time, events and the body
 * clock.
 */

import { assertReady } from "./load.js";
import * as w from "./wasm/drives.js";
import { PKG } from "./common.js";

/** Sleepiness from the body clock at an hour 0 to 24 (peaks of activity near 7 and 19). */
export function bodyClock(hour: number): number {
  assertReady(PKG);
  return w.bodyClock(hour);
}

/** Drive reduction reward over named deficits (Keramati and Gutkin 2011). */
export class Drives<K extends string> {
  readonly inner: w.Drives;
  readonly keys: K[];
  constructor(weights: Record<K, number>, opts: { n?: number; m?: number; gain?: number } = {}) {
    assertReady(PKG);
    this.keys = Object.keys(weights) as K[];
    this.inner = new w.Drives(Float64Array.from(this.keys.map((k) => weights[k])), opts.n ?? 3, opts.m ?? 4, opts.gain ?? 2.4);
  }
  private vec(p: Partial<Record<K, number>>, base?: Float64Array): Float64Array {
    return Float64Array.from(this.keys.map((k, i) => p[k] ?? (base ? (base[i] as number) : 0)));
  }
  get values(): Record<K, number> {
    const v = this.inner.values();
    return Object.fromEntries(this.keys.map((k, i) => [k, v[i] as number])) as Record<K, number>;
  }
  set(values: Partial<Record<K, number>>): void {
    this.inner.setValues(this.vec(values, this.inner.values()));
  }
  /** The drive of a state, or of the current one. */
  distance(state?: Partial<Record<K, number>>): number {
    return this.inner.distance(state ? this.vec(state, this.inner.values()) : this.inner.values());
  }
  /** Reward of an act with this expected effect; reductions scaled by `scale`. */
  rewardOf(effect: Partial<Record<K, number>>, scale = 1): number {
    return this.inner.rewardOf(this.vec(effect), scale);
  }
  grow(dt: number, rates: Partial<Record<K, number>>): void {
    this.inner.grow(dt, this.vec(rates));
  }
  setShape(n: number, m: number, gain: number): void {
    this.inner.setShape(n, m, gain);
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
