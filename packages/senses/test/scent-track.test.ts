import { beforeAll, describe, expect, it } from "vitest";
import { loadSync, OdourField, seededRng, Sniffer, Tracker } from "../src/index.js";
import { wasmBytes } from "../src/wasm/inline.js";

beforeAll(() => {
  loadSync(wasmBytes());
});

// The dog yard's sniff clock and plume tracking before they moved onto the library, written out here with the
// same draws from one shared stream: the library on that stream must give the same numbers to the bit.
const range = (a: number, b: number, r: () => number) => a + r() * (b - a);
const gauss = (r: () => number) => {
  let u = r();
  while (u <= 0) u = r();
  let v = r();
  while (v <= 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const exg = (mu: number, s: number, tau: number, r: () => number) => Math.max(0.02, mu + s * gauss(r) - tau * Math.log(1 - r()));
const poisson = (rate: number, r: () => number) => -Math.log(1 - r()) / Math.max(rate, 1e-12);

class YardSniff {
  boutT = 0; inBout = 0; ph = 0; cL = 0; cR = 0; c = 0; mean = 0.01; whiffT = -99;
  tick(r: () => number, dt: number, now: number, active: boolean, read: (x: number, z: number) => number, n: { x: number; z: number }, side: { x: number; z: number }): boolean {
    if (!active) { this.inBout = 0; return false; }
    if (this.inBout <= 0) { this.boutT -= dt; if (this.boutT <= 0) { this.inBout = range(0.3, 0.9, r); this.boutT = poisson(1, r); } return false; }
    this.inBout -= dt; this.ph += dt * 6; if (this.ph < 1) return false; this.ph -= 1;
    this.cL = read(n.x + side.x, n.z + side.z); this.cR = read(n.x - side.x, n.z - side.z); this.c = (this.cL + this.cR) / 2;
    this.mean += (this.c - this.mean) * 0.15;
    if (this.c > Math.max(0.03, this.mean * 1.4)) this.whiffT = now;
    return true;
  }
}

type Wp = { x: number; z: number } | null;
class YardTrack {
  mode = "cast"; walk: Wp = null; speed = 0; stop = 0; done = false; changed = false; bout = 0; side: number; amp = 0.8; wp: Wp = null; t = 0; dEnd = 0; tdir: Wp = null; trailDone = 0;
  constructor(r: () => number) { this.side = r() < 0.5 ? 1 : -1; }
  step(r: () => number, f: OdourField, sn: YardSniff, dt: number, now: number, pos: { x: number; z: number }, yaw: number, arrived: boolean, find: number, keep: number) {
    const before = this.mode;
    const end = (speed: number, stop: number, done: boolean) => { this.speed = speed; this.stop = stop; this.done = done; this.changed = this.mode !== before; };
    const w = f.wind();
    let ux = -w.x, uz = -w.z;
    if (ux * ux + uz * uz < 1e-4) { ux = Math.sin(yaw); uz = Math.cos(yaw); }
    const inv = 1 / Math.sqrt(ux * ux + uz * uz); ux *= inv; uz *= inv;
    const cx = -uz, cz = ux, lr = sn.cL - sn.cR;
    this.t += dt;
    if (find > 0.08 && this.mode !== "decide" && this.mode !== "trail" && (!this.trailDone || now - this.trailDone > 15)) { this.mode = "decide"; this.dEnd = now + exg(3.2, 0.5, 1, r); this.wp = null; }
    if (this.mode === "decide") {
      if (!this.wp || arrived) { const dx = range(-0.4, 0.4, r), dz = range(-0.4, 0.4, r); this.wp = { x: pos.x + dx, z: pos.z + dz }; }
      this.walk = this.wp;
      if (now > this.dEnd) { this.tdir = f.trailDirection(pos.x, pos.z); this.mode = this.tdir ? "trail" : "cast"; this.wp = null; }
      end(0.4, 0.15, false);
      return;
    }
    if (this.mode === "trail") {
      if (!this.wp || arrived) { const d = f.trailDirection(pos.x, pos.z, this.tdir ?? undefined); if (!d || keep < 0.03) { this.mode = "cast"; this.trailDone = now; this.wp = null; } else { this.tdir = d; this.wp = { x: pos.x + d.x * 1.5, z: pos.z + d.z * 1.5 }; } }
      this.walk = this.wp;
      end(0.9, 0.3, this.t > 24);
      return;
    }
    const whiff = now - sn.whiffT < 0.9;
    if (whiff && this.mode !== "surge") { this.mode = "surge"; this.wp = null; this.amp = 0.8; }
    if (!whiff && this.mode === "surge") { this.mode = "cast"; this.wp = null; }
    if (!this.wp || arrived) {
      if (this.mode === "surge") { const lat = Math.min(0.8, Math.max(-0.8, lr * 40)); this.wp = { x: pos.x + ux * 1.3 + cx * -lat, z: pos.z + uz * 1.3 + cz * -lat }; }
      else { this.side = -this.side; this.amp = Math.min(this.amp * 1.35, 3.2); this.wp = { x: pos.x + cx * (this.side * this.amp) + ux * 0.25, z: pos.z + cz * (this.side * this.amp) + uz * 0.25 }; }
    }
    this.walk = this.wp;
    end(this.mode === "surge" ? 0.9 : 0.6, 0.25, (now - sn.whiffT > 9 && this.t > 6) || this.t > 24);
  }
}

describe("sniffing and tracking on a host's stream", () => {
  it("match the yard's sniff clock and tracking to the bit", () => {
    let modes = new Set<string>(), dones = 0, sniffs = 0, whiffs = 0, compared = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const f = new OdourField({ rng: seededRng(seed), wind: 0.6 + seed * 0.1 });
      const srcs = [{ id: 0, x: -3, z: -2, strength: 1 }];
      // a footprint trail the dog will cross, laid before the run
      for (let k = 0; k < 20; k++) f.deposit(-4 + k * 0.4, 1 + Math.sin(k) * 0.2, 0.5, k * 0.5);
      const ra = seededRng(100 + seed), rb = seededRng(100 + seed);
      const lib = new Sniffer({ rng: seededRng(9) }), yard = new YardSniff();
      lib.setRates(6, 1);
      const tl = new Tracker({ rng: seededRng(9) });
      tl.startWith(rb);
      const ty = new YardTrack(ra);
      let pos = { x: 1, z: 1.4 }, yaw = 0.3;
      const read = (x: number, z: number) => f.concentration(x, z);
      for (let k = 0; k < 1800; k++) {
        const now = 10 + k / 60, dt = 1 / 60;
        f.step(dt, srcs);
        const nose = { x: pos.x + Math.sin(yaw) * 0.3, z: pos.z + Math.cos(yaw) * 0.3 }, side = { x: Math.cos(yaw) * 0.03, z: -Math.sin(yaw) * 0.03 };
        const dueY = yard.tick(ra, dt, now, true, read, nose, side);
        const dueL = lib.clockWith(rb, dt, true);
        expect(dueL).toBe(dueY);
        if (dueL) { sniffs++; if (lib.take(now, read(nose.x + side.x, nose.z + side.z), read(nose.x - side.x, nose.z - side.z))) whiffs++; }
        const st = lib.state();
        expect([st.left, st.right, st.conc, st.mean, st.whiffT, st.inBout]).toEqual([yard.cL, yard.cR, yard.c, yard.mean, yard.whiffT, yard.inBout]);
        const find = Math.max(f.groundConcentration(pos.x, pos.z), f.groundConcentration(nose.x, nose.z)), keep = f.groundConcentration(pos.x, pos.z);
        const arrived = k % 37 === 0;
        ty.step(ra, f, yard, dt, now, pos, yaw, arrived, find, keep);
        const s = tl.stepWith(rb, f, lib, dt, now, pos, yaw, arrived, { find, keep });
        expect(s.mode).toBe(ty.mode);
        expect(s.waypoint).toEqual(ty.walk);
        expect([s.speed, s.stopDist, s.done, s.changed]).toEqual([ty.speed, ty.stop, ty.done, ty.changed]);
        if (s.done) dones++;
        modes.add(s.mode);
        compared++;
        if (s.waypoint) { const dx = s.waypoint.x - pos.x, dz = s.waypoint.z - pos.z, l = Math.hypot(dx, dz); if (l > 0.05) { pos = { x: pos.x + (dx / l) * 0.9 * dt, z: pos.z + (dz / l) * 0.9 * dt }; yaw = Math.atan2(dx, dz); } }
        expect(ra()).toBe(rb());
      }
      f.free(); lib.free(); tl.free();
    }
    expect(compared).toBe(6 * 1800);
    expect(dones).toBeGreaterThan(0);
    expect(sniffs).toBeGreaterThan(100);
    expect(whiffs).toBeGreaterThan(5);
    expect([...modes].sort()).toEqual(["cast", "decide", "surge", "trail"]);
  });

  it("a lost trail turns to casting with no waypoint that step", () => {
    const f = new OdourField({ rng: seededRng(1) });
    for (let k = 0; k < 12; k++) f.deposit(k * 0.3, 0, 0.5, k);
    const sn = new Sniffer({ rng: seededRng(2) });
    const t = new Tracker({ rng: seededRng(3) });
    const r = seededRng(4);
    t.startWith(r);
    let s = t.stepWith(r, f, sn, 1 / 60, 20, { x: 1.5, z: 0 }, 0, false, { find: 1, keep: 1 });
    expect(s.mode).toBe("decide");
    for (let k = 0; k < 600 && s.mode === "decide"; k++) s = t.stepWith(r, f, sn, 1 / 60, 20 + k / 60, { x: 1.5, z: 0 }, 0, false, { find: 1, keep: 1 });
    expect(s.mode).toBe("trail");
    // the step that ends the decision still walks to the deciding waypoint
    expect(s.waypoint).not.toBeNull();
    expect(s.speed).toBe(0.4);
    s = t.stepWith(r, f, sn, 1 / 60, 40, { x: 1.5, z: 0 }, 0, true, { find: 0, keep: 0 });
    expect(s.mode).toBe("cast");
    expect(s.waypoint).toBeNull();
    s = t.stepWith(r, f, sn, 1 / 60, 40.02, { x: 1.5, z: 0 }, 0, false, { find: 0, keep: 0 });
    expect(s.mode).toBe("cast");
    expect(s.waypoint).not.toBeNull();
  });

  it("a throwing stream leaves the clock and the tracker as they were", () => {
    const sn = new Sniffer({ rng: seededRng(2) });
    const bad = () => { throw new Error("no draw"); };
    expect(() => sn.clockWith(bad, 1 / 60, true)).toThrow("no draw");
    expect(sn.state().inBout).toBe(0);
    const r = seededRng(5), r2 = seededRng(5);
    const sn2 = new Sniffer({ rng: seededRng(2) });
    for (let k = 0; k < 300; k++) expect(sn.clockWith(r, 1 / 60, true)).toBe(sn2.clockWith(r2, 1 / 60, true));
    // a tracker deciding over a trail: a throw on its waypoint draws leaves it where it was
    const f = new OdourField({ rng: seededRng(1) });
    for (let k = 0; k < 12; k++) f.deposit(k * 0.3, 0, 0.5, k);
    const mk = () => { const t = new Tracker({ rng: seededRng(3) }); const q = seededRng(4); t.startWith(q); t.stepWith(q, f, sn2, 1 / 60, 20, { x: 1.5, z: 0 }, 0, false, { find: 1, keep: 1 }); return [t, q] as const; };
    const [a, qa] = mk(), [b, qb] = mk();
    expect(() => a.startWith(bad)).toThrow("no draw");
    expect(() => a.stepWith(bad, f, sn2, 1 / 60, 20.1, { x: 1.5, z: 0 }, 0, true, { find: 1, keep: 1 })).toThrow("no draw");
    for (let k = 0; k < 400; k++) {
      const now = 20.1 + k / 60, arrived = k % 20 === 19;
      expect(a.stepWith(qa, f, sn2, 1 / 60, now, { x: 1.5, z: 0 }, 0, arrived, { find: 1, keep: 1 })).toEqual(b.stepWith(qb, f, sn2, 1 / 60, now, { x: 1.5, z: 0 }, 0, arrived, { find: 1, keep: 1 }));
    }
  });
});
