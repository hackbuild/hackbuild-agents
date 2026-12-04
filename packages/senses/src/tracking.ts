/**
 * Tracking: a tracker that keeps one target, and a memory of percepts that
 * fades what has not been seen for a while.
 */

import { assertReady } from "./load.js";
import { type Rng, seedFrom } from "./scalar.js";
import * as w from "./wasm/senses.js";
import { opt, PKG, type Vec3 } from "./common.js";
import { OdourField, Sniffer } from "./smell.js";

/** The mode of a {@link Tracker}: decide over a trail, follow it, surge upwind or cast crosswind. */
export type TrackMode = "decide" | "trail" | "surge" | "cast";
const MODES: TrackMode[] = ["decide", "trail", "surge", "cast"];

/**
 * One tracker step: the mode after it, the waypoint to walk to this step, its speed and stop distance. When a
 * decision ends, the step still walks to the deciding waypoint at the deciding speed; the new mode makes its
 * own waypoint next step.
 */
export interface TrackStep {
  mode: TrackMode;
  waypoint: { x: number; z: number } | null;
  speed: number;
  stopDist: number;
  done: boolean;
  changed: boolean;
}

function trackStep(r: Float64Array): TrackStep {
  const g = (i: number) => r[i] as number;
  return { mode: MODES[g(0)] as TrackMode, waypoint: g(1) ? { x: g(2), z: g(3) } : null, speed: g(4), stopDist: g(5), done: g(6) === 1, changed: g(7) === 1 };
}

/** Scent tracking: decide over a ground trail, follow it, surge upwind on whiffs, cast crosswind on a loss. */
export class Tracker {
  readonly inner: w.Tracker;
  constructor(o: { rng: Rng }) {
    assertReady(PKG);
    this.inner = new w.Tracker(seedFrom(o.rng));
  }
  /** One step; the ground scent is read at `pos`. */
  step(field: OdourField, sniffer: Sniffer, dt: number, now: number, pos: { x: number; z: number }, heading: number, arrived: boolean): TrackStep {
    return trackStep(this.inner.step(field.inner, sniffer.inner, dt, now, pos.x, pos.z, heading, arrived));
  }
  /** Starts a new search, casting, its first side drawn from `rng` (one draw). */
  startWith(rng: Rng): void {
    this.inner.startWith(rng);
  }
  /**
   * `step` drawing from `rng`, with the host's own ground readings: `ground.find` to start deciding over a
   * trail (above 0.08), `ground.keep` to keep following one (0.03 and up). While deciding a waypoint draws
   * two numbers and the decision time three. A throw from `rng` leaves the tracker as it was.
   */
  stepWith(rng: Rng, field: OdourField, sniffer: Sniffer, dt: number, now: number, pos: { x: number; z: number }, heading: number, arrived: boolean, ground: { find: number; keep: number }): TrackStep {
    return trackStep(this.inner.stepWith(field.inner, sniffer.inner, dt, now, pos.x, pos.z, heading, arrived, ground.find, ground.keep, rng));
  }
  /** Replaces the waypoint, for a caller that keeps it out of obstacles. */
  setWaypoint(x: number, z: number): void {
    this.inner.setWaypoint(x, z);
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}

/** Options of {@link PerceptMemory}; only `rng` is required. */
export interface VisionOptions {
  /** the random source; seededRng(n) gives the same run every time */
  rng: Rng;
  /** half the horizontal field of view in rad (default 2.09, a 240 degree field) */
  halfFov?: number;
  /** metres of range per metre of object size (default 120) */
  rangePerSize?: number;
  /** a moving object is seen this many times further (default 1.5) */
  motionGain?: number;
  /** above this speed an object counts as moving, m/s (default 0.2) */
  motionSpeed?: number;
  /** share of the range left at full night, 0 to 1 (default 0.35) */
  nightFloor?: number;
  /** a remembered percept is forgotten after this many seconds unseen (default 240) */
  forgetAfter?: number;
  /** metres of memory error per square root of a minute unseen (default 0.25) */
  drift?: number;
  /** the older range rule: `1 + speed` (capped at 3) times the size range, no night loss (default false) */
  linearMotion?: boolean;
}

/** What the caller knows of one object this frame; occlusion is answered by the caller. */
export interface Sighting {
  pos: Vec3;
  vel?: Vec3;
  size: number;
  occluded?: boolean;
  hidden?: boolean;
  fixed?: boolean;
  /** salience added while visible, such as a detector's score */
  boost?: number;
}

/** What {@link PerceptMemory.sense} returns for one object. */
export interface Percept {
  visible: boolean;
  seen: number | null;
  salience: number;
  confidence: number;
  dist: number;
  speed: number;
  /** where and how fast it was at the last sighting */
  pos: Vec3;
  vel: Vec3;
}

/** Geometric vision with percept memory that drifts with sqrt(age) (Fiset 2003). */
export class PerceptMemory {
  readonly inner: w.PerceptMemory;
  private eye = new Float64Array(3);
  private obj = new Float64Array(11);
  constructor(o: VisionOptions) {
    assertReady(PKG);
    this.inner = new w.PerceptMemory(
      Float64Array.from([o.halfFov, o.rangePerSize, o.motionGain, o.motionSpeed, o.nightFloor, o.forgetAfter, o.drift, o.linearMotion === undefined ? undefined : +o.linearMotion].map(opt)),
      seedFrom(o.rng),
    );
  }
  /**
   * Updates percept `id` from a sighting at time `t`. The bearing off the
   * facing is worked out here in JS, so a JS host gets its own trig to the bit.
   */
  sense(id: number, eye: Vec3, facingYaw: number, s: Sighting, light: number, t: number): Percept {
    return this.senseAt(undefined, id, eye, facingYaw, s, light, t);
  }
  /**
   * {@link sense} with the memory error drawn from the caller's `normal`
   * (a standard normal per call, x then z), for a host that shares one
   * stream. A throw from `normal` leaves the memory as it was.
   */
  senseWith(normal: () => number, id: number, eye: Vec3, facingYaw: number, s: Sighting, light: number, t: number): Percept {
    return this.senseAt(normal, id, eye, facingYaw, s, light, t);
  }
  private senseAt(normal: (() => number) | undefined, id: number, eye: Vec3, facingYaw: number, s: Sighting, light: number, t: number): Percept {
    this.eye.set([eye.x, eye.y, eye.z]);
    const v = s.vel ?? { x: 0, y: 0, z: 0 };
    this.obj.set([s.pos.x, s.pos.y, s.pos.z, v.x, v.y, v.z, s.size, s.occluded ? 1 : 0, s.hidden ? 1 : 0, s.fixed ? 1 : 0, s.boost ?? 0]);
    const a = Math.atan2(s.pos.x - eye.x, s.pos.z - eye.z) - facingYaw;
    const ang = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    const r = this.inner.senseAt(id, this.eye, ang, this.obj, light, t, normal);
    const g = (i: number) => r[i] as number;
    return {
      visible: g(0) === 1,
      seen: Number.isNaN(g(1)) ? null : g(1),
      salience: g(2),
      confidence: g(3),
      dist: g(4),
      speed: g(5),
      pos: { x: g(6), y: g(7), z: g(8) },
      vel: { x: g(9), y: g(10), z: g(11) },
    };
  }
  /** Uses the older range rule while `on`, as a host that switches it live does. */
  setLinearMotion(on: boolean): void {
    this.inner.setLinearMotion(on);
  }
  /** Forgets where percept `id` was: never seen, no drift error. Its other readings stay until the next sense. */
  forget(id: number): void {
    this.inner.forget(id);
  }
  /** Drops percept `id` entirely, as for an object that no longer exists. */
  remove(id: number): void {
    this.inner.remove(id);
  }
  recall(id: number, now: number): { pos: Vec3; confidence: number } | null {
    const r = this.inner.recall(id, now);
    if (!r.length) return null;
    const g = (i: number) => r[i] as number;
    return { pos: { x: g(0), y: g(1), z: g(2) }, confidence: g(3) };
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
