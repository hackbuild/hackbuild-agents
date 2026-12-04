import { beforeAll, describe, expect, it } from "vitest";
import { loadSync, PerceptMemory, seededRng } from "../src/index.js";
import { wasmBytes } from "../src/wasm/inline.js";

beforeAll(() => {
  loadSync(wasmBytes());
});

// The dog yard's percept update and remembered position before they moved onto the library, written out here
// with the same draws from one shared stream: the library on that stream must give the same numbers to the bit.
type V = { x: number; y: number; z: number };
const gauss = (r: () => number) => {
  let u = r();
  while (u <= 0) u = r();
  let v = r();
  while (v <= 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const len = (v: V) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Obj = { p: V; v: V; size: number; occ: boolean; hidden: boolean; fixed: boolean };
type YP = { seen: number; pos: V; vel: V; vis: boolean; sal: number; conf: number; dist: number; speed: number; net: number; err: V | null };
const yardSense = (p: YP, r: () => number, eye: V, fh: number, o: Obj, org: boolean, day: boolean, light: number, t: number) => {
  const d = { x: o.p.x - eye.x, y: o.p.y - eye.y, z: o.p.z - eye.z }, dist = len(d);
  const ang = Math.abs(wrapA(Math.atan2(d.x, d.z) - fh));
  const speed = len(o.v);
  const range = (o.size * 120) * (org ? (speed > 0.2 ? 1.5 : 1) * (day ? 0.35 + 0.65 * light : 1) : 1 + clamp(speed, 0, 3));
  let vis = ang < 2.09 && dist < range && !o.occ;
  if (o.hidden) vis = false;
  p.vis = vis; p.dist = dist; p.speed = speed;
  if (vis) { p.seen = t; p.pos = { ...o.p }; p.vel = { ...o.v }; }
  if (!vis && p.seen > -1e8 && !o.fixed && org) { if (!p.err) p.err = { x: gauss(r), y: 0, z: gauss(r) }; if (t - p.seen > 240) { p.seen = -1e9; p.err = null; } } else if (vis) p.err = null;
  const novelty = clamp(1 - (t - p.seen) / 30, 0, 1);
  p.sal = vis ? clamp((o.size / Math.max(dist, 0.3)) * 2 + clamp(speed, 0, 4) * 0.4 + (ang < 0.5 ? 0.2 : 0) + p.net * 0.3, 0, 2) : 0;
  p.conf = vis ? 1 : novelty;
  p.net = Math.max(0, p.net - 0.02);
};
const memPos = (p: YP, now: number): V => {
  const age = Math.max(0, now - p.seen), k = 0.25 * Math.sqrt(age / 60);
  return p.err ? { x: p.pos.x + p.err.x * k, y: p.pos.y + p.err.y * k, z: p.pos.z + p.err.z * k } : { ...p.pos };
};
const fresh = (): YP => ({ seen: -1e9, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, vis: false, sal: 0, conf: 0, dist: 0, speed: 0, net: 0, err: null });

describe("percept memory on the yard's stream", () => {
  it("matches the yard's percepts and remembered spots to the bit", () => {
    let draws = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const world = seededRng(100 + seed);
      const a = seededRng(seed), b = seededRng(seed);
      const ra = () => a(), rb = () => { draws++; return b(); };
      const m = new PerceptMemory({ rng: seededRng(99) });
      const ys: YP[] = [fresh(), fresh(), fresh(), fresh()];
      const sizes = [0.09, 0.3, 1.7, 0.06];
      let org = true, day = true;
      for (let k = 0; k < 3000; k++) {
        const t = k * 0.1;
        if (k % 500 === 250) org = !org;
        if (k % 700 === 350) day = !day;
        m.setLinearMotion(!org);
        const light = 0.5 + 0.5 * Math.sin(t / 40);
        const eye = { x: world() * 4 - 2, y: 0.4 + world() * 0.2, z: world() * 4 - 2 };
        const fh = world() * 8 - 4;
        for (let i = 0; i < 4; i++) {
          const o: Obj = {
            p: { x: world() * 30 - 15, y: world(), z: world() * 30 - 15 },
            v: world() < 0.5 ? { x: 0, y: 0, z: 0 } : { x: world() * 6 - 3, y: world() - 0.5, z: world() * 6 - 3 },
            size: sizes[i] as number,
            occ: world() < 0.2,
            hidden: world() < 0.1,
            fixed: i === 3 && k > 1500,
          };
          const y = ys[i] as YP;
          if (world() < 0.05) y.net = world();
          const boost = y.net * 0.3;
          yardSense(y, ra, eye, fh, o, org, day, org && day ? light : 1, t);
          const p = m.senseWith(() => gauss(rb), i, eye, fh, { pos: o.p, vel: o.v, size: o.size, occluded: o.occ, hidden: o.hidden, fixed: !org || o.fixed, boost }, org && day ? light : 1, t);
          expect([p.visible, p.seen ?? -1e9, p.salience, p.confidence, p.dist, p.speed]).toEqual([y.vis, y.seen, y.sal, y.conf, y.dist, y.speed]);
          if (p.visible) expect([p.pos, p.vel]).toEqual([y.pos, y.vel]);
          const r = m.recall(i, t + 5);
          if (y.seen > -1e8) expect(r?.pos).toEqual(memPos(y, t + 5));
          else expect(r).toBeNull();
        }
        // the yard gives up on a search: never seen, err kept until the next sighting clears it
        if (k % 900 === 450) { (ys[1] as YP).seen = -1e9; m.forget(1); }
        // a treat that is gone: a fresh percept under the same id
        if (k % 1100 === 550) { ys[3] = fresh(); m.remove(3); }
      }
      expect(a()).toBe(b());
    }
    // the memory error draws happened (computed: hundreds over six runs)
    expect(draws).toBeGreaterThan(100);
  });

  it("a throw from the caller's normal leaves the memory as it was", () => {
    const m = new PerceptMemory({ rng: seededRng(1) });
    const eye = { x: 0, y: 0.5, z: 0 };
    const s = { pos: { x: 0, y: 0, z: 3 }, size: 0.3 };
    m.senseWith(() => 0, 0, eye, 0, s, 1, 0);
    let n = 0;
    const bad = () => { if (++n === 2) throw new Error("stream"); return 0.7; };
    expect(() => m.senseWith(bad, 0, eye, 0, { ...s, occluded: true }, 1, 1)).toThrow("stream");
    // unchanged: still visible, seen at 0, no error drawn, so the recall is the sighting itself
    expect(m.recall(0, 100)?.pos).toEqual(s.pos);
    const q = m.senseWith(() => 0.5, 0, eye, 0, { ...s, occluded: true }, 1, 2);
    expect(q.visible).toBe(false);
    expect(m.recall(0, 60)?.pos).toEqual({ x: 0.5 * 0.25, y: 0, z: 3 + 0.5 * 0.25 });
  });

  it("range edges match the yard's grouping to the bit", () => {
    const below = (x: number) => { const f = new Float64Array([x]); new BigInt64Array(f.buffer)[0]! -= 1n; return f[0] as number; };
    const m = new PerceptMemory({ rng: seededRng(1) });
    const eye = { x: 0, y: 0, z: 0 }, vel = { x: 1, y: 0, z: 0 };
    let n = 0;
    for (let i = 0; i < 400; i++) {
      const size = 0.05 + i * 0.0137, light = (i * 0.618) % 1;
      const r = (size * 120) * (1.5 * (0.35 + 0.65 * light));
      // only the edges where another grouping lands elsewhere tell the two apart
      if (size * (120 * (1.5 * (0.35 + 0.65 * light))) === r && ((size * 120) * 1.5) * (0.35 + 0.65 * light) === r) continue;
      n++;
      expect(m.sense(0, eye, 0, { pos: { x: 0, y: 0, z: r }, vel, size }, light, i).visible).toBe(false);
      expect(m.sense(0, eye, 0, { pos: { x: 0, y: 0, z: below(r) }, vel, size }, light, i).visible).toBe(true);
    }
    expect(n).toBeGreaterThan(20);
  });

  it("linear motion: 1 + speed times the size range, day or night", () => {
    const m = new PerceptMemory({ rng: seededRng(1), linearMotion: true });
    const eye = { x: 0, y: 0, z: 0 };
    // 0.1 m object at 20 m: 12 m range still, 24 m at 1 m/s (computed)
    expect(m.sense(0, eye, 0, { pos: { x: 0, y: 0, z: 20 }, size: 0.1 }, 0, 0).visible).toBe(false);
    expect(m.sense(0, eye, 0, { pos: { x: 0, y: 0, z: 20 }, vel: { x: 1, y: 0, z: 0 }, size: 0.1 }, 0, 0).visible).toBe(true);
    m.setLinearMotion(false);
    // 0.1 m moving object at 20 m by day: 18 m range (computed)
    expect(m.sense(0, eye, 0, { pos: { x: 0, y: 0, z: 20 }, vel: { x: 1, y: 0, z: 0 }, size: 0.1 }, 1, 1).visible).toBe(false);
  });
});
