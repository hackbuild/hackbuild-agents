// the human: one tick of his body, needs, plan, tasks, gaze and pose, in that order.
function humTick(dt, t) {
  if (!HUM.ready) return;
  for (let i = HUM.later.length - 1; i >= 0; i--) if (now >= HUM.later[i].at) { const f = HUM.later[i].fn; HUM.later.splice(i, 1); f(); }
  if (ON('L.organic')) humNeeds(dt);
  // a bark gets a reply after about a conversational turn gap (Stivers 2009), when he is not busy
  if (brain.barkT > now - dt * 1.5 && !HUM.away && !Voice.speaking && RNG() < 0.25 && (!HUM.task || ['watch', 'sit', 'wander', 'phone'].includes(HUM.task.name))) humLater(ORG.exg(0.2, 0.05, 0.25), () => humSay(pick(H_LINES.bark), 1.6, true));
  if (ball) { const moving = ball.held || ball.humanHeld || bodyVel(ball).length() > 0.3; HUM.ballIdle = moving ? 0 : HUM.ballIdle + dt; }
  if ($('humAI').checked) {
    if (!HUM.task) { if ($('humMindOn').checked && vlm.state === 'ready' && !HUM.thinking && humMindSched.state(now) === 'ready') { HUM.lastMind = now; humMindSched.run(now, true, humThink).then(ok => { if (!ok && !HUM.task) humPlan(); }); } else if (!HUM.thinking) humPlan(); }
  } else if (!HUM.task || ['wander', 'chat', 'pet', 'feed', 'train', 'get_ball', 'call', 'phone', 'stroll', 'sit', 'errand'].includes(HUM.task.name) && !HUM.task.args.user) { if (HUM.task && HUM.task.name !== 'throw') { HUM.task = null; HUM.phoneOn = false; if (HUM.away) { HUM.away = false; HUM.root.visible = true; } if (HA.sit) haSit(false); } HUM.motor.mode = 'face'; HUM.motor.face = V3(dog.pos.x, 0, dog.pos.z); HUM.look = dog.root.position.clone().add(V3(0, 0.4, 0)); HUM.manualWhy = 'you are driving: buttons and cues act through him'; } else HUM.manualWhy = null;
  humTask(dt);
  humSteer(dt);
  if (HUM.throwT >= 0) {
    HUM.throwT += dt;
    const P = HUM.plan || { tr: 0.43, T: 1, err: 0, dist: 1 };
    if (!HUM.released && HUM.throwT >= P.tr) {
      HUM.released = true; humanHold(false);
      // release timing and effort scatter where it lands
      const from = handPos(V3()), to0 = HUM.throwTo.clone(), dv = to0.clone().sub(HUM.pos).setY(0), ang = P.err, c = Math.cos(ang), sn = Math.sin(ang);
      const to = V3(HUM.pos.x + (dv.x * c + dv.z * sn) * P.dist, 0, HUM.pos.z + (-dv.x * sn + dv.z * c) * P.dist); to.y = H(to.x, to.z) + 0.05;
      const dd = from.distanceTo(to), Tf = 0.55 + dd * 0.07; const v = to.clone().sub(from).divideScalar(Tf); v.y = (to.y - from.y + 0.5 * 9.81 * Tf * Tf) / Tf;
      ball.rb.setTranslation({ x: from.x, y: from.y, z: from.z }, true); ball.rb.setLinvel({ x: v.x, y: v.y, z: v.z }, true); ball.rb.setAngvel({ x: rnd(-8, 8), y: 0, z: rnd(-8, 8) }, true);
      emitSound(from, 0.3, 'throw'); brain.d.play = clamp(brain.d.play + 0.1, 0, 1); brain.a = clamp(brain.a + 0.2, 0, 1);
    }
    if (HUM.throwT > P.T) HUM.throwT = -1;
  }
  humPose(dt, t);
  HUM.sayT -= dt;
}
function renderHumTrain() {
  const tr = HUM.train;
  $('humTrain').innerHTML = `<div class="hb-kv"><span>word</span><span>${tr.word || '-'}</span></div><div class="hb-kv"><span>should mean</span><span>${tr.trick || '-'}</span></div><div class="hb-kv"><span>this session</span><span>${tr.ok} of ${tr.tries}</span></div>` +
    '<div class="lst" style="margin-top:6px">' + tr.hist.map(h => `<div><span>"${h.word}"</span><span>${h.got}</span><span class="${h.ok ? 'vis' : ''}">${h.ok ? 'good' : 'no'}</span></div>`).join('') + '</div>';
}
