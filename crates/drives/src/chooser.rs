//! Behaviour choice: reactive switches after a short heavy tailed latency
//! for options that cannot wait, otherwise softmax sampling only when the
//! current act is done or its dwell ran out, with a commitment bonus on the
//! current act. Every decision carries a why. Written for this library
//! from the legacy `brain.choose` and `brain.set`, keeping its random draw
//! order so a seeded run replays.

use agent_rng::{Mulberry32, Rng, ex_gaussian};

#[derive(Clone, Copy, Debug)]
pub struct ChooserConfig {
    /// softmax temperature (legacy 0.06)
    pub temperature: f64,
    /// bonus on the current act while it is not done (legacy 0.12)
    pub commitment: f64,
    /// dwell ex-Gaussian mu and tail in seconds (legacy 5 and 7, sigma 1)
    pub dwell_mu: f64,
    pub dwell_tau: f64,
    /// reaction latency ex-Gaussian mu and tail (legacy 0.3 and 0.3, sigma 0.06)
    pub react_mu: f64,
    pub react_tau: f64,
    /// a reactive option must beat the current act by this margin
    pub react_margin: f64,
    /// a factor on the latency mean after the urgency multiplier, for a
    /// personality's reactivity (default 1)
    pub react_scale: f64,
    /// false: argmax with a fixed hysteresis (the canned path)
    pub sample: bool,
    /// false: no latencies, a fixed 6 s dwell (the canned path)
    pub noise: bool,
}

impl Default for ChooserConfig {
    fn default() -> Self {
        ChooserConfig {
            temperature: 0.06,
            commitment: 0.12,
            dwell_mu: 5.0,
            dwell_tau: 7.0,
            react_mu: 0.3,
            react_tau: 0.3,
            react_margin: 0.05,
            react_scale: 1.0,
            sample: true,
            noise: true,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    /// the current act holds
    Hold,
    /// the top score won the sample
    Top,
    /// the sample picked an option below the top score
    Sampled,
    /// a reactive option beat the current act by the margin
    Reactive,
    /// a forced option (a stimulus) took over
    Forced,
    /// argmax with hysteresis, sampling off
    Argmax,
    /// a pending switch fired after its latency
    Fired,
}

impl Reason {
    pub fn name(self) -> &'static str {
        match self {
            Reason::Hold => "hold",
            Reason::Top => "top",
            Reason::Sampled => "sampled",
            Reason::Reactive => "reactive",
            Reason::Forced => "forced",
            Reason::Argmax => "argmax",
            Reason::Fired => "fired",
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Pending {
    pub option: usize,
    pub at: f64,
    pub reason: Reason,
    pub probability: f64,
    /// seconds between the decision and the switch
    pub latency: f64,
}

/// One decision with its why.
#[derive(Clone, Debug)]
pub struct Decision {
    /// the act after this update
    pub current: usize,
    /// set when the act changed on this update
    pub switched: bool,
    /// a switch waiting for its latency; the head can already turn to it
    pub pending: Option<Pending>,
    pub reason: Reason,
    /// the option the reason is about (the new act, the pending one, or the current one)
    pub option: usize,
    pub utility: f64,
    pub best: usize,
    pub best_utility: f64,
    /// sampling probability of `option` when a sample was drawn, else NaN
    pub probability: f64,
    pub why: String,
}

#[derive(Clone)]
pub struct Chooser {
    pub cfg: ChooserConfig,
    names: Vec<String>,
    rng: Mulberry32,
    current: usize,
    done: bool,
    dwell: f64,
    pending: Option<Pending>,
}

fn fmt2(x: f64) -> String {
    let r = libm::round(x * 100.0) / 100.0;
    let s = format!("{r:.2}");
    if s == "-0.00" { "0.00".into() } else { s }
}

impl Chooser {
    pub fn new(names: Vec<String>, cfg: ChooserConfig, seed: u32, start: usize) -> Chooser {
        assert!(start < names.len(), "start option out of range");
        Chooser {
            cfg,
            names,
            rng: Mulberry32::new(seed),
            current: start,
            done: false,
            dwell: 0.0,
            pending: None,
        }
    }
    pub fn current(&self) -> usize {
        self.current
    }
    /// The number of options.
    pub fn len(&self) -> usize {
        self.names.len()
    }
    pub fn is_empty(&self) -> bool {
        self.names.is_empty()
    }
    pub fn pending(&self) -> Option<Pending> {
        self.pending
    }
    pub fn dwell_until(&self) -> f64 {
        self.dwell
    }
    pub fn name(&self, i: usize) -> &str {
        &self.names[i]
    }
    /// The executor reports the current act finished.
    pub fn mark_done(&mut self) {
        self.done = true;
    }
    pub fn is_done(&self) -> bool {
        self.done
    }
    fn latency(&self, mul: f64, rng: &mut dyn Rng) -> f64 {
        if self.cfg.noise {
            let mu = self.cfg.react_mu * mul * self.cfg.react_scale;
            ex_gaussian(mu, 0.06, self.cfg.react_tau * mul, rng)
        } else {
            0.0
        }
    }
    /// Drops a pending switch; the current act holds.
    pub fn cancel(&mut self) {
        self.pending = None;
    }
    /// Moves the next look: the chooser samples again once `now` passes it.
    pub fn set_dwell_until(&mut self, t: f64) {
        self.dwell = t;
    }
    /// Switches now, outside the chooser (a cue, a command); a new dwell is drawn.
    pub fn set(&mut self, option: usize, now: f64) {
        let mut r = self.rng.clone();
        self.set_with(option, now, &mut r);
        self.rng = r;
    }
    /// [`Chooser::set`] drawing from the caller's stream instead of its own.
    pub fn set_with(&mut self, option: usize, now: f64, rng: &mut dyn Rng) {
        assert!(option < self.names.len(), "option out of range");
        if option != self.current {
            self.current = option;
            self.done = false;
            self.dwell = if self.cfg.noise {
                now + ex_gaussian(self.cfg.dwell_mu, 1.0, self.cfg.dwell_tau, rng)
            } else {
                now + 6.0
            };
        }
        self.pending = None;
    }

    /// One update with the utilities of every option. `reactive[i]` marks
    /// options that cannot wait for the dwell; `forced` is an option a
    /// stimulus forces, treated as reactive.
    pub fn update(
        &mut self,
        now: f64,
        u: &[f64],
        reactive: &[bool],
        forced: Option<usize>,
    ) -> Decision {
        let mut r = self.rng.clone();
        let d = self.update_with(now, u, reactive, forced, &mut r);
        self.rng = r;
        d
    }

    /// [`Chooser::update`] drawing from the caller's stream instead of its
    /// own: a host that shares one random stream across its systems keeps
    /// its draw order (the sample, then the dwell, then the latency).
    pub fn update_with(
        &mut self,
        now: f64,
        u: &[f64],
        reactive: &[bool],
        forced: Option<usize>,
        rng: &mut dyn Rng,
    ) -> Decision {
        assert_eq!(u.len(), self.names.len(), "one utility per option");
        let mut best = 0;
        let mut bv = -1.0;
        for (b, &v) in u.iter().enumerate() {
            if v > bv {
                bv = v;
                best = b;
            }
        }
        let cur = self.current;
        let mk = |s: &Chooser,
                  reason: Reason,
                  option: usize,
                  utility: f64,
                  probability: f64,
                  switched: bool,
                  why: String| Decision {
            current: s.current,
            switched,
            pending: s.pending,
            reason,
            option,
            utility,
            best,
            best_utility: bv,
            probability,
            why,
        };
        if let Some(p) = self.pending {
            if now >= p.at {
                self.set_with(p.option, now, rng);
                let why = format!(
                    "{}: {} switch after {} ms, utility now {}",
                    self.names[p.option],
                    p.reason.name(),
                    libm::round(p.latency * 1000.0) as i64,
                    fmt2(u[p.option])
                );
                return mk(
                    self,
                    Reason::Fired,
                    p.option,
                    u[p.option],
                    p.probability,
                    true,
                    why,
                );
            }
            let why = format!(
                "{}: waiting {} ms to switch from {}",
                self.names[p.option],
                libm::round((p.at - now) * 1000.0) as i64,
                self.names[cur]
            );
            return mk(
                self,
                Reason::Hold,
                p.option,
                u[p.option],
                p.probability,
                false,
                why,
            );
        }
        if !self.cfg.sample {
            let held = u[cur] + 0.12;
            let (pick, uv) = if held >= bv { (cur, held) } else { (best, bv) };
            if pick != cur {
                self.set_with(pick, now, rng);
                let why = format!(
                    "{}: top score {}, over {} {} with hysteresis",
                    self.names[pick],
                    fmt2(uv),
                    self.names[cur],
                    fmt2(held)
                );
                return mk(self, Reason::Argmax, pick, uv, f64::NAN, true, why);
            }
            return mk(
                self,
                Reason::Hold,
                cur,
                held,
                f64::NAN,
                false,
                format!("{}: holds at {}", self.names[cur], fmt2(held)),
            );
        }
        let cur_u = u[cur] + if self.done { -1.0 } else { self.cfg.commitment };
        let is_forced = forced == Some(best);
        if best != cur
            && bv > cur_u + self.cfg.react_margin
            && (reactive.get(best).copied().unwrap_or(false) || is_forced)
        {
            let lat = self.latency(1.0, rng);
            let reason = if is_forced {
                Reason::Forced
            } else {
                Reason::Reactive
            };
            self.pending = Some(Pending {
                option: best,
                at: now + lat,
                reason,
                probability: f64::NAN,
                latency: lat,
            });
            let why = format!(
                "{}: {} switch, {} over {} {}, latency {} ms",
                self.names[best],
                reason.name(),
                fmt2(bv),
                self.names[cur],
                fmt2(cur_u),
                libm::round(lat * 1000.0) as i64
            );
            return mk(self, reason, best, bv, f64::NAN, false, why);
        }
        if self.done || now > self.dwell {
            let t = self.cfg.temperature;
            let ex: Vec<f64> = (0..u.len())
                .map(|b| libm::exp(((if b == cur { cur_u } else { u[b] }) - bv) / t))
                .collect();
            let tot: f64 = ex.iter().sum();
            let mut r = rng.next_f64() * tot;
            let mut pick = best;
            for (b, &w) in ex.iter().enumerate() {
                r -= w;
                if r <= 0.0 {
                    pick = b;
                    break;
                }
            }
            let p = ex[pick] / tot;
            self.dwell = now + ex_gaussian(self.cfg.dwell_mu, 1.0, self.cfg.dwell_tau, rng);
            if pick != cur {
                let lat = self.latency(0.6, rng);
                let reason = if pick == best {
                    Reason::Top
                } else {
                    Reason::Sampled
                };
                self.pending = Some(Pending {
                    option: pick,
                    at: now + lat,
                    reason,
                    probability: p,
                    latency: lat,
                });
                let why = if pick == best {
                    format!(
                        "{}: top score {} (p {}), latency {} ms",
                        self.names[pick],
                        fmt2(u[pick]),
                        fmt2(p),
                        libm::round(lat * 1000.0) as i64
                    )
                } else {
                    format!(
                        "{}: sampled {} (p {}), not the top score; {} had {}",
                        self.names[pick],
                        fmt2(u[pick]),
                        fmt2(p),
                        self.names[best],
                        fmt2(bv)
                    )
                };
                return mk(self, reason, pick, u[pick], p, false, why);
            }
            self.done = false;
            let why = format!(
                "{}: sampled again (p {}), dwell {} s",
                self.names[cur],
                fmt2(p),
                fmt2(self.dwell - now)
            );
            return mk(self, Reason::Hold, cur, cur_u, p, false, why);
        }
        let why = format!(
            "{}: committed, {} s of dwell left",
            self.names[cur],
            fmt2(self.dwell - now)
        );
        mk(self, Reason::Hold, cur, cur_u, f64::NAN, false, why)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(n: usize) -> Vec<String> {
        (0..n).map(|i| format!("b{i}")).collect()
    }

    #[test]
    fn samples_near_the_softmax_and_says_why() {
        let mut counts = [0usize; 3];
        let u = [0.5, 0.45, 0.2];
        for s in 0..4000 {
            let mut c = Chooser::new(names(3), ChooserConfig::default(), s, 2);
            c.mark_done();
            let d = c.update(0.0, &u, &[false; 3], None);
            let pick = d.pending.map_or(d.current, |p| p.option);
            counts[pick] += 1;
            assert!(!d.why.is_empty());
        }
        // current act done: its utility counts as 0.2 - 1, so options 0 and 1 share the mass by exp(0.05 / 0.06) (computed)
        let ratio = counts[0] as f64 / counts[1] as f64;
        assert!((ratio - (0.05f64 / 0.06).exp()).abs() < 0.25, "{counts:?}");
        assert!(counts[2] < 10);
    }

    #[test]
    fn reactive_option_switches_after_latency_and_commitment_holds() {
        let mut c = Chooser::new(names(3), ChooserConfig::default(), 9, 0);
        c.set(1, 0.0);
        c.set(0, 0.0);
        let d = c.update(0.1, &[0.4, 0.43, 0.9], &[false, false, true], None);
        assert_eq!(d.reason, Reason::Reactive);
        let at = d.pending.unwrap().at;
        let d2 = c.update(at - 0.01, &[0.4, 0.43, 0.9], &[false, false, true], None);
        assert_eq!(d2.current, 0);
        let d3 = c.update(at, &[0.4, 0.43, 0.9], &[false, false, true], None);
        assert!(d3.switched && d3.current == 2);
        // within the dwell a slightly better non reactive option does not take over
        let d4 = c.update(at + 0.1, &[0.4, 0.95, 0.9], &[false, false, true], None);
        assert_eq!(d4.current, 2);
        assert_eq!(d4.reason, Reason::Hold);
    }

    #[test]
    fn canned_path_is_argmax_with_hysteresis() {
        let cfg = ChooserConfig {
            sample: false,
            noise: false,
            ..Default::default()
        };
        let mut c = Chooser::new(names(2), cfg, 1, 0);
        assert_eq!(c.update(0.0, &[0.5, 0.6], &[false; 2], None).current, 0);
        assert_eq!(c.update(0.0, &[0.5, 0.63], &[false; 2], None).current, 1);
    }

    #[test]
    fn update_on_its_own_stream_equals_update_with_a_copy_and_leaves_a_host_run_alone() {
        let u = [0.3, 0.5, 0.45, 0.9];
        let re = [false, false, false, true];
        let mut a = Chooser::new(names(4), ChooserConfig::default(), 5, 0);
        let mut b = Chooser::new(names(4), ChooserConfig::default(), 77, 0);
        let mut host = Mulberry32::new(5);
        let mut t = 0.0;
        for k in 0..400 {
            t += 0.25;
            let uu = if k % 50 < 10 {
                u
            } else {
                [0.3, 0.5, 0.45, 0.0]
            };
            if k % 37 == 0 {
                a.mark_done();
                b.mark_done();
            }
            let da = a.update(t, &uu, &re, None);
            let db = b.update_with(t, &uu, &re, None, &mut host);
            assert_eq!(
                (da.current, da.reason, da.why.clone()),
                (db.current, db.reason, db.why.clone())
            );
            assert_eq!(a.dwell_until().to_bits(), b.dwell_until().to_bits());
        }
        // b's own stream never moved: it still draws seed 77's first number
        let mut fresh = Mulberry32::new(77);
        assert_eq!(b.rng.next_f64().to_bits(), fresh.next_f64().to_bits());
    }

    struct Script(Vec<f64>, usize);
    impl Rng for Script {
        fn next_f64(&mut self) -> f64 {
            self.1 += 1;
            self.0[self.1 - 1]
        }
    }

    #[test]
    fn a_caller_stream_is_drawn_sample_then_dwell_then_latency() {
        let seq = vec![0.05, 0.3, 0.6, 0.2, 0.7, 0.1, 0.9];
        let mut c = Chooser::new(names(3), ChooserConfig::default(), 1, 0);
        c.mark_done();
        let mut s = Script(seq.clone(), 0);
        let d = c.update_with(0.0, &[0.1, 0.6, 0.2], &[false; 3], None, &mut s);
        assert_eq!(s.1, 7);
        assert_eq!(d.reason, Reason::Top);
        let mut dw = Script(seq[1..4].to_vec(), 0);
        let mut la = Script(seq[4..7].to_vec(), 0);
        assert_eq!(
            c.dwell_until().to_bits(),
            ex_gaussian(5.0, 1.0, 7.0, &mut dw).to_bits()
        );
        let lat = ex_gaussian(0.3 * 0.6, 0.06, 0.3 * 0.6, &mut la);
        assert_eq!(d.pending.unwrap().latency.to_bits(), lat.to_bits());
    }

    #[test]
    fn reactivity_scales_the_latency_mean_and_cancel_drops_a_switch() {
        let mean = |scale: f64| {
            let cfg = ChooserConfig {
                react_scale: scale,
                react_tau: 0.0,
                ..Default::default()
            };
            let mut s = 0.0;
            for seed in 0..2000 {
                let mut c = Chooser::new(names(2), cfg, seed, 0);
                let d = c.update(0.0, &[0.1, 0.9], &[false, true], None);
                s += d.pending.unwrap().latency;
            }
            s / 2000.0
        };
        // tail 0: the mean is react_mu times the scale, 0.3 and 0.15 (computed)
        assert!((mean(1.0) - 0.3).abs() < 0.01);
        assert!((mean(0.5) - 0.15).abs() < 0.01);
        let mut c = Chooser::new(names(2), ChooserConfig::default(), 3, 0);
        let d = c.update(0.0, &[0.1, 0.9], &[false, true], None);
        assert!(d.pending.is_some());
        c.cancel();
        assert!(c.pending().is_none());
        c.set_dwell_until(42.0);
        assert_eq!(c.dwell_until(), 42.0);
    }
}
