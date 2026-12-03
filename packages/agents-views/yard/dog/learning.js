// dog brain: cues and tricks. A cue starts a trial, an offered trick waits for a reward, and the
// reward updates the cue to action values through an eligibility trace. The table, the trace and the
// offer history are the library's CueLearner, stepped on the yard's stream (RNG); brain.W, N, al and
// offer are read only copies for the panels, refreshed after every change.
let LEARN = null;
ENV.dispose(() => LEARN && LEARN.free());
const learnShape = () => LEARN.configure({
  alpha: TV('Ln.alpha'), theta: TV('Ln.theta'), traceSeconds: TV('Ln.trace'), inhibitionDecay: TV('Ln.inhib'), offerRate: TV('Ln.offer'),
  ignore: TV('Br.ignore'), cueMu: TV('Br.cueMu'), cueTau: TV('Br.cueTau'), noise: ON('L.noise'), refusals: ON('L.organic'),
});
Object.assign(brain, {
  // a fresh learner holding brain.W, N, al and offer as they stand
  loadLearner() {
    if (LEARN) LEARN.free();
    LEARN = new HDRIVE.CueLearner({ rng: () => 0.5, actions: ACTIONS }); learnShape();
    LEARN.load({ ver: 1, cues: Object.fromEntries(Object.keys(this.W).map(c => [c, { w: this.W[c], n: this.N[c], associability: this.al[c] }])), offer: this.offer });
    this.syncLearn();
  },
  // the copies have no prototype, so a word such as constructor or __proto__ is an ordinary cue
  syncLearn() {
    const s = LEARN.toJSON(), W = Object.create(null), N = Object.create(null), al = Object.create(null);
    for (const c of Object.keys(s.cues)) { const r = s.cues[c]; W[c] = r.w; N[c] = r.n; al[c] = r.associability; }
    this.W = W; this.N = N; this.al = al;
    Object.assign(this.offer, s.offer);
  },
  cue(word) {
    if (!word) return;
    word = word.toLowerCase().slice(0, 18);
    const cueEv = EV.emit({ agent: 'dog', kind: 'cue', text: 'heard "' + word + '"' });
    if (!this.W[word]) { learnShape(); LEARN.ensureWith(RNG, word); this.syncLearn(); renderCueButtons(); }
    if (this.cur === 'sleep') this.wake('heard "' + word + '"');
    const tr = ON('L.organic') ? PT('trainability') : 0;
    const distract = this.d.prey * 1.5 + (this.cur === 'chase' ? 1 : 0) + (this.attn > now ? -0.4 : 0) - tr * 0.12;
    // everyday non compliance is high (Browne: 44 percent of sit and down ignored); more when he is not watching
    const watched = !!(HUM.lookingAtDog || (HUM.task && HUM.task.name === 'train'));
    // an ignored cue still counts as a trial for massed practice; noise off is the canned path, with no refusals.
    // then a Gumbel draw per act against a bar raised by distraction; nothing strong: offer something it has been
    // rewarded for before (free operant history); then the latency
    learnShape();
    const res = LEARN.respondWith(RNG, word, now, { distraction: distract, trainability: tr, watched, offerable: LEARN_OFFER });
    if (res.kind === 'ignored') {
      this.trial = { cue: word, action: 'ignored', t0: now, done: now, rewarded: false, ev: cueEv }; dog.earPerk = Math.max(dog.earPerk, 0.5); this.say(pick(['...', 'hm?', '']), 1); renderHeat(word, null); return;
    }
    const best = res.kind === 'act' ? res.action : 'none';
    if (res.kind === 'act' && res.offered) this.say('this?', 2);
    this.trial = { cue: word, action: best, t0: now, done: null, rewarded: false, ev: cueEv };
    dog.postureT.sit = dog.postureT.down = dog.postureT.bow = dog.postureT.reach = 0; dog.pawLift = 0; motor.mode = 'stop';
    const lat = res.latency;
    const go = () => {
      this.kindNext = 'cue'; this.causeNext = cueEv;
      if (best === 'none') { this.set('confused', 'did not understand "' + word + '"'); this.cmd = { action: 'none', t: 0 }; }
      else { this.cmd = { action: best, t: 0, cue: word }; this.set('obey', '"' + word + '" means ' + best + ' (V=' + this.V(word, best).toFixed(2) + ', latency ' + Math.round(lat * 1000) + ' ms)'); }
    };
    this.pending = null; if (lat > 0.05) { this.pending = { fn: go, at: now + lat, look: V3(YOU.x, 1.5, YOU.z), b: best === 'none' ? 'confused' : 'obey' }; dog.earPerk = 1; } else go();
    renderHeat(word, best);
  },
  sampleOffer() { learnShape(); return LEARN.sampleOfferWith(RNG, LEARN_OFFER) ?? 'sit'; },
  // a trick the dog does on its own (free operant): reward can later attach it to whatever cue the human says
  offerTrick(a) { this.offered = { a, t: now }; LEARN.offerTrick(a, now); },
  // the act a cue started finished: its trial in the trace is done, so its credit ages from now
  trialDone(action) { if (ACTIONS.includes(action)) LEARN.markDone(action, now); },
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
        for (const a of ACTIONS) LEARN.prior(tr.cue, a, row[a]);
        this.syncLearn();
        tr.rewarded = true; this.persist(); renderHeat(tr.cue, tr.action);
        $('heard').textContent = (r > 0 ? 'learned: ' : 'unlearned: ') + '"' + tr.cue + '" -> ' + tr.action + ' = ' + row[tr.action].toFixed(2);
      }
    }
    this.remember((r > 0 ? 'got ' : 'was told off: ') + src, Math.abs(r) * 3);
    if (r > 0) { this.say(pick(['yes yes yes', 'yes.', 'I am good', 'happy']), 1.6); } else { this.say(pick(['sorry', 'oh no', '...']), 2); dog.earPerk = -0.8; }
    // a scolding from the human brings the appeasement set, keyed to the human's posture, not to any misdeed (Horowitz 2009)
    if (r < 0 && ON('L.social') && (src === 'no' || src === 'scold') && this.cur !== 'sleep' && (r <= -0.7 || RNG() < 0.2 + 0.25 * PT('fearfulness'))) this.force('appease', 2.5);
  },
  // eligibility traces plus Pearce Kaye Hall associability: credit fades with delay, so a late treat can teach the wrong thing.
  // spaced beats massed practice (Meyer and Ladewig 2008, Demant 2011): many recent trials damp the learning rate.
  // the most recent eligible pair takes the credit
  learnTrace(r, src) {
    learnShape();
    const c = LEARN.reward(r, now, PT('trainability'));
    if (!c) return;
    this.syncLearn();
    if (c.cue) {
      this.lastLearn = { cue: c.cue, action: c.action, before: c.before, credit: c.credit, r, src, t: now, age: c.age, after: c.value };
      renderHeat(c.cue, c.action);
      $('heard').textContent = (r > 0 ? 'learned: ' : 'unlearned: ') + '"' + c.cue + '" -> ' + c.action + ' V=' + c.value.toFixed(2) + ' (credit ' + Math.round(c.credit * 100) + '%)';
    }
    if (this.trial && this.trial.cue === c.cue && this.trial.action === c.action) this.trial.rewarded = true;
    this.persist();
  },
});
