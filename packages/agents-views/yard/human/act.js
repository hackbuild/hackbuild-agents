// the human: starting a task, the layers a task may keep, and coming back from an errand early.
// blocking layers each task may keep across a task change (learned in earlier builds: a held layer can outlive its task); any other held layer is
// released explicitly: a held kneel skips the rest of its hold and plays the stand up (1.3 s), where
// before it played on through the hold window and froze the feet up to 3.9 s
const TASK_LAYERS = { get_ball: ['kneel'], pet: ['kneel', 'crouch'], feed: ['kneel'] };
// read only tap: where the next task comes from (rule, routine, mind, you), set by the caller
let humSrcNext = null;
// back through the gate early: a task or a treat while he is out ends the errand, so the dog's
// senses and the minds panel see him again and the dog greets him for the time he was gone
function humBack() {
  if (!HUM.away) return;
  const T = HUM.task, hours = T && T.name === 'errand' ? T.args.hours * Math.min(1, (now - HUM.awayT0) / Math.max(HUM.awayDur, 1e-3)) : 0.5;
  HUM.away = false; HUM.root.visible = true;
  brain.reunion(hours);
  // a treat leaves the errand running: it goes on from the walk back to his seat
  if (T && T.name === 'errand') T.s = 'back';
}
function startTask(name, args = {}, why = '') {
  if (name !== 'errand') humBack();
  const src = humSrcNext || (args.user ? 'you' : 'task'); humSrcNext = null;
  if (src === 'rule') HUM.lastPlan = { at: now, rule: why, choice: name };
  HUM.taskEv = EV.emit({ agent: 'human', kind: 'act', text: name.replace('_', ' ') + (why ? ', ' + why : ''), cause: src === 'rule' && /dog/.test(why) ? brain.evAct || null : src === 'mind' ? HUM.mindEv || null : null });
  HUM.task = { name, t: 0, s: '', args, why };
  HUM.taskSrc = src;
  const A = HA.act; if (A && A.hold && !A.done && A.t < A.hold[1] && !(TASK_LAYERS[name] || []).includes(A.name)) A.t = Math.max(A.t, A.hold[1]);
  HUM.motor.mode = 'stop'; HUM.motor.face = null; HUM.motor.done = false; HUM.reach = null; haRelease();
  // a new task while seated: stand up first (the sit layer blocks the feet until the exit clip ends); a repeat sit just stays down
  if (HA.sit && HA.sit.ph !== 'exit') { if (name === 'sit') { HUM.task.s = 'down'; HUM.task.k = 0; } else haSit(false); }
}
