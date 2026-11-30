/**
 * Cue learning: a cue to action value table updated by reward through an
 * eligibility trace, with offers of actions the learner has not tried.
 */

import { assertReady } from "./load.js";
import * as w from "./wasm/drives.js";
import { opt, PKG, type Rng, seedFrom } from "./common.js";
import { load } from "./index.js";

/** What a `CueLearner` did on a cue: ignored it, did nothing it knows, or did an act (offered or cued) after a latency. */
export type CueResponse<A extends string> = { kind: "ignored"; latency: number } | { kind: "none"; latency: number } | { kind: "act"; action: A; offered: boolean; latency: number };

/** Options of a `CueLearner`: the injected rng, the action names, learning rates and the non compliance settings. */
export interface LearnerOptions<A extends string> {
  /** the random source; seededRng(n) gives the same run every time */
  rng: Rng;
  /** the acts a cue can call */
  actions: readonly A[];
  /** learning rate (default 0.35) */
  alpha?: number;
  /** associability rate: how fast attention to a cue follows its surprise (default 0.3) */
  theta?: number;
  /** eligibility trace time constant: how long after a cue a reward still credits it, seconds (default 1.2) */
  traceSeconds?: number;
  /** inhibition decay per minute (default 0.06) */
  inhibitionDecay?: number;
  /** how fast rewarded acts get offered unasked (default 0.5) */
  offerRate?: number;
  /** base non compliance (default 0.25) */
  ignore?: number;
  /** latency from cue to act: ex-Gaussian mean, seconds (default 0.45) */
  cueMu?: number;
  /** the latency's tail, seconds (default 0.45) */
  cueTau?: number;
  /** false removes non compliance and latency (the canned path) */
  noise?: boolean;
}

/** The versioned learner state that `CueLearner.toJSON` writes and `CueLearner.load` reads. */
export interface LearnerState<A extends string> {
  ver: 1;
  cues: Record<string, { w: Record<A, number>; n: Record<A, number>; associability: number }>;
  offer: Record<A, number>;
}

/** Cue learning with associability, eligibility traces and decaying inhibition. */
export class CueLearner<A extends string> {
  readonly inner: w.CueLearner;
  readonly actions: readonly A[];
  private index: Map<A, number>;
  constructor(o: LearnerOptions<A>) {
    assertReady(PKG);
    this.actions = o.actions;
    this.index = new Map(o.actions.map((a, i) => [a, i]));
    this.inner = new w.CueLearner(
      o.actions.length,
      Float64Array.from([o.alpha, o.theta, o.traceSeconds, o.inhibitionDecay, o.offerRate, o.ignore, o.cueMu, o.cueTau, o.noise].map(opt)),
      seedFrom(o.rng),
    );
  }
  private need(a: A): number {
    const i = this.index.get(a);
    if (i === undefined) throw new Error(`${PKG}: no action named ${String(a)}`);
    return i;
  }
  respond(cue: string, now: number, o: { distraction?: number; trainability?: number; watched?: boolean; offerable?: A[] } = {}): CueResponse<A> {
    const off = new Uint8Array(this.actions.length);
    if (o.offerable) for (const a of o.offerable) off[this.need(a)] = 1;
    else off.fill(1);
    const r = this.inner.respond(cue, now, o.distraction ?? 0, o.trainability ?? 0, o.watched ?? true, off);
    const g = (i: number) => r[i] as number;
    if (g(0) === 0) return { kind: "ignored", latency: g(3) };
    if (g(0) === 1) return { kind: "none", latency: g(3) };
    return { kind: "act", action: this.actions[g(1)] as A, offered: g(2) === 1, latency: g(3) };
  }
  markDone(action: A, now: number): void {
    this.inner.markDone(this.need(action), now);
  }
  offerTrick(action: A, now: number): void {
    this.inner.offerTrick(this.need(action), now);
  }
  reward(r: number, now: number, trainability = 0): { cue: string | null; action: A; value: number; credit: number } | null {
    const x = this.inner.reward(r, now, trainability);
    if (!x.length) return null;
    const cues = this.inner.cues();
    const c = x[0] as number;
    return { cue: c >= 0 ? (cues[c] ?? null) : null, action: this.actions[x[1] as number] as A, value: x[2] as number, credit: x[3] as number };
  }
  decay(dt: number): void {
    this.inner.decay(dt);
  }
  value(cue: string, action: A): number {
    const c = this.inner.cueIndex(cue);
    return c < 0 ? 0 : this.inner.value(c, this.need(action));
  }
  /** Sets a prior: excitation `w` for a cue and action. */
  prior(cue: string, action: A, wgt: number): void {
    const c = this.inner.ensure(cue);
    const a = this.need(action);
    this.inner.setWeight(c, a, wgt, this.inner.inhibition(c, a));
  }
  setOffer(action: A, v: number): void {
    this.inner.setOffer(this.need(action), v);
  }
  toJSON(): LearnerState<A> {
    const cues: LearnerState<A>["cues"] = {};
    this.inner.cues().forEach((name, c) => {
      const wv = {} as Record<A, number>;
      const nv = {} as Record<A, number>;
      this.actions.forEach((a, i) => {
        wv[a] = this.inner.excitation(c, i);
        nv[a] = this.inner.inhibition(c, i);
      });
      cues[name] = { w: wv, n: nv, associability: this.inner.associability(c) };
    });
    const offer = Object.fromEntries(this.actions.map((a, i) => [a, this.inner.offer(i)])) as Record<A, number>;
    return { ver: 1, cues, offer };
  }
  load(s: LearnerState<A>): void {
    if (s.ver !== 1) throw new Error(`${PKG}: learner state version ${String(s.ver)} is not 1`);
    for (const [name, row] of Object.entries(s.cues)) {
      const c = this.inner.ensure(name);
      this.actions.forEach((a, i) => this.inner.setWeight(c, i, row.w[a] ?? 0, row.n[a] ?? 0));
      this.inner.setAssociability(c, row.associability);
    }
    this.actions.forEach((a, i) => this.inner.setOffer(i, s.offer[a] ?? 0.15));
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}
