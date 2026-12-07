// the body's locomotion source behind one face (roadmap step 9): the pattern generator
// (@hackbuild/gait, body.js) or the motion network (@hackbuild/motion-net, neural.js). The brain,
// the senses and steering read what the source driving the body can do, never which one it is;
// body.js locomotion switches between them. The pattern generator's values change nothing (a
// gain of 1, an added pitch of 0)
const LOCO_CPG = {
  label: () => 'cpg',
  // heading loop gain; the closest stop to a goal, m; a goto approach's deceleration cap, m/s^2
  // (0 for none)
  turnGain: 1, minStop: 0, decel: 0,
  // the share of a commanded turn the body makes (a spin counts it), and how much longer the
  // circling before lying down runs
  turnShare: 1, circleTime: 1,
  // a treat or ball this near the body counts as at the mouth, m (below 0: only the mouth's own
  // reach counts)
  reach: { treat: -1, ball: -1 },
  // head pitch added to bring the nose down, rad: eating, taking a treat, grabbing the ball,
  // sniffing a spot, tracking a trail, and a low smell
  pitch: { eat: 0, take: 0, grab: 0, sniff: 0, track: 0, low: 0 },
  // a sit or down is held
  settled: (kind) => dog.posture[kind] > 0.85,
};
// the network turns about 0.3 s behind its command and cannot stop on a coin (neural.js NG), its
// head rides higher than the procedural one, and it shows a sit or a lie by its guidance label
const LOCO_NN = {
  label: () => NG.guidance,
  turnGain: NG.TURN_GAIN, get minStop() { return NG.gait.capabilities.minStopDistance; }, decel: NG.DECEL,
  turnShare: 0.8, circleTime: 1.4,
  reach: { treat: 0.55, ball: 0.5 },
  pitch: { eat: 0.4, take: 0.4, grab: 0.45, sniff: 0.3, track: 0.25, low: 0.25 },
  settled: (kind, t) => kind === 'sit' ? NG.guidance === 'Sit' && t > 1.4 : NG.guidance === 'Lie' && t > 1.8,
};
/** the locomotion source driving the body now */
function loco() { return NG.active ? LOCO_NN : LOCO_CPG; }
