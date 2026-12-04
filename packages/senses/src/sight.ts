/**
 * Sight: a camera's look rays, saliency with fixations (where the eyes go
 * next), and looming (something growing fast in view).
 */

import { assertReady } from "./load.js";
import { type Rng, seedFrom } from "./scalar.js";
import * as w from "./wasm/senses.js";
import { opt, PKG, type Vec3 } from "./common.js";

/**
 * A camera as 16 numbers: position, right, up, back (the columns of
 * three's matrixWorld), vertical fov in degrees, aspect, near, far.
 * `cameraFromThree` in `/three` builds one from a PerspectiveCamera.
 */
export type CameraArray = Float64Array;

/** A camera at a point looking along yaw (0 is +Z) and pitch (up positive), both radians; `fov` is the vertical field of view in degrees, as three's camera holds it. */
export function cameraLook(pos: Vec3, yaw: number, pitch: number, fov: number, aspect: number, near = 0.05, far = 100): CameraArray {
  assertReady(PKG);
  return w.cameraLook(pos.x, pos.y, pos.z, yaw, pitch, fov, aspect, near, far);
}

/** Options of {@link Saliency}; only `rng` is required. */
export interface SaliencyOptions {
  rng: Rng;
  /** feature grid the frame is sampled to (default 80 by 40) */
  width?: number;
  height?: number;
  gain?: number;
  /** the winner must beat this to become a fixation (default 0.35) */
  threshold?: number;
  /** fixation dwell median in seconds (default 0.83, Barber 2016) */
  fixationMedian?: number;
  /** inhibition of return in seconds (default 0.7) */
  iorSeconds?: number;
  /** an object within this angle of the winner ray takes the fixation (default 0.25 rad) */
  snapAngle?: number;
  groundY?: number;
  /** channel weights (default 1, 0.7, 0.6, 1.7) */
  channels?: { intensity?: number; blueYellow?: number; edges?: number; motion?: number };
}

/** Where the eye goes next: the winning map cell, its world point and the object it snapped to. */
export interface Fixation {
  /** cell in the saliency map */
  x: number;
  y: number;
  value: number;
  point: Vec3;
  /** index into the objects passed to shift, or -1 for the ground */
  object: number;
}

/** Itti Koch saliency with top down bias and world space inhibition of return. */
export class Saliency {
  readonly inner: w.Saliency;
  constructor(o: SaliencyOptions) {
    assertReady(PKG);
    const c = o.channels ?? {};
    this.inner = new w.Saliency(
      Float64Array.from([o.width, o.height, o.gain, o.threshold, o.fixationMedian, o.iorSeconds, o.snapAngle, o.groundY, c.intensity, c.blueYellow, c.edges, c.motion].map(opt)),
      seedFrom(o.rng),
    );
  }
  get mapWidth(): number {
    return this.inner.mapWidth;
  }
  get mapHeight(): number {
    return this.inner.mapHeight;
  }
  /** RGBA frame, row 0 at the top. Returns the map (mapWidth by mapHeight). */
  update(frame: Uint8Array | Uint8ClampedArray, width: number, height: number, now: number, camera: CameraArray): Float32Array {
    const f = frame instanceof Uint8Array ? frame : new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength);
    return this.inner.update(f, width, height, now, camera);
  }
  map(): Float32Array {
    return this.inner.map();
  }
  /** Sets the gain on the summed channels, as a host that tunes it live does. */
  setGain(gain: number): void {
    this.inner.setGain(gain);
  }
  /** Top down bias for the next update: `weight * exp(-d^2 / 6)` around the point's projection. */
  biasPoint(p: Vec3, weight: number): void {
    this.inner.biasPoint(p.x, p.y, p.z, weight);
  }
  biasUv(u: number, v: number, weight: number): void {
    this.inner.biasUv(u, v, weight);
  }
  inhibit(dir: Vec3, until: number): void {
    this.inner.inhibit(dir.x, dir.y, dir.z, until);
  }
  get inhibited(): number {
    return this.inner.inhibited();
  }
  ready(now: number): boolean {
    return this.inner.ready(now);
  }
  winner(): { index: number; value: number } | null {
    const r = this.inner.winner();
    return r.length ? { index: r[0] as number, value: r[1] as number } : null;
  }
  shift(now: number, camera: CameraArray, objects: Vec3[], arousal: number): Fixation | null {
    const p = new Float64Array(objects.length * 3);
    objects.forEach((o, i) => p.set([o.x, o.y, o.z], i * 3));
    const r = this.inner.shift(now, camera, p, arousal);
    if (!r.length) return null;
    const g = (i: number) => r[i] as number;
    return { x: g(0), y: g(1), value: g(2), point: { x: g(3), y: g(4), z: g(5) }, object: g(6) };
  }
  free(): void {
    this.inner.free();
  }
}

/** Options of {@link Looming}; every field has a default. */
export interface LoomOptions {
  /** startle under this tau in seconds (default 0.6) */
  tau?: number;
  minAngle?: number;
  maxGap?: number;
  refractory?: number;
}

/** Looming detector keyed by small integer ids; `observe` returns the tau of a startle or null. */
export class Looming {
  readonly inner: w.Loom;
  constructor(o: LoomOptions = {}) {
    assertReady(PKG);
    this.inner = new w.Loom(o.tau ?? 0.6, o.minAngle ?? 0.04, o.maxGap ?? 0.3, o.refractory ?? 2.5);
  }
  observe(id: number, size: number, dist: number, now: number): number | null {
    const t = this.inner.observe(id, size, dist, now);
    return Number.isNaN(t) ? null : t;
  }
  forget(id: number): void {
    this.inner.forget(id);
  }
  /** Sets the startle threshold in seconds, as a host that scales it by temperament does each frame. */
  setTau(tau: number): void {
    this.inner.setTau(tau);
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
