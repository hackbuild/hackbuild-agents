/**
 * Smell: an odour field of sources that spread and fade, and a sniffer that
 * samples it and follows the gradient.
 */

import { assertReady } from "./load.js";
import { type Rng, seedFrom } from "./scalar.js";
import * as w from "./wasm/senses.js";
import { opt, PKG } from "./common.js";

/** Options of {@link OdourField}; only `rng` is required. */
export interface OdourOptions {
  /** the random source; seededRng(n) gives the same run every time */
  rng: Rng;
  /** side of the square world in metres, centred on the origin (default 34) */
  size?: number;
  /** trail cells per side (default 64) */
  cells?: number;
  /** most puffs alive at once; the oldest go first (default 600) */
  maxPuffs?: number;
  /** seconds a puff lives (default 14) */
  puffLife?: number;
  /** puffs past this half extent are dropped, metres (default 17) */
  bounds?: number;
  /** puffs per second per source at strength 1 (default 5) */
  puffRate?: number;
  /** wind speed, m/s (default 0.7) */
  wind?: number;
  /** how much the wind swings, 0 steady to 1 (default 0.35) */
  meander?: number;
  /** mean wind heading, rad from +x (default 0.4) */
  windHeading?: number;
}

/** One odour source for a step of {@link OdourField}. */
export interface OdourSource {
  /** a small integer per source */
  id: number;
  x: number;
  z: number;
  strength: number;
}

/** Puff plume in a meandering wind plus a ground trail grid. */
export class OdourField {
  readonly inner: w.OdourField;
  private buf = new Float64Array(0);
  constructor(o: OdourOptions) {
    assertReady(PKG);
    this.inner = new w.OdourField(Float64Array.from([o.size, o.cells, o.maxPuffs, o.puffLife, o.bounds, o.puffRate, o.wind, o.meander, o.windHeading].map(opt)), seedFrom(o.rng));
  }
  setWind(speed: number, meander: number): void {
    this.inner.setWind(speed, meander);
  }
  setPuffRate(rate: number): void {
    this.inner.setPuffRate(rate);
  }
  private pack(sources: OdourSource[]): Float64Array {
    if (this.buf.length !== sources.length * 4) this.buf = new Float64Array(sources.length * 4);
    sources.forEach((s, i) => this.buf.set([s.id, s.x, s.z, s.strength], i * 4));
    return this.buf;
  }
  step(dt: number, sources: OdourSource[]): void {
    this.inner.step(dt, this.pack(sources));
  }
  /**
   * `step` drawing from `rng`, a stream the host shares with its other systems, in the order the wind's
   * noise, then per new puff its two offsets and its two starting noises, then per puff from the last
   * its two noise steps. A throw from `rng` leaves the field as it was.
   */
  stepWith(rng: Rng, dt: number, sources: OdourSource[]): void {
    this.inner.stepWith(dt, this.pack(sources), rng);
  }
  clearPuffs(): void {
    this.inner.clearPuffs();
  }
  concentration(x: number, z: number): number {
    return this.inner.concentration(x, z);
  }
  puffConcentration(x: number, z: number): number {
    return this.inner.puffConcentration(x, z);
  }
  groundConcentration(x: number, z: number): number {
    return this.inner.groundConcentration(x, z);
  }
  deposit(x: number, z: number, amount: number, now: number): void {
    this.inner.deposit(x, z, amount, now);
  }
  /** Fades the trail by `elapsed / halflife` halvings. */
  decayTrail(elapsed: number, halflife: number): void {
    this.inner.decayTrail(elapsed, halflife);
  }
  /** Starts the wind's noise again from `rng` (one Gaussian, two draws), for a host that made its wind on its own stream. */
  startWindWith(rng: Rng): void {
    this.inner.startWindWith(rng);
  }
  /** Multiplies the whole trail by `k`, for a host that works out its own decay factor. */
  scaleTrail(k: number): void {
    this.inner.scaleTrail(k);
  }
  trailDirection(x: number, z: number, prev?: { x: number; z: number }): { x: number; z: number } | null {
    const r = this.inner.trailDirection(x, z, prev?.x ?? Number.NaN, prev?.z ?? Number.NaN);
    return r.length ? { x: r[0] as number, z: r[1] as number } : null;
  }
  /** x, z, age, mass per puff */
  puffs(): Float64Array {
    return this.inner.puffs();
  }
  get puffCount(): number {
    return this.inner.puffCount;
  }
  /** The wind's heading in radians, meandering about `windHeading`; kept when the wind speed is 0. */
  get windAngle(): number {
    return this.inner.windAngle();
  }
  wind(): { x: number; z: number } {
    const r = this.inner.wind();
    return { x: r[0] as number, z: r[1] as number };
  }
  trail(): Float32Array {
    return this.inner.trail();
  }
  free(): void {
    this.inner.free();
  }
}

/** Two nostril sniffing in bouts (Craven 2010; Thesen 1993: 6 Hz while tracking). */
export class Sniffer {
  readonly inner: w.Sniffer;
  constructor(o: { rng: Rng; sniffHz?: number; boutHz?: number }) {
    assertReady(PKG);
    this.inner = new w.Sniffer(o.sniffHz ?? 6, o.boutHz ?? 1, seedFrom(o.rng));
  }
  /** Returns true when a sniff was taken. `side` is the offset to the left nostril. */
  tick(field: OdourField, dt: number, now: number, active: boolean, nose: { x: number; z: number }, side: { x: number; z: number }): boolean {
    return this.inner.tick(field.inner, dt, now, active, nose.x, nose.z, side.x, side.z);
  }
  /**
   * The sniff clock alone on `rng` (a bout's length, then the gap to the next bout): true when a sniff is
   * due, and the caller samples both nostrils and calls `take`. A throw from `rng` leaves the clock as it was.
   */
  clockWith(rng: Rng, dt: number, active: boolean): boolean {
    return this.inner.clockWith(dt, active, rng);
  }
  /** One sniff's nostril readings; true on a whiff (above 0.03 and 1.4 times the running mean). */
  take(now: number, left: number, right: number): boolean {
    return this.inner.take(now, left, right);
  }
  /** Sets the sniff rate and the bout rate, in Hz. */
  setRates(sniffHz: number, boutHz: number): void {
    this.inner.setRates(sniffHz, boutHz);
  }
  whiff(now: number, window = 0.9): boolean {
    return this.inner.whiff(now, window);
  }
  /** The last sniff's readings, the running mean, the last whiff's time, and the seconds left in the bout (0 between bouts). */
  state(): { left: number; right: number; conc: number; mean: number; whiffT: number; inBout: number } {
    const s = this.inner.state();
    const g = (i: number) => s[i] as number;
    return { left: g(0), right: g(1), conc: g(2), mean: g(3), whiffT: g(4), inBout: g(5) };
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
