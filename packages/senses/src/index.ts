/**
 * @hackbuild/senses: perception for simulated animals. The heavy parts run
 * in wasm after load(); scalar helpers are plain TypeScript (./scalar.ts).
 * Every class that draws random numbers takes an injected Rng and seeds its
 * wasm stream from it, so a seeded run replays. Sight, smell, tracking and
 * the grid each have a file.
 */

import { assertReady, loadWasm, loadWasmSync, type WasmSource } from "./load.js";
import * as w from "./wasm/senses.js";
import { PKG } from "./common.js";

export { type Vec3 } from "./common.js";
export { type CameraArray, cameraLook, type SaliencyOptions, type Fixation, Saliency, type LoomOptions, Looming } from "./sight.js";
export { type OdourOptions, type OdourSource, OdourField, Sniffer } from "./smell.js";
export { type TrackMode, type TrackStep, Tracker, type VisionOptions, type Sighting, type Percept, PerceptMemory } from "./tracking.js";
export { UNKNOWN, FREE, OCCUPIED, type GridOptions, type Frontier, OccupancyGrid } from "./grid.js";

export * from "./scalar.js";
export type { WasmSource } from "./load.js";
/** Loads the wasm. With no argument the inlined copy is used (works from file://). */
export async function load(source?: WasmSource): Promise<void> {
  await loadWasm(source);
}

/** Loads the wasm synchronously from bytes or a compiled module. */
export function loadSync(source: ArrayBuffer | ArrayBufferView | WebAssembly.Module): void {
  loadWasmSync(source);
}

/** The golden scenario run in wasm, for the native and wasm agreement test. */
export function goldenTrace(seed: number): Float64Array {
  assertReady(PKG);
  return w.goldenTrace(seed);
}
