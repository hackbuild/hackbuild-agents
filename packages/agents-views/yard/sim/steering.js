// ---------- steering on @hackbuild/mover (roadmap step 8) ----------
// The dog and the human used to steer round each other with independent potential fields. Head
// on, the side term flipped sign as the bearing crossed zero and both stopped (2 of 7 cpg runs
// stalled 4 s or more; HACKLE lesson 7, handoff issue 3). Both now steer on the library's
// Steerer: a side per neighbour picked from where the other will stand at closest approach and
// held for at least 1 s, a tangent round it on that side, contact as a constraint, footprints
// slid round on a held side. The yard keeps its own speed shaping, gait and fence.
// - the human (8a): a side waypoint after under 0.2 m in 2 s with a goal (human/steer.js)
// - the dog (8b): its heading, and its yield when it stands in his path (dog/steer.js); no stall
//   waypoint, since its slow sniffing walks would trip one (stallDist 0 never fires)
// - a task change releases a held kneel into its stand up (human.js startTask, lesson 4)
const HSTEER = new HMOVE.Steerer('you', { lookahead: 1.5, clearance: 0.25, sideStep: 1.1, waypointReach: 0.3 });
// the last goal seen, and whether he was held in place (a kneel, a seat) on the last step
const HS = { gx: 0, gz: 0, blocked: false, task: null };
const humAgent = () => ({ id: 'you', x: HUM.pos.x, z: HUM.pos.z, vx: Math.sin(HUM.yaw) * (HUM.v || 0), vz: Math.cos(HUM.yaw) * (HUM.v || 0), radius: 0.3, priority: 1, moving: true });
// the dog as one circle over its body (its two 0.3 m body circles sit 0.22 m either side of its centre)
const dogAgent = () => ({ id: 'dog', x: dog.pos.x, z: dog.pos.z, vx: Math.sin(dog.yaw) * (dog.v || 0), vz: Math.cos(dog.yaw) * (dog.v || 0), radius: 0.45, priority: 0, moving: motor.mode === 'goto' && !motor.done });
// trees, rocks, logs, the bowl and the bench ends as footprints; his own circle is left out
let FP = null, FPn = -1;
function yardFootprints() {
  if (FPn !== OBST.length) { FP = []; OBST.forEach((o, i) => { if (o.kind !== 'you') FP.push({ id: 'o' + i, parts: [{ x: o.x, z: o.z, r: o.r }] }); }); FPn = OBST.length; }
  return FP;
}
// what he does not steer round: an obstacle at his goal, and the dog when the dog is his goal
function humIgnore(t) {
  const s = new Set();
  OBST.forEach((o, i) => { if (o.kind !== 'you' && Math.hypot(t.x - o.x, t.z - o.z) <= o.r + 0.4) s.add('o' + i); });
  if (dog.pos && Math.hypot(t.x - dog.pos.x, t.z - dog.pos.z) <= 1.2) s.add('dog');
  return s;
}
// the dog: a yield lasts at most 2.5 s, and after one times out 3 s pass before another
const DSTEER = new HMOVE.Steerer('dog', { stallDist: 0, yieldTimeout: 2.5, yieldCooldown: 3 });
// whether the dog yielded on the last step, so a yield it began standing runs on as it moves
const DS = { yielding: false };
