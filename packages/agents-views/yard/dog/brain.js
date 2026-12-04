// ---------- brain: its state, memory, hearing and the calls that set what it does. learning.js,
// drives.js, choice.js and behave.js add their methods to it in that order.
const BEH = ['idle', 'explore', 'sniff', 'eat', 'treat', 'fetch', 'chase', 'greet', 'beg', 'playbow', 'zoomies', 'rest', 'sleep', 'obey', 'confused', 'shake', 'appease', 'stretch', 'investigate', 'follow', 'waitdoor', 'nudge'];
const LINES = {
  idle: ['...', 'hm.', 'what was that', 'nice out', 'ears on'], explore: ['what is over there', 'patrol', 'new smells', 'checking the perimeter'],
  sniff: ['sniff sniff', 'someone was here', 'smells like food', 'following my nose'], eat: ['nom', 'food time', 'crunch crunch'], treat: ['TREAT', 'mine'],
  fetch: ['BALL', 'ball ball ball', 'mine.', 'BALL.', 'zoom'], chase: ['SQUIRREL', 'intruder.', 'get back here'],
  greet: ['hi hi hi', 'my human.', 'pet me'], beg: ['please', 'so hungry', 'look at my eyes'], playbow: ['play with me', 'chase me.', 'ready ready'],
  zoomies: ['ZOOM', 'cannot stop', 'wheee'], rest: ['flop', 'just a minute', 'resting my legs'], sleep: ['zzz', 'zzz zzz', 'dreaming of balls'], obey: ['on it', 'like this?', 'did it'], confused: ['?', 'huh?', 'what does that mean'],
  shake: ['brrrr', 'shake it off'], appease: ['sorry sorry', 'I did not mean it', '...'], stretch: ['mmmmh', 'big stretch'], investigate: ['what is that', 'careful...', 'over there?'],
  follow: ['walkies', 'right behind you', 'sniff, catch up, sniff'], waitdoor: ['where did he go', 'waiting...', 'any minute now'], nudge: ['hey', 'look at me', 'pay attention to me']
};
// expected effect of each behavior on the internal deficits, for drive reduction reward (Keramati and Gutkin 2011)
const EFFECT = {
  explore: { curiosity: -0.35, fatigue: 0.03 }, sniff: { curiosity: -0.2 }, eat: { hunger: -0.5 }, treat: { hunger: -0.15, play: -0.05 },
  fetch: { play: -0.4, social: -0.1, fatigue: 0.05 }, chase: { prey: -0.7, play: -0.15, fatigue: 0.06 }, greet: { social: -0.45 }, beg: { hunger: -0.2, social: -0.05 },
  playbow: { play: -0.25, social: -0.15 }, zoomies: { play: -0.6, fatigue: 0.08 }, rest: { fatigue: -0.25 }, sleep: { fatigue: -0.7 }, investigate: { curiosity: -0.3 }
};
const REACTIVE = new Set(['obey', 'confused', 'chase', 'treat', 'fetch', 'appease', 'shake', 'stretch', 'investigate', 'follow', 'greet']);
const brain = {
  cur: 'idle', t: 0, sub: '', subT: 0, v: 0.25, a: 0.35,
  d: { hunger: 0.35, fatigue: 0.15, play: 0.5, social: 0.4, curiosity: 0.5, prey: 0 },
  util: {}, goal: null, goalT: 0, cmd: null, trial: null, sayT: 0, line: '...',
  W: {}, N: {}, al: {}, offer: {}, mem: [], visits: new Map(), barkT: 0, startle: 0, sleepWake: 0,
  bond: 0.5, Sp: 0.25, stage: 'awake', hyp: [], pending: null, dwell: 0, done: false, begRel: { n: 2, ok: 1 }, prevD: {}, negT: -99,
  speedMul() { return (this.cur === 'sleep' ? 0.6 : 1) * (1 - this.d.fatigue * 0.35) * (this.v < -0.3 ? 0.85 : 1) * (ON('L.organic') ? 1 + 0.08 * PT('activity') : 1); },
  init() {
    const saved = store.get('W', null);
    if (saved && saved.W) { this.W = saved.W; this.N = saved.N || {}; this.al = saved.al || {}; this.offer = saved.offer || {}; this.bond = saved.bond ?? 0.5; }
    else if (saved && !saved.W) this.W = saved; else this.seed();
    for (const c in this.W) this.ensure(c);
    for (const a of ACTIONS) this.offer[a] ??= 0.15;
    this.loadLearner();
    renderCueButtons(); renderHeat();
  },
  persist() { store.set('W', { W: this.W, N: this.N, al: this.al, offer: this.offer, bond: this.bond }); },
  ensure(c) { if (!this.N[c]) this.N[c] = Object.fromEntries(ACTIONS.map(a => [a, 0])); if (this.al[c] == null) this.al[c] = 0.6; },
  seed() {
    this.W = {}; this.N = {}; this.al = {}; this.offer = {};
    const prior = { sit: 0.5, come: 0.55, down: 0.3, fetch: 0.35, bed: 0.15, speak: 0.12, spin: 0.08, stay: 0.2, paw: 0.08 };
    for (const a of ACTIONS) { this.W[a] = Object.fromEntries(ACTIONS.map(b => [b, b === a ? prior[a] : 0.02 + RNG() * 0.03])); this.ensure(a); }
    for (const a of ACTIONS) this.offer[a] = a === 'sit' ? 1 : a === 'down' ? 0.5 : 0.15;
    this.loadLearner();
  },
  V(c, a) { return (this.W[c] ? this.W[c][a] : 0) - (this.N[c] ? this.N[c][a] : 0); },
  say(s, dur = 2.5) { if (!s) return; this.line = s; this.sayT = dur; },
  // brain.mem is the stream's records, newest first, refreshed after every change
  remember(txt, imp) { const m = { t: now, h: CLOCK.day * 24 + CLOCK.h, txt, imp, ev: EV.n }; MEMORY.add(txt, imp, m.h, m); this.mem = MEMORY.items().map(x => x.data); },
  // memory stream retrieval: recency (0.995 per game hour) plus importance plus relevance to what is in view (Park et al. 2023)
  recall(vis, k = 60) { return MEMORY.rank(CLOCK.day * 24 + CLOCK.h, vis, k).map(r => ({ m: r.item.data, s: r.score })); },
  forgetMemory(m) { const i = this.mem.indexOf(m); if (i >= 0 && MEMORY.remove(i)) this.mem = MEMORY.items().map(x => x.data); },
  forgetAll() { MEMORY.clear(); this.mem = []; this.lastRecall = null; },
  // the importance summed since the cortex last thought, and its reset when it starts thinking
  get imp() { return MEMORY.pendingImportance; },
  reflected() { MEMORY.pendingImportance = 0; },
  // a goal from the cortex: +0.35 on that act's utility until it expires
  setGoal(b, seconds) { GOAL.set(b, now, seconds, 'the cortex asked for it'); },
  goalNow() { const g = GOAL.current(now); return g ? { b: g.id, until: g.until } : null; },
  set(b, why = '') {
    // read only taps: the why, which path chose it, and an act event caused by the pending choice
    const kind = this.kindNext || 'top', cause = this.causeNext || null; this.kindNext = null; this.causeNext = null;
    if (b !== this.cur) this.evAct = EV.emit({ agent: 'dog', kind: 'act', text: b + (why ? ', ' + why : ''), b, cause });
    this.why = why; this.whyKind = kind; this.whyAt = now;
    if (b !== this.cur) {
      const prev = this.cur;
      this.cur = b; this.t = 0; this.sub = ''; this.subT = 0; this.done = false; this.say(pick(LINES[b] || ['...']), 2.6);
      motor.mode = 'stop'; motor.face = null; motor.ignore = null; dog.postureT.sit = dog.postureT.down = dog.postureT.bow = dog.postureT.reach = 0; dog.pawLift = 0;
      if (dog.org) dog.org.inert.capture();
      if (prev === 'sleep') { this.stage = 'awake'; SLEEP.wakeUp(); if (dog.org) dog.org.rem = 0; }
      chooseShape(); CHOOSE.setWith(RNG, b, now); this.dwell = CHOOSE.dwellUntil;
    }
  },
  stimulus(kind, s = 1) {
    if (kind === 'prey') { this.d.prey = clamp(this.d.prey + 0.7 * s, 0, 1); this.a = clamp(this.a + 0.4, 0, 1); bark(dog.root.position, 1, 2); dog.earPerk = 1; }
    else if (kind === 'food') { this.d.hunger = clamp(this.d.hunger + 0.25 * s, 0, 1); this.a += 0.15; if (dist2(dog.pos, YOU) < 9) this.force('beg', 5); }
    else if (kind === 'play') { this.d.play = clamp(this.d.play + 0.3, 0, 1); this.a = clamp(this.a + 0.3, 0, 1); this.v = clamp(this.v + 0.2, -1, 1); this.force('playbow', 2.5); }
    else if (kind === 'bow') { this.d.play = clamp(this.d.play + 0.25, 0, 1); this.force('playbow', 2.5); }
    else if (kind === 'social' || kind === 'smile') { this.d.social = clamp(this.d.social - 0.05, 0, 1); this.v = clamp(this.v + 0.1 * s, -1, 1); this.a = clamp(this.a + 0.05, 0, 1); }
    else if (kind === 'fear') { this.v = clamp(this.v - 0.5, -1, 1); this.a = clamp(this.a + 0.4, 0, 1); dog.earPerk = -1; dog.hop = 0.03; whine(dog.root.position); this.negT = now; }
    else if (kind === 'bark') { bark(dog.root.position, 0.9, 3); this.a = clamp(this.a + 0.3, 0, 1); }
    else if (kind === 'sniff') { this.d.curiosity = clamp(this.d.curiosity + 0.3, 0, 1); this.force('sniff', 5); }
    else if (kind === 'rest') { this.d.fatigue = clamp(this.d.fatigue + 0.1, 0, 1); }
  },
  force(b, dur) { this.forced = { b, until: now + dur }; },
  wake(why) { if (this.cur !== 'sleep') return; this.Sp = Math.max(0, this.Sp - 0.05); this.stage = 'awake'; this.kindNext = 'woke'; this.set('stretch', why || 'woke up'); },
  hear(pos, loud, type) {
    { const az = wrapA(Math.atan2(pos.x - dog.pos.x, pos.z - dog.pos.z) - dog.yaw); this.lastHeard = { type, loud, az, t: now };
      const lt = (this.heardT || (this.heardT = {}))[type]; if (loud >= 0.2 && !(lt > now - 1.5)) { this.heardT[type] = now; this.evHeard = EV.emit({ agent: 'dog', kind: 'sense', sense: 'ear', text: 'heard a ' + type + ', loudness ' + loud.toFixed(2) + ', ' + Math.abs(az * 180 / Math.PI).toFixed(0) + ' deg ' + (az >= 0 ? 'left' : 'right') }); } }
    // sleepers wake to loud sounds more easily in light sleep and REM than in deep NREM
    if (this.cur === 'sleep') { if (loud < SLEEP.wakeThreshold()) return; this.wake('woken by a ' + type); }
    const react = ON('L.organic') ? 0.75 - 0.08 * PT('reactivity') : 0.75;
    if (loud > react) { this.startle = 0.6; this.a = clamp(this.a + 0.35, 0, 1); dog.hop = 0.03; dog.earPerk = 1; }
    if (type !== 'bounce' || !ball.held) {
      // localization error: per dog azimuth noise, smaller once the head points at it, with rare front back confusion
      let p = pos.clone();
      if (ON('L.noise')) {
        const to = p.clone().sub(dog.root.position), az = Math.atan2(to.x, to.z), r = Math.hypot(to.x, to.z);
        const facing = Math.abs(wrapA(az - dog.yaw - dog.head.yaw)) < 0.4;
        const a2 = HSENSE.localizeSound(az, dog.yaw, TV('Se.az'), facing, RNG); p.set(dog.root.position.x + Math.sin(a2) * r, pos.y, dog.root.position.z + Math.cos(a2) * r);
      }
      this.soundLook = { p, until: now + 1.0 }; dog.earPerk = Math.max(dog.earPerk, 0.7);
    }
  },
  named(pitchUp = 0) {
    // dog directed speech: higher pitch pulls puppies in, adults barely care (Ben-Aderet 2017)
    const pup = TV('P.age') < 12 ? 1 : 0, gain = 1 + pitchUp * (pup ? 1.5 : 0.2);
    this.attn = now + 6 * gain; if (this.cur === 'sleep' && RNG() < 0.7 * gain) this.wake('heard its name'); dog.earPerk = 1; this.soundLook = { p: V3(YOU.x, 1.5, YOU.z), until: now + 1.5 };
  },
  // reunion: greeting intensity rises with absence and levels off by about 2 h (Rehn and Keeling 2011)
  reunion(hours) {
    const I = clamp(0.35 + 0.65 * Math.min(hours / 2, 1), 0, 1); this.reunionI = I; this.d.social = 1; this.a = clamp(this.a + 0.5 * I, 0, 1); this.v = clamp(this.v + 0.4, -1, 1);
    if (this.cur === 'sleep') this.wake('he came home'); this.force('greet', 4 + 4 * I); this.remember('my human came home after ' + hours.toFixed(1) + ' hours', 6 * I);
  },
  release() { if (this.cmd) this.cmd = null; this.v = clamp(this.v + 0.15, -1, 1); this.say('free.', 1.5); },
};
