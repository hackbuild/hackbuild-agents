// Yard: the dog's steering helpers in yard/dog/steer.js, run on stand-in globals (the rest of the
// scope needs WebGPU or WebGL2 and runs in the dog simulator's scenarios).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = readFileSync(join(import.meta.dirname, "..", "yard", "dog", "steer.js"), "utf8");
const FENCE_R = 12;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const vec = (x: number, z: number) => ({ x, y: 0, z, divideScalar(l: number) { this.x /= l; this.z /= l; return this; } });

type W = Record<string, unknown>;
function load(w: W) {
  const names = Object.keys(w);
  const f = new Function(...names, `${SRC}\nreturn { dogIgnore, fenceSlide, dogMayYield };`);
  return f(...names.map((k) => w[k])) as {
    dogIgnore: (t: { x: number; z: number }, may: boolean) => Set<string>;
    fenceSlide: (d: ReturnType<typeof vec>) => ReturnType<typeof vec> | null;
    dogMayYield: (busy: boolean) => boolean;
  };
}
const world = (o: W = {}): W => ({
  FENCE_R, clamp, OBST: [], DS: { yielding: false }, dogAgent: () => ({}),
  dog: { pos: { x: 0, z: 0 }, v: 0 },
  motor: { mode: "goto", target: { x: 0, z: 2 }, done: false, ignore: null },
  HUM: { pos: { x: 0, z: 2 }, v: 1, away: false, motor: { mode: "goto", target: { x: 0, z: -4 }, done: false } },
  ...o,
});

describe("yard dog steering", () => {
  it("leaves the human out of its walk to him only while it may not yield", () => {
    const { dogIgnore } = load(world());
    expect(dogIgnore({ x: 0, z: 2 }, false).has("you")).toBe(true);
    // he walks off through the dog that stands at him: it steps aside, so he is not left out
    expect(dogIgnore({ x: 0, z: 2 }, true).has("you")).toBe(false);
  });

  it("may yield standing in his path after a greet, not on a walk of its own", () => {
    const stand = { mode: "idle", target: { x: 0, z: 2 }, done: true, ignore: null };
    expect(load(world({ motor: stand })).dogMayYield(false)).toBe(true);
    expect(load(world({ motor: stand })).dogMayYield(true)).toBe(false);
    expect(load(world()).dogMayYield(false)).toBe(false);
  });

  it("slides a side step along the fence, never turning it inward", () => {
    const r = FENCE_R - 0.5;
    const { fenceSlide } = load(world({ dog: { pos: { x: r, z: 0 }, v: 0 } }));
    // half out, half along: the outward part goes, the step runs along the fence
    const d = fenceSlide(vec(Math.SQRT1_2, Math.SQRT1_2))!;
    expect(d.x).toBeCloseTo(0, 9);
    expect(d.z).toBeCloseTo(1, 9);
    // straight out with no room: nothing is left, the dog holds still
    expect(fenceSlide(vec(1, 0))).toBeNull();
    // inward is untouched
    const i = fenceSlide(vec(-1, 0))!;
    expect(i.x).toBeCloseTo(-1, 9);
  });
});
