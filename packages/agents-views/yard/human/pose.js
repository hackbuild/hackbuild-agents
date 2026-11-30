// the human: the throw plan and his body pose each frame, from gait, acts, IK and gaze.
// throw: a proximal to distal chain with phase shares from Owens 2024 (stride 37, cocking 14, acceleration 3, deceleration 20, follow 26 percent),
// segment timing and order jittered per throw since real throwers rarely follow the textbook order (Frontiers 2021)
function throwPlan() {
  const e = ON('L.hbody') ? TV('Hu.throw') : 0.6, j = () => ON('L.hbody') ? 1 + ORG.gauss() * 0.07 : 1;
  const sh = [0.373 * j(), 0.143 * j(), 0.032 * j(), 0.195 * j(), 0.258], tot = sh.reduce((a, b) => a + b, 0), T = ON('L.hbody') ? 1.05 / (0.8 + 0.4 * e) : 1;
  let c = 0; const t = sh.map(x => (c += x / tot * T));
  const swap = ON('L.hbody') && RNG() < 0.3;
  return { e, T, ts: t[0], tc: t[1], tr: t[2], td: t[3], lagP: swap ? 0.05 : 0, lagT: swap ? 0 : 0.05, err: ON('L.hbody') ? ORG.gauss() * (0.05 + 0.08 * (1 - e)) : 0, dist: ON('L.hbody') ? 1 + ORG.gauss() * 0.08 : 1 };
}
const keyed = (t, K) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [t0, a] = K[i - 1], [t1, b] = K[i]; return a + (b - a) * ORG.mj((t - t0) / Math.max(t1 - t0, 1e-3)); } return K[K.length - 1][1]; };
function humPose(dt, t) {
  if (!HUM.map) return;
  const m = HUM.map, body = ON('L.hbody');
  const off = haTick(dt, HUM.v, Voice.speaking, HUM.w);
  const g0 = H(HUM.pos.x, HUM.pos.z);
  HUM.root.position.set(HUM.pos.x, g0, HUM.pos.z); HUM.root.rotation.set(0, HUM.yaw, 0);
  HUM.body.position.set(off.x * HUM.hipH, off.y * HUM.hipH, off.z * HUM.hipH);
  // postural sway: a few mm of pink drift of the hips while he stands, feet stay put by IK
  if (body && HUM.v < 0.2) { const s = TV('Hu.sway') / 1000; HUM.body.position.x += HUM.swX.step(dt) * s; HUM.body.position.z += HUM.swZ.step(dt) * s; }
  HUM.root.updateMatrixWorld(true);
  const lat = V3(Math.cos(HUM.yaw), 0, -Math.sin(HUM.yaw)), up = V3(0, 1, 0), fw = humForward(V3());
  // mood shape (EMOTE): pleased rises and opens, frustration leans in, tiredness sinks
  if (body) {
    const M = HUM.mood; ORG.spring(M.pleased, M.pleasedT || 0, 1.2, dt); ORG.spring(M.frus, M.frusT || 0, 1.2, dt);
    const tired = ON('L.day') ? clamp((CLOCK.h - 18) / 4, 0, 1) * 0.8 + (CLOCK.h < 6 ? 0.8 : 0) : 0; ORG.spring(M.tired, tired, 3, dt);
    M.pleasedT = Math.max(0, (M.pleasedT || 0) - dt * 0.04); M.frusT = Math.max(0, (M.frusT || 0) - dt * 0.05);
    const sp = m.spine; if (sp) swingBone(sp, lat, -0.05 * M.pleased.x + 0.05 * M.frus.x + 0.07 * M.tired.x);
    if (m.neck) swingBone(m.neck, lat, -0.04 * M.pleased.x + 0.08 * M.tired.x);
    // breathing: about 14 a minute, inhale shorter than exhale, each cycle a little different, faster after running
    const rate = TV('Hu.breath') / 60 * (1 + clamp(HUM.exert || 0, 0, 1)) * Math.exp(HUM.brJ.step(dt)); HUM.brPh = frac(HUM.brPh + rate * dt);
    const b = HUM.brPh < 0.4 ? Math.sin(HUM.brPh / 0.4 * Math.PI / 2) : Math.cos((HUM.brPh - 0.4) / 0.6 * Math.PI / 2);
    const ch = m.upperChest || m.chest; if (ch) swingBone(ch, lat, -0.022 * b);
    if (m.shoulderL) swingBone(m.shoulderL, fw, -0.03 * b); if (m.shoulderR) swingBone(m.shoulderR, fw, 0.03 * b);
    HUM.exert = Math.max(0, (HUM.exert || 0) + (HUM.v > 2 ? dt * 0.2 : -dt * 0.03));
  }
  if (Voice.speaking && m.head) swingBone(m.head, lat, 0.05 * Math.sin(t * 7) * Voice.level());
  // throw
  if (HUM.throwT >= 0 && HUM.plan) {
    const p = HUM.plan, tt = HUM.throwT, e = p.e;
    const pel = keyed(tt, [[0, 0], [p.ts, -0.42 * e], [p.tc + p.lagP, 0.25 * e], [p.tr + 0.08, 0.42 * e], [p.T, 0]]);
    const tho = keyed(tt, [[0, 0], [p.ts + 0.03, -0.3 * e], [p.tc + p.lagT, 0.2 * e], [p.tr + 0.1, 0.35 * e], [p.T, 0]]);
    const shd = keyed(tt, [[0, 0], [p.ts, 2.3], [p.tc, 2.6], [p.tr, 4.9], [p.td, 5.8], [p.T, Math.PI * 2]]);
    const elb = keyed(tt, [[0, 0], [p.ts * 0.6, -0.6], [p.tc, -1.25], [p.tr, -0.05], [p.T, 0]]);
    const lean = keyed(tt, [[0, 0], [p.ts, -0.08 * e], [p.tr + 0.1, 0.22 * e], [p.T, 0]]);
    if (m.hips) rotateBoneWorld(m.hips, hq[2].setFromAxisAngle(up, pel));
    if (m.chest) rotateBoneWorld(m.chest, hq[2].setFromAxisAngle(up, tho));
    if (m.spine) swingBone(m.spine, lat, lean);
    const k = 1 - ss(p.T * 0.8, p.T, tt);
    swingBone(m.upperArmR, lat, shd * k + (1 - k) * Math.PI * 2);
    swingBone(m.lowerArmR, lat, elb);
  }
  if (HUM.shakeT > 0) { HUM.shakeT -= dt; if (m.head) rotateBoneWorld(m.head, hq[2].setFromAxisAngle(up, 0.35 * Math.sin(HUM.shakeT * 18) * Math.min(1, HUM.shakeT))); }
  // reach: a minimum jerk weight ramp, so the hand starts and lands softly
  if (HUM.reach && haKneeling()) {
    if (!HUM.reachS || HUM.reachS.p.distanceTo(HUM.reach) > 0.3) HUM.reachS = { p: HUM.reach.clone(), t0: now, d: 0.55 + 0.25 * handPos(V3()).distanceTo(HUM.reach) };
    const w = body ? ORG.mj((now - HUM.reachS.t0) / HUM.reachS.d) : 1;
    aimBone(m.upperArmR, m.lowerArmR, HUM.reach, 0.55 * w); aimBone(m.lowerArmR, m.handR, HUM.reach, 0.5 * w);
    if (HUM.task && HUM.task.name === 'pet') swingBone(m.lowerArmR, lat, 0.2 * w * Math.sin(t * 6));
  } else HUM.reachS = null;
  // pointing: a dynamic gesture, arm swings up to the target, holds, drops
  if (HUM.point) {
    // Peeters 2013: onset 0.53 s, the arm takes 0.83 s, apex at 1.37 s, hold about 1.2 s; retract 0.6 s is an estimate
    const P = HUM.point, pt = now - P.t0, w = ORG.mj((pt - 0.53) / 0.83) * (1 - ORG.mj((pt - 2.56) / 0.6));
    if (w > 0.01) { aimBone(m.upperArmR, m.lowerArmR, P.p, 0.85 * w); aimBone(m.lowerArmR, m.handR, P.p, 0.8 * w); }
    if (!P.fired && pt > 1.37) { P.fired = true; const hd = handPos(V3()); brain.point(P.p, hd.distanceTo(P.p) < 0.7, true); }
    if (pt > 3.3) HUM.point = null;
  }
  if (body) {
    // lean into acceleration and turns: atan2(a, g) and atan2(v w, g), about half spread down the spine
    HUM.lF = HUM.lF || ORG.S(); HUM.lS = HUM.lS || ORG.S();
    ORG.spring(HUM.lF, clamp(Math.atan2(HUM.vs.a || 0, 9.81) * 0.5, -0.15, 0.15), 0.15, dt); ORG.spring(HUM.lS, clamp(Math.atan2(HUM.v * HUM.w, 9.81) * 0.5, -0.12, 0.12), 0.15, dt);
    if (m.spine) { swingBone(m.spine, lat, HUM.lF.x * 0.6); swingBone(m.spine, fw, -HUM.lS.x * 0.6); }
    if (m.chest) { swingBone(m.chest, lat, HUM.lF.x * 0.4); swingBone(m.chest, fw, -HUM.lS.x * 0.4); }
    // the phone: right hand up in front of the chest
    HUM.phW = (HUM.phW || 0) + ((HUM.phoneOn ? 1 : 0) - (HUM.phW || 0)) * (1 - Math.exp(-dt * 6));
    if (HUM.phoneMesh) HUM.phoneMesh.visible = HUM.phW > 0.3;
    if (HUM.phW > 0.01) { const ch = (m.upperChest || m.chest || m.spine).getWorldPosition(V3()), tp = ch.addScaledVector(fw, 0.32).add(V3(0, -0.12, 0)); aimBone(m.upperArmR, m.lowerArmR, tp, 0.7 * HUM.phW); aimBone(m.lowerArmR, m.handR, tp.clone().add(V3(0, 0.1, 0)), 0.8 * HUM.phW); }
    // idle scheduler: a postural change about every 20 s, mostly fidgets and weight shifts (Duarte and Zatsiorsky), face touches about 23 an hour (Kwok 2015)
    const idle = HUM.v < 0.15 && Math.abs(HUM.w) < 0.3 && !HA.act && !HA.sit && HUM.throwT < 0 && !HUM.point && !HUM.phoneOn && !HUM.reach;
    const I = HUM.idle || (HUM.idle = { next: now + ORG.poisson(1 / 20), sh: ORG.S(), shT: 0, faceNext: now + ORG.poisson(23 / 3600), face: null, fid: null });
    if (idle && now > I.next) { I.next = now + ORG.poisson(1 / 20); const r = RNG(); if (r < 0.5) I.fid = { t0: now, d: ORG.exg(1.5, 0.4, 0.8), arm: RNG() < 0.5 ? 'L' : 'R' }; else if (r < 0.85) I.shT = (RNG() < 0.5 ? -1 : 1) * rnd(0.02, 0.04); else I.shT *= 0.5; }
    if (!idle) I.shT = 0;
    ORG.spring(I.sh, I.shT, 0.45, dt); HUM.body.position.x += I.sh.x; if (m.hips) swingBone(m.hips, fw, I.sh.x * 2.2);
    if (I.fid) { const u = (now - I.fid.t0) / I.fid.d; if (u > 1 || !idle) I.fid = null; else { const a = Math.sin(Math.PI * u) * 0.16, ua = I.fid.arm === 'L' ? m.upperArmL : m.upperArmR; swingBone(ua, lat, -a); if (m['shoulder' + I.fid.arm]) swingBone(m['shoulder' + I.fid.arm], fw, (I.fid.arm === 'L' ? -1 : 1) * a * 0.4); } }
    if (idle && now > I.faceNext && !I.face) { I.face = { t0: now, d: ORG.exg(1.2, 0.3, 0.8), arm: RNG() < 0.6 ? 'R' : 'L', mouth: RNG() < 0.44 }; I.faceNext = now + ORG.poisson(23 / 3600); }
    if (I.face) { const u = (now - I.face.t0) / I.face.d, w = ORG.mj(u * 3) * (1 - ORG.mj((u - 0.75) * 4)); if (u > 1 || !idle) I.face = null; else { const hp = humHead(V3()), side = I.face.arm === 'L' ? 1 : -1, fp = hp.addScaledVector(fw, 0.1).addScaledVector(lat, I.face.mouth ? 0 : side * 0.07).add(V3(0, I.face.mouth ? -0.07 : -0.02, 0)); const ua = I.face.arm === 'L' ? m.upperArmL : m.upperArmR, la = I.face.arm === 'L' ? m.lowerArmL : m.lowerArmR, hd = I.face.arm === 'L' ? m.handL : m.handR; aimBone(ua, la, fp, 0.75 * w); aimBone(la, hd, fp, 0.85 * w); } }
    // beat gestures while talking away from the talking clip: strokes at least about 0.87 s apart
    if (Voice.speaking && (HUM.v > 0.3 || HA.act || HA.sit)) { if (!HUM.beat || now > HUM.beat.next) HUM.beat = { t0: now, next: now + ORG.exg(0.95, 0.1, 0.35), arm: HUM.beat && HUM.beat.arm === 'R' ? 'L' : 'R' }; const u = (now - HUM.beat.t0) / 0.32; if (u < 1) swingBone(HUM.beat.arm === 'L' ? m.lowerArmL : m.lowerArmR, lat, -0.28 * Math.sin(Math.PI * u)); }
  }
  // head: the gaze stack decides where it points
  humGaze(dt);
  if (m.head && !(HUM.throwT >= 0 && HUM.throwT < 0.6)) {
    const G = HUM.gz, lim = haKneeling() ? 0.6 : 1.1, yy = clamp(G.hy.x, -lim, lim), pp = clamp(G.hp.x, -0.6, 0.5);
    if (m.neck) { rotateBoneWorld(m.neck, hq[2].setFromAxisAngle(up, yy * 0.4)); swingBone(m.neck, lat, -pp * 0.4); }
    rotateBoneWorld(m.head, hq[2].setFromAxisAngle(up, yy * 0.6)); swingBone(m.head, lat, -pp * 0.6);
  }
  // feet: lock planted feet in the world, follow the terrain, release when the clip lifts them or they stretch too far
  if (HUM.hasLegs && $('ikOn').checked) {
    HUM.root.updateMatrixWorld(true);
    const ank = HUM.legs.map(l => l.end.getWorldPosition(V3()));
    const tg = ank.map((a, i) => {
      const gy = H(a.x, a.z), hLoc = a.y - g0 - HUM.body.position.y * 0 , T = a.clone(); T.y += gy - g0;
      if (body) {
        const planted = (a.y - g0) < HUM.ankRest + 0.035;
        if (planted && !HUM.locks[i]) HUM.locks[i] = T.clone();
        if (HUM.locks[i] && (!planted || HUM.locks[i].distanceTo(T) > 0.28)) HUM.locks[i] = null;
        HUM.lw[i] += ((HUM.locks[i] ? 1 : 0) - HUM.lw[i]) * (1 - Math.exp(-dt * (HUM.locks[i] ? 30 : 14)));
        if (HUM.locks[i]) HUM.lastLock = HUM.locks[i]; const L = HUM.locks[i] || T;
        T.x = lerp(T.x, L.x, HUM.lw[i]); T.z = lerp(T.z, L.z, HUM.lw[i]); T.y = lerp(T.y, L.y, HUM.lw[i]);
      }
      return T;
    });
    const drop = Math.min(0, tg[0].y - ank[0].y, tg[1].y - ank[1].y);
    if (drop < 0) { HUM.body.position.y += drop; HUM.root.updateMatrixWorld(true); }
    HUM.legs.forEach((l, i) => {
      const a = l.end.getWorldPosition(V3()); if (a.distanceTo(tg[i]) < 0.004) return;
      const fq = l.end.getWorldQuaternion(new THREE.Quaternion());
      ik2(l.up, l.mid, l.end, tg[i], l.l1, l.l2, fw);
      setBoneWorldQuat(l.end, fq);
    });
  }
  if (bodies.human) bodies.human.setNextKinematicTranslation({ x: HUM.pos.x, y: g0 + 0.9, z: HUM.pos.z });
  YOU.set(HUM.pos.x, 0, HUM.pos.z);
  const yo = OBST.find(o => o.kind === 'you'); if (yo) { yo.x = HUM.pos.x; yo.z = HUM.pos.z; }
}
