//! wasm-bindgen surface. Decisions and responses come back as small
//! number arrays; the TypeScript package names their fields.

use crate::chooser::{Chooser as Ch, ChooserConfig, Decision, Reason};
use crate::drives::Drives as Dr;
use crate::golden;
use crate::learn::{CueLearner as Cl, LearnConfig, Response};
use crate::memory::MemoryStream as Ms;
use crate::sleep::{Sleep as Sl, SleepConfig, body_clock};
use wasm_bindgen::prelude::*;

fn o(opts: &[f64], i: usize, v: f64) -> f64 {
    opts.get(i).copied().filter(|x| x.is_finite()).unwrap_or(v)
}

#[wasm_bindgen(js_name = goldenTrace)]
pub fn golden_trace(seed: u32) -> Vec<f64> {
    golden::trace(seed)
}

#[wasm_bindgen(js_name = bodyClock)]
pub fn body_clock_js(h: f64) -> f64 {
    body_clock(h)
}

#[wasm_bindgen]
pub struct Drives(Dr);

#[wasm_bindgen]
impl Drives {
    #[wasm_bindgen(constructor)]
    pub fn new(weights: Vec<f64>, n: f64, m: f64, gain: f64) -> Drives {
        Drives(Dr::new(weights, n, m, gain))
    }
    pub fn values(&self) -> Vec<f64> {
        self.0.values.clone()
    }
    #[wasm_bindgen(js_name = setValues)]
    pub fn set_values(&mut self, v: &[f64]) {
        for (a, b) in self.0.values.iter_mut().zip(v) {
            *a = b.clamp(0.0, 1.0);
        }
    }
    pub fn distance(&self, h: &[f64]) -> f64 {
        self.0.distance(h)
    }
    #[wasm_bindgen(js_name = rewardOf)]
    pub fn reward_of(&self, effect: &[f64], scale: f64) -> f64 {
        self.0.reward_of(effect, scale)
    }
    pub fn grow(&mut self, dt: f64, rates: &[f64]) {
        self.0.grow(dt, rates);
    }
    #[wasm_bindgen(js_name = setShape)]
    pub fn set_shape(&mut self, n: f64, m: f64, gain: f64) {
        self.0.n = n;
        self.0.m = m;
        self.0.gain = gain;
    }
}

fn reason_index(r: Reason) -> f64 {
    match r {
        Reason::Hold => 0.0,
        Reason::Top => 1.0,
        Reason::Sampled => 2.0,
        Reason::Reactive => 3.0,
        Reason::Forced => 4.0,
        Reason::Argmax => 5.0,
        Reason::Fired => 6.0,
    }
}

fn chooser_config(opts: &[f64]) -> ChooserConfig {
    let d = ChooserConfig::default();
    ChooserConfig {
        temperature: o(opts, 0, d.temperature),
        commitment: o(opts, 1, d.commitment),
        dwell_mu: o(opts, 2, d.dwell_mu),
        dwell_tau: o(opts, 3, d.dwell_tau),
        react_mu: o(opts, 4, d.react_mu),
        react_tau: o(opts, 5, d.react_tau),
        react_margin: o(opts, 6, d.react_margin),
        sample: o(opts, 7, 1.0) != 0.0,
        noise: o(opts, 8, 1.0) != 0.0,
        react_scale: o(opts, 9, d.react_scale),
    }
}

#[wasm_bindgen]
pub struct Chooser {
    inner: Ch,
    why: String,
}

#[wasm_bindgen]
impl Chooser {
    /// `opts`: temperature, commitment, dwell mu, dwell tail, react mu, react tail, react margin, sample (0 or 1), noise (0 or 1), react scale.
    #[wasm_bindgen(constructor)]
    pub fn new(
        names: Vec<String>,
        opts: &[f64],
        seed: u32,
        start: usize,
    ) -> Result<Chooser, JsError> {
        if start >= names.len() {
            return Err(JsError::new("start option out of range"));
        }
        Ok(Chooser {
            inner: Ch::new(names, chooser_config(opts), seed, start),
            why: String::new(),
        })
    }
    /// `[current, switched, pending option or -1, pending at, reason,
    /// option, utility, best, best utility, probability, latency]`;
    /// reasons 0 hold, 1 top, 2 sampled, 3 reactive, 4 forced, 5 argmax, 6 fired.
    pub fn update(
        &mut self,
        now: f64,
        utilities: &[f64],
        reactive: &[u8],
        forced: i32,
    ) -> Result<Vec<f64>, JsError> {
        if utilities.len() != reactive.len() {
            return Err(JsError::new("one reactive flag per utility"));
        }
        let r: Vec<bool> = reactive.iter().map(|&x| x != 0).collect();
        let f = if forced >= 0 {
            Some(forced as usize)
        } else {
            None
        };
        let d = self.inner.update(now, utilities, &r, f);
        Ok(self.pack(d))
    }
    fn pack(&mut self, d: Decision) -> Vec<f64> {
        self.why = d.why.clone();
        let (po, pa, pl) = d.pending.map_or((-1.0, f64::NAN, f64::NAN), |p| {
            (p.option as f64, p.at, p.latency)
        });
        vec![
            d.current as f64,
            f64::from(u8::from(d.switched)),
            po,
            pa,
            reason_index(d.reason),
            d.option as f64,
            d.utility,
            d.best as f64,
            d.best_utility,
            d.probability,
            pl,
        ]
    }
    /// Replaces the settings; same layout as the constructor's `opts`.
    pub fn configure(&mut self, opts: &[f64]) {
        self.inner.cfg = chooser_config(opts);
    }
    /// `update` drawing from the caller's stream: `draw()` returns a number in [0, 1).
    /// If `draw` throws, the chooser is left as it was and the error comes back.
    #[wasm_bindgen(js_name = updateWith)]
    pub fn update_with(
        &mut self,
        now: f64,
        utilities: &[f64],
        reactive: &[u8],
        forced: i32,
        draw: &Draw,
    ) -> Result<Vec<f64>, JsValue> {
        if utilities.len() != reactive.len() {
            return Err(JsError::new("one reactive flag per utility").into());
        }
        if utilities.len() != self.inner.len() {
            return Err(JsError::new("one utility per option").into());
        }
        let r: Vec<bool> = reactive.iter().map(|&x| x != 0).collect();
        let f = usize::try_from(forced).ok();
        let d = with_draw(&mut self.inner, draw, |c, g| {
            c.update_with(now, utilities, &r, f, g)
        })?;
        Ok(self.pack(d))
    }
    /// `set` drawing the dwell from the caller's stream.
    #[wasm_bindgen(js_name = setWith)]
    pub fn set_with(&mut self, option: usize, now: f64, draw: &Draw) -> Result<(), JsValue> {
        if option >= self.inner.len() {
            return Err(JsError::new("option out of range").into());
        }
        with_draw(&mut self.inner, draw, |c, g| c.set_with(option, now, g))
    }
    /// Drops a pending switch.
    pub fn cancel(&mut self) {
        self.inner.cancel();
    }
    #[wasm_bindgen(setter, js_name = dwellUntil)]
    pub fn set_dwell_until(&mut self, t: f64) {
        self.inner.set_dwell_until(t);
    }
    #[wasm_bindgen(getter)]
    pub fn why(&self) -> String {
        self.why.clone()
    }
    #[wasm_bindgen(getter)]
    pub fn current(&self) -> usize {
        self.inner.current()
    }
    #[wasm_bindgen(js_name = markDone)]
    pub fn mark_done(&mut self) {
        self.inner.mark_done();
    }
    #[wasm_bindgen(getter, js_name = isDone)]
    pub fn is_done(&self) -> bool {
        self.inner.is_done()
    }
    pub fn set(&mut self, option: usize, now: f64) -> Result<(), JsError> {
        if option >= self.inner.len() {
            return Err(JsError::new("option out of range"));
        }
        self.inner.set(option, now);
        Ok(())
    }
    #[wasm_bindgen(getter, js_name = dwellUntil)]
    pub fn dwell_until(&self) -> f64 {
        self.inner.dwell_until()
    }
    #[wasm_bindgen(js_name = setTemperature)]
    pub fn set_temperature(&mut self, t: f64, commitment: f64) {
        self.inner.cfg.temperature = t;
        self.inner.cfg.commitment = commitment;
    }
}

fn learn_config(opts: &[f64]) -> LearnConfig {
    let d = LearnConfig::default();
    LearnConfig {
        alpha: o(opts, 0, d.alpha),
        theta: o(opts, 1, d.theta),
        trace_seconds: o(opts, 2, d.trace_seconds),
        inhibition_decay: o(opts, 3, d.inhibition_decay),
        offer_rate: o(opts, 4, d.offer_rate),
        ignore: o(opts, 5, d.ignore),
        cue_mu: o(opts, 6, d.cue_mu),
        cue_tau: o(opts, 7, d.cue_tau),
        noise: o(opts, 8, 1.0) != 0.0,
        refusals: o(opts, 9, 1.0) != 0.0,
    }
}

fn response_vec(r: Response, lat: f64) -> Vec<f64> {
    match r {
        Response::Ignored => vec![0.0, -1.0, 0.0, lat],
        Response::None => vec![1.0, -1.0, 0.0, lat],
        Response::Act { action, offered } => {
            vec![2.0, action as f64, f64::from(u8::from(offered)), lat]
        }
    }
}

#[wasm_bindgen]
pub struct CueLearner(Cl);

#[wasm_bindgen]
impl CueLearner {
    /// `opts`: alpha, theta, trace seconds, inhibition decay, offer rate, ignore, cue mu, cue tail, noise (0 or 1), refusals (0 or 1).
    #[wasm_bindgen(constructor)]
    pub fn new(actions: usize, opts: &[f64], seed: u32) -> CueLearner {
        CueLearner(Cl::new(actions, learn_config(opts), seed))
    }
    /// Replaces the settings; same layout as the constructor's `opts`.
    pub fn configure(&mut self, opts: &[f64]) {
        self.0.cfg = learn_config(opts);
    }
    /// `ensure` drawing a new cue's weights from the caller's stream.
    #[wasm_bindgen(js_name = ensureWith)]
    pub fn ensure_with(&mut self, cue: &str, draw: &Draw) -> Result<usize, JsValue> {
        with_draw(&mut self.0, draw, |l, g| l.ensure_with(cue, g))
    }
    /// `respond` drawing from the caller's stream; a throw leaves the learner as it was.
    #[wasm_bindgen(js_name = respondWith)]
    #[allow(clippy::too_many_arguments)]
    pub fn respond_with(
        &mut self,
        cue: &str,
        now: f64,
        distraction: f64,
        trainability: f64,
        watched: bool,
        offerable: &[u8],
        draw: &Draw,
    ) -> Result<Vec<f64>, JsValue> {
        if offerable.len() != self.0.actions() {
            return Err(JsError::new("one offerable flag per action").into());
        }
        let off: Vec<bool> = offerable.iter().map(|&x| x != 0).collect();
        let (r, lat) = with_draw(&mut self.0, draw, |l, g| {
            l.respond_with(cue, now, distraction, trainability, watched, &off, g)
        })?;
        Ok(response_vec(r, lat))
    }
    /// An action sampled from the offer history among `allowed`, drawing from the caller's stream; -1 when none is allowed.
    #[wasm_bindgen(js_name = sampleOfferWith)]
    pub fn sample_offer_with(&mut self, allowed: &[u8], draw: &Draw) -> Result<i32, JsValue> {
        if allowed.len() != self.0.actions() {
            return Err(JsError::new("one allowed flag per action").into());
        }
        let al: Vec<bool> = allowed.iter().map(|&x| x != 0).collect();
        let a = with_draw(&mut self.0, draw, |l, g| l.sample_offer_with(&al, g))?;
        Ok(a.map_or(-1, |x| x as i32))
    }
    /// Every cue's row in `cues()` order, each excitation per action, inhibition per action and
    /// associability, then the offer per action.
    pub fn table(&self) -> Vec<f64> {
        let n = self.0.actions();
        let mut out = Vec::with_capacity(self.0.cues().len() * (2 * n + 1) + n);
        for c in 0..self.0.cues().len() {
            out.extend((0..n).map(|a| self.0.excitation(c, a)));
            out.extend((0..n).map(|a| self.0.inhibition(c, a)));
            out.push(self.0.associability(c));
        }
        out.extend((0..n).map(|a| self.0.offer(a)));
        out
    }
    pub fn ensure(&mut self, cue: &str) -> usize {
        self.0.ensure(cue)
    }
    #[wasm_bindgen(js_name = cueIndex)]
    pub fn cue_index(&self, cue: &str) -> i32 {
        self.0.cue_index(cue).map_or(-1, |i| i as i32)
    }
    pub fn cues(&self) -> Vec<String> {
        self.0.cues().to_vec()
    }
    /// `[kind, action, offered, latency]`; kind 0 ignored, 1 none, 2 act.
    pub fn respond(
        &mut self,
        cue: &str,
        now: f64,
        distraction: f64,
        trainability: f64,
        watched: bool,
        offerable: &[u8],
    ) -> Vec<f64> {
        let off: Vec<bool> = offerable.iter().map(|&x| x != 0).collect();
        let (r, lat) = self
            .0
            .respond(cue, now, distraction, trainability, watched, &off);
        response_vec(r, lat)
    }
    #[wasm_bindgen(js_name = markDone)]
    pub fn mark_done(&mut self, action: usize, now: f64) {
        self.0.mark_done(action, now);
    }
    #[wasm_bindgen(js_name = offerTrick)]
    pub fn offer_trick(&mut self, action: usize, now: f64) {
        self.0.offer_trick(action, now);
    }
    /// `[cue or -1, action, value, credit, value before, age]` or empty when nothing was eligible.
    pub fn reward(&mut self, r: f64, now: f64, trainability: f64) -> Vec<f64> {
        self.0.reward(r, now, trainability).map_or(Vec::new(), |c| {
            vec![
                c.cue.map_or(-1.0, |x| x as f64),
                c.action as f64,
                c.value,
                c.credit,
                c.before,
                c.age,
            ]
        })
    }
    pub fn decay(&mut self, dt: f64) {
        self.0.decay(dt);
    }
    pub fn value(&self, cue: usize, action: usize) -> f64 {
        self.0.value(cue, action)
    }
    pub fn excitation(&self, cue: usize, action: usize) -> f64 {
        self.0.excitation(cue, action)
    }
    pub fn inhibition(&self, cue: usize, action: usize) -> f64 {
        self.0.inhibition(cue, action)
    }
    pub fn associability(&self, cue: usize) -> f64 {
        self.0.associability(cue)
    }
    pub fn offer(&self, action: usize) -> f64 {
        self.0.offer(action)
    }
    #[wasm_bindgen(js_name = setWeight)]
    pub fn set_weight(&mut self, cue: usize, action: usize, w: f64, n: f64) {
        self.0.set_weight(cue, action, w, n);
    }
    #[wasm_bindgen(js_name = setAssociability)]
    pub fn set_associability(&mut self, cue: usize, a: f64) {
        self.0.set_associability(cue, a);
    }
    #[wasm_bindgen(js_name = setOffer)]
    pub fn set_offer(&mut self, action: usize, v: f64) {
        self.0.set_offer(action, v);
    }
}

/// A JS function that returns a uniform number in [0, 1): the host's own stream.
#[wasm_bindgen]
extern "C" {
    pub type Draw;
    #[wasm_bindgen(method, catch, js_name = call)]
    fn call_with(this: &Draw, ctx: &JsValue) -> Result<f64, JsValue>;
}

/// The host's stream. A throw is kept and later draws give 0.5, so the
/// step finishes; the caller then restores the state and rethrows.
struct JsDraw<'a>(&'a Draw, Option<JsValue>);
impl agent_rng::Rng for JsDraw<'_> {
    fn next_f64(&mut self) -> f64 {
        if self.1.is_some() {
            return 0.5;
        }
        match self.0.call_with(&JsValue::UNDEFINED) {
            Ok(v) => v,
            Err(e) => {
                self.1 = Some(e);
                0.5
            }
        }
    }
}

/// Runs `f` on the machine with the host's stream; on a throw the machine is put back as it was.
fn with_draw<S: Clone, T>(
    s: &mut S,
    draw: &Draw,
    f: impl FnOnce(&mut S, &mut JsDraw) -> T,
) -> Result<T, JsValue> {
    let saved = s.clone();
    let mut d = JsDraw(draw, None);
    let out = f(s, &mut d);
    match d.1 {
        Some(e) => {
            *s = saved;
            Err(e)
        }
        None => Ok(out),
    }
}

fn sleep_config(opts: &[f64]) -> SleepConfig {
    let d = SleepConfig::default();
    SleepConfig {
        up: o(opts, 0, d.up),
        down: o(opts, 1, d.down),
        nrem: o(opts, 2, d.nrem),
        rem: o(opts, 3, d.rem),
        wake: o(opts, 4, d.wake),
        enough: o(opts, 5, d.enough),
    }
}

#[wasm_bindgen]
pub struct Sleep(Sl);

#[wasm_bindgen]
impl Sleep {
    /// `opts`: up, down, nrem, rem, wake chance, enough.
    #[wasm_bindgen(constructor)]
    pub fn new(opts: &[f64], pressure: f64, seed: u32) -> Sleep {
        Sleep(Sl::new(sleep_config(opts), pressure, seed))
    }
    /// Replaces the config (same order as the constructor); NaN keeps the default.
    pub fn configure(&mut self, opts: &[f64]) {
        self.0.cfg = sleep_config(opts);
    }
    #[wasm_bindgen(getter, js_name = stageT)]
    pub fn stage_t(&self) -> f64 {
        self.0.stage_t()
    }
    #[wasm_bindgen(js_name = lieDownWith)]
    pub fn lie_down_with(&mut self, negative: bool, draw: &Draw) -> Result<(), JsValue> {
        with_draw(&mut self.0, draw, |s, d| s.lie_down_with(negative, d))
    }
    #[wasm_bindgen(js_name = stepWith)]
    pub fn step_with(
        &mut self,
        game_minutes: f64,
        clock: f64,
        negative: bool,
        draw: &Draw,
    ) -> Result<bool, JsValue> {
        with_draw(&mut self.0, draw, |s, d| {
            s.step_with(game_minutes, clock, negative, d)
        })
    }
    #[wasm_bindgen(getter)]
    pub fn pressure(&self) -> f64 {
        self.0.pressure
    }
    #[wasm_bindgen(setter)]
    pub fn set_pressure(&mut self, p: f64) {
        self.0.pressure = p.clamp(0.0, 1.0);
    }
    /// 0 awake, 1 onset, 2 nrem, 3 rem, 4 wake
    #[wasm_bindgen(getter)]
    pub fn stage(&self) -> u8 {
        self.0.stage().index()
    }
    #[wasm_bindgen(js_name = pressureStep)]
    pub fn pressure_step(&mut self, game_hours: f64, activity: f64) {
        self.0.pressure_step(game_hours, activity);
    }
    pub fn sleepiness(&self, hour: f64) -> f64 {
        self.0.sleepiness(hour)
    }
    pub fn fatigue(&self, hour: f64, running: bool) -> f64 {
        self.0.fatigue(hour, running)
    }
    #[wasm_bindgen(js_name = lieDown)]
    pub fn lie_down(&mut self, negative: bool) {
        self.0.lie_down(negative);
    }
    #[wasm_bindgen(js_name = wakeUp)]
    pub fn wake_up(&mut self) {
        self.0.wake_up();
    }
    pub fn step(&mut self, game_minutes: f64, hour: f64, negative: bool) -> bool {
        self.0.step(game_minutes, hour, negative)
    }
    pub fn sample(&mut self) {
        self.0.sample();
    }
    pub fn hypnogram(&self) -> Vec<u8> {
        self.0.hypnogram().iter().map(|s| s.index()).collect()
    }
    #[wasm_bindgen(js_name = wakeThreshold)]
    pub fn wake_threshold(&self) -> f64 {
        self.0.wake_threshold()
    }
}

#[wasm_bindgen]
pub struct MemoryStream(Ms);

#[wasm_bindgen]
impl MemoryStream {
    #[wasm_bindgen(constructor)]
    pub fn new(capacity: usize, decay: f64) -> MemoryStream {
        let mut m = Ms::new(capacity);
        if decay.is_finite() {
            m.decay = decay;
        }
        MemoryStream(m)
    }
    pub fn add(&mut self, text: &str, importance: f64, hour: f64) {
        self.0.add(text, importance, hour);
    }
    /// Indices into `texts()` of the best `k`, highest score first.
    pub fn retrieve(&self, hour: f64, cues: Vec<String>, k: usize) -> Vec<u32> {
        let c: Vec<&str> = cues.iter().map(String::as_str).collect();
        let items = self.0.items();
        self.0
            .retrieve(hour, &c, k)
            .into_iter()
            .map(|m| items.iter().position(|x| std::ptr::eq(x, m)).unwrap_or(0) as u32)
            .collect()
    }
    pub fn texts(&self) -> Vec<String> {
        self.0.items().iter().map(|m| m.text.clone()).collect()
    }
    /// `importance, hour` per memory, newest first.
    pub fn meta(&self) -> Vec<f64> {
        self.0
            .items()
            .iter()
            .flat_map(|m| [m.importance, m.hour])
            .collect()
    }
    #[wasm_bindgen(getter, js_name = pendingImportance)]
    pub fn pending_importance(&self) -> f64 {
        self.0.pending_importance
    }
    #[wasm_bindgen(setter, js_name = pendingImportance)]
    pub fn set_pending_importance(&mut self, v: f64) {
        self.0.pending_importance = v;
    }
    /// Every memory's score, newest first.
    pub fn scores(&self, hour: f64, cues: Vec<String>) -> Vec<f64> {
        let c: Vec<&str> = cues.iter().map(String::as_str).collect();
        self.0.scores(hour, &c)
    }
    /// Forgets the memory at `index`, newest first; false when there is none.
    pub fn remove(&mut self, index: usize) -> bool {
        self.0.remove(index)
    }
    pub fn clear(&mut self) {
        self.0.clear();
    }
    #[wasm_bindgen(js_name = shouldReflect)]
    pub fn should_reflect(&mut self, budget: f64) -> bool {
        self.0.should_reflect(budget)
    }
    #[wasm_bindgen(getter)]
    pub fn length(&self) -> usize {
        self.0.len()
    }
}
