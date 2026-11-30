// dog brain: choice. Each behaviour gets a utility from drives, percepts and learning; the choice keeps
// one long enough to finish, and records why.
Object.assign(brain, {
  utilities() {
    const U = this.util, d = this.d, org = ON('L.organic');
    const ballP = this.memory('ball'), treatK = Object.keys(percepts).find(k => k.startsWith('treat') && percepts[k].conf > 0.3);
    const ballMoving = ballP && ballP.vis && ballP.speed > 1.2;
    const ballAtYou = ball && !ball.held && bodyPos(ball).distanceTo(V3(YOU.x, bodyPos(ball).y, YOU.z)) < 1.3;
    const nearYou = Math.hypot(dog.pos.x - YOU.x, dog.pos.z - YOU.z) < 1.8, youDist = dist2(dog.pos, YOU);
    const sc = scentAt(dog.pos.x, dog.pos.z), youVis = percepts.you && percepts.you.vis;
    const sleepy = ON('L.sleep') ? 0.8 * this.Sp + 0.5 * (this.circ ?? 0.3) : d.fatigue;
    if (ON('L.drives')) {
      const G = (b, s = 1) => this.gain(EFFECT[b], s);
      const base = (org ? 1 : 1), sb = ON('L.social') ? (youVis ? 1.25 : 0.8) : 1; // secure base: exploring is worth more with the human in view
      U.idle = 0.12;
      U.explore = G('explore', sb) * (1 + 0.1 * PT('activity'));
      U.sniff = sc > 0.04 || this.cur === 'sniff' ? G('sniff') * 0.8 + d.hunger * sc * 0.6 : G('sniff') * 0.3;
      U.eat = foodAmt > 0.05 ? this.gain({ hunger: -Math.min(0.6, foodAmt) }) : d.hunger > 0.6 ? 0.12 : 0;
      U.treat = treatK ? 0.35 + G('treat') : 0;
      U.fetch = ball ? (ball.held ? 0.85 : ballMoving ? 0.35 + G('fetch') * 1.2 : ballP && !ballAtYou ? G('fetch') : ballAtYou ? G('fetch') * 0.25 : 0) : 0;
      U.chase = d.prey > 0.25 && sq.visible ? 0.3 + G('chase') : 0;
      U.greet = G('greet', nearYou ? 0.35 : 1) * (1 + 0.2 * PT('sociability') - 0.15 * PT('independence'));
      const rel = this.begRel.ok / this.begRel.n;
      U.beg = nearYou && d.hunger > 0.4 ? this.gain({ hunger: -0.35 * rel, social: -0.05 }) : 0;
      const lull = Math.abs(dog.v) < 0.4 && HUM.v < 0.6;
      U.playbow = ON('L.social') ? (youDist < 5 && d.play > 0.45 && lull && this.cur !== 'sleep' ? G('playbow') * (HUM.lookingAtDog ? 1.2 : 0.4) : 0) : (ballAtYou && d.play > 0.45 && nearYou ? 0.55 : 0);
      U.zoomies = (d.play > 0.82 && d.fatigue < 0.35 && this.v > 0.3) ? G('zoomies') : 0;
      U.rest = d.fatigue > 0.4 ? G('rest') : 0;
      U.sleep = sleepy > 0.72 || (this.cur === 'sleep' && sleepy > 0.3) ? 0.4 + G('sleep') : 0;
      U.investigate = this.inv && this.inv.until > now ? 0.35 + G('investigate') : 0;
    } else {
      U.idle = 0.14; U.explore = d.curiosity * 0.55; U.sniff = clamp(d.curiosity * 0.25 + d.hunger * sc * 0.5, 0, 0.7);
      U.eat = d.hunger > 0.3 ? d.hunger * (foodAmt > 0.05 ? 1.05 : 0.15) : 0; U.treat = treatK ? 0.55 + d.hunger * 0.4 : 0;
      U.fetch = ball ? (ball.held ? 0.8 : (ballMoving ? 0.55 + d.play * 0.5 : ballP && !ballAtYou ? d.play * 0.75 : ballAtYou ? d.play * 0.2 : 0)) : 0;
      U.chase = d.prey > 0.25 && sq.visible ? 0.4 + d.prey * 0.6 : 0; U.greet = d.social * (nearYou ? 0.35 : 0.85);
      U.beg = nearYou && d.hunger > 0.55 ? d.hunger * 0.6 : 0; U.playbow = ballAtYou && d.play > 0.45 && nearYou ? 0.55 : 0;
      U.zoomies = (d.play > 0.82 && d.fatigue < 0.35 && this.v > 0.3) ? 0.62 : 0; U.rest = d.fatigue > 0.45 ? d.fatigue * 0.55 : 0;
      U.sleep = d.fatigue > 0.7 ? 0.5 + (d.fatigue - 0.7) * 2 : (this.cur === 'sleep' && d.fatigue > 0.12 ? 0.8 : 0); U.investigate = this.inv && this.inv.until > now ? 0.6 : 0;
    }
    U.follow = this.stroll && !HUM.away ? 0.75 + 0.2 * this.bond : 0;
    U.waitdoor = HUM.away ? 0.3 + 0.35 * this.bond + 0.15 * PT('sociability') : 0;
    U.nudge = ON('L.social') && !HUM.away && !this.watched && this.d.social > 0.55 && dist2(dog.pos, YOU) < 6 && HUM.phoneOn ? 0.35 + 0.6 * this.d.social : 0;
    if (this.reunionI > 0.1) U.greet += 0.6 * this.reunionI;
    if (HUM.away) { U.greet = 0; U.beg = 0; U.playbow = 0; }
    U.obey = this.cmd && this.cmd.action !== 'none' ? 0.97 : 0;
    U.confused = this.cmd && this.cmd.action === 'none' ? 0.97 : 0;
    U.shake = U.appease = U.stretch = 0;
    if (this.cortexGoal && U[this.cortexGoal.b] !== undefined) U[this.cortexGoal.b] += 0.35;
    for (const b of BEH) U[b] = U[b] === undefined || !isFinite(U[b]) ? 0 : Math.max(0, U[b]);
    if (this.cur === 'fetch' && (ball.held || this.sub === 'drop' || (percepts.ball && percepts.ball.vis && percepts.ball.speed > 0.5))) U.fetch += 0.3;
    // he left through the gate: nobody to bring the ball to, so fetch ends and waiting at the door can win
    if (HUM.away) U.fetch = 0;
    if (this.cur === 'chase' && this.t < 8) U.chase += 0.3;
    if (this.cur === 'zoomies' && this.t < 7) U.zoomies += 0.5;
    if (this.cur === 'playbow' && this.sub !== 'done') U.playbow += 0.6;
    if (this.cur === 'shake' || this.cur === 'stretch' || this.cur === 'appease') U[this.cur] = this.done ? 0 : 1.2;
    if (this.forced && this.forced.until > now) U[this.forced.b] = Math.max(U[this.forced.b], ['shake', 'appease', 'stretch'].includes(this.forced.b) ? 1.6 : 0.9);
  },
  choose(dt) {
    const U = this.util;
    if (this.pending) { if (now >= this.pending.at) { const p = this.pending; this.pending = null; if (p.fn) p.fn(); else { this.kindNext = p.kind; this.causeNext = p.ev; this.set(p.b, p.why); } } return; }
    let best = 'idle', bv = -1; for (const b of BEH) if (U[b] > bv) { bv = U[b]; best = b; }
    if (!ON('L.sample')) { U[this.cur] += 0.12; if (U[this.cur] >= bv) best = this.cur; if (best !== this.cur) { this.lastChoice = { at: now, U: Object.assign({}, U), cur: this.cur, best, picked: best, path: 'argmax' }; this.kindNext = 'top'; this.causeNext = this.choiceEv(best, whyOf(best), 'top'); this.set(best, whyOf(best)); } return; }
    const commit = TV('Br.commit') * (1 + 0.35 * PT('independence'));
    const curU = U[this.cur] + (this.done ? -1 : commit);
    const lat = mul => ON('L.noise') ? ORG.exg(TV('Br.reactMu') * mul * (1 - 0.12 * PT('reactivity')), 0.06, TV('Br.reactTau') * mul) : 0;
    // react: something much better that cannot wait starts after a short heavy tailed latency, while the head already turns to it
    if (best !== this.cur && bv > curU + 0.05 && (REACTIVE.has(best) || (this.forced && this.forced.b === best && this.forced.until > now))) {
      this.pending = { b: best, why: whyOf(best), at: now + lat(1), look: this.causeOf(best) };
      { const P = this.pending, kind = this.forced && this.forced.b === best && this.forced.until > now ? 'forced' : 'react'; P.kind = kind; this.lastChoice = { at: now, U: Object.assign({}, U), cur: this.cur, curU, commit, best, picked: best, path: 'react', lat: P.at - now }; P.ev = this.choiceEv(best, P.why, kind, P.at - now); }
      return;
    }
    // otherwise choose only when the current act is done or its dwell ran out: sample, so the best option usually but not always wins
    if (this.done || now > this.dwell) {
      const T = TV('Br.temp'), ex = BEH.map(b => [b, Math.exp(((b === this.cur ? curU : U[b]) - bv) / T)]);
      let tot = ex.reduce((s, x) => s + x[1], 0), r = RNG() * tot, pickB = best; for (const [b, w] of ex) if ((r -= w) <= 0) { pickB = b; break; }
      this.dwell = now + ORG.exg(TV('Br.dwellMu'), 1, TV('Br.dwellTau'));
      if (pickB !== this.cur) this.pending = { b: pickB, why: whyOf(pickB) + (pickB !== best ? ', took a lower scored option this time' : ''), at: now + lat(0.6), look: this.causeOf(pickB) };
      else this.done = false;
      this.lastChoice = { at: now, U: Object.assign({}, U), cur: this.cur, curU, commit, T, probs: Object.fromEntries(ex.map(([b, w]) => [b, w / tot])), best, picked: pickB, path: 'sample' };
      if (pickB !== this.cur) { const P = this.pending; P.kind = pickB !== best ? 'sampled' : 'top'; this.lastChoice.lat = P.at - now; P.ev = this.choiceEv(pickB, P.why, P.kind, P.at - now); }
    }
  },
  // the sense event a choice answers: the newest sighting of the thing causeOf() turns the head to
  causeKey(b) { return ({ fetch: 'ball', chase: 'squirrel', greet: 'you', beg: 'you', playbow: 'you', obey: 'you', eat: 'bowl', treat: 'treat', sniff: 'scent', investigate: 'point' })[b] || null; },
  choiceEv(b, why, kind, lat) {
    const k = this.causeKey(b); let cause = null;
    if (k === 'scent') cause = this.evScent || null;
    else if (k === 'treat') { for (const id in percepts) if (id.startsWith('treat') && percepts[id].ev) cause = Math.max(cause || 0, percepts[id].ev); }
    else if (k === 'point') cause = this.evPoint || null;
    else if (k && percepts[k] && percepts[k].ev) cause = percepts[k].ev;
    if (cause && EV.get(cause) && SIMQ.t - EV.get(cause).t > 60) cause = null;
    return EV.emit({ agent: 'dog', kind: 'choice', b, text: b + (why ? ', ' + why : '') + (lat > 0.02 ? ', ' + (kind === 'react' || kind === 'forced' ? 'react' : 'start') + ' in ' + Math.round(lat * 1000) + ' ms' : ''), cause });
  },
  causeOf(b) {
    const p = id => percepts[id] && percepts[id].seen > -1e8 ? percepts[id].pos.clone() : null;
    return ({ fetch: p('ball'), chase: sq.visible ? sq.position.clone() : null, greet: V3(YOU.x, 1.5, YOU.z), beg: V3(YOU.x, 1.5, YOU.z), eat: V3(BOWL.x, 0.1, BOWL.z), playbow: V3(YOU.x, 1.5, YOU.z), investigate: this.inv && this.inv.p, obey: V3(YOU.x, 1.5, YOU.z) })[b] || null;
  },
  // pointing: following depends on gesture type, bond, and distance (Clark et al. 2019 meta analysis)
  point(target, proximal, dynamic) {
    if (this.cur === 'sleep' || this.cur === 'obey') return;
    let follow = true;
    if (ON('L.social')) {
      const dd = dist2(dog.pos, target), z = -0.4 + (proximal ? 1.2 : 0.2) + (dynamic ? 0.6 : 0.1) + 1.4 * (this.bond - 0.5) - 0.3 * PT('independence') - dd * 0.05;
      follow = RNG() < 1 / (1 + Math.exp(-z * 1.6));
    }
    this.evPoint = EV.emit({ agent: 'dog', kind: 'sense', sense: 'eye', text: (follow ? 'saw his point and followed it' : 'saw his point, ignored it') });
    if (follow) { this.inv = { p: target.clone(), until: now + 14, why: 'followed the point' }; this.force('investigate', 1.2); this.remember('the human pointed somewhere', 1.5); }
    else { this.pointT = now; this.say(pick(['?', 'your hand?', 'what']), 1.6); }
  },
});
