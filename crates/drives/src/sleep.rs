//! Sleep: pressure that rises awake and falls asleep, a body clock with
//! activity peaks near 7 and 19 and a midday dip (Scientific Reports 2020),
//! and a stage machine for one sleep (onset, NREM, REM, brief wake) with
//! ex-Gaussian stage lengths and a hypnogram. After a bad experience onset
//! is faster and REM longer (Kis 2017). Written for this library from the
//! legacy `brain.tick` sleep terms, `bodyClock` and `sleepRun`.

use agent_rng::{Mulberry32, Rng, ex_gaussian};

fn smoothstep(a: f64, b: f64, x: f64) -> f64 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Sleepiness from the body clock at hour `h` (0 to 24), 0 to 1.
pub fn body_clock(h: f64) -> f64 {
    let day = smoothstep(5.5, 7.5, h) * (1.0 - smoothstep(20.0, 22.5, h));
    let sq = |x: f64| x * x;
    let pk = libm::exp(-sq((h - 7.0) / 1.6)) + libm::exp(-sq((h - 19.0) / 1.6));
    let dip = libm::exp(-sq((h - 13.5) / 1.8));
    (1.0 - (0.6 * day + 0.45 * pk - 0.22 * dip)).clamp(0.0, 1.0)
}

#[derive(Clone, Copy, Debug)]
pub struct SleepConfig {
    /// pressure rise per game hour awake (legacy 0.055)
    pub up: f64,
    /// pressure fall per game hour asleep (legacy 0.11)
    pub down: f64,
    /// NREM game minutes (legacy 6) and REM game minutes (legacy 2.5)
    pub nrem: f64,
    pub rem: f64,
    /// chance of a brief wake after REM (legacy 0.45)
    pub wake: f64,
    /// sleepiness under this ends the sleep at a brief wake (legacy 0.45)
    pub enough: f64,
}

impl Default for SleepConfig {
    fn default() -> Self {
        SleepConfig {
            up: 0.055,
            down: 0.11,
            nrem: 6.0,
            rem: 2.5,
            wake: 0.45,
            enough: 0.45,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Stage {
    Awake,
    Onset,
    Nrem,
    Rem,
    Wake,
}

impl Stage {
    pub fn name(self) -> &'static str {
        match self {
            Stage::Awake => "awake",
            Stage::Onset => "onset",
            Stage::Nrem => "nrem",
            Stage::Rem => "rem",
            Stage::Wake => "wake",
        }
    }
    pub fn index(self) -> u8 {
        self as u8
    }
}

#[derive(Clone)]
pub struct Sleep {
    pub cfg: SleepConfig,
    /// sleep pressure 0 to 1
    pub pressure: f64,
    stage: Stage,
    stage_t: f64,
    stage_dur: f64,
    hypnogram: Vec<Stage>,
    rng: Mulberry32,
}

impl Sleep {
    pub fn new(cfg: SleepConfig, pressure: f64, seed: u32) -> Sleep {
        Sleep {
            cfg,
            pressure,
            stage: Stage::Awake,
            stage_t: 0.0,
            stage_dur: 0.0,
            hypnogram: Vec::new(),
            rng: Mulberry32::new(seed),
        }
    }
    pub fn stage(&self) -> Stage {
        self.stage
    }
    /// Pressure over `game_hours`: down while asleep, up while awake
    /// scaled by `activity` (0.7 at rest to 1.3 running in the legacy simulator).
    pub fn pressure_step(&mut self, game_hours: f64, activity: f64) {
        if self.stage == Stage::Awake {
            self.pressure = (self.pressure + self.cfg.up * game_hours * activity).clamp(0.0, 1.0);
        } else {
            self.pressure = (self.pressure - self.cfg.down * game_hours).clamp(0.0, 1.0);
        }
    }
    /// Sleepiness: pressure plus the body clock at `hour`.
    pub fn sleepiness(&self, hour: f64) -> f64 {
        0.8 * self.pressure + 0.5 * body_clock(hour)
    }
    /// the legacy simulator's fatigue drive from pressure and the clock.
    pub fn fatigue(&self, hour: f64, running: bool) -> f64 {
        (0.8 * self.pressure + 0.45 * body_clock(hour) - 0.15 + if running { 0.05 } else { 0.0 })
            .clamp(0.0, 1.0)
    }
    /// Lying down: the onset stage starts. `negative` shortens onset.
    pub fn lie_down(&mut self, negative: bool) {
        let mut r = self.rng.clone();
        self.lie_down_with(negative, &mut r);
        self.rng = r;
    }
    /// [`Sleep::lie_down`] drawing from the caller's stream instead of its own.
    pub fn lie_down_with(&mut self, negative: bool, rng: &mut dyn Rng) {
        self.stage = Stage::Onset;
        self.stage_t = 0.0;
        self.stage_dur = ex_gaussian(1.5, 0.4, 1.5, rng) * if negative { 0.5 } else { 1.0 };
    }
    /// Woken (a loud sound, a name): back to awake. Pressure drops a little.
    pub fn wake_up(&mut self) {
        if self.stage != Stage::Awake {
            self.pressure = (self.pressure - 0.05).max(0.0);
        }
        self.stage = Stage::Awake;
    }
    /// Game minutes spent in the current stage.
    pub fn stage_t(&self) -> f64 {
        self.stage_t
    }
    fn nrem_dur(&self, negative: bool, rng: &mut dyn Rng) -> f64 {
        ex_gaussian(self.cfg.nrem, 0.8, self.cfg.nrem * 0.6, rng) * if negative { 0.7 } else { 1.0 }
    }
    /// Advances the stage machine by `game_minutes`. Returns true when the
    /// sleep ended on its own (slept enough).
    pub fn step(&mut self, game_minutes: f64, hour: f64, negative: bool) -> bool {
        let mut r = self.rng.clone();
        let ended = self.step_with(game_minutes, body_clock(hour), negative, &mut r);
        self.rng = r;
        ended
    }
    /// [`Sleep::step`] with the body clock value given (0 to 1) instead of
    /// the hour, drawing from the caller's stream: a host that shares one
    /// random stream across its systems keeps its draw order.
    pub fn step_with(
        &mut self,
        game_minutes: f64,
        clock: f64,
        negative: bool,
        rng: &mut dyn Rng,
    ) -> bool {
        if self.stage == Stage::Awake {
            return false;
        }
        self.stage_t += game_minutes;
        if self.stage_t <= self.stage_dur {
            return false;
        }
        self.stage_t = 0.0;
        match self.stage {
            Stage::Onset => {
                self.stage = Stage::Nrem;
                self.stage_dur = self.nrem_dur(negative, rng);
            }
            Stage::Nrem => {
                self.stage = Stage::Rem;
                self.stage_dur = ex_gaussian(self.cfg.rem * 0.7, 0.3, self.cfg.rem * 0.4, rng)
                    * if negative { 1.6 } else { 1.0 };
            }
            Stage::Rem => {
                if rng.next_f64() < self.cfg.wake {
                    self.stage = Stage::Wake;
                    self.stage_dur = ex_gaussian(0.6, 0.2, 0.6, rng);
                } else {
                    self.stage = Stage::Nrem;
                    self.stage_dur = self.nrem_dur(false, rng);
                }
            }
            Stage::Wake => {
                if 0.8 * self.pressure + 0.5 * clock < self.cfg.enough {
                    self.wake_up();
                    return true;
                }
                self.stage = Stage::Nrem;
                self.stage_dur = self.nrem_dur(false, rng);
            }
            Stage::Awake => {}
        }
        false
    }
    /// Records the stage into the hypnogram (call at a fixed rate; keeps 160).
    pub fn sample(&mut self) {
        self.hypnogram.push(self.stage);
        if self.hypnogram.len() > 160 {
            self.hypnogram.remove(0);
        }
    }
    pub fn hypnogram(&self) -> &[Stage] {
        &self.hypnogram
    }
    /// Light sleepers wake to quieter sounds than deep NREM sleepers.
    pub fn wake_threshold(&self) -> f64 {
        if self.stage == Stage::Nrem {
            0.75
        } else {
            0.45
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn body_clock_peaks_and_dips() {
        // most alert near 7 and 19, sleepier at midday and at night (computed)
        assert!(body_clock(7.0) < body_clock(13.5));
        assert!(body_clock(19.0) < body_clock(13.5));
        assert!(body_clock(2.0) > 0.95);
    }

    #[test]
    fn a_night_cycles_nrem_and_rem_then_wakes() {
        let mut s = Sleep::new(SleepConfig::default(), 0.9, 2);
        s.lie_down(false);
        let mut seen = std::collections::HashSet::new();
        let mut woke = false;
        // one game hour per minute of steps: 600 game minutes
        for k in 0..6000 {
            s.pressure_step(0.1 / 60.0, 1.0);
            if s.step(0.1, (23.0 + k as f64 * 0.1 / 60.0) % 24.0, false) {
                woke = true;
                break;
            }
            seen.insert(s.stage());
        }
        assert!(seen.contains(&Stage::Nrem) && seen.contains(&Stage::Rem));
        assert!(woke, "pressure {}", s.pressure);
    }

    #[test]
    fn a_caller_stream_drives_the_same_machine_and_leaves_its_own_alone() {
        // the same seed through step and through step_with gives the same night
        let mut own = Sleep::new(SleepConfig::default(), 0.9, 7);
        let mut lent = Sleep::new(SleepConfig::default(), 0.9, 99);
        let mut host = Mulberry32::new(7);
        own.lie_down(true);
        lent.lie_down_with(true, &mut host);
        for k in 0..4000 {
            let h = (22.0 + k as f64 * 0.1 / 60.0) % 24.0;
            own.pressure_step(0.1 / 60.0, 1.0);
            lent.pressure_step(0.1 / 60.0, 1.0);
            let a = own.step(0.1, h, k < 50);
            let b = lent.step_with(0.1, body_clock(h), k < 50, &mut host);
            assert_eq!(
                (a, own.stage(), own.stage_t().to_bits()),
                (b, lent.stage(), lent.stage_t().to_bits()),
                "step {k}"
            );
            if a {
                break;
            }
        }
        // the lent machine never drew from its own stream
        assert_eq!(lent.rng.state(), Mulberry32::new(99).state());
    }

    #[test]
    fn the_clock_value_decides_whether_a_brief_wake_ends_the_sleep() {
        let mut s = Sleep::new(
            SleepConfig {
                wake: 1.0,
                nrem: 0.1,
                rem: 0.1,
                ..SleepConfig::default()
            },
            0.0,
            1,
        );
        let mut r = Mulberry32::new(3);
        s.lie_down_with(false, &mut r);
        let mut ended = false;
        for _ in 0..200 {
            // a clock of 1.0 keeps sleepiness at 0.5, over enough: never ends
            ended |= s.step_with(1.0, 1.0, false, &mut r);
        }
        assert!(!ended);
        let mut ended = false;
        for _ in 0..200 {
            ended |= s.step_with(1.0, 0.0, false, &mut r);
        }
        assert!(ended);
    }
}
