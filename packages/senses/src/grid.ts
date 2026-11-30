/**
 * An occupancy grid of what has been seen free or occupied, and the
 * frontiers between known and unknown space to explore.
 */

import { assertReady } from "./load.js";
import * as w from "./wasm/senses.js";
import { opt, PKG, type Vec3 } from "./common.js";
import type { CameraArray } from "./sight.js";

/** Grid cell never observed. */
export const UNKNOWN = 0;
/** Grid cell seen free. */
export const FREE = 1;
/** Grid cell marked occupied. */
export const OCCUPIED = 2;

/** Options of {@link OccupancyGrid}; every field has a default. */
export interface GridOptions {
  /** cells per side (default 220) */
  cells?: number;
  /** cell size in metres (default 0.1) */
  cell?: number;
  /** obstacle inflation and free footprint in cells (default 2) */
  radius?: number;
  floorY?: number;
  headY?: number;
  maxRange?: number;
  hitsToMark?: number;
  bucket?: number;
  center?: { x: number; z: number };
}

/** A frontier between free and unknown cells: its centre, distance and size in cells. */
export interface Frontier {
  x: number;
  z: number;
  dist: number;
  size: number;
}

/** Occupancy grid from eye depth renders, with A* paths and frontiers. */
export class OccupancyGrid {
  readonly inner: w.OccupancyGrid;
  constructor(o: GridOptions = {}) {
    assertReady(PKG);
    const c = o.center ?? { x: 0, z: 0 };
    this.inner = new w.OccupancyGrid(Float64Array.from([o.cells, o.cell, o.radius, o.floorY, o.headY, o.maxRange, o.hitsToMark, o.bucket].map(opt)), c.x, c.z);
  }
  /** Depth in metres along the view ray, row 0 at the top. */
  integrate(camera: CameraArray, depth: Float32Array, width: number, height: number, far: number, agent: Vec3): void {
    this.inner.integrate(camera, depth, width, height, far, agent.x, agent.y, agent.z);
  }
  mark(x: number, z: number, obstacle: boolean): void {
    this.inner.mark(x, z, obstacle);
  }
  freeAround(x: number, z: number): void {
    this.inner.freeAround(x, z);
  }
  bump(x: number, z: number): void {
    this.inner.bump(x, z);
  }
  at(x: number, z: number): number {
    return this.inner.at(x, z);
  }
  canStand(x: number, z: number): boolean {
    return this.inner.canStand(x, z);
  }
  path(a: { x: number; z: number }, b: { x: number; z: number }): { x: number; z: number }[] | null {
    const r = this.inner.path(a.x, a.z, b.x, b.z);
    if (!r.length) return null;
    const out: { x: number; z: number }[] = [];
    for (let i = 0; i < r.length; i += 2) out.push({ x: r[i] as number, z: r[i + 1] as number });
    return out;
  }
  frontiers(p: { x: number; z: number }): Frontier[] {
    const r = this.inner.frontiers(p.x, p.z);
    const out: Frontier[] = [];
    for (let i = 0; i < r.length; i += 4) out.push({ x: r[i] as number, z: r[i + 1] as number, dist: r[i + 2] as number, size: r[i + 3] as number });
    return out;
  }
  markDead(x: number, z: number): void {
    this.inner.markDead(x, z);
  }
  known(): { free: number; occupied: number } {
    const r = this.inner.known();
    return { free: r[0] as number, occupied: r[1] as number };
  }
  cells(): Uint8Array {
    return this.inner.cells();
  }
  get revision(): number {
    return this.inner.revision;
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
