// dog brain: drives. Hunger, fatigue, play, social, curiosity and prey move with the body clock and
// what happens, and each tick turns them into signals for the choice. The drive, the reward of an act
// and the body clock come from @hackbuild/drives (Keramati and Gutkin 2011 drive reduction; the agents
// audit found the library's numbers equal the yard's own to 1.1e-15 over 3,339 states).
HDRIVE.loadSync(DRIVES_WASM());
const DRIVE_KEYS = ['hunger', 'fatigue', 'play', 'social', 'curiosity', 'prey'];
const DRIVES = new HDRIVE.Drives({ hunger: 1, fatigue: 1, play: 0.8, social: 0.9, curiosity: 0.6, prey: 1.1 });
// every deficit named, a missing one read as 0, as the yard's own sum did
const fullDrives = (h) => { const o = {}; for (const k of DRIVE_KEYS) o[k] = h[k] || 0; return o; };
const driveShape = () => DRIVES.setShape(TV('Br.driveN'), TV('Br.driveM'), TV('Br.gain'));
ENV.dispose(() => DRIVES.free());
// the stage machine of one sleep (onset, nrem, rem, brief wake) from the library, stepped on the yard's
// own random stream so every draw keeps its place; its seed draw is a constant, never the sim stream
const SLEEP = new HDRIVE.Sleep({ rng: () => 0.5 });
const sleepShape = () => SLEEP.configure({ nrem: TV('S.nrem'), rem: TV('S.rem'), wake: TV('S.wake') });
ENV.dispose(() => SLEEP.free());
// the memory stream is the library's MemoryStream, each memory carrying the yard's own record (its sim time and
// event), and a cortex goal is the library's GoalBoost: +0.35 on one act until it expires
const MEMORY = new HDRIVE.MemoryStream({ capacity: 60 });
ENV.dispose(() => MEMORY.free());
const GOAL = new HDRIVE.GoalBoost(0.35);
Object.assign(brain, {
  memory(id) { const p = percepts[id]; return p && p.seen > -1e8 ? p : null; },
  driveD(h) { driveShape(); return DRIVES.distance(fullDrives(h)); },
  gain(K, scale = 1) { driveShape(); DRIVES.set(fullDrives(this.d)); return DRIVES.rewardOf(K, scale); },
  // sleepiness from the body clock: activity peaks near 7 and 19 with a midday dip (Scientific Reports 2020)
  bodyClock(h) { return HDRIVE.bodyClock(h); },
  tick(dt) {
    const d = this.d, tempo = +$('tempo').value, org = ON('L.organic');
    const moving = Math.abs(dog.v);
    const act = org ? PT('activity') : 0, soc = org ? PT('sociability') : 0, pup = TV('P.age') < 12 && org;
    d.hunger = clamp(d.hunger + 0.0022 * dt * tempo, 0, 1);
    // sleep pressure plus the body clock, or the old linear fatigue
    if (ON('L.sleep')) {
      const gh = dt * tempo * 24 / (TV('W.dayMin') * 60); // game hours this frame
      if (this.cur === 'sleep' && this.stage !== 'goto') this.Sp = clamp(this.Sp - TV('S.down') * gh, 0, 1);
      else this.Sp = clamp(this.Sp + TV('S.up') * gh * (0.7 + 0.6 * clamp(moving / 2, 0, 1)) * (pup ? 1.4 : 1) * (1 - 0.1 * act), 0, 1);
      this.circ = ON('L.day') ? this.bodyClock(CLOCK.h) : 0.3;
      d.fatigue = clamp(0.8 * this.Sp + 0.45 * this.circ - 0.15 + (moving > 2 ? 0.05 : 0), 0, 1);
    } else d.fatigue = clamp(d.fatigue + (0.0007 + 0.0035 * moving) * dt * tempo - (this.cur === 'sleep' ? 0.014 : this.cur === 'rest' ? 0.004 : 0) * dt * tempo, 0, 1);
    d.play = clamp(d.play + 0.0045 * dt * tempo * (1 + 0.25 * act) * (pup ? 1.3 : 1) - ((this.cur === 'fetch' || this.cur === 'chase') ? 0.006 : this.cur === 'zoomies' ? 0.03 : 0) * dt, 0, 1);
    const nearYou = Math.hypot(dog.pos.x - YOU.x, dog.pos.z - YOU.z) < 1.8;
    d.social = clamp(d.social + 0.0032 * dt * tempo * (1 + 0.3 * soc) - (nearYou ? 0.01 : 0) * dt, 0, 1);
    d.curiosity = clamp(d.curiosity + 0.004 * dt * tempo * (1 + 0.15 * act), 0, 1);
    d.prey = clamp(d.prey - 0.03 * dt, 0, 1);
    dog.heat = clamp(dog.heat + (moving > 2 ? 0.05 : -0.025) * dt, 0, 1);
    // drives crossing a threshold count as important events for the cortex
    for (const k in d) { if ((this.prevD[k] || 0) < 0.7 && d[k] >= 0.7) this.remember(k + ' got strong', 2); this.prevD[k] = d[k]; }
    // affect relaxes toward a baseline set by needs
    const need = (d.hunger + d.fatigue + d.social) / 3;
    this.v += ((0.35 - need * 0.7) - this.v) * dt * 0.08;
    this.a += ((0.25 + d.play * 0.3 + d.prey * 0.4 - (this.cur === 'sleep' ? 0.25 : 0)) - this.a) * dt * 0.15;
    dog.earPerk += ((this.a - 0.4) * 1.2 - dog.earPerk) * dt * 1.5;
    dog.hop = Math.max(0, dog.hop - dt * 0.12); this.startle = Math.max(0, this.startle - dt);
    // inhibition decays per minute, faster than excitation
    if (ON('L.learn') && LEARN) { learnShape(); LEARN.decay(dt); this.syncLearn(); }
    // bond: mutual gaze, praise and touch raise it (MacLean and Hare 2015), it decays very slowly
    if (ON('L.social')) {
      const youH = humHead(tmpV[6]); const hf = headForward(tmpV[7]); const toY = youH.clone().sub(headWorld(dog.eyeL, V3())).normalize();
      this.lookingAtYou = hf.dot(toY) > 0.86; this.mutual = this.lookingAtYou && HUM.lookingAtDog;
      if (this.mutual) { this.bond = clamp(this.bond + dt * 0.0025 * (1 + 0.3 * soc), 0, 1); this.v = clamp(this.v + dt * 0.01, -1, 1); }
      this.bond = clamp(this.bond - dt * 0.00002, 0.05, 1);
    }
    if (ON('L.social')) this.signals(dt);
    const cell = Math.round(dog.pos.x / 2) + ',' + Math.round(dog.pos.z / 2);
    if (!this.visits.has(cell) || now - this.visits.get(cell) > 60) d.curiosity = clamp(d.curiosity - 0.04, 0, 1);
    this.visits.set(cell, now);
    const sp = percepts.squirrel; if (sp && sp.vis) d.prey = clamp(d.prey + dt * 0.8 * (1 + 0.2 * (org ? PT('aggression') : 0)), 0, 1);
    this.utilities();
    this.choose(dt);
    this.t += dt;
    if ($('manual').checked) { this.cmd = null; for (const k in dog.postureT) dog.postureT[k] = 0; dog.pawLift = 0; const s = percepts.ball; if (s && s.vis) lookAt(s.pos); else lookForward(-0.05); this.why = 'manual drive: you are the motor cortex'; this.whyKind = 'you'; return; }
    if (this.pending && this.pending.look) lookAt(this.pending.look); else this.run(dt);
    this.sayT -= dt; if (this.sayT < -4 + RNG()) this.say(pick(LINES[this.cur] || ['...']), 2.4);
  },
  // anticipation, frustration and fear drive ears and face rules; calming signals rise with close social pressure (Mariti 2017)
  signals(dt) {
    const watching = HUM.lookingAtDog && !HUM.phoneOn && !HUM.away; this.watched = watching;
    if (this.mutual) this.mutualT = now;
    const holding = HUM.holding || (HUM.task && (HUM.task.name === 'throw' || HUM.task.name === 'get_ball')), near = dist2(dog.pos, YOU) < 3;
    const anticT = (holding && (this.cur === 'fetch' || this.lookingAtYou) ? 0.9 : 0) + (this.pending && this.pending.b === 'obey' ? 0.6 : 0) + (this.cur === 'beg' && dog.posture.sit > 0.8 ? 0.5 : 0) + (HUM.task && HUM.task.name === 'feed' ? 0.8 : 0);
    const frusT = (this.cur === 'beg' && this.t > 5 ? 0.6 : 0) + (this.cur === 'fetch' && this.sub === 'wait' && this.subT > 5 ? 0.7 : 0) + (this.cur === 'nudge' && this.t > 4 ? 0.6 : 0) + ((this.search || 0) > 2 ? 0.5 : 0);
    const fearT = clamp(-this.v - 0.2, 0, 1) * this.a + HUM.threat * clamp(0.3 + 0.35 * PT('fearfulness'), 0, 1) + (this.startle > 0 ? 0.4 : 0);
    const k = 1 - Math.exp(-dt * 2.5); this.antic = clamp((this.antic || 0) + (clamp(anticT, 0, 1) - (this.antic || 0)) * k, 0, 1); this.frus = clamp((this.frus || 0) + (clamp(frusT, 0, 1) - (this.frus || 0)) * k * 0.6, 0, 1); this.fear = clamp((this.fear || 0) + (clamp(fearT, 0, 1) - (this.fear || 0)) * k, 0, 1);
    // nose licks: about one every 18 s when frustrated (derived from Bremhorst rates); also part of the calming set
    if (this.frus > 0.5 && RNG() < dt / 18) this.lickUntil = now + 0.35;
    // calming signals near a pressing human: head turns, nose licks, freezing, ground sniffing; head pats on a wary dog count too
    const press = (near ? 1 : 0) * (HUM.threat * 1.5 + (HUM.reach && dist2(dog.pos, YOU) < 1.2 ? 0.4 : 0) + this.fear * 0.8) * (0.6 + 0.3 * PT('fearfulness') - 0.3 * (this.bond - 0.5));
    if (press > 0.2 && !this.calm && RNG() < dt * press * 0.5) {
      const r = RNG(); this.calm = r < 0.4 ? { k: 'turn', until: now + ORG.exg(0.8, 0.2, 0.5), side: RNG() < 0.5 ? 1 : -1 } : r < 0.7 ? { k: 'lick', until: now + 0.35 } : r < 0.85 ? { k: 'freeze', until: now + ORG.exg(1, 0.3, 0.8) } : { k: 'sniff', until: now + ORG.exg(1.5, 0.4, 1) };
      if (this.calm.k === 'lick') this.lickUntil = this.calm.until;
    }
    if (this.calm && now > this.calm.until) this.calm = null;
    // stay holds while he watches; unwatched it frays (Call 2003: watched dogs behave differently)
    if (this.cmd && this.cmd.action === 'stay' && !watching) { this.unw = (this.unw || 0) + dt; if (this.unw > 2 && RNG() < dt * 0.15 * (1 + 0.4 * PT('independence'))) { this.cmd = null; this.done = true; this.say('he is not looking...', 1.6); } } else this.unw = 0;
    if (this.reunionI) this.reunionI = Math.max(0, this.reunionI - dt * 0.02);
  },
});
