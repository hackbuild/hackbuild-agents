// voice and words
// the fixed lines he says live in human/lines.js (H_LINES)
const NEW_WORDS = [['boop', 'paw'], ['twirl', 'spin'], ['chill', 'down'], ['woof', 'speak'], ['park it', 'sit']];
function humHead(out = V3()) { return HUM.map && HUM.map.head ? HUM.map.head.getWorldPosition(out) : out.copy(HUM.pos).setY(H(HUM.pos.x, HUM.pos.z) + 1.6); }
function humSay(text, dur = 3.5, toDog = false, think = false) {
  if (!text) return;
  // a cognitive aversion starts about 1.3 s before he speaks a considered line; it also hides model latency
  if (think && ON('L.hgaze')) { HUM.thinkUntil = now + 1.4; humLater(1.32, () => humSay(text, dur, toDog, false)); return; }
  HUM.toDog = toDog;
  HUM.line = text; HUM.sayT = dur;
  HUM.lines.unshift(text); HUM.lines.length = Math.min(HUM.lines.length, 7);
  $('humSaid').innerHTML = HUM.lines.map((l, i) => `<div style="opacity:${1 - i * 0.12}">${l.replace(/</g, '&lt;')}</div>`).join('');
  Voice.speak(text, toDog ? 0.11 : 0);
  emitSound(humHead(V3()), 0.45, 'voice');
}
function humCue(word, withName = RNG() < 0.5) {
  const n = $('dogName').value.trim();
  humSay((withName && n ? n + ', ' : '') + word + '.', 2.5, true);
  if (withName && n) brain.named(1);
  SIMQ.after(0.35, () => { $('heard').textContent = 'moheeb: "' + word + '"'; brain.cue(word); });
}
function humanHold(on) {
  if (!ball) return;
  ball.humanHeld = on; HUM.holding = on;
  ball.rb.setBodyType(on ? RAPIER.RigidBodyType.KinematicPositionBased : RAPIER.RigidBodyType.Dynamic, true);
}
function handPos(out = V3()) { return HUM.hand ? HUM.hand.getWorldPosition(out) : out.copy(HUM.pos).setY(H(HUM.pos.x, HUM.pos.z) + 1.0); }
