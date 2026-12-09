# Changelog

Versions follow semver per package; each package is published to npm under @hackbuild.

## 0.1.0 (unreleased)

### agents-views 0.3.10, 2026-12-08

- yard: the dog walks on @hackbuild/gait 0.1.5 (peer). The yard's own
  oscillator, gait weights and offset blend are gone; QuadrupedGait
  takes the same tuning (relift 0.55, step 0.26 s, step threshold 0.06,
  the Froude thresholds and pace bias from the tuning panel, smoothstep
  unless the springs layer is on) and the yard copies feet, stance,
  phases and touchdowns back onto its legs. With the organic layer off
  the yard sets the plain walk, trot, gallop mix by speed. The pace or
  trot draw now comes from the library's own stream, seeded once from
  the yard's, so seeded runs repeat but differ from 0.3.9.
- yard: a dog standing in a pose slides its planted feet to the posed
  spots as before; the library would step them one by one, each step a
  print and a scent mark. Found in review.
- yard: the brain, senses and steering read the mover through one
  descriptor (dog/loco.js: turn gain, stop distance, decel, reach and
  head pitch per act, when a sit or down counts as settled) instead of
  asking whether the network drives; a test keeps NG and NR out of
  those files. Replayed on the build before it: 30 of 30 public runs
  identical (measured).
- Judged in dog-simulator against 0.3.9: seeds 1 to 6 of the public
  set, 210 of 234 old checks passed against 213; seeds 7 to 18 of the
  eight checks that moved, 105 of 132 against 102 (measured). The one
  check still lower over 18 seeds is stroll-follow with the squirrel
  held off, 13 of 18 against 16 of 18 (measured), watched. New
  scenarios there: gait-footfalls (trot diagonals together on 94 to 99
  percent of settled frames, walk feet down 0.63 to 0.66 of the time,
  table 0.64) and pose-feet (all four feet planted while posed), both
  measured on seeds 1 to 6.

### agents-views 0.3.9, 2026-12-06

- yard: the same trace on macOS and linux. V8 hands Math.pow, ** and
  Math.tanh to the system math library, which differs in the last bit
  between macOS arm64 and linux x64 on some inputs (measured, Chrome 150
  and 158); its exp and log agree. The yard's non integer powers now
  come from exp and log (sim/prelude.js pw), squares and small whole
  powers are products, and a test keeps Math.pow, ** and Math.tanh out
  of the yard. Peer @hackbuild/organic 0.1.5, which does the same.
  Judged on seeds 1 to 6 of the public set, old and new: 168 runs each
  with no errors, 213 of 234 checks passed on both, no check moved
  (measured). All 28 public goldens recorded on the Mac matched on
  linux CI (measured).

### mover 0.2.5, agents-views 0.3.8, 2026-12-05

- mover: a yield record left from steps the host skipped no longer
  blocks the next yield to the same agent; once the last yield and its
  cooldown are over, a new one starts (a test says so).
- yard: the dog's heading and its yield to the human are the mover's
  Steerer (yard/dog/steer.js, roadmap step 8b). A walking dog holds its
  line; a standing dog in his path, after a greet too, steps aside, and
  near the fence the side step slides along it. The fence push stays
  the yard's own. sim/passing.js is gone. Judged on seeds 1 to 6 of the
  public set, old and new: 144 runs each with no errors (measured), four
  checks down by one seed and seven up. On seeds 7 to 18 of the four
  that dropped (measured): ball back within 20 s 11 to 12, greets on
  return 11 to 10, obeys each cue 11 to 10, memory 12 to 12. The new
  greet misses greet him a step after he takes up his phone, outside
  the errand the check reads. Owner only scenarios on seeds 1 to 6: nap
  checks up by one seed, the rest equal (measured).

### mover 0.2.4, agents-views 0.3.7, 2026-12-04

- mover: `Steerer.retarget(x, z)` moves the goal and keeps the stall
  history and held sides, for a goal that creeps (a spot beside a
  moving agent). `setGoal` each step would reset the stall clock and
  never stall; a test says so. `waypointReach` sets how close a
  waypoint counts as reached and the slow down toward it; without it a
  waypoint is reached at `stopDist` + 0.1 as before, so a wide
  `stopDist` dropped a stall's side waypoint at once (a test says so).
- yard: the human's steering is the mover's Steerer: his heading, the
  side he holds past the dog and the stall waypoint. The yard's own
  stall waypoint and passing sides for him are gone; the dog keeps its
  own until step 8b. The yard asks for `@hackbuild/mover` as an
  optional peer. Judged on seeds 1 to 6 of the public set,
  old and new: 156 runs each with no errors, five checks up by one seed
  and five down by one; seeds 7 to 18 on stroll-squirrel, stroll-follow
  and plume-search flip both ways (measured).
  Step 8a of moving the yard onto the libraries.

### senses 0.1.11, agents-views 0.3.6, 2026-12-04

- senses: PerceptMemory takes the bearing from JS (`atan2` of `sin`
  and `cos`, as the yard wraps it), since Rust's atan2, sin and cos
  differ from V8's in the last bit on 88, 819 and 676 of 50,000 inputs
  (measured). `senseWith` draws the memory error from the host's normal
  draws; a throw leaves the memory as it was. A sighting adds a
  salience `boost`; `linearMotion` is the older range rule, `1 + speed`
  times the size range; `forget` and `remove` drop a percept's memory
  or all of it; a percept returns its last position and velocity. The
  range multiplies size by range per size first, as the yard does.
  The raw wasm `sense` export gives way to `senseAt`; the TS `sense`
  is unchanged.
- yard: percepts are the library's PerceptMemory on the yard's stream,
  mirrored into the `percepts` object the rest of the yard reads.
  Step 7e of moving the yard onto the libraries.

### senses 0.1.10, agents-views 0.3.5, 2026-12-04

- senses: Sniffer splits into a clock on a host's stream (`clockWith`)
  and a sniff the host reads itself (`take`); `state()` adds the
  seconds left in the bout. Tracker starts a search and steps on a
  host's stream with the host's ground readings (`startWith`,
  `stepWith`). The step ending a decision returns the deciding
  waypoint, a lost trail returns none that step and casts the next, and
  upwind is normalized as three does it. A throw from the stream leaves
  either as it was.
- yard: the sniff clock, the whiff test and the plume search are the
  library's Sniffer and Tracker on the yard's stream. 101 of 101 runs
  and a new plume-search run (surge and cast, recorded on 0.3.4) match
  to the bit. A sniff rate of 0.9 differs in plume-search; a bout rate
  of 0.8 differs in 8 public runs. Step 7d of moving the yard onto the
  libraries.

### senses 0.1.9, agents-views 0.3.4, 2026-12-04

- yard: the senses pane read the removed puff array and threw on every
  draw in 0.3.3; it reads the field's puff count. The boot check now
  opens every pane (14 page errors on 0.3.3, 0 on 0.3.4, measured).
- senses: a trail direction multiplies by the reciprocal length, as
  three's normalize does, so it is the yard's old value to the bit
  (dividing differs in the last bit on about 45 percent of vectors).
  `windAngle` keeps the heading at wind speed 0. `stepWith` undoes a
  throw from a snapshot of the puffs and wind instead of a clone of the
  trail grid. 101 of 101 scenario runs match, probes checked.
  0.1.8 and 0.3.3 are deprecated.

### senses 0.1.8, agents-views 0.3.3, 2026-12-04

- senses: OdourField steps on a host's stream (`stepWith`, in the order
  the wind's noise, each new puff's offsets and noises, each puff's two
  steps from the last), starts its wind from one (`startWindWith`) and
  takes a host's decay factor (`scaleTrail`); a throw leaves the field
  as it was. A concentration now sums the near puffs in the order they
  were made (the spatial hash had its own order), and a trail
  direction's cell distances are computed the way the browser's
  Math.hypot computes them, which is not a correctly rounded root at
  (3, 3) or (2, 3). The OU noise decays by exp(-dt / tau), as
  @hackbuild/organic's does; at the plume's time constants and steps
  the two forms give the same bits.
- yard: the scent plume, the wind and the ground trail are the
  library's OdourField on the yard's stream. Public, owner seed and
  neural runs match to the bit with probes checked; three owner runs
  (reunion-errand, choice-argmax, memory-goal) keep every row, probe and
  event and move only their hash, because Rust's exp and V8's Math.exp
  differ in the last bit on about 7 in 20,000 concentration queries
  (measured); those three were recorded again. A puff rate of 0.9
  differs in scent-trail and fetch-roundtrip. Step 7c of moving the yard
  onto the libraries.

### senses 0.1.7, agents-views 0.3.2, 2026-12-03

- senses: Saliency takes its gain live (`setGain`); `cameraLook` says
  its field of view is vertical, in degrees.
- yard: the attention map is the library's Saliency, given the eye
  frame, the eye camera's own basis (roll included), the top down bias
  and the inhibition of return; the yard keeps the fixation shift, so
  its draws do not move. Measured first beside the yard on every eye
  frame: the bottom up maps equal to the bit and every winner the same
  with bias and inhibition, 1,706 of 1,706 updates. A new scenario,
  attention, recorded on 0.3.1, probes the fixation and the winning
  cell; all 77 runs match with probes checked, and a gain of 0.9 differs
  in attention. Step 7b of moving the yard onto the libraries.

### senses 0.1.6, agents-views 0.3.1, 2026-12-03

- senses: Looming takes its startle threshold live (`setTau`), for a
  host that scales it by temperament each frame.
- yard: looming (time to contact, its gaps, minimum angle and 2.5 s
  refractory) is the library's Looming; a treat that is gone takes its
  track with it. The yard now loads the senses wasm, inlined, at boot
  (its other senses calls were plain TypeScript). All 76 scenario runs
  match with probes checked (measured); a threshold of half differs in
  choice-herder and memory-goal. Step 7a of moving the yard onto the
  libraries.

### agents-views 0.3.0, 2026-12-03

- yard, aligned first: the kernel's Ornstein Uhlenbeck step is
  exp(-dt / tau) (it was exp(-(1 / tau) dt), a last bit difference),
  von Mises and gamma skip a zero draw and von Mises clamps its acos,
  the Poisson rate floor is 1e-12, the seed hash reads UTF-16 units and
  pink noise keeps at least one octave. No scenario row, probe or event
  moved. A dog name with a character outside the basic multilingual
  plane (an emoji) now hashes to another temperament, age and hearing
  error on first boot or a rename; saved settings keep theirs.
- yard: the organic kernel (springs, decay, minimum jerk, OU and pink
  noise, the samplers, the seeded stream and the hash) is
  @hackbuild/organic, a new optional peer, with the yard's fast springs
  and its one random stream; PoseInert and the 0.02 s floor on reaction
  times stay in the yard. Run side by side on one seeded stream the two
  kernels agree on 1,684,016 values to the bit, and all 76 scenario runs
  match (measured). Step 6 of moving the yard onto the libraries.
- The yard entry needs @hackbuild/organic now, which npm does not
  install for an optional peer, so this is a minor release. Its
  @hackbuild peers are pinned exactly (motion-net 0.2.4, gait 0.1.4,
  organic 0.1.4, tunables 0.1.2, senses 0.1.5, drives 0.1.9, cameras
  0.1.3, weights 0.1.4): a later release of one of them that changed a
  draw order would otherwise change the yard unseen.

### drives 0.1.9, agents-views 0.2.15, 2026-12-03

- drives: MemoryStream carries the host's own data beside each memory
  (`MemoryStream<T>`, `add(text, importance, hour, data)`, `items()`),
  ranks with scores (`rank`, and `scores` on the wasm side), forgets
  one (`remove`) or all (`clear`), and its importance sum can be set
  (a host that reflects on its own schedule sets it to 0). A capacity
  that is not a whole number is refused. GoalBoost's `current` says
  when the goal expires.
- yard: the memory stream and the cortex goal go behind brain methods
  (recall, forgetMemory, forgetAll, reflected, setGoal, goalNow), with
  no change in behaviour, and then onto the library's MemoryStream
  (each memory carries the yard's own record, so the panel keeps its
  references) and GoalBoost. A new scenario, memory-goal, adds, ranks,
  forgets and erases memories and sets two goals without a model; it
  was recorded before the swap, and every set matches to the bit
  after it. Step 5 of moving the yard onto the libraries.

### drives 0.1.8, agents-views 0.2.14, 2026-12-03

- drives: CueLearner takes a host's own random stream. ensureWith(rng,
  cue), respondWith(rng, ...) and sampleOfferWith(rng, ...) draw from
  the stream given, in the order a new cue's weights, the refusal, one
  draw per action, the offer coin and the offer, then the latency; a
  throw from it leaves the learner as it was. `refusals: false` keeps
  the latency and never ignores a cue (before, only `noise: false`
  stopped refusals, and it also stopped the latency). configure()
  replaces the settings live; a reward's credit carries the value
  before and the act's age; toJSON reads the whole table in one call
  and a cue named like an object property (constructor, __proto__) is
  an ordinary cue.
- yard, aligned first (a behaviour change, its goldens recorded again):
  the refusal test lost a leftover draw, refusals need both L.organic
  and L.noise, an ignored cue enters the trace as a trial for massed
  practice, a trial enters the trace when the cue is answered rather
  than after its latency, a finished trial is marked by its act,
  offers are used as stored (an offer of 0 no longer counts as 0.1),
  V is W minus N whatever L.learn says, offers come from the history
  with L.learn off too, and the canned reward skips an ignored cue
  (it wrote a NaN entry and shrank the row). The yard's own human cues
  the dog in ordinary runs, so runs with no scripted cue moved too.
- yard: cue learning is then the library's CueLearner on the yard's
  stream, matching the aligned yard to the bit; brain.W, N, al and
  offer are read only copies with no prototype. Forgetting every word
  now clears the trace as well (a reward after forgetting used to
  credit a forgotten word and could throw). Step 4 of moving the yard
  onto the libraries.

### drives 0.1.7, agents-views 0.2.13, 2026-12-03

- drives: Chooser takes a host's own random stream. updateWith(rng, ...)
  and setWith(rng, id, now) draw from the stream given in the order the
  sample, the dwell, then the latency; a throw from it reaches the
  caller and leaves the chooser as it was. configure() replaces the
  settings live, reactScale is a factor on the latency mean (a
  personality's reactivity), cancel() drops a pending switch and
  dwellUntil can be set.
- yard: the sampled choice, its dwell and its reaction latencies are
  the library's Chooser, stepped on the yard's stream. The yard keeps
  its pending switch (it also carries a cue's go function and where
  the head looks) and the canned argmax path, whose line is drawn
  before its dwell. Step 3 of moving the yard onto the libraries.

### drives 0.1.6, agents-views 0.2.12, 2026-12-02

- drives: Sleep takes a host's own random stream. lieDownWith(rng) and
  stepWith(rng, minutes, clock) draw from the stream given, in the same
  order as the stream seeded at construction would, and stepWith takes
  the body clock value (0 to 1) in place of the hour; configure() sets
  the stage lengths and the wake chance live, stageT reads the time in
  the current stage. A host that shares one stream across its systems
  keeps its draw order. A throw from that stream reaches the caller
  and leaves the machine as it was.
- yard: the stage machine of one sleep (onset, NREM, REM, brief wake)
  is the library's Sleep, stepped on the yard's stream with its
  tunables read each tick; the yard keeps its own sleep pressure rule
  and the walk and circle before lying down. Step 2 of moving the yard
  onto the libraries.

### agents-views 0.2.11, 2026-12-02

- yard: the dog's drive, the reward of each act and the body clock now
  come from @hackbuild/drives (Drives.distance, Drives.rewardOf,
  bodyClock; its wasm inlined so the yard still starts from file://),
  the first step of moving the yard onto the libraries. The yard's own
  copies are gone. All 13 public dog simulator scenarios keep every
  row, probe and event; only the trace hash, which folds in the full
  precision state each step, moves (the wasm's exp and pow differ from
  the browser's in the last bit), so the goldens were recorded again.

### agents-views 0.2.10, 2026-12-01

- yard: the dog smells at its nose as well as under its body, and its
  sniff search reads the ground one step around the nose. A chase left
  the body about 0.75 m short of the squirrel's trail at the tree, so
  the search found that trail on 1 of 6 seeds; 5 of 6 now (dog
  simulator scenario scent-trail, measured). Two of the 13 public
  dog simulator traces move (scent-trail, phone-nudge-late).

### Patch releases for the single file builds and docs, 2026-11-30

- senses 0.1.5: `senses-three.iife.js` reads `globalThis.THREE` and stops
  with a message naming the fix when it is missing; docs/concepts.md shows
  the page (a module script, then the build with defer). agents-views
  0.2.9 moves its senses pin. No module code changed.
- READMEs link the suite's current pages in place of old routes, and the
  senses, mover and scenario READMEs link their suite pages.

### Drives: no import of its own entry, 2026-11-30

- `@hackbuild/drives` 0.1.5: learning.ts imported `load` from the
  package entry, which it never used; with strict import syntax that
  stayed in the build as a circular import. Gone. `@hackbuild/agents-views`
  0.2.8 moves its pin.

### Yard: only the human leaves view when gone, 2026-11-30

- `@hackbuild/agents-views` 0.2.7: 0.2.5 took every percept missing from
  the scene out of the dog's view, so a hidden squirrel vanished at once
  and the dog simulator's scent-trail, stroll-squirrel, phone-nudge and
  phone-nudge-late traces left their goldens (its CI failed from 0.2.5).
  Only the human out the gate leaves view now; all 13 public scenarios
  match their goldens again (measured).

### One file per concern, 2026-11-30

- `@hackbuild/agents-views` 0.2.6: the yard's human script is ten files in
  its old order (rig, clip player, body, voice, acts, steering and gaze,
  pose, tasks, mind, tick), and the dog brain adds its learning, drives,
  choice and behaviours from their own files. The joined yard differs
  only in comments, so the dog simulator's traces hold.
- `@hackbuild/senses` 0.1.4: sight, smell, tracking and the occupancy
  grid each have a file. `@hackbuild/drives` 0.1.4: drives, choice,
  learning, sleep and the memory stream. The public exports are the same.

### Yard: the human back from an errand, 2026-11-30

- `@hackbuild/agents-views` 0.2.5: a task or a treat while the human is
  out on an errand brings him back through the gate (he was left flagged
  away, so the dog could not see him, would not greet, beg or fetch, and
  the minds panel said away on an errand while he stood in the yard); the
  dog greets him for the time he was gone. A thing gone from the scene,
  such as the human out the gate, leaves the dog's view instead of staying
  seen. His mind's reply is spoken only from its SAY line, so a reply in
  the dog's SAW, THOUGHT or GOAL shape is never read out in his voice.

### Yard on a phone, 2026-11-29

- `@hackbuild/agents-views` 0.2.4: on a coarse pointer every yard
  control a finger meets is 44 px: the setup rows, their labels and
  checkboxes, the name field, the close button, the eye card's who and
  fold buttons, setup in the bar, the cortex and speed selects, the
  tempo slider. A fine pointer keeps the original's density.

### Option docs, 2026-11-29

- every option of `@hackbuild/senses` (`OdourOptions`, `VisionOptions`),
  `@hackbuild/drives` (`ChooserOptions`, `LearnerOptions`),
  `@hackbuild/cameras` (`FollowOptions`), `@hackbuild/mover`
  (`SteerOptions`, `WorldOptions`) and `@hackbuild/scenario`
  (`BrowserSuiteOptions`) carries a doc line with its unit and default.
  Patch releases: senses, drives and cameras 0.1.3, mover and scenario
  0.2.3.
- `@hackbuild/scenario` 0.2.3: `puppeteer-core` becomes an optional
  peer; the `./browser`, `./profiler` and `./metrics` entries never load
  it, so a page installs the package alone.

### @hackbuild/agents-views 0.2.1, 2026-11-26

- agents-views: with no `bar`, the yard's setup and command buttons float
  as a small group in the stage's top right corner instead of ending the
  verb row, so a phone keeps the eight verbs on two rows as the original.

### @hackbuild/agents-views 0.2.0, 2026-11-26

- agents-views: `@hackbuild/agents-views/yard`, `mountYard(host, options)`,
  the dog simulator's stage and rack as one view (the dog and his person,
  the verb row, the eye inset, the seven tabs with the drives bars and the
  associations table, the tune rack, the cortex model select, the setup
  panel and the command palette). The host passes the physics core, the
  dog and person models, the clip pack, the voice reference and a model
  hub; `dispose()` stops the loop, workers, voice and microphone. Its
  modules live in packages/agents-views/yard and are joined by
  tools/gen-yard.mjs; three.js and the @hackbuild packages it runs on are
  optional peers.

### Patch releases, 2026-11-24

- every package one patch up (0.1.0 to 0.1.1, mover and scenario 0.2.0
  to 0.2.1): the tarball gains `how.ts`, the shared how to use record.
- tunables: the README names the hackbuild-ui `hb-tunables` host class;
  the example pages drop their local panel rules for it.

### @hackbuild/mover 0.2.0, 2026-11-24

- mover: `planPath(world, from, to, options)`, A* on a grid over the
  `World` colliders an actor cannot step onto, grown by `radius` plus
  `margin`, pulled straight; failures carry `reason` (`goal-blocked`,
  `no-way`, `too-large`). `Steerer.setPath(waypoints)` walks them and
  `waypointsLeft` counts the rest; `blockers` and `clearAt` expose the
  planner's tests. Round a 6 m wall the planned walk arrives in 7.22 s,
  the steerer alone in 23.80 s (measured).

### @hackbuild/scenario 0.2.0, 2026-11-24

- scenario: `@hackbuild/scenario/browser`, a browser entry over the same
  lockstep core as the Node runner (`drive` with a page or sim driver):
  `parseScenario`, `runScenario` with streamed events, `runScenarios`
  with goldens, `parseTrace`, `diffRows`, `diffMessage`, `traceHash`,
  plus the metrics, profiler and report functions. Actions and probes
  may be functions of `h` as well as strings. Main entry gzip 7,592 to
  8,597 bytes (measured).

### hackbuild-ui pin, 2026-11-23

- examples: hackbuild-ui 0.4.3 to 0.5.0 at commit 5211c3a, pinned by
  hackbuild-ui `tools/pin-ui.mjs`; `tools/vendor/hackbuild-ui.pin` records
  version, commit and sha-256, and `npm run ui:check` (run in CI before
  `npm ci`) checks the tarball, SHA256SUMS, package.json and the lockfile
  against it. The tunables panel buttons turn pink on hover only with a
  mouse, as the 0.5.0 class layer does.

### Release readiness, 2026-11-23

- ci: `packages` job packs every package and runs the files allowlist,
  manifest, peer, publint, attw and gzip size budget checks
  (`tools/lint-packages.mjs`, `tools/size-budget.json`); README size
  tables are generated from the budget. `browser` job loads each single
  file build from file:// in headless Chrome. The `unit` job summary
  names every skipped test. lint-authors now requires authors in every
  Cargo.toml.
- Changesets for versions and package changelogs; `release.yml` runs on
  manual dispatch only, packs and uploads the tarballs, and publishes
  nothing.
- Verified: publint and attw clean on all six tarballs, all five single
  file builds that need no page global load in Chrome 150 headless on
  macOS 12 (`senses-three.iife.js` needs `THREE`, not run). Not verified
  until the push: the same on the Linux runner.

### Audit fixes, 2026-11-23

- senses: the eye depth pass applies instancing, batching, skinning and
  morph targets; the core IIFE no longer needs `THREE`, the eye moved to
  `senses-three.iife.js`; colour frames reuse one target; non finite
  projections are skipped; grids under 8 by 8 throw a JsError.
- mover: passing sides held relative to the neighbour and dropped once
  the closest approach is behind; contact and footprints constrain every
  heading, the yield included; only a `follow` leader is exempt; one
  stall waypoint at a time and an `unreachable` flag.
- cameras: group distance solved from projected corners; shake draws only
  while shaking and holds two knots.
- scenario: npm CDN routes stay inside the package; `open` closes Chrome
  on failure; reports fail on checks that did not run; compare needs a
  golden directory; closing screenshots fire; NaN and null differ.
- drives: `bodyClockJs`; untouched deficits stay unclamped in
  `rewardOf`; a completed goal begun again restarts; `free()` on every
  wasm class. tunables: non finite values ignored, hash written with
  `history.replaceState`.
- Every package ships LICENSE; senses and drives ship third party
  notices for the compiled libm and wasm-bindgen code.
- Verified: cargo, vitest (93 tests, the Chrome ones headless) and node
  tests on an M1 with Rust 1.95; the example pages headful in Chrome 150
  (docs/browser-checks.md). Not verified: Safari, Firefox, and a person
  looking at any page.

- repository scaffold: rules, hooks, voice and commit linters, CI.
- `@hackbuild/tunables`: parameter registry with units and sources per
  number, layer switches under a master, presets, URL hash sharing, saves
  of differences only as `{ ver, d }` with explicit migrations, renames,
  A/B pairs, and a DOM panel binding under `/dom` with reset, import and
  export.
- `@hackbuild/senses` and `crates/senses`: Itti Koch saliency with world
  space inhibition of return, looming, odour plume and trail grid with a
  decide, trail, surge and cast tracker, sound localisation error, field
  of view vision with percept memory, an occupancy grid with A* and
  frontiers, and a three.js eye (ID and depth renders) under `/three`.
- `crates/rng`: the shared seeded Mulberry32 and samplers.
- `@hackbuild/drives` and `crates/drives`: drive reduction reward, a
  chooser with reactive latencies, softmax with commitment and a why per
  decision, a cue learner with associability, eligibility traces and
  decaying inhibition, sleep pressure, body clock and stages, a memory
  stream, a goal boost, and from lessons of earlier builds completion flags
  bound to their goal, settle checks with a timeout, a blocking layer
  gate and an inference scheduler.
- `@hackbuild/scenario`: lockstep scenario runner on puppeteer-core and the
  system Chrome with routed pinned requests and an offline mode, golden
  traces, motion metrics (jerk, sliding, toggles, stalls, frame
  percentiles), a rAF sampler, a per system profiler, reports in the check
  message form, and the `hb-scenario` command.
- `@hackbuild/mover`: kinematic capsule mover with step up and platform
  carry, and steering with a passing side held for a second, tangential
  bends, timed yields by priority, multi part footprints with per agent
  filters, and a stall detector that inserts a side waypoint.
- `crates/senses`: wasm surface written without `chunks_exact`, which the
  newer clippy on CI rejects.
- `@hackbuild/cameras`: follow with occlusion pull in, group framing from
  the crownfall camera (https://github.com/virgilvox/crownfall), free
  orbit, a first person eye that hides the
  head for its render, seeded shake and split viewports.
- examples on the hack.build design system: the pages load the hackbuild-ui 0.4.3 class layer and its inlined fonts from the vendored tarball (`tools/vendor`, sha-256 checked in CI) in place of their own theme, mobile first from a 360 px phone; the drive plot draws in the lit set on the void, the why log is a console, the senses canvases are feeds, the tunables panel is styled by the page, and the cameras orbit takes a drag, a pinch and the wheel.
