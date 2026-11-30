/**
 * Sleep: stages from awake to deep and back, driven by pressure and the
 * body clock.
 */

import { assertReady } from "./load.js";
import * as w from "./wasm/drives.js";
import { opt, PKG, type Rng, seedFrom } from "./common.js";

/** The stage of the sleep machine. */
export type SleepStage = "awake" | "onset" | "nrem" | "rem" | "wake";
const STAGES: SleepStage[] = ["awake", "onset", "nrem", "rem", "wake"];

/** Sleep pressure, body clock and the stage machine of one sleep. */
export class Sleep {
  readonly inner: w.Sleep;
  constructor(o: { rng: Rng; pressure?: number; up?: number; down?: number; nrem?: number; rem?: number; wake?: number; enough?: number }) {
    assertReady(PKG);
    this.inner = new w.Sleep(Float64Array.from([o.up, o.down, o.nrem, o.rem, o.wake, o.enough].map(opt)), o.pressure ?? 0.25, seedFrom(o.rng));
  }
  get pressure(): number {
    return this.inner.pressure;
  }
  set pressure(p: number) {
    this.inner.pressure = p;
  }
  get stage(): SleepStage {
    return STAGES[this.inner.stage] as SleepStage;
  }
  pressureStep(gameHours: number, activity = 1): void {
    this.inner.pressureStep(gameHours, activity);
  }
  sleepiness(hour: number): number {
    return this.inner.sleepiness(hour);
  }
  fatigue(hour: number, running = false): number {
    return this.inner.fatigue(hour, running);
  }
  lieDown(negative = false): void {
    this.inner.lieDown(negative);
  }
  wakeUp(): void {
    this.inner.wakeUp();
  }
  /** Returns true when the sleep ended on its own. */
  step(gameMinutes: number, hour: number, negative = false): boolean {
    return this.inner.step(gameMinutes, hour, negative);
  }
  sample(): void {
    this.inner.sample();
  }
  hypnogram(): SleepStage[] {
    return Array.from(this.inner.hypnogram(), (i) => STAGES[i] as SleepStage);
  }
  wakeThreshold(): number {
    return this.inner.wakeThreshold();
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
