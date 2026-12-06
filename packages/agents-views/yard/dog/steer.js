// the dog: steering. Its heading round trees, rocks, logs, the bench and the human, and its yield
// to the human, come from the mover's Steerer (roadmap step 8b, sim/steering.js). The yard keeps
// its turn and speed rules, the network's stop rules and the fence push.

// in its own steering the dog is a 0.3 m circle, as its old field kept it from trees and rocks
const dogSelf = (priority) => ({ ...dogAgent(), radius: 0.3, priority });

/** the fence pushes a heading inward within 1.6 m of it; returns the heading, unit length */
function fencePush(dir) {
  const r = Math.hypot(dog.pos.x, dog.pos.z);
  if (r > FENCE_R - 1.6) { dir.x -= dog.pos.x / r * (r - FENCE_R + 1.6) * 1.2; dir.z -= dog.pos.z / r * (r - FENCE_R + 1.6) * 1.2; }
  return dir.normalize();
}

// what the dog does not steer round on a walk: an obstacle at its goal, the one it was told to
// leave out (the squirrel's tree), and the human when he is its goal, unless it may yield to him
// (it stands at him after a greet and he walks off through it)
function dogIgnore(t, may) {
  const s = new Set();
  OBST.forEach((o, i) => { if (o.kind !== 'you' && (o === motor.ignore || Math.hypot(t.x - o.x, t.z - o.z) <= o.r + 0.35)) s.add('o' + i); });
  if (!may && Math.hypot(t.x - HUM.pos.x, t.z - HUM.pos.z) <= 0.65) s.add('you');
  return s;
}

/**
 * whether the dog may yield to the human: it stands (no walk under way, not sitting, lying or
 * bowing), he walks a goal that is not the dog, and the dog stands short of that goal. A yield
 * under way runs on while he walks; the Steerer ends it once his path clears the dog.
 */
function dogMayYield(postureBusy) {
  const m = HUM.motor;
  if (postureBusy || HUM.away || m.mode !== 'goto' || m.done) return false;
  if (DS.yielding) return true;
  if ((HUM.v || 0) < 0.3 || dog.v > 0.15 || (motor.mode === 'goto' && !motor.done)) return false;
  const tl = Math.hypot(m.target.x - HUM.pos.x, m.target.z - HUM.pos.z);
  return tl >= 0.5 && Math.hypot(dog.pos.x - HUM.pos.x, dog.pos.z - HUM.pos.z) < tl + 0.3 && Math.hypot(m.target.x - dog.pos.x, m.target.z - dog.pos.z) >= 1.3;
}

/** a side step near the fence slides along it: the outward part fades out from 1.6 m to 0.5 m
 * inside it, where the old yield's step point was clamped; returns null when nothing is left */
function fenceSlide(dir) {
  const r = Math.hypot(dog.pos.x, dog.pos.z), nx = dog.pos.x / (r || 1), nz = dog.pos.z / (r || 1), out = dir.x * nx + dir.z * nz;
  if (r > FENCE_R - 1.6 && out > 0) { const k = clamp((r - FENCE_R + 1.6) / 1.1, 0, 1); dir.x -= nx * out * k; dir.z -= nz * out * k; }
  const l = Math.hypot(dir.x, dir.z);
  return l < 0.3 ? null : dir.divideScalar(l);
}

/** one Steerer step for the dog, or null when it neither walks nor may yield */
function dogSteerStep(postureBusy, stopD) {
  const S = DSTEER, walking = motor.mode === 'goto';
  // no stall waypoints, so a moved goal keeps nothing worth a reset
  if (walking) S.retarget(motor.target.x, motor.target.z); else if (S.hasGoal) S.clearGoal();
  const may = dogMayYield(postureBusy);
  if (!walking && !may) { DS.yielding = false; return null; }
  S.o.stopDist = stopD;
  // the Steerer yields to a higher priority. At 0 the dog lets him go first; at 1 it ties with
  // him, the tie goes to the dog by id, so a walking dog holds its line and passes him instead
  const out = S.update(now, dogSelf(may ? 0 : 1), [humAgent()], yardFootprints(), walking ? dogIgnore(motor.target, may) : new Set());
  DS.yielding = out.mode === 'yield';
  return out;
}

function steer(dt) {
  let vCmd = 0, wCmd = 0, out = null;
  // the network turns about 0.3 s behind its command, so its heading loops run at half gain
  const kW = NG.active ? NG.TURN_GAIN : 1;
  const postureBusy = dog.posture.sit + dog.posture.down + dog.posture.bow > 0.35;
  const stopD = NG.active ? Math.max(motor.stopDist, NG.gait.capabilities.minStopDistance) : motor.stopDist; // the network cannot stop on a coin
  if ($('manual').checked) {
    const k = manualKeys; const run = k.shift ? 4.8 : 1.6;
    vCmd = (k.w || k.arrowup ? run : 0) - (k.s || k.arrowdown ? 0.6 : 0);
    wCmd = ((k.a || k.arrowleft ? 1 : 0) - (k.d || k.arrowright ? 1 : 0)) * (vCmd > 2.5 ? 1.6 : 2.6);
    motor.done = false;
  } else if ((out = dogSteerStep(postureBusy, stopD)) && out.mode === 'yield') {
    // side step out of his path; the brain keeps its goal and takes over when the yield ends.
    // Against the fence with no room left it holds still, as the old clamped step point did
    const dir = fenceSlide(tmpV[0].set(out.vx, 0, out.vz).normalize());
    if (dir) { const err = wrapA(Math.atan2(dir.x, dir.z) - dog.yaw); wCmd = clamp(err * 3.2, -3.2, 3.2); vCmd = Math.abs(err) > 1.4 ? 0.3 : 1.1 * clamp(Math.cos(err) * 1.2, 0, 1); }
  } else if (motor.mode === 'goto') {
    const to = tmpV[0].copy(motor.target).sub(dog.pos); to.y = 0;
    const dist = to.length();
    if (dist < stopD) { motor.done = true; vCmd = 0; if (motor.face) { const fa = Math.atan2(motor.face.x - dog.pos.x, motor.face.z - dog.pos.z); wCmd = clamp(wrapA(fa - dog.yaw) * 4 * kW, -2.5, 2.5); if (Math.abs(wrapA(fa - dog.yaw)) < 0.12) wCmd = 0; } }
    else {
      motor.done = false;
      // the Steerer's heading, or straight at the goal when it gives none
      const sp = out ? Math.hypot(out.vx, out.vz) : 0;
      const dir = fencePush(sp > 1e-6 ? to.set(out.vx / sp, 0, out.vz / sp) : to.divideScalar(dist));
      const want = Math.atan2(dir.x, dir.z), err = wrapA(want - dog.yaw);
      const wMax = lerp(3.2, 1.6, ss(1.5, 4.5, dog.v));
      wCmd = clamp(err * 3.2 * kW, -wMax, wMax);
      vCmd = motor.speed * clamp(Math.cos(err) * 1.2, 0, 1) * clamp((dist - stopD) / 0.9 + 0.15, 0, 1);
      // the network needs room to stop: its speed is held under a constant deceleration profile
      if (NG.active) vCmd = Math.min(vCmd, Math.sqrt(2 * NG.DECEL * Math.max(dist - stopD, 0)));
      if (Math.abs(err) > 1.4) vCmd = Math.min(vCmd, 0.35);
      if (dist < 1.1 && Math.abs(err) > 0.5) vCmd = Math.min(vCmd, 0.12);
    }
  } else if (motor.mode === 'turn') { wCmd = motor.turnRate; vCmd = 0; }
  else if (motor.mode === 'face' && motor.face) { const fa = Math.atan2(motor.face.x - dog.pos.x, motor.face.z - dog.pos.z); const e = wrapA(fa - dog.yaw); wCmd = Math.abs(e) > 0.15 ? clamp(e * 4 * kW, -2.4, 2.4) : 0; motor.done = Math.abs(e) < 0.15; }
  if (postureBusy) { vCmd = 0; wCmd *= 0.0; }
  vCmd *= brain ? brain.speedMul() : 1;
  if (ON('L.springs') && dog.org) {
    // speed eases by a critically damped velocity spring, so starts and stops carry momentum
    const s = dog.org.vs; s.v = dog.v; ORG.vspring(s, vCmd, vCmd > dog.v ? 0.32 : 0.22, dt); dog.v = s.v;
    const w = dog.org.ws; w.v = dog.w; ORG.vspring(w, wCmd, 0.12, dt); dog.w = w.v;
  } else {
    const acc = vCmd > dog.v ? 5.5 : 7;
    dog.v += clamp(vCmd - dog.v, -acc * dt, acc * dt);
    dog.w += clamp(wCmd - dog.w, -9 * dt, 9 * dt);
  }
}
