// dog brain: cues and tricks. A cue starts a trial, an offered trick waits for a reward, and the
// reward updates the cue to action values through an eligibility trace.
Object.assign(brain, {
  cue(word) {
    if (!word) return;
    word = word.toLowerCase().slice(0, 18);
    const cueEv = EV.emit({ agent: 'dog', kind: 'cue', text: 'heard "' + word + '"' });
    if (!this.W[word]) { this.W[word] = Object.fromEntries(ACTIONS.map(b => [b, 0.02 + RNG() * 0.03])); this.ensure(word); renderCueButtons(); }
    if (this.cur === 'sleep') this.wake('heard "' + word + '"');
    const tr = ON('L.organic') ? PT('trainability') : 0;
    const distract = this.d.prey * 1.5 + (this.cur === 'chase' ? 1 : 0) + (this.attn > now ? -0.4 : 0) - tr * 0.12;
    // everyday non compliance is high (Browne: 44 percent of sit and down ignored); more when he is not watching
    const watched = HUM.lookingAtDog || (HUM.task && HUM.task.name === 'train');
    // an ignored cue still counts as a trial for massed practice; noise off is the canned path, with no refusals
    if (ON('L.organic') && ON('L.noise') && RNG() < clamp(TV('Br.ignore') - 0.08 * tr + 0.4 * distract + (watched ? 0 : 0.15), 0.03, 0.85)) {
      this.trace.unshift({ cue: word, action: 'ignored', t: now, done: now, credited: true }); if (this.trace.length > 8) this.trace.pop();
      this.trial = { cue: word, action: 'ignored', t0: now, done: now, rewarded: false, ev: cueEv }; dog.earPerk = Math.max(dog.earPerk, 0.5); this.say(pick(['...', 'hm?', '']), 1); renderHeat(word, null); return;
    }
    let best = 'none', bs = 0.75 + distract;
    for (const a of ACTIONS) { const g = -Math.log(-Math.log(RNG() + 1e-9) + 1e-9) * 0.55; const s = this.V(word, a) * 4 * (1 + 0.1 * tr) + g; if (s > bs) { bs = s; best = a; } }
    // nothing strong: offer something it has been rewarded for before (free operant history), or a random guess
    if (best === 'none' && RNG() < 0.5 && distract < 0.8) { best = this.sampleOffer(); this.say('this?', 2); }
    this.trial = { cue: word, action: best, t0: now, done: null, rewarded: false, ev: cueEv };
    dog.postureT.sit = dog.postureT.down = dog.postureT.bow = dog.postureT.reach = 0; dog.pawLift = 0; motor.mode = 'stop';
    const lat = ON('L.noise') ? ORG.exg(TV('Br.cueMu') * (1 - 0.15 * tr), 0.08, TV('Br.cueTau') * (1 - 0.2 * tr)) : 0;
    // the trial enters the trace when the cue is answered, before its latency
    this.trace.unshift({ cue: word, action: best, t: now, done: null }); if (this.trace.length > 8) this.trace.pop();
    const go = () => {
      this.kindNext = 'cue'; this.causeNext = cueEv;
      if (best === 'none') { this.set('confused', 'did not understand "' + word + '"'); this.cmd = { action: 'none', t: 0 }; }
      else { this.cmd = { action: best, t: 0, cue: word }; this.set('obey', '"' + word + '" means ' + best + ' (V=' + this.V(word, best).toFixed(2) + ', latency ' + Math.round(lat * 1000) + ' ms)'); }
    };
    this.pending = null; if (lat > 0.05) { this.pending = { fn: go, at: now + lat, look: V3(YOU.x, 1.5, YOU.z), b: best === 'none' ? 'confused' : 'obey' }; dog.earPerk = 1; } else go();
    renderHeat(word, best);
  },
  sampleOffer() { const e = ACTIONS.filter(a => a !== 'fetch' && a !== 'bed' && a !== 'come').map(a => [a, Math.exp(this.offer[a] * 2)]); let tot = e.reduce((s, x) => s + x[1], 0), r = RNG() * tot; for (const [a, w] of e) if ((r -= w) <= 0) return a; return 'sit'; },
  // a trick the dog does on its own (free operant): reward can later attach it to whatever cue the human says
  offerTrick(a) { this.offered = { a, t: now }; this.trace.unshift({ cue: null, action: a, t: now, done: now }); if (this.trace.length > 8) this.trace.pop(); },
  reward(r, src) {
    EV.emit({ agent: 'dog', kind: 'reward', text: (r > 0 ? 'got ' : 'was told off: ') + src + ' (' + (r > 0 ? '+' : '') + r.toFixed(1) + ')', cause: this.trial && now - this.trial.t0 < 25 ? this.trial.ev : null });
    this.v = clamp(this.v + 0.3 * r, -1, 1); this.a = clamp(this.a + 0.12 * Math.abs(r), 0, 1);
    if (r > 0) { this.d.social = clamp(this.d.social - 0.15 * r, 0, 1); this.bond = clamp(this.bond + 0.012 * r, 0, 1); }
    if (r < 0) this.negT = now;
    if (ON('L.learn')) this.learnTrace(r, src);
    else {
      const tr = this.trial;
      if (tr && !tr.rewarded && tr.action !== 'none' && tr.action !== 'ignored' && now - (tr.done || now) < 4.5 && now - tr.t0 < 25) {
        const row = this.W[tr.cue], alpha = 0.35 * Math.abs(r);
        if (r > 0) { row[tr.action] += alpha * (1 - row[tr.action]); for (const a of ACTIONS) if (a !== tr.action) row[a] -= alpha * 0.25 * row[a]; }
        else row[tr.action] += alpha * (0 - row[tr.action]);
        tr.rewarded = true; this.persist(); renderHeat(tr.cue, tr.action);
        $('heard').textContent = (r > 0 ? 'learned: ' : 'unlearned: ') + '"' + tr.cue + '" -> ' + tr.action + ' = ' + row[tr.action].toFixed(2);
      }
    }
    this.remember((r > 0 ? 'got ' : 'was told off: ') + src, Math.abs(r) * 3);
    if (r > 0) { this.say(pick(['yes yes yes', 'yes.', 'I am good', 'happy']), 1.6); } else { this.say(pick(['sorry', 'oh no', '...']), 2); dog.earPerk = -0.8; }
    // a scolding from the human brings the appeasement set, keyed to the human's posture, not to any misdeed (Horowitz 2009)
    if (r < 0 && ON('L.social') && (src === 'no' || src === 'scold') && this.cur !== 'sleep' && (r <= -0.7 || RNG() < 0.2 + 0.25 * PT('fearfulness'))) this.force('appease', 2.5);
  },
  // eligibility traces plus Pearce Kaye Hall associability: credit fades with delay, so a late treat can teach the wrong thing
  learnTrace(r, src) {
    // spaced beats massed practice (Meyer and Ladewig 2008, Demant 2011): many recent trials damp the learning rate
    const recentN = this.trace.filter(e => now - e.t < 120).length;
    const lam = r > 0 ? 1 : 0, base = TV('Ln.alpha') * (1 + 0.15 * PT('trainability')) / (1 + 0.12 * recentN), th = TV('Ln.theta');
    let any = false, txt = '';
    for (const e of this.trace) {
      if (e.credited) continue;
      const age = now - (e.done || e.t), w = Math.exp(-age / TV('Ln.trace')); if (w < 0.05) continue;
      if (e.action === 'none' || e.action === 'ignored') continue;
      if (e.cue) {
        this.ensure(e.cue); const Vv = this.V(e.cue, e.action), al = this.al[e.cue], k = base * al * w * Math.abs(r); const tap = { cue: e.cue, action: e.action, before: Vv, credit: w, r, src, t: now, age };
        if (lam > Vv) { this.W[e.cue][e.action] = clamp(this.W[e.cue][e.action] + k * (lam - Vv), 0, 1.2); for (const a of ACTIONS) if (a !== e.action) this.W[e.cue][a] *= 1 - k * 0.15; }
        else this.N[e.cue][e.action] = clamp(this.N[e.cue][e.action] + k * (Vv - lam), 0, 1.2);
        this.al[e.cue] = clamp((1 - th) * al + th * Math.abs(lam - Vv), 0.05, 1);
        txt = (r > 0 ? 'learned: ' : 'unlearned: ') + '"' + e.cue + '" -> ' + e.action + ' V=' + this.V(e.cue, e.action).toFixed(2) + ' (credit ' + Math.round(w * 100) + '%)';
        tap.after = this.V(e.cue, e.action); this.lastLearn = tap;
        renderHeat(e.cue, e.action);
      }
      this.offer[e.action] = clamp(this.offer[e.action] + (r > 0 ? 0.25 : -0.15) * w * TV('Ln.offer'), 0, 3);
      e.credited = true; any = true;
      if (this.trial && this.trial.cue === e.cue && this.trial.action === e.action) this.trial.rewarded = true;
      break; // the most recent eligible pair takes the credit
    }
    if (txt) $('heard').textContent = txt;
    if (any) this.persist();
  },
});
