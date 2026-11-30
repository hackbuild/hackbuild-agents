// the human: steering and gait, then where his eyes and head go.
// steering and gait
function humSteer(dt) {
  const m = HUM.motor; let vC = 0, wC = 0;
  if (m.mode === 'goto') {
    // a side waypoint from the stall detector stands in for the goal until he reaches it
    const blocked = !!HA.sit || !!(HA.act && (HA.act.name === 'kneel' || HA.act.name === 'pickup' || HA.act.name === 'crouch') && !HA.act.done);
    const wp = humStallWaypoint(blocked), tgt = wp || m.target;
    const to = hv[0].copy(tgt).sub(HUM.pos); to.y = 0; const dist = to.length();
    if (wp && dist < 0.3) { vC = 0; }
    else if (dist < m.stopDist && !wp) { m.done = true; if (m.face) { const fa = Math.atan2(m.face.x - HUM.pos.x, m.face.z - HUM.pos.z), e = wrapA(fa - HUM.yaw); wC = Math.abs(e) > 0.12 ? clamp(e * 3, -2, 2) : 0; } }
    else {
      m.done = false; const dir = to.divideScalar(dist); const av = V3();
      // his obstacles: everything but his own circle, and the dog unless the dog is his goal
      const obs = OBST.filter(o => o.kind !== 'you').concat(dist2(m.target, dog.pos) > 1.2 ? dogCircles() : []), near = new Set();
      for (const o of obs) {
        const dx = HUM.pos.x - o.x, dz = HUM.pos.z - o.z, dd = Math.hypot(dx, dz) - o.r - 0.3;
        if (dd < 1.5 && Math.hypot(tgt.x - o.x, tgt.z - o.z) > o.r + 0.4) {
          const w = (1 / Math.max(dd, 0.05) - 1 / 1.5) * 0.35; av.x += dx / (dd + o.r + 0.3) * w; av.z += dz / (dd + o.r + 0.3) * w;
          // passing the dog: the side comes from where the dog will be in half a second, and is held for at least 1 s
          let sd = Math.sign(dir.x * dz - dir.z * dx) || 1;
          if (o.kind === 'dog') { const lead = dog.v * 0.5, px = dx - Math.sin(dog.yaw) * lead, pz = dz - Math.cos(dog.yaw) * lead; sd = passSide(PASS.hum, o.key, Math.sign(dir.x * pz - dir.z * px) || 1, now); near.add(o.key); }
          av.x += -dir.z * sd * w * 0.6; av.z += dir.x * sd * w * 0.6;
        }
      }
      for (const k of PASS.hum.keys()) if (!near.has(k)) PASS.hum.delete(k);
      dir.add(av).normalize();
      const e = wrapA(Math.atan2(dir.x, dir.z) - HUM.yaw);
      wC = clamp(e * 3, -2.4, 2.4);
      vC = m.speed * clamp(Math.cos(e) * 1.3, 0, 1) * clamp((dist - m.stopDist) / 0.8 + 0.2, 0, 1);
      if (Math.abs(e) > 1.2) vC = Math.min(vC, 0.2);
    }
  } else if (m.mode === 'face' && m.face) { const fa = Math.atan2(m.face.x - HUM.pos.x, m.face.z - HUM.pos.z), e = wrapA(fa - HUM.yaw); wC = Math.abs(e) > 0.1 ? clamp(e * 3, -2.2, 2.2) : 0; m.done = Math.abs(e) < 0.15; }
  if (HA.act && (HA.act.name === 'kneel' || HA.act.name === 'pickup' || HA.act.name === 'crouch') && !HA.act.done) { vC = 0; wC *= 0.2; }
  if (HA.sit) { vC = 0; wC = 0; }
  if (ON('L.hbody')) {
    // eyes and head go first; the feet leave 120 to 230 ms later (turn studies), so the body waits a beat on a big turn
    if (Math.abs(wC) > 1.2 && Math.abs(HUM.w) < 0.25 && !HUM.turnAt) HUM.turnAt = now + rnd(0.12, 0.23);
    if (Math.abs(wC) < 0.4) HUM.turnAt = 0;
    if (HUM.turnAt && now < HUM.turnAt) wC = 0;
    // walking slows in bends: V = K R^beta with beta about 0.2 for walking (Hicheur 2005), and when he is tired
    if (Math.abs(wC) > 0.05 && vC > 0.2) vC *= Math.min(1, Math.pow(vC / Math.abs(wC) / 2, TV('Hu.beta')));
    vC *= 1 - 0.18 * HUM.mood.tired.x;
    // velocity springs: starts and stops ease in and out (Holden)
    HUM.vs.v = HUM.v; ORG.vspring(HUM.vs, vC, TV('Hu.rootHL'), dt); HUM.v = HUM.vs.v;
    HUM.ws.v = HUM.w; ORG.vspring(HUM.ws, wC, 0.15, dt); HUM.w = HUM.ws.v;
  } else { HUM.v += clamp(vC - HUM.v, -4 * dt, 3 * dt); HUM.w += clamp(wC - HUM.w, -8 * dt, 8 * dt); }
  HUM.yaw = wrapA(HUM.yaw + HUM.w * dt);
  HUM.pos.x += Math.sin(HUM.yaw) * HUM.v * dt; HUM.pos.z += Math.cos(HUM.yaw) * HUM.v * dt;
  for (const o of OBST) { if (o.kind === 'you' || o.kind === 'bench') continue; const dx = HUM.pos.x - o.x, dz = HUM.pos.z - o.z, d = Math.hypot(dx, dz), mm = o.r + 0.28; if (d < mm) { HUM.pos.x = o.x + dx / d * mm; HUM.pos.z = o.z + dz / d * mm; } }
  const r = Math.hypot(HUM.pos.x, HUM.pos.z); if (r > FENCE_R - 0.6) { HUM.pos.x *= (FENCE_R - 0.6) / r; HUM.pos.z *= (FENCE_R - 0.6) / r; }
}
// gaze: saccade sizes from P = 15.7 exp(-A / 6.9) with cardinal directions favoured (Lee, Badler and Badler 2002),
// mutual gaze 75 / 41 / 20 percent listening, talking, thinking (SmartBody), head joins past the eye only range with slope 0.77 (Stahl 1999)
const SAC_BINS = [[270, 0.204], [90, 0.177], [180, 0.168], [0, 0.155], [45, 0.074], [135, 0.074], [225, 0.074], [315, 0.074]];
const THINK_BINS = [[90, 0.34], [270, 0.34], [0, 0.1], [180, 0.1], [45, 0.03], [135, 0.03], [225, 0.03], [315, 0.03]];
function humGaze(dt) {
  const G = HUM.gz || (HUM.gz = { next: 0, aver: null, hy: ORG.S(), hp: ORG.S(), tY: 0, tP: 0, pY: 0, pP: 0, pAt: 0, ey: 0, ep: 0, mode: 'listen', blinkAt: 0, blinks: 0 });
  const eye = humHead(hv[5]).clone(); eye.y += 0.06;
  const want = HUM.look ? HUM.look.clone() : eye.clone().add(V3(Math.sin(HUM.yaw) * 3, -0.6, Math.cos(HUM.yaw) * 3));
  G.mode = Voice.speaking ? 'talk' : HUM.thinking ? 'think' : 'listen';
  if (!ON('L.hgaze')) { G.aver = null; }
  else {
    // aversion episodes (Andrist 2014): speaking 1.96 s every 4.75 s, listening 1.14 s every 7.21 s, thinking 3.54 s mostly upward
    const think = G.mode === 'think' || HUM.thinkUntil > now;
    if (G.av && now > G.av.end) G.av = null;
    if (!G.av && HUM.look && (now > (G.nextAv || 0) || (think && !G.thinkAv))) {
      const dur = think ? ORG.exg(2.6, 0.5, 0.9) : G.mode === 'talk' ? ORG.exg(1.5, 0.3, 0.45) : ORG.exg(0.85, 0.2, 0.3);
      const bins = think ? THINK_BINS : SAC_BINS; let r = RNG() * bins.reduce((x, b) => x + b[1], 0), dir = 0; for (const [d, w] of bins) if ((r -= w) <= 0) { dir = d; break; }
      const A = (think ? rnd(16, 32) : rnd(9, 26)) * Math.PI / 180;
      G.av = { dy: Math.cos(dir * Math.PI / 180) * A, dp: Math.sin(dir * Math.PI / 180) * A * 0.8, end: now + dur }; G.thinkAv = think;
      G.nextAv = now + dur + (G.mode === 'talk' ? ORG.exg(2.3, 0.5, 0.5) : ORG.exg(5.3, 1, 1.0)); if (A > 0.3) G.blinks++;
    }
    if (!think) G.thinkAv = false;
    // small saccades inside a fixation, sizes from P = 15.7 exp(-A/6.9) capped small
    if (now >= G.next) { G.next = now + ORG.exg(G.mode === 'talk' ? 0.42 : 0.7, 0.12, G.mode === 'talk' ? 0.35 : 0.8); const a = Math.min(-6.9 * Math.log(Math.max(RNG(), 1e-3)), 9) * Math.PI / 180 * 0.5, th = RNG() * Math.PI * 2; G.micro = { dy: Math.cos(th) * a, dp: Math.sin(th) * a }; }
    const mc = G.micro || { dy: 0, dp: 0 };
    G.aver = G.av ? { dy: G.av.dy + mc.dy, dp: G.av.dp + mc.dp } : HUM.look ? mc : null;
  }
  const to = want.sub(eye), tyaw = wrapA(Math.atan2(to.x, to.z) - HUM.yaw), tpit = Math.atan2(to.y, Math.hypot(to.x, to.z));
  const gy = clamp(tyaw + (G.aver ? G.aver.dy : 0), -1.6, 1.6), gp = clamp(tpit + (G.aver ? G.aver.dp : 0), -0.9, 0.7);
  const half = TV('Hu.eyeRange') / 2 * Math.PI / 180, k = TV('Hu.headSlope');
  let hy = Math.sign(gy) * Math.max(0, k * (Math.abs(gy) - half)), hp = Math.sign(gp) * Math.max(0, k * (Math.abs(gp) - half * 0.6));
  if (!ON('L.hgaze')) { hy = gy * 0.9; hp = gp * 0.9; }
  if (Math.abs(hy - G.pY) > 0.03 || Math.abs(hp - G.pP) > 0.03) { G.pY = hy; G.pP = hp; G.pAt = now + (ON('L.hgaze') ? rnd(0.02, 0.05) : 0); }
  if (now >= G.pAt) { G.tY = G.pY; G.tP = G.pP; }
  ORG.spring(G.hy, G.tY, TV('Hu.headHL'), dt); ORG.spring(G.hp, G.tP, TV('Hu.headHL'), dt);
  G.ey = clamp(gy - G.hy.x, -half * 1.5, half * 1.5); G.ep = clamp(gp - G.hp.x, -half, half);
  const ya = HUM.yaw + G.hy.x + G.ey, pa = G.hp.x + G.ep;
  HUM.gazeDir.set(Math.sin(ya) * Math.cos(pa), Math.sin(pa), Math.cos(ya) * Math.cos(pa));
  const dh = dog.ready ? headWorld(V3(), V3()).sub(eye).normalize() : V3(0, 0, 1);
  HUM.lookingAtDog = HUM.gazeDir.dot(dh) > Math.cos(0.26);
  // a straight, fast, staring approach reads as a threat to a dog (Animal Cognition 2020)
  if (dog.ready) { const tdg = V3(dog.pos.x - HUM.pos.x, 0, dog.pos.z - HUM.pos.z), dd = tdg.length(), vd = V3(Math.sin(HUM.yaw), 0, Math.cos(HUM.yaw));
    HUM.threat = clamp((HUM.v - 0.5) / 1.2, 0, 1) * ss(0.85, 0.97, vd.dot(tdg.normalize())) * (HUM.lookingAtDog ? 1 : 0.4) * (1 - ss(2, 4, dd)); }
}
