// dog brain: running the chosen behaviour each frame, obeying a cue, and the fetch.
Object.assign(brain, {
  run(dt) {
    const b = this.cur, d = this.d;
    motor.ignore = null;
    const youP = V3(YOU.x, 0, YOU.z), youHead = V3(YOU.x, H(YOU.x, YOU.z) + 1.6, YOU.z);
    const lookSalient = () => {
      const s = attention.focus();
      if (this.soundLook && this.soundLook.until > now) lookAt(this.soundLook.p);
      else if (s) lookAt(s);
      else if (ON('L.noise')) { dog.head.tYaw = dog.org.hn1.x * 0.6; dog.head.tPitch = 0.05; dog.head.tRoll = 0; }
      else { const sw = Math.sin(now * 0.4) * 0.7; dog.head.tYaw = sw; dog.head.tPitch = 0.05; dog.head.tRoll = 0; }
    };
    const P = dog.postureT;
    for (const k in P) P[k] = 0; // each executor states the posture it wants every frame
    if (this.calm && this.calm.k === 'freeze' && b !== 'obey') { motor.mode = 'stop'; return; }
    if (b === 'idle') {
      if (!this.sub) { this.sub = RNG() < 0.35 + 0.1 * PT('activity') * -1 ? 'sit' : 'stand'; this.subT = ON('L.noise') ? ORG.exg(5, 1, 5) : rnd(5, 11); }
      motor.mode = 'stop'; P.sit = this.sub === 'sit' ? 1 : 0; lookSalient();
      if (this.sub === 'sit' && dog.posture.sit > 0.9 && !this.offeredSit && ON('L.learn')) { this.offeredSit = true; this.offerTrick('sit'); }
      this.subT -= dt; if (this.subT < 0) { this.sub = ''; this.offeredSit = false; this.done = true; }
    } else if (b === 'explore') {
      if (!this.wp || this.subT <= 0 || motor.done) { this.wp = exploreTarget(); this.subT = 14; motor.done = false; this.hops = (this.hops || 0) + 1; if (this.hops > 3 && RNG() < 0.4) { this.done = true; this.hops = 0; } }
      motor.mode = 'goto'; motor.target.copy(this.wp); motor.speed = (d.curiosity > 0.6 ? 1.9 : 1.0) * (this.wpFast ? 1.4 : 0.8); motor.stopDist = 0.5; this.subT -= dt;
      lookSalient();
    } else if (b === 'sniff') sniffRun(this, dt);
    else if (b === 'eat') {
      const bp = V3(BOWL.x, 0, BOWL.z);
      motor.mode = 'goto'; motor.target.copy(bp); motor.speed = 1.6; motor.stopDist = 0.52; motor.face = bp; motor.ignore = null;
      if (motor.done && dist2(dog.pos, bp) < 0.6) { P.reach = 1; lookAt(V3(BOWL.x, H(BOWL.x, BOWL.z), BOWL.z)); dog.head.tPitch += Math.sin(now * 9) * 0.08 + (NG.active ? 0.4 : 0); if (foodAmt > 0) { foodAmt = Math.max(0, foodAmt - dt * 0.05); d.hunger = clamp(d.hunger - dt * 0.09, 0, 1); this.v = clamp(this.v + dt * 0.04, -1, 1); } else if (this.t > 4) this.done = true; }
      else lookAt(V3(BOWL.x, 0.1, BOWL.z));
    } else if (b === 'treat') {
      const k = Object.keys(percepts).find(k => k.startsWith('treat') && percepts[k].conf > 0.3); const p = k && percepts[k];
      if (!p || !p.obj || !treats.includes(p.obj)) { this.done = true; return; }
      const tp = bodyPos(p.obj);
      motor.mode = 'goto'; motor.target.copy(tp); motor.speed = 3; motor.stopDist = 0.42; lookAt(tp);
      if (dist2(headWorld(dog.mouthL, tmpV[1]), tp) < 0.2 || (motor.done && this.t > 1)) { P.reach = 1; if (NG.active) dog.head.tPitch += 0.4; if (dist2(headWorld(dog.mouthL, tmpV[1]), tp) < 0.36 || (NG.active && dist2(dog.pos, tp) < 0.55)) { removeDyn(p.obj); d.hunger = clamp(d.hunger - 0.12, 0, 1); this.v = clamp(this.v + 0.2, -1, 1); this.say('crunch', 1.4); if (this.begStart && now - this.begStart < 12) { this.begRel.ok++; this.begStart = 0; } if (ON('L.learn')) this.reward(0.6, 'treat'); } }
    } else if (b === 'fetch') this.fetch(dt, youP, youHead);
    else if (b === 'chase') {
      const spp = sq.position.clone();
      motor.mode = 'goto'; motor.target.copy(spp); motor.speed = 5.2; motor.stopDist = squirrel.state === 'tree' ? 0.75 : 0.25; lookAt(spp.clone().add(V3(0, 0.1, 0)));
      const barkGap = ON('L.organic') ? 0.8 / (1 + 0.4 * PT('aggression')) : 0.8;
      if (squirrel.state === 'tree') { motor.ignore = OBST.find(o => o.kind === 'tree' && Math.hypot(o.x - spp.x, o.z - spp.z) < 0.6); lookAt(spp.clone().add(V3(0, 0.2, 0))); if (now - this.barkT > barkGap && motor.done) { this.barkT = now; bark(dog.root.position, 1.05, 2); emitSound(dog.root.position, 0.5, 'bark'); } }
      else if (now - this.barkT > 1.4 && RNG() < 0.4) { this.barkT = now; bark(dog.root.position, 1.1, 1); }
      if (!sq.visible) this.done = true;
    } else if (b === 'greet') {
      // calm dogs come in on a curve, excited ones straight; then sit and look up
      motor.mode = 'goto'; motor.target.copy(youP); motor.speed = d.social > 0.6 ? 2.8 : 1.4; motor.stopDist = 1.15; motor.face = youP;
      lookAt(youHead); if (motor.done) { P.sit = this.t > 4 ? 1 : 0; if (this.t > 10) this.done = true; }
      if (motor.done && this.lookingAtYou && HUM.lookingAtDog && ON('L.learn') && RNG() < dt * 0.15 * TV('Ln.offer')) { const a = this.sampleOffer(); if (a === 'sit') P.sit = 1; else if (a === 'down') P.down = 1; this.offerTrick(a); }
    } else if (b === 'beg') {
      if (!this.begStart) { this.begStart = now; this.begRel.n++; }
      motor.mode = 'goto'; motor.target.copy(youP); motor.speed = 1.2; motor.stopDist = 0.9; motor.face = youP; lookAt(youHead, 0.2);
      if (motor.done) { P.sit = 1; if (RNG() < dt * 0.25) whine(dog.root.position); if (ON('L.learn') && dog.posture.sit > 0.9 && !this.begOff) { this.begOff = true; this.offerTrick('sit'); } }
      if (this.t > 9) { this.done = true; this.begOff = false; }
    } else if (b === 'playbow') playbowRun(this, dt, youP, youHead);
    else if (b === 'zoomies') {
      if (!this.wp || motor.done || this.subT <= 0) { const a = Math.atan2(dog.pos.x, dog.pos.z) + rnd(1.2, 2.2), r = rnd(4, 9); this.wp = V3(Math.sin(a) * r, 0, Math.cos(a) * r); this.subT = 3; motor.done = false; }
      motor.mode = 'goto'; motor.target.copy(this.wp); motor.speed = 5.6; motor.stopDist = 0.8; this.subT -= dt; lookForward(-0.1);
      if (d.play < 0.4) this.done = true;
    } else if (b === 'rest') {
      motor.mode = 'stop'; P.down = 1; lookSalient(); dog.head.tPitch = Math.max(dog.head.tPitch, 0.1);
      if (this.t > 8 && d.fatigue < 0.3) this.done = true;
    } else if (b === 'sleep') sleepRun(this, dt);
    else if (b === 'obey') this.obey(dt, youP, youHead);
    else if (b === 'confused') {
      motor.mode = 'face'; motor.face = youP; lookAt(youHead, 0.42); this.cmd && (this.cmd.t += dt); if (!this.cmd || this.cmd.t > 2.6) { this.cmd = null; this.trial && (this.trial.done = now); this.done = true; }
    } else if (b === 'shake') {
      motor.mode = 'stop'; lookForward(0); if (this.t < 0.05) startShake(); if (this.t > 0.3 && !dog.org.shake) this.done = true;
    } else if (b === 'stretch') {
      // a play bow shaped front stretch, then a hind stretch, then often a shake
      motor.mode = 'stop'; P.bow = this.t < 1.6 ? 1 : 0; P.sit = 0; lookForward(this.t < 1.6 ? -0.3 : 0.1);
      if (this.t > 1.2 && this.t < 1.4) this.say(pick(LINES.stretch), 1.5);
      if (this.t > 2.4) { this.done = true; if (RNG() < 0.6) this.force('shake', 1); }
    } else if (b === 'appease') {
      // avoid eye contact, ears back, tail low, head down, a lick and sometimes a paw lift, all within 10 s of the scolding
      motor.mode = 'stop'; dog.earPerk = -1; this.v = Math.min(this.v, -0.2); if (dog.posture.sit > 0.5) P.sit = 1; if (dog.posture.down > 0.5) P.down = 1;
      const away = wrapA(Math.atan2(YOU.x - dog.pos.x, YOU.z - dog.pos.z) - dog.yaw) + (this.awaySide || (this.awaySide = RNG() < 0.5 ? 0.9 : -0.9));
      dog.head.tYaw = clamp(away, -1.3, 1.3); dog.head.tPitch = 0.55; dog.head.tRoll = 0;
      if (dog.posture.sit > 0.6 && this.t > 0.8 && this.t < 1.6) dog.pawLift = 0.6; else dog.pawLift = 0;
      if (dog.tongue && Math.sin(this.t * 7) > 0.92) dog.tongue.visible = true;
      if (this.t > (this.appDur || (this.appDur = ON('L.noise') ? ORG.exg(2.2, 0.4, 1.4) : 3))) { this.done = true; this.appDur = 0; this.awaySide = 0; if (RNG() < 0.4) this.force('shake', 1.5); }
    } else if (b === 'investigate') investigateRun(this, dt);
    else if (b === 'follow') {
      // walk with him a little behind and to the side; sniff detours, then trot to catch up
      const hf = V3(Math.sin(HUM.yaw), 0, Math.cos(HUM.yaw)), hl = V3(Math.cos(HUM.yaw), 0, -Math.sin(HUM.yaw)), side = this.fSide || (this.fSide = RNG() < 0.5 ? 1 : -1);
      const spot = V3(HUM.pos.x - hf.x * 0.7 + hl.x * side * 0.9, 0, HUM.pos.z - hf.z * 0.7 + hl.z * side * 0.9), far = dist2(dog.pos, HUM.pos);
      // sniff detours start only from beside him, and a lag past 1.8 m is closed at a trot; before, detours started up to 3 m back
      // and the dog only trotted past 3 m, so it hung 2 to 3 m behind (stroll-follow, 2026-11-22)
      if (!this.fSniff && far < 1.6 && RNG() < dt / 9) this.fSniff = now + ORG.exg(2, 0.5, 1.5);
      if (this.fSniff && now < this.fSniff) { motor.mode = 'stop'; dog.head.tPitch = 0.95; dog.head.tYaw = Math.sin(now * 2.5) * 0.3; }
      else { this.fSniff = 0; motor.mode = 'goto'; motor.target.copy(spot); motor.speed = far > 3 ? 2.6 : far > 1.8 ? 2.2 : clamp(HUM.v * 1.1 + 0.2, 0.6, 2); motor.stopDist = 0.4; if (RNG() < 0.02) lookAt(humHead(V3())); else lookForward(0.1); }
      if (!this.stroll) this.done = true;
    } else if (b === 'waitdoor') {
      // waits by the gate, lies down, whines now and then, ears up at every sound; often dozes off
      const g = V3(GATE.x + 0.8, 0, GATE.z - 1.6); motor.mode = 'goto'; motor.target.copy(g); motor.stopDist = 0.6; motor.speed = 1.4; motor.face = V3(GATE.x, 0, GATE.z);
      if (motor.done) { P.down = this.t > 6 ? 1 : 0; P.sit = this.t <= 6 ? 1 : 0; lookAt(V3(GATE.x, 0.8, GATE.z)); if (RNG() < dt * 0.05) { whine(dog.root.position); this.say(pick(LINES.waitdoor), 2); } }
      if (!HUM.away) this.done = true;
    } else if (b === 'nudge') {
      // attention seeking while he is on his phone: come close, sit, paw, a demand bark
      const youP2 = V3(YOU.x, 0, YOU.z); motor.mode = 'goto'; motor.target.copy(youP2); motor.speed = 1.6; motor.stopDist = 0.85; motor.face = youP2; lookAt(humHead(V3()));
      if (motor.done) { P.sit = 1; if (dog.posture.sit > 0.8 && Math.sin(this.t * 1.7) > 0.9) dog.pawLift = 0.5; else dog.pawLift = 0; if (this.t > 3 && now - this.barkT > ORG.exg(3, 0.5, 2)) { this.barkT = now; bark(dog.root.position, 1.1, 1); emitSound(dog.root.position, 0.45, 'bark'); } }
      if (!HUM.phoneOn || this.watched || this.t > 14) { this.done = true; dog.pawLift = 0; }
    }
    // calming overlays: a head turn away or ground sniff on top of whatever the dog is doing
    if (this.calm && this.calm.k === 'turn') { dog.head.tYaw = clamp(dog.head.tYaw + this.calm.side * 1.0, -1.4, 1.4); dog.head.tPitch += 0.15; }
    if (this.calm && this.calm.k === 'sniff') { dog.head.tPitch = 0.95; }
    // gaze following: after eye contact he looks somewhere else, and the dog often follows his gaze (Teglas 2012)
    if (ON('L.social') && now - (this.mutualT || -9) < 2 && !HUM.lookingAtDog && HUM.look && b !== 'sleep' && b !== 'obey') {
      if (!this.gfPos || this.gfPos.distanceTo(HUM.look) > 1) { this.gfPos = HUM.look.clone(); this.gf = RNG() < 0.65 ? now + 1.2 : 0; }
      if (this.gf > now) lookAt(HUM.look);
    }
  },
  obey(dt, youP, youHead) {
    const c = this.cmd, P = dog.postureT; if (!c) { this.done = true; return; } c.t += dt;
    const finish = (hold = 6) => { if (this.trial && !this.trial.done) { this.trial.done = now; const e = this.trace.find(x => x.cue === c.cue && !x.done); if (e) e.done = now; this.say(pick(LINES.obey), 1.8); } if (c.t > hold) { this.cmd = null; this.done = true; } };
    const sitDone = () => NG.active ? (NG.guidance === 'Sit' && this.t > 1.4) : dog.posture.sit > 0.85, downDone = () => NG.active ? (NG.guidance === 'Lie' && this.t > 1.8) : dog.posture.down > 0.85;
    switch (c.action) {
      case 'sit': motor.mode = 'stop'; P.sit = 1; lookAt(youHead); if (sitDone()) finish(7); break;
      case 'down': motor.mode = 'stop'; P.down = 1; lookAt(youHead); if (downDone()) finish(8); break;
      case 'paw': motor.mode = 'stop'; P.sit = 1; lookAt(youHead); if (dog.posture.sit > 0.8) { dog.pawLift = lerp(dog.pawLift, c.t < 4.5 ? 1 : 0, 1 - Math.exp(-dt * 6)); if (dog.pawLift > 0.8) finish(5); } break;
      case 'come': motor.mode = 'goto'; motor.target.copy(youP); motor.speed = 3.2; motor.stopDist = 0.95; motor.face = youP; lookAt(youHead); if (motor.done) { P.sit = 1; if (sitDone() || dog.posture.sit > 0.8) finish(5); } if (c.t > 14) { this.cmd = null; this.done = true; } break;
      case 'stay': motor.mode = 'stop'; P.sit = dog.posture.sit > 0.5 ? 1 : 0; lookAt(youHead); if (c.t > 1.5) finish(11); break;
      case 'spin': if (!c.spun) { c.spun = 0; } motor.mode = 'turn'; motor.turnRate = 3.4; c.spun += Math.abs(dog.w) * dt * (NG.active ? 0.8 : 1); lookForward(0); if (c.spun > Math.PI * 2) { motor.mode = 'stop'; motor.turnRate = 0; finish(0.6); } if (c.t > 8) { this.cmd = null; this.done = true; } break;
      case 'speak': motor.mode = 'stop'; lookAt(youHead); if (!c.b) { c.b = 1; SIMQ.after(0.3, () => { bark(dog.root.position, 1, 2); dog.head.tPitch -= 0.3; }); } if (c.t > 1.2) finish(2); break;
      case 'fetch': if (ball && !ball.held) { this.cmd = null; this.trial.done = now; this.force('fetch', 3); } else this.cmd = null; this.done = true; break;
      case 'bed': { const bp = V3(BED.x, 0, BED.z); motor.mode = 'goto'; motor.target.copy(bp); motor.speed = 1.8; motor.stopDist = 0.2; if (motor.done) { P.down = 1; if (downDone()) finish(6); } if (c.t > 16) { this.cmd = null; this.done = true; } break; }
      default: this.cmd = null; this.done = true;
    }
  },
  fetch(dt, youP, youHead) {
    const P = dog.postureT, bp = bodyPos(ball);
    if (ball.held) {
      if (this.sub !== 'return' && this.sub !== 'drop' && this.sub !== 'keep') {
        // independent dogs sometimes play keep away before bringing it back
        this.sub = ON('L.organic') && RNG() < 0.12 + 0.12 * PT('independence') ? 'keep' : 'return'; this.subT = 0; this.say(this.sub === 'keep' ? 'catch me first' : pick(['got it.', 'bringing it', 'mine but yours']), 2);
      }
      if (this.sub === 'keep') { this.subT += dt; if (!this.wp || motor.done) { const a = Math.atan2(dog.pos.x - YOU.x, dog.pos.z - YOU.z) + rnd(-0.8, 0.8); this.wp = V3(YOU.x + Math.sin(a) * rnd(3, 5), 0, YOU.z + Math.cos(a) * rnd(3, 5)); motor.done = false; } motor.mode = 'goto'; motor.target.copy(this.wp); motor.speed = 2.6; motor.stopDist = 0.6; lookAt(youHead); if (this.subT > rnd(4, 7)) this.sub = 'return'; }
      if (this.sub === 'return') { motor.mode = 'goto'; motor.target.copy(youP); motor.speed = 2.4; motor.stopDist = 0.85; motor.face = youP; lookAt(youHead); if (motor.done) { this.sub = 'drop'; this.subT = 0; } }
      if (this.sub === 'drop') { motor.mode = 'face'; motor.face = youP; P.reach = 1; this.subT += dt; if (this.subT > 0.7) { setHeld(ball, false); const f = V3(Math.sin(dog.yaw), 0, Math.cos(dog.yaw)); ball.rb.setLinvel({ x: f.x * 0.6, y: 0.2, z: f.z * 0.6 }, true); this.sub = 'wait'; this.subT = 0; this.d.play = clamp(this.d.play - 0.12, 0, 1); this.v = clamp(this.v + 0.15, -1, 1); } }
      return;
    }
    if (this.sub === 'wait') { motor.mode = 'face'; motor.face = youP; P.sit = 1; lookAt(youHead, 0.15); this.subT += dt; if (this.subT > 1.2 && this.subT < 1.4) this.say('again? again?', 2.4); const pv = percepts.ball; if (pv && pv.vis && pv.speed > 1.5) { this.sub = 'seek'; P.sit = 0; } if (this.subT > 9) { this.d.play = clamp(this.d.play - 0.2, 0, 1); this.done = true; this.dwell = 0; } return; }
    const pv = percepts.ball;
    if (this.sub !== 'seek') this.say(pv && pv.vis ? pick(['BALL', 'mine.', 'ball ball ball']) : 'where did it go', 2);
    this.sub = 'seek';
    let target = null;
    if (pv && pv.vis) { target = pv.pos.clone().addScaledVector(pv.vel || V3(), 0.25); }
    else if (pv && pv.seen > -1e8) { target = memPos(pv); if (dist2(dog.pos, target) < 0.8) {
      // blocked goal: search, then a look back at the human for help (Marshall-Pescini 2009: first look about 14 s, scaled)
      if (!this.search) this.lbAt = ON('L.social') ? Math.min(30, ORG.gamma(1.36, 10.3)) * TV('Br.lookBack') : 99;
      this.search = (this.search || 0) + dt;
      if (this.search > this.lbAt && this.search < this.lbAt + 1.5) { lookAt(humHead(V3())); this.lookBackT = now; }
      else { dog.head.tYaw = Math.sin(now * 2.2) * 1.1; dog.head.tPitch = 0.3; }
      if (this.search > Math.max(4, Math.min(this.lbAt + 3, 12))) { pv.seen = -1e9; this.search = 0; } return; } }
    if (!target) { motor.mode = 'turn'; motor.turnRate = 1.6; dog.head.tYaw = Math.sin(now * 2) * 0.9; return; }
    this.search = 0;
    const dd = dist2(dog.pos, target);
    motor.mode = 'goto'; motor.target.copy(target); motor.speed = dd > 2.5 ? 4.6 : clamp(dd * 1.3, 0.6, 2.6); motor.stopDist = 0.4; motor.face = target; lookAt(pv && pv.vis ? pv.pos : target);
    const mouth = headWorld(dog.mouthL, tmpV[1]);
    if (pv && pv.vis && dd < 0.9) { P.reach = 1; if (NG.active) dog.head.tPitch += 0.45; }
    const hd = Math.hypot(mouth.x - bp.x, mouth.z - bp.z);
    if ((hd < 0.3 || (NG.active && dd < 0.5)) && bp.y < mouth.y + 0.1 && bodyVel(ball).length() < 2.2) { setHeld(ball, true); this.grabT = now; this.v = clamp(this.v + 0.2, -1, 1); this.a = clamp(this.a + 0.1, 0, 1); }
  }
});
// play bow: about 2.25 s, given when the partner is looking, after a lull, then a run away invitation (Byosiere, Espinosa and Smuts 2016)
function playbowRun(B, dt, youP, youHead) {
  const P = dog.postureT;
  if (!B.sub) { B.sub = 'face'; B.subT = 0; B.bowDur = ON('L.noise') ? ORG.exg(1.8, 0.3, 0.45) : 2.25; }
  B.subT += dt;
  if (B.sub === 'face') { motor.mode = 'face'; motor.face = youP; lookAt(youHead); if (motor.done || B.subT > 1.2) { B.sub = 'bow'; B.subT = 0; } }
  else if (B.sub === 'bow') {
    motor.mode = 'stop'; P.bow = 1; lookAt(youHead);
    // without eye contact the dog barks to get it
    if (ON('L.social') && !HUM.lookingAtDog && now - B.barkT > 1.2) { B.barkT = now; bark(dog.root.position, 1.15, 1); emitSound(dog.root.position, 0.4, 'bark'); }
    else if (!ON('L.social') && now - B.barkT > 1.5) { B.barkT = now; bark(dog.root.position, 1.15, 1); }
    if (B.subT > B.bowDur) { B.sub = ON('L.social') ? 'run' : 'done'; B.subT = 0; const a = Math.atan2(dog.pos.x - YOU.x, dog.pos.z - YOU.z) + rnd(-0.9, 0.9); B.wp = V3(clamp(dog.pos.x + Math.sin(a) * rnd(2.5, 4), -11, 11), 0, clamp(dog.pos.z + Math.cos(a) * rnd(2.5, 4), -11, 11)); motor.done = false; }
  } else if (B.sub === 'run') { motor.mode = 'goto'; motor.target.copy(B.wp); motor.speed = 3.4; motor.stopDist = 0.5; lookForward(0); if (motor.done || B.subT > 3) { B.sub = 'look'; B.subT = 0; } }
  else if (B.sub === 'look') { motor.mode = 'face'; motor.face = youP; lookAt(youHead, 0.2); B.d.play = clamp(B.d.play - dt * 0.03, 0, 1); if (HUM.v > 0.8 && dist2(HUM.pos, dog.pos) < 4) { B.sub = 'run'; B.subT = 0; const a = Math.atan2(dog.pos.x - HUM.pos.x, dog.pos.z - HUM.pos.z); B.wp = V3(clamp(dog.pos.x + Math.sin(a) * 3, -11, 11), 0, clamp(dog.pos.z + Math.cos(a) * 3, -11, 11)); } if (B.subT > 3.5) B.sub = 'done'; }
  else { B.done = true; }
}
// sleep: onset, NREM of at least a set number of game minutes, short REM with paddling, often a wake after REM (PMC8458274)
function sleepRun(B, dt) {
  const P = dog.postureT, O = dog.org;
  if (!ON('L.sleep')) {
    const bp = V3(BED.x, 0, BED.z);
    if (B.sub !== 'down') { motor.mode = 'goto'; motor.target.copy(bp); motor.speed = 1.1; motor.stopDist = 0.15; lookForward(0.2); if (motor.done) { B.sub = 'circle'; B.subT += dt; motor.mode = 'turn'; motor.turnRate = 2.2; if (B.subT > 2.4) B.sub = 'down'; } }
    else { motor.mode = 'stop'; P.down = 1; dog.head.tYaw = 0.5; dog.head.tPitch = 0.55; dog.head.tRoll = 0.15; if (RNG() < dt * 0.3) B.say(pick(LINES.sleep), 2.5); }
    return;
  }
  const gm = gameMin(dt) * +$('tempo').value;
  if (!B.sub) {
    // most dogs sleep near their people (Kinsman 2020): pick a spot by the human if he is settled, else the bed
    const nearHuman = HUM.v < 0.3 && RNG() < 0.45 + 0.2 * PT('sociability');
    B.spot = nearHuman ? V3(YOU.x + rnd(-1.2, 1.2), 0, YOU.z + rnd(0.8, 1.6)) : V3(BED.x, 0, BED.z); pushOut(B.spot, 0.5);
    B.sub = 'goto'; B.stage = 'goto'; B.subT = 0;
  }
  if (B.sub === 'goto') { motor.mode = 'goto'; motor.target.copy(B.spot); motor.speed = 1.1; motor.stopDist = 0.25; lookForward(0.2); if (motor.done) { B.sub = 'circle'; B.subT = 0; B.turns = RNG() < 0.4 ? (RNG() < 0.19 ? 2 : 1) : 0; } return; }
  if (B.sub === 'circle') { motor.mode = B.turns ? 'turn' : 'stop'; motor.turnRate = 2.2; B.subT += dt; lookForward(0.3); if (B.subT > B.turns * 2.9 * (NG.active ? 1.4 : 1) + 0.3) { if (ball && ball.held) setHeld(ball, false); B.sub = 'lie'; B.stage = 'onset'; B.stageT = 0; B.stageDur = ORG.exg(1.5, 0.4, 1.5) * (now - B.negT < 120 ? 0.5 : 1); } return; }
  motor.mode = 'stop'; P.down = 1; B.stageT += gm;
  const neg = now - B.negT < 180; // after a bad experience: faster onset, more REM (Kis 2017)
  if (B.stage === 'onset') { lookSalientSoft(); if (B.stageT > B.stageDur) { B.stage = 'nrem'; B.stageT = 0; B.stageDur = ORG.exg(TV('S.nrem'), 0.8, TV('S.nrem') * 0.6) * (neg ? 0.7 : 1); } }
  else if (B.stage === 'nrem') { dog.head.tYaw = 0.5; dog.head.tPitch = 0.62; dog.head.tRoll = 0.15; O.rem = 0; if (B.stageT > B.stageDur) { B.stage = 'rem'; B.stageT = 0; B.stageDur = ORG.exg(TV('S.rem') * 0.7, 0.3, TV('S.rem') * 0.4) * (neg ? 1.6 : 1); } }
  else if (B.stage === 'rem') {
    dog.head.tYaw = 0.5; dog.head.tPitch = 0.62; O.rem = ss(0, 0.3, B.stageT) * 0.8;
    if (RNG() < dt * 0.2) { if (RNG() < 0.5) whine(dog.root.position); B.say(pick(['wf', 'mm', 'zzz', '...wuf']), 1.4); }
    if (B.stageT > B.stageDur) { O.rem = 0; B.stageT = 0; if (RNG() < TV('S.wake')) { B.stage = 'wake'; B.stageDur = ORG.exg(0.6, 0.2, 0.6); } else { B.stage = 'nrem'; B.stageDur = ORG.exg(TV('S.nrem'), 0.8, TV('S.nrem') * 0.6); } }
  } else if (B.stage === 'wake') {
    lookSalientSoft();
    if (B.stageT > B.stageDur) { const sleepy = 0.8 * B.Sp + 0.5 * (B.circ ?? 0.3); if (sleepy < 0.45) { B.wake('slept enough'); return; } B.stage = 'nrem'; B.stageT = 0; B.stageDur = ORG.exg(TV('S.nrem'), 0.8, TV('S.nrem') * 0.6); }
  }
  if (RNG() < dt * 0.1 && B.stage === 'nrem') B.say(pick(LINES.sleep), 2.5);
  B.hypT = (B.hypT || 0) + dt; if (B.hypT > 0.5) { B.hypT = 0; B.hyp.push(B.stage); if (B.hyp.length > 160) B.hyp.shift(); }
}
function lookSalientSoft() { dog.head.tYaw = Math.sin(now * 0.3) * 0.4; dog.head.tPitch = 0.25; dog.head.tRoll = 0; }
// cautious approach to something new: approach and retreat as fear and curiosity trade places
function investigateRun(B, dt) {
  const I = B.inv; if (!I) { B.done = true; return; }
  const fear = ON('L.organic') ? clamp(0.3 + 0.25 * PT('fearfulness') - 0.2 * B.bond, 0, 1) : 0;
  const dd = dist2(dog.pos, I.p), safe = 0.5 + fear * 1.4;
  if (!B.sub) { B.sub = 'approach'; B.subT = 0; }
  B.subT += dt;
  if (B.sub === 'approach') { motor.mode = 'goto'; motor.target.copy(I.p); motor.speed = 1.2 - fear * 0.5; motor.stopDist = safe; motor.face = I.p; lookAt(I.p); dog.earPerk = 0.8; if (motor.done) { B.sub = fear > 0.5 && RNG() < fear ? 'retreat' : 'sniff'; B.subT = 0; } }
  else if (B.sub === 'retreat') { const a = Math.atan2(dog.pos.x - I.p.x, dog.pos.z - I.p.z); motor.mode = 'goto'; motor.target.set(I.p.x + Math.sin(a) * (safe + 1.2), 0, I.p.z + Math.cos(a) * (safe + 1.2)); motor.speed = 1.6; motor.stopDist = 0.3; lookAt(I.p); if (motor.done || B.subT > 2) { B.sub = 'approach'; B.subT = 0; } }
  else if (B.sub === 'sniff') { motor.mode = 'stop'; dog.postureT.reach = 1; lookAt(V3(I.p.x, H(I.p.x, I.p.z), I.p.z)); if (B.subT > 2.5) { B.done = true; B.inv = null; B.d.curiosity = clamp(B.d.curiosity - 0.25, 0, 1); } }
  if (B.t > 16) { B.done = true; B.inv = null; }
}
function whyOf(b) {
  const d = brain.d, B = brain;
  return ({ idle: 'nothing pressing', explore: 'curiosity ' + d.curiosity.toFixed(2) + (percepts.you && percepts.you.vis ? ', human in view' : ''), sniff: 'nose picked up a scent', eat: 'hunger ' + d.hunger.toFixed(2), treat: 'treat on the ground', fetch: 'play drive ' + d.play.toFixed(2), chase: 'prey drive ' + d.prey.toFixed(2), greet: 'social need ' + d.social.toFixed(2), beg: 'hungry and you are close', playbow: HUM.lookingAtDog ? 'he is looking, invite play' : 'wants play', zoomies: 'too much energy', rest: 'fatigue ' + d.fatigue.toFixed(2), sleep: 'sleep pressure ' + (B.Sp || 0).toFixed(2) + ', body clock ' + (B.circ ?? 0).toFixed(2), obey: 'cue', confused: 'cue', shake: 'shaking it off', appease: 'he sounded upset', stretch: 'just woke up', investigate: B.inv ? B.inv.why : 'something new' })[b] || '';
}
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function exploreTarget() {
  // truncated power law steps with von Mises turns: mostly short hops, now and then a long run (Viswanathan 1999, a believable look rather than a law)
  if (ON('L.noise')) {
    const mu = clamp(2 - 0.15 * PT('activity'), 1.4, 2.8);
    for (let i = 0; i < 12; i++) {
      const l = ORG.levy(1.2, mu, 11), a = dog.yaw + ORG.vonMises(1.2);
      const x = dog.pos.x + Math.sin(a) * l, z = dog.pos.z + Math.cos(a) * l;
      if (Math.hypot(x, z) > FENCE_R - 1.5 || OBST.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) continue;
      brain.wpFast = l > 5; return V3(x, 0, z);
    }
  }
  let best = null, bs = -1;
  for (let i = 0; i < 14; i++) {
    const a = rnd(0, Math.PI * 2), r = Math.sqrt(RNG()) * 11.5, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (OBST.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) continue;
    const cell = Math.round(x / 2) + ',' + Math.round(z / 2), last = brain.visits.get(cell) ?? -999;
    const s = (now - last) / 60 - Math.hypot(x - dog.pos.x, z - dog.pos.z) * 0.04 + RNG() * 0.3;
    if (s > bs) { bs = s; best = V3(x, 0, z); }
  }
  brain.wpFast = false; return best || V3(rnd(-6, 6), 0, rnd(-6, 6));
}
