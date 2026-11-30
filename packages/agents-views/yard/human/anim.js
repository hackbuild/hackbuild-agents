// the human: his clip player. Clips load per bone role, sample by time, mix by weight; one shot acts
// and holds layer over the locomotion cycle, and the seated cycle runs enter, idle or talk, then exit.
const HA = { roles: [], clips: {}, bones: {}, hipH: 0.96, lphase: 0, idleT: 0, talkT: 0, talkW: 0, act: null, actW: 0, loco: [1, 0, 0, 0], pose: null, tmpA: null, tmpB: null };
function haLoad(pack) {
  HA.roles = pack.roles; HA.fps = pack.fps;
  const dec = b => { const s2 = atob(b), u = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) u[i] = s2.charCodeAt(i); return new Int16Array(u.buffer); };
  for (const [k, c] of Object.entries(pack.clips)) {
    const qi = dec(c.q), pi = dec(c.p), q = new Float32Array(qi.length), p = new Float32Array(pi.length);
    for (let i = 0; i < qi.length; i++) q[i] = qi[i] / 32767; for (let i = 0; i < pi.length; i++) p[i] = pi[i] / 10000;
    HA.clips[k] = { dur: c.dur, n: c.n, loop: c.loop, q, p };
  }
  const mk = () => ({ q: HA.roles.map(() => new THREE.Quaternion()), p: V3() });
  HA.pose = mk(); HA.tmpA = mk(); HA.tmpB = mk(); HA.tmpC = mk();
}
const _hq1 = new THREE.Quaternion(), _hq2 = new THREE.Quaternion();
function haSample(name, t, out) {
  const c = HA.clips[name], R = HA.roles.length;
  let x = c.loop ? (((t % c.dur) + c.dur) % c.dur) * HA.fps : clamp(t, 0, c.dur) * HA.fps;
  let i0 = Math.floor(x), u = x - i0; i0 = Math.min(i0, c.n - 1); const i1 = c.loop ? (i0 + 1) % c.n : Math.min(c.n - 1, i0 + 1);
  for (let r = 0; r < R; r++) {
    const a = (i0 * R + r) * 4, b = (i1 * R + r) * 4;
    _hq1.set(c.q[a], c.q[a + 1], c.q[a + 2], c.q[a + 3]); _hq2.set(c.q[b], c.q[b + 1], c.q[b + 2], c.q[b + 3]);
    out.q[r].copy(_hq1).slerp(_hq2, u).normalize();
  }
  out.p.set(lerp(c.p[i0 * 3], c.p[i1 * 3], u), lerp(c.p[i0 * 3 + 1], c.p[i1 * 3 + 1], u), lerp(c.p[i0 * 3 + 2], c.p[i1 * 3 + 2], u));
  return out;
}
function haMix(into, from, w) { if (w <= 0) return; if (w >= 1) { into.q.forEach((q, i) => q.copy(from.q[i])); into.p.copy(from.p); return; } into.q.forEach((q, i) => q.slerp(from.q[i], w)); into.p.lerp(from.p, w); }
// actions: one shots and holds layered over locomotion
const ACTS = { kneel: { clip: 'Fixing_Kneeling', hold: [1.25, 3.9] }, crouch: { clip: 'Crouch_Idle_Loop', loopHold: true }, interact: { clip: 'Interact' }, celebrate: { clip: 'Dance_Loop', loopFor: 1.6 }, pickup: { clip: 'PickUp_Table' } };
function haAct(name, opts = {}) { const A = ACTS[name]; HA.act = { name, clip: A.clip, t: opts.t0 || 0, hold: A.hold, holding: !!(A.hold || A.loopHold), loopHold: A.loopHold, dir: 1, loopFor: A.loopFor, done: false }; }
// seated: Sitting_Enter, then the idle or talking loop, then Sitting_Exit
function haSit(on) { if (on && (!HA.sit || HA.sit.ph === 'exit')) HA.sit = { ph: 'enter', t: 0, w: HA.sit ? HA.sit.w : 0 }; else if (!on && HA.sit && HA.sit.ph !== 'exit') { HA.sit.ph = 'exit'; HA.sit.t = 0; } }
function haSeated() { return HA.sit && HA.sit.ph === 'idle'; }
function haRelease() { if (HA.act) HA.act.holding = false; }
function haKneeling() { return HA.act && (HA.act.name === 'kneel' && HA.act.t > 1.0 || HA.act.name === 'crouch' && HA.act.t > 0.35) && HA.actW > 0.8; }
function haTick(dt, speed, speaking, turn = 0) {
  // locomotion weights: idle, walk, jog, sprint; turning on the spot steps the feet (about 4 steps per 180 deg, Lancashire 2022)
  const vr = Math.abs(speed), tw = ON('L.hbody') ? Math.abs(turn) : 0;
  const v = vr < 0.35 && tw > 0.45 ? Math.max(vr, Math.min(tw * 0.42, 0.75)) : vr;
  const wI = 1 - ss(0.05, 0.5, v), wS = ss(3.4, 4.2, v), wJ = ss(1.7, 2.4, v) * (1 - wS), wW = Math.max(0, 1 - wI - wJ - wS);
  HA.loco = [wI, wW, wJ, wS];
  const SPD = [0, 1.24, 2.7, 4.3], NAMES = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'];
  let rate = 0, wsum = 0; for (let i = 1; i < 4; i++) { if (HA.loco[i] > 0) {
    // walking cadence is about 62 + 37 v steps per minute; the clip cycle is two steps, so blend speed matching with cadence
    let r = v / SPD[i]; if (i === 1 && ON('L.hbody')) r = 0.5 * r + 0.5 * ((62 + 37 * v) / 60) * HA.clips.Walk_Loop.dur / 2;
    rate += HA.loco[i] * r / HA.clips[NAMES[i]].dur; wsum += HA.loco[i]; } }
  if (wsum > 0) HA.lphase = frac(HA.lphase + dt * clamp(rate / wsum, 0, 3));
  HA.idleT += dt;
  HA.talkW += ((speaking && wI > 0.9 ? 1 : 0) - HA.talkW) * (1 - Math.exp(-dt * 3));
  if (HA.talkW > 0.01) HA.talkT += dt;
  const P = HA.pose;
  haSample('Idle_Loop', HA.idleT, P);
  if (HA.talkW > 0.01) haMix(P, haSample('Idle_Talking_Loop', HA.talkT, HA.tmpA), HA.talkW);
  let acc = wI;
  for (let i = 1; i < 4; i++) { const w = HA.loco[i]; if (w <= 0.001) continue; acc += w; haMix(P, haSample(NAMES[i], HA.lphase * HA.clips[NAMES[i]].dur, HA.tmpA), w / acc); }
  // action layer
  const A = HA.act;
  if (A) {
    A.t += dt * A.dir;
    const c = HA.clips[A.clip];
    if (A.hold && A.holding) { if (A.t > A.hold[1]) A.dir = -1; if (A.t < A.hold[0] && A.dir < 0) A.dir = 1; }
    else A.dir = 1;
    if (A.loopFor) { if (A.t > A.loopFor) A.done = true; }
    else if (A.loopHold) { if (!A.holding) A.done = true; }
    else if (A.t >= c.dur - 0.02) A.done = true;
    HA.actW += ((A.done ? 0 : 1) - HA.actW) * (1 - Math.exp(-dt * (A.loopHold ? 5 : 8)));
    haMix(P, haSample(A.clip, A.loopFor || A.loopHold ? A.t % c.dur : A.t, HA.tmpB), HA.actW);
    if (A.done && HA.actW < 0.03) { HA.act = null; HA.actW = 0; }
  }
  // seated layer overrides everything below it
  if (HA.sit) {
    const S = HA.sit; S.t += dt; let pose;
    if (S.ph === 'enter') { pose = haSample('Sitting_Enter', S.t, HA.tmpC); if (S.t >= HA.clips.Sitting_Enter.dur - 0.02) { S.ph = 'idle'; S.t = 0; } }
    else if (S.ph === 'idle') { pose = haSample('Sitting_Idle_Loop', S.t, HA.tmpC); if (HA.talkS > 0.01) haMix(pose, haSample('Sitting_Talking_Loop', S.t, HA.tmpB), HA.talkS); }
    else { pose = haSample('Sitting_Exit', S.t, HA.tmpC); if (S.t >= HA.clips.Sitting_Exit.dur - 0.02) { HA.sit = null; } }
    HA.talkS = (HA.talkS || 0) + ((speaking ? 1 : 0) - (HA.talkS || 0)) * (1 - Math.exp(-dt * 3));
    if (HA.sit) { S.w += (1 - S.w) * (1 - Math.exp(-dt * 10)); haMix(P, pose, S.w); }
  }
  // write to bones
  HA.roles.forEach((r, i) => { const b = HA.bones[r]; if (b) b.quaternion.copy(P.q[i]); });
  return P.p;
}
