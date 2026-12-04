/**
 * @hackbuild/drives: homeostatic drives, sampled behaviour choice with a
 * why, cue learning, sleep and a memory stream. The cores run in wasm
 * after load(); task gating and inference scheduling are plain TypeScript
 * (./task.ts, ./schedule.ts). Every class that draws random numbers takes
 * an injected Rng and seeds its wasm stream from it. Each part has a file.
 */

import { assertReady, loadWasm, loadWasmSync, type WasmSource } from "./load.js";
import * as w from "./wasm/drives.js";
import { PKG } from "./common.js";

export { type Rng, seededRng, seedFrom } from "./common.js";
export { bodyClock, Drives } from "./drives.js";
export { type Reason, type Option, type Decision, type ChooserOptions, type ChooserConfig, Chooser, GoalBoost } from "./choice.js";
export { type CueResponse, type LearnerOptions, type LearnerConfig, type LearnerCredit, type LearnerState, CueLearner } from "./learning.js";
export { type SleepConfig, type SleepStage, Sleep } from "./sleep.js";
export { type MemoryItem, MemoryStream } from "./memory.js";

export * from "./clock.js";
export * from "./schedule.js";
export * from "./task.js";
export type { WasmSource } from "./load.js";
/** Loads the wasm core once; call and await it before any class. Pass a URL, a Response, bytes or a compiled module, or nothing to decode the inlined copy. */
export async function load(source?: WasmSource): Promise<void> {
  await loadWasm(source);
}

/** Loads the wasm core synchronously from bytes or a compiled module. */
export function loadSync(source: ArrayBuffer | ArrayBufferView | WebAssembly.Module): void {
  loadWasmSync(source);
}

/** A fixed trace of 175 core values for one seed, used to check that two builds of the core agree bit for bit. */
export function goldenTrace(seed: number): Float64Array {
  assertReady(PKG);
  return w.goldenTrace(seed);
}
