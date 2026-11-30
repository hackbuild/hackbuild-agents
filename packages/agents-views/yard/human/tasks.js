// tasks
const pct2 = v => Math.round(v * 100) + '%';
function pickThrowTarget() {
  for (let i = 0; i < 20; i++) {
    const a = HUM.yaw + rnd(-1.0, 1.0), r = rnd(5, 10), x = HUM.pos.x + Math.sin(a) * r, z = HUM.pos.z + Math.cos(a) * r;
    if (Math.hypot(x, z) > FENCE_R - 1.8) continue; if (OBST.some(o => o.kind !== 'you' && Math.hypot(o.x - x, o.z - z) < o.r + 0.8)) continue;
    return V3(x, 0, z);
  }
  const a = Math.atan2(-HUM.pos.x, -HUM.pos.z); return V3(HUM.pos.x + Math.sin(a) * 6, 0, HUM.pos.z + Math.cos(a) * 6);
}
// approach a dog from the side on a curve, slowing down, eyes off its face, then crouch (dog greeting practice)
function sideSpot(dist = 0.85) {
  if (!ON('L.hbody') || !TV('Hu.side')) return V3(dog.pos.x, 0, dog.pos.z);
  const lat = V3(Math.cos(dog.yaw), 0, -Math.sin(dog.yaw)), toH = V3(HUM.pos.x - dog.pos.x, 0, HUM.pos.z - dog.pos.z);
  const s = Math.sign(lat.dot(toH)) || 1, fw = V3(Math.sin(dog.yaw), 0, Math.cos(dog.yaw));
  return V3(dog.pos.x + lat.x * s * dist + fw.x * 0.15, 0, dog.pos.z + lat.z * s * dist + fw.z * 0.15);
}
function approachSpeed(base) { if (!ON('L.hbody')) return base; const d = dist2(HUM.pos, dog.pos); return base * clamp(d / 2.6, 0.38, 1); }
function humPoint(p) { HUM.point = { p: p.clone(), t0: now, fired: false }; HUM.look = p.clone(); }
function humTask(dt) {
  const T = HUM.task; if (!T) return; T.t += dt;
  const m = HUM.motor, dogP = V3(dog.pos.x, 0, dog.pos.z), dogBack = dog.root.position.clone().add(V3(0, 0.42, 0)), dogFace = headWorld(V3(), V3());
  const end = () => { HUM.task = null; HUM.reach = null; m.mode = 'stop'; haRelease(); HUM.phoneOn = false; };
  const kneel = () => { if (!HA.act || HA.act.name !== 'kneel') haAct('kneel'); };
  switch (T.name) {
    case 'watch': m.mode = 'stop'; HUM.look = dogFace; if (T.t > (T.args.dur || 4)) end(); break;
    case 'chat': m.mode = 'face'; m.face = dogP; HUM.look = dogFace; if (!T.s) { T.s = 'said'; humSay(T.args.line || pick(H_LINES.chat), 3.5, false, true); } if (T.t > 5) end(); break;
    case 'wander':
      if (!T.args.to) { const a = rnd(0, Math.PI * 2), r = rnd(1.5, 4); T.args.to = V3(clamp(dog.pos.x + Math.sin(a) * r, -10, 10), 0, clamp(dog.pos.z + Math.cos(a) * r, -10, 10)); }
      m.mode = 'goto'; m.target.copy(T.args.to); m.speed = 1.25; m.stopDist = 0.4; HUM.look = T.t % 6 < 3 ? dogBack : null;
      if (m.done || T.t > 15) end(); break;
    case 'get_ball': {
      if (ball.held) { end(); startTask('watch', { dur: 3 }, 'the dog has the ball'); break; }
      if (HUM.holding) { end(); startTask('throw', {}, 'got the ball'); break; }
      const bp = bodyPos(ball); HUM.look = bp;
      if (T.args.delay && T.t < T.args.delay) { m.mode = 'face'; m.face = bp; HUM.look = T.t < T.args.delay * 0.5 ? dogFace : bp; break; }
      if (!T.k) { m.mode = 'goto'; m.target.copy(bp).setY(0); m.speed = 1.5; m.stopDist = 0.55; m.face = bp; }
      if (T.k || (m.done && T.t > 0.2)) { T.k = 1; m.mode = 'stop'; kneel(); HUM.reach = bp; T.reachT = (T.reachT || 0) + dt; if (haKneeling() && T.reachT > 1.6) { humanHold(true); HUM.reach = null; haRelease(); } }
      if (T.t > 25) end(); break;
    }
    case 'throw': {
      if (!HUM.holding && HUM.throwT < 0) { end(); break; }
      if (!T.args.to) T.args.to = pickThrowTarget();
      const to = T.args.to;
      if (HUM.throwT < 0) {
        m.mode = 'face'; m.face = to; HUM.look = V3(to.x, H(to.x, to.z) + 0.5, to.z);
        if (m.done || T.t > 2.5) { if (!T.args.user || RNG() < 0.6) humSay(pick(H_LINES.throw), 2, true); HUM.plan = throwPlan(); HUM.throwT = 0; HUM.released = false; HUM.throwTo = to.clone(); }
      } else if (HUM.throwT > (HUM.plan ? HUM.plan.T : 1)) end();
      break;
    }
    case 'pet': {
      if (!T.k) { const sp = sideSpot(); m.mode = 'goto'; m.target.copy(sp); m.speed = approachSpeed(1.4); m.stopDist = ON('L.hbody') ? 0.25 : 0.8; m.face = dogP; }
      HUM.look = ON('L.hbody') && !T.k && dist2(HUM.pos, dog.pos) < 2.6 ? dog.root.position.clone().add(V3(0, 0.25, 0)) : dogBack;
      if (T.k || (m.done && T.t > 0.2)) { T.k = 1; m.mode = 'face'; m.face = dogP; if (T.args.crouch) { if (!HA.act || HA.act.name !== 'crouch') haAct('crouch'); } else kneel(); HUM.reach = dogBack; T.petT = (T.petT || 0) + dt; if (T.petT > 0.8 && !T.s) { T.s = 'said'; humSay(pick(H_LINES.pet)); } if (Math.floor(T.petT / 0.9) !== Math.floor((T.petT - dt) / 0.9)) pet(); if (T.petT > 5.5 || dist2(HUM.pos, dog.pos) > 1.6) end(); }
      if (T.t > 20) end(); break;
    }
    case 'feed': {
      const bw = V3(BOWL.x, 0, BOWL.z); if (!T.k) { m.mode = 'goto'; m.target.copy(bw); m.speed = 1.4; m.stopDist = 0.65; m.face = bw; } HUM.look = bw.clone().setY(0.1);
      if (T.k || (m.done && T.t > 0.2)) { T.k = 1; m.mode = 'stop'; kneel(); HUM.reach = V3(BOWL.x, H(BOWL.x, BOWL.z) + 0.15, BOWL.z); T.f = (T.f || 0) + dt; if (T.f > 1.8 && !T.s) { T.s = 'filled'; foodAmt = 1; emitSound(V3(BOWL.x, 0.2, BOWL.z), 0.45, 'kibble'); scentSrc.push({ x: BOWL.x, z: BOWL.z, s: 1.2, t: now }); humSay(pick(H_LINES.feed)); } if (T.f > 3.2) end(); }
      if (T.t > 25) end(); break;
    }
    case 'phone': {
      // head down, hand up, the dog drops out of his attention (mind elsewhere about half the time, Killingsworth and Gilbert 2010)
      m.mode = 'stop'; HUM.phoneOn = true; HUM.look = handPos(V3()).add(humForward(V3()).multiplyScalar(0.15)).add(V3(0, -0.05, 0));
      if (brain.barkT > now - 0.4 && !T.glanced) { T.glanced = true; humLater(humLat(0.38, 0.08, 0.1), () => { if (HUM.task === T) { T.glanceUntil = now + 1.2; } }); }
      if (T.glanceUntil > now) HUM.look = dogFace;
      if (T.t > T.args.dur) { HUM.phoneOn = false; end(); }
      break;
    }
    case 'errand': {
      // out through the gate for a while: the dog waits, then greets him harder the longer he was gone (Rehn and Keeling 2011)
      if (!T.s) { T.s = 'out'; humSay(pick(H_LINES.leave), 2.2, true); }
      if (T.s === 'out') { m.mode = 'goto'; m.target.copy(GATE); m.speed = 1.35; m.stopDist = 0.4; HUM.look = null; if (m.done || T.t > 25) { T.s = 'away'; HUM.away = true; HUM.root.visible = false; HUM.awayT0 = now; HUM.awayDur = T.args.hours * TV('W.dayMin') * 60 / 24 / Math.max(+$('tempo').value, 0.25); } }
      if (T.s === 'away') { m.mode = 'stop'; if (now - HUM.awayT0 > HUM.awayDur) { T.s = 'back'; HUM.away = false; HUM.root.visible = true; brain.reunion(T.args.hours); humSay(pick(H_LINES.back), 2.2, true); emitSound(humHead(V3()), 0.6, 'voice'); } }
      if (T.s === 'back') { m.mode = 'goto'; m.target.copy(SEAT); m.speed = 1.2; m.stopDist = 1.2; HUM.look = dogFace; if (dist2(HUM.pos, dog.pos) < 1.4 && !T.k) { T.k = 1; m.mode = 'stop'; haAct('crouch'); HUM.reach = dogBack; humLater(2.5, () => { if (HUM.task === T) { haRelease(); HUM.reach = null; end(); } }); } if (T.t > 120) end(); }
      break;
    }
    case 'stroll': {
      // a loop of the yard with the dog, about the one walk a day most owners give (Westgarth 2019)
      if (!T.path) { const a0 = Math.atan2(HUM.pos.x, HUM.pos.z), dir = RNG() < 0.5 ? 1 : -1; T.path = Array.from({ length: 7 }, (_, i) => { const a = a0 + dir * (i + 1) * 0.9, r = 9.5 + rnd(-1, 1); return V3(Math.sin(a) * r, 0, Math.cos(a) * r); }); T.i = 0; humCue('come', true); brain.stroll = { on: true }; }
      const wp = T.path[T.i]; m.mode = 'goto'; m.target.copy(wp); m.speed = dist2(HUM.pos, dog.pos) > 5 ? 0.8 : 1.15; m.stopDist = 0.8; HUM.look = T.t % 9 < 3 ? dogFace : null;
      if (m.done) { T.i++; if (T.i >= T.path.length) { brain.stroll = null; end(); } }
      if (T.t > 120) { brain.stroll = null; end(); }
      break;
    }
    case 'sit': {
      // the porch bench: sit down, idle or talk, get up
      if (!T.s) { m.mode = 'goto'; m.target.copy(SEAT); m.speed = 1.2; m.stopDist = 0.25; m.face = null; if (m.done) { T.s = 'turn'; m.done = false; } }
      // back to the bench before sitting: wait until he actually faces away from the backrest, not on a stale done flag from the walk
      else if (T.s === 'turn') { m.mode = 'face'; m.face = V3(SEAT.x, 0, SEAT.z - 5); const e = Math.abs(wrapA(Math.PI - HUM.yaw)), ke = Math.min(1, dt * 5); HUM.pos.x += (SEAT.x - HUM.pos.x) * ke; HUM.pos.z += (SEAT.z - HUM.pos.z) * ke; if (e < 0.12 && Math.abs(HUM.w) < 0.4) { T.s = 'down'; T.k = 0; haSit(true); } if (T.t > 30) { T.s = 'down'; T.k = 0; haSit(true); } }
      if (T.s === 'down') { m.mode = 'stop'; T.k += dt; HUM.look = dist2(HUM.pos, dog.pos) < 8 ? dogFace : null; if (T.k > 3 && RNG() < dt * 0.04) humSay(pick(H_LINES.chat), 3.5); if (T.k > T.args.dur) { haSit(false); T.s = 'up'; T.k = 0; }
        // the dog bringing the ball does not stand him up: he stays seated, says so once, and the ball waits at his feet for after
        else if (brain.cur === 'fetch' && ball && ball.held && dist2(dog.pos, HUM.pos) < 2 && !T.ballSaid) { T.ballSaid = 1; humSay(pick(H_LINES.sitBall), 2.5); } }
      if (T.s === 'up') { m.mode = 'stop'; T.k += dt; if (!HA.sit) end(); }
      if (T.t > 400) { haSit(false); end(); }
      break;
    }
    case 'point': { m.mode = 'face'; m.face = T.args.p; if (!T.s) { T.s = 'pointed'; humPoint(T.args.p); } if (T.s === 'pointed' && T.t > 1.36) { T.s = 'said'; humSay(pick(H_LINES.point), 2, true); } HUM.look = T.t < 1.9 ? T.args.p : T.t < 2.6 ? dogFace : T.args.p; if (T.t > 3.4) end(); break; }
    case 'call': { m.mode = 'face'; m.face = dogP; HUM.look = dogFace; if (!T.s) { T.s = 'called'; humCue('come', true); haAct('interact'); } if (T.t > 2) end(); break; }
    case 'train': {
      const tr = HUM.train, A = T.args;
      HUM.look = dogFace;
      if (!T.s) { T.s = 'intro'; tr.word = A.word; tr.trick = A.trick; tr.tries = 0; tr.ok = 0; humSay(pick(H_LINES.trainStart)); T.k = 0; renderHumTrain(); }
      const dd = dist2(HUM.pos, dog.pos);
      if (T.s === 'intro' && T.t > 2) T.s = 'approach';
      if (T.s === 'approach') { m.mode = 'goto'; m.target.copy(ON('L.hbody') ? sideSpot(1.4) : dogP); m.speed = approachSpeed(1.4); m.stopDist = ON('L.hbody') ? 0.4 : 1.6; m.face = dogP; if (dd > 4 && (!T.lastCall || now - T.lastCall > 6)) { T.lastCall = now; humCue('come', true); } if (dd < 2.6 || T.t > 20) { T.s = 'cue'; T.k = 0; } }
      if (T.s === 'cue') { m.mode = 'face'; m.face = dogP; T.k += dt; if (T.k > 1.0 && brain.cur !== 'sleep') { humCue(A.word); T.cueT = now; T.s = 'judge'; tr.tries++; } }
      if (T.s === 'judge') {
        const trial = brain.trial;
        const ready = trial && trial.t0 >= T.cueT && (trial.done || now - T.cueT > 5.5);
        if (ready || now - T.cueT > 7) {
          if (trial && trial.action === 'ignored' && !T.rep && trial.t0 >= T.cueT) { T.rep = 1; T.cueT = now; humLater(humLat(0.6, 0.1, 0.3), () => humCue(A.word.toUpperCase().slice(0, 1) + A.word.slice(1), false)); break; }
          T.rep = 0;
          const off = brain.offered && brain.offered.a === A.trick && now - brain.offered.t < 4 && brain.offered.t > T.cueT - 1;
          const ok = (trial && trial.t0 >= T.cueT && trial.action === A.trick) || (ON('L.learn') && off);
          // praise lands about 0.62 s after the response and food about 0.98 s (Browne), later when he is tired or distracted
          if (ok) { tr.ok++; HUM.mood.pleasedT = 1; humLater(humLat(0.47, 0.11, 0.15), () => { humSay(pick(H_LINES.praise), 2.2, true); brain.reward(0.8, 'praise'); }); if (RNG() < 0.5) humLater(humLat(0.73, 0.15, 0.25), () => tossTreat(true)); if (RNG() < 0.3) haAct('celebrate'); }
          else if (trial && trial.action !== 'none' && trial.action !== 'ignored') { HUM.mood.frusT = Math.min(1, (HUM.mood.frusT || 0) + 0.35); humLater(humLat(0.5, 0.1, 0.2), () => { humSay(pick(H_LINES.no), 2); brain.reward(-0.5, 'no'); HUM.shakeT = 1.1; }); }
          else humSay(A.word + '. ' + H_LINES.missed, 2);
          tr.hist.unshift({ word: A.word, trick: A.trick, got: trial ? trial.action : 'none', ok }); tr.hist.length = Math.min(tr.hist.length, 8);
          renderHumTrain(); T.s = 'rest'; T.k = 0;
        }
      }
      if (T.s === 'rest') { T.k += dt; if (T.k > 2.6) { if (tr.tries >= A.reps) { humSay(pick(H_LINES.trainDone)); HUM.lastTrain = now; T.s = 'done'; T.k = 0; } else { T.s = dd > 3.5 ? 'approach' : 'cue'; T.k = 0; } } }
      if (T.s === 'done') { T.k += dt; if (T.k > 2) end(); }
      if (T.t > 120) end();
      break;
    }
    default: end();
  }
}
