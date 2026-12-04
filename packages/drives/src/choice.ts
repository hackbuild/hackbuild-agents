/**
 * Behaviour choice: options scored from the drives, sampled among the best
 * with a reason kept for each decision, and goal boosts that favour one.
 */

import { assertReady } from "./load.js";
import * as w from "./wasm/drives.js";
import { opt, PKG, type Rng, seedFrom } from "./common.js";

/** Why a decision went the way it did: held the current act, took the top score, sampled, switched reactively, forced, argmax, or a pending switch fired. */
export type Reason = "hold" | "top" | "sampled" | "reactive" | "forced" | "argmax" | "fired";
const REASONS: Reason[] = ["hold", "top", "sampled", "reactive", "forced", "argmax", "fired"];

/** One option with its utility, for callers that keep options as a list. */
export interface Option<B extends string = string> {
  id: B;
  utility: number;
  /** cannot wait for the dwell: switches after a short latency */
  reactive?: boolean;
}

/** The result of one `Chooser.update`: the current act, any pending switch, the reason and a why sentence. */
export interface Decision<B extends string = string> {
  current: B;
  switched: boolean;
  pending: { id: B; at: number; latency: number } | null;
  reason: Reason;
  /** the option the reason is about */
  id: B;
  utility: number;
  best: B;
  bestUtility: number;
  /** sampling probability of `id` when a sample was drawn, else NaN */
  probability: number;
  why: string;
  /** every option's utility at this update, for logging */
  utilities: Record<B, number>;
}

/** Options of a `Chooser`: the injected rng, the option names, and the softmax, commitment and latency settings. */
export interface ChooserOptions<B extends string> {
  /** the random source; seededRng(n) gives the same run every time */
  rng: Rng;
  /** the acts it chooses between */
  options: readonly B[];
  /** the act it starts in (default the first) */
  start?: B;
  /** softmax temperature (default 0.06) */
  temperature?: number;
  /** bonus on the current act while not done (default 0.12) */
  commitment?: number;
  /** how long an act is held before it looks again: ex-Gaussian mean, seconds (default 5) */
  dwellMu?: number;
  /** the dwell's long tail, seconds (default 7) */
  dwellTau?: number;
  /** reaction latency to a better option: ex-Gaussian mean, seconds (default 0.3) */
  reactMu?: number;
  /** the latency's tail, seconds (default 0.3) */
  reactTau?: number;
  /** a reactive switch needs a score this much above the current act's (default 0.05) */
  reactMargin?: number;
  /** false gives argmax with hysteresis (the canned path) */
  sample?: boolean;
  /** false removes latencies and draws a fixed dwell (the canned path) */
  noise?: boolean;
  /** a factor on the latency mean, for a personality's reactivity (default 1) */
  reactScale?: number;
}

/** The settings `Chooser.configure` replaces: the options without the stream and the option list. */
export type ChooserConfig = Omit<ChooserOptions<string>, "rng" | "options" | "start">;

const cfgArray = (o: ChooserConfig) =>
  Float64Array.from([o.temperature, o.commitment, o.dwellMu, o.dwellTau, o.reactMu, o.reactTau, o.reactMargin, o.sample, o.noise, o.reactScale].map(opt));

/** Softmax with commitment and reactive latencies; every decision has a why. */
export class Chooser<B extends string> {
  readonly inner: w.Chooser;
  readonly options: readonly B[];
  private index: Map<B, number>;
  private u: Float64Array;
  private r: Uint8Array;
  constructor(o: ChooserOptions<B>) {
    assertReady(PKG);
    this.options = o.options;
    this.index = new Map(o.options.map((b, i) => [b, i]));
    const start = o.start === undefined ? 0 : (this.index.get(o.start) ?? -1);
    if (start < 0) throw new Error(`${PKG}: start option ${String(o.start)} is not in the list`);
    this.inner = new w.Chooser(
      [...o.options],
      cfgArray(o),
      seedFrom(o.rng),
      start,
    );
    this.u = new Float64Array(o.options.length);
    this.r = new Uint8Array(o.options.length);
  }
  get current(): B {
    return this.options[this.inner.current] as B;
  }
  /** The executor reports the current act finished. */
  markDone(): void {
    this.inner.markDone();
  }
  get done(): boolean {
    return this.inner.isDone;
  }
  /** Switches now (a cue, a command); the done flag resets and a new dwell is drawn. */
  set(id: B, now: number): void {
    this.inner.set(this.need(id), now);
  }
  private need(id: B): number {
    const i = this.index.get(id);
    if (i === undefined) throw new Error(`${PKG}: no option named ${String(id)}`);
    return i;
  }
  /** Replaces the settings; the stream, options and state stay. Settings left out go back to their defaults. */
  configure(o: ChooserConfig): void {
    this.inner.configure(cfgArray(o));
  }
  /** Switches now drawing the dwell from `rng`, a stream the host shares with its other systems. */
  setWith(rng: Rng, id: B, now: number): void {
    this.inner.setWith(this.need(id), now, rng);
  }
  /** Drops a pending switch; the current act holds. */
  cancel(): void {
    this.inner.cancel();
  }
  private load(utilities: Partial<Record<B, number>>, reactive: Iterable<B>, forced?: B): number {
    this.u.fill(0);
    this.r.fill(0);
    for (const [k, v] of Object.entries(utilities) as [B, number][]) {
      const i = this.index.get(k);
      if (i !== undefined) this.u[i] = Number.isFinite(v) ? Math.max(0, v) : 0;
    }
    for (const k of reactive) this.r[this.need(k)] = 1;
    return forced === undefined ? -1 : this.need(forced);
  }
  /** One update. Options missing from `utilities` score 0. */
  update(now: number, utilities: Partial<Record<B, number>>, reactive: Iterable<B> = [], forced?: B): Decision<B> {
    const f = this.load(utilities, reactive, forced);
    return this.decode(this.inner.update(now, this.u, this.r, f));
  }
  /**
   * `update` drawing from `rng` instead of the chooser's own stream, in the
   * order the sample, the dwell, then the latency. If `rng` throws, the
   * chooser is left as it was and the error is rethrown.
   */
  updateWith(rng: Rng, now: number, utilities: Partial<Record<B, number>>, reactive: Iterable<B> = [], forced?: B): Decision<B> {
    const f = this.load(utilities, reactive, forced);
    return this.decode(this.inner.updateWith(now, this.u, this.r, f, rng));
  }
  private decode(d: Float64Array): Decision<B> {
    const g = (i: number) => d[i] as number;
    const name = (i: number) => this.options[i] as B;
    return {
      current: name(g(0)),
      switched: g(1) === 1,
      pending: g(2) >= 0 ? { id: name(g(2)), at: g(3), latency: g(10) } : null,
      reason: REASONS[g(4)] as Reason,
      id: name(g(5)),
      utility: g(6),
      best: name(g(7)),
      bestUtility: g(8),
      probability: g(9),
      why: this.inner.why,
      utilities: Object.fromEntries(this.options.map((b, i) => [b, this.u[i] as number])) as Record<B, number>,
    };
  }
  /** When the chooser samples again; setting it moves the next look. */
  get dwellUntil(): number {
    return this.inner.dwellUntil;
  }
  set dwellUntil(t: number) {
    this.inner.dwellUntil = t;
  }
  setTemperature(t: number, commitment: number): void {
    this.inner.setTemperature(t, commitment);
  }
  /** Frees the wasm memory now, before the garbage collector would; the object is unusable after. */
  free(): void {
    this.inner.free();
  }
}

/**
 * A goal set by a slow deliberation (a language model, a planner): adds a
 * bonus to one option's utility until it expires. Model agnostic.
 */
export class GoalBoost<B extends string> {
  private goal: { id: B; until: number; why: string } | null = null;
  constructor(readonly bonus = 0.35) {}
  set(id: B, now: number, seconds: number, why: string): void {
    this.goal = { id, until: now + seconds, why };
  }
  /** The goal in force at `now` (its act, when it expires, why), or null once it expired. */
  current(now: number): { id: B; until: number; why: string } | null {
    if (this.goal && this.goal.until < now) this.goal = null;
    return this.goal;
  }
  apply(now: number, u: Partial<Record<B, number>>): Partial<Record<B, number>> {
    const g = this.current(now);
    if (g && u[g.id] !== undefined) u[g.id] = (u[g.id] as number) + this.bonus;
    return u;
  }
}
