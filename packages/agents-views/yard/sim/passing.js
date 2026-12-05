// ---------- passing between the dog and the human (HACKLE lesson 7, handoff issue 3) ----------
// The two agents used to steer around each other with independent potential fields. Head on, the
// side term flips sign as the bearing crosses zero, and both stop (2 of 7 cpg runs stalled 4 s or
// more). Shared rules:
// - passing each other, a side is picked from the other's position a half second ahead and held
//   for at least 1 s; it is dropped when the agents are apart again. Static obstacles keep the old
//   per step side, so walks that meet no agent keep their traces
// - a task change releases a held kneel into its stand up (human.js startTask, lesson 4)
// - the dog yields: standing in his path (within 0.6 m of his line, ahead of him, his goal away
//   from the dog), it steps aside; the yield times out after 2.5 s and waits 3 s before another
// - his heading, held sides and stall waypoint are the mover's Steerer (sim/steering.js)

/** held passing side per obstacle key: the sign the field would give, kept for at least 1 s */
function passSide(map, key, sd, t) {
  const e = map.get(key);
  if (e && (e.s === sd || t - e.t < 1)) return e.s;
  map.set(key, { s: sd, t });
  return sd;
}
const PASS = { dog: new Map() };

/** dog side step: returns the point to step to while a yield runs, else null */
const YIELD = { to: null, t0: 0, until: 0, next: 0 };
function dogYield(postureBusy) {
  const m = HUM.motor;
  if (YIELD.to) {
    const passed = HUM.pos && ((dog.pos.x - HUM.pos.x) * Math.sin(HUM.yaw) + (dog.pos.z - HUM.pos.z) * Math.cos(HUM.yaw)) < -0.3;
    if (now > YIELD.until || Math.hypot(YIELD.to.x - dog.pos.x, YIELD.to.z - dog.pos.z) < 0.2 || passed || m.mode !== 'goto' || HUM.away) { YIELD.to = null; YIELD.next = now + 3; return null; }
    return YIELD.to;
  }
  if (now < YIELD.next || postureBusy || HUM.away || !HUM.pos || m.mode !== 'goto' || m.done || (HUM.v || 0) < 0.3) return null;
  if (dog.v > 0.15 || (motor.mode === 'goto' && !motor.done)) return null;
  const tx = m.target.x - HUM.pos.x, tz = m.target.z - HUM.pos.z, tl = Math.hypot(tx, tz);
  if (tl < 0.5 || Math.hypot(m.target.x - dog.pos.x, m.target.z - dog.pos.z) < 1.3) return null;
  const ux = tx / tl, uz = tz / tl, rx = dog.pos.x - HUM.pos.x, rz = dog.pos.z - HUM.pos.z;
  const along = rx * ux + rz * uz, lat = ux * rz - uz * rx;
  if (along < 0.2 || along > Math.min(2.5, tl) || Math.abs(lat) > 0.6) return null;
  // step to the side the dog already leans to, 1 m off his line
  const s = Math.sign(lat) || 1, off = 1.0 - Math.abs(lat);
  const to = V3(dog.pos.x - uz * s * off + ux * 0.2, 0, dog.pos.z + ux * s * off + uz * 0.2); pushOut(to, 0.4);
  YIELD.to = to; YIELD.t0 = now; YIELD.until = now + 2.5;
  return to;
}
