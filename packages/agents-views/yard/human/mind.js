// ---------- the owner as an agent: needs with a daily routine, sampled among the top few options (The Sims), repetition penalty, human latencies ----------
// Measured anchors: one ~30 min walk a day (Westgarth 2019), phone pickups about every 12.6 min awake (dscout, compressed here),
// praise about 0.62 s and food about 0.98 s after the dog responds (Browne), training spaced rather than massed (Meyer and Ladewig 2008, Demant 2011).
const GATE = V3(0, 0, 13.0), SEAT = V3(0, 0, 7.1);
HUM.need = { dog: 0.35, fun: 0.4, rest: 0.15, screen: 0.3, chores: 0.25 };
HUM.later = []; HUM.recent = []; HUM.fetchN = 0; HUM.lastThrowT = -99; HUM.lastPhone = 0; HUM.lastStroll = -1e9; HUM.lastErrand = -1e9; HUM.lastFeedH = -99;
function humLater(d, fn) { HUM.later.push({ at: now + d, fn }); }
const humLat = (mu = 0.45, sg = 0.09, tau = 0.08) => ON('L.hbody') ? ORG.exg(mu, sg, tau * (1 + 2 * HUM.mood.tired.x) + (HUM.task && HUM.task.name === 'phone' ? 0.6 : 0)) : 0.3;
function routine(h) { // weight of each activity by hour of the day (estimates shaped by owner surveys)
  if (!ON('L.day')) return { stroll: 0.15, train: 0.2, phone: 0.2, sit: 0.1, errand: 0.03 };
  const sq = x => x * x, mor = Math.exp(-sq((h - 8) / 1.2)), eve = Math.exp(-sq((h - 18.5) / 1.3)), aft = Math.exp(-sq((h - 15) / 1.5)), night = h >= 20.5 || h < 6.5 ? 1 : 0;
  return { stroll: 0.6 * (mor + eve), train: 0.3 * (1 - night) * (0.4 + aft), phone: 0.25 + 0.2 * night, sit: 0.1 + 0.9 * night + 0.3 * eve, errand: 0.35 * aft };
}
function humNeeds(dt) {
  const gh = dt * +$('tempo').value * 24 / (TV('W.dayMin') * 60), N = HUM.need, T = HUM.task && HUM.task.name;
  N.dog = clamp(N.dog + gh * 0.12 - (T === 'pet' || T === 'stroll' || T === 'throw' || T === 'chat' ? dt * 0.02 : 0), 0, 1);
  N.fun = clamp(N.fun + gh * 0.1 - (T === 'throw' || T === 'train' ? dt * 0.012 : 0), 0, 1);
  N.rest = clamp(N.rest + gh * (CLOCK.h > 18 || CLOCK.h < 6 ? 0.2 : 0.05) + (HUM.v > 1.5 ? dt * 0.01 : 0) - (T === 'sit' ? dt * 0.01 : 0), 0, 1);
  N.screen = clamp(N.screen + dt / 110 - (T === 'phone' ? dt * 0.09 : 0), 0, 1);
  N.chores = clamp(N.chores + gh * 0.06 - (T === 'errand' ? dt * 0.02 : 0), 0, 1);
  if (now - HUM.lastThrowT > 60) HUM.fetchN = 0;
}
function humPlan() {
  const d = brain.d, ballFree = ball && !ball.held && !ball.humanHeld, N = HUM.need, h = CLOCK.h, org = ON('L.organic');
  if (HUM.away) return;
  humSrcNext = 'rule';
  if (HUM.holding) return startTask('throw', {}, 'holding the ball');
  const bp = ball ? bodyPos(ball) : V3();
  if (ON('L.social') && ballFree && brain.cur === 'fetch' && ((brain.search || 0) > 1.5 || now - (brain.lookBackT || -99) < 2) && dist2(bp, HUM.pos) < 12) return startTask('point', { p: bp.clone().setY(H(bp.x, bp.z) + 0.05) }, brain.lookBackT && now - brain.lookBackT < 2 ? 'the dog looked back at him for help' : 'the dog lost the ball, he points at it');
  // the dog drops the ball at his feet: throw again after a short human latency, or end the session when bored
  if (ballFree && dist2(bp, HUM.pos) < 1.8 && bodyVel(ball).length() < 0.4) {
    const keep = !org || RNG() < clamp(0.95 - 0.05 * HUM.fetchN - 0.4 * (1 - N.fun) * (HUM.fetchN > 3 ? 1 : 0), 0.1, 0.95);
    if (keep) return startTask('get_ball', { delay: org ? ORG.exg(0.9, 0.3, 1.2) : 0 }, 'the dog dropped the ball at his feet');
    HUM.fetchN = 0; N.fun = Math.max(0, N.fun - 0.3); return startTask('chat', { line: pick(H_LINES.fetchDone) }, 'fetch got old, ending the session');
  }
  if (org && ON('L.day')) {
    // feeding times anchor the day
    for (const fh of [7.5, 18]) if (h > fh && h < fh + 1.5 && Math.abs(HUM.lastFeedH - fh) > 0.1 && foodAmt < 0.6) { HUM.lastFeedH = fh; return startTask('feed', {}, 'feeding time, ' + (fh < 12 ? 'breakfast' : 'dinner')); }
  }
  if (foodAmt < 0.08 && d.hunger > 0.45) return startTask('feed', {}, 'bowl is empty and the dog is hungry ' + pct2(d.hunger));
  if (ballFree && brain.cur !== 'fetch' && HUM.ballIdle > 14 && RNG() < 0.6 * (0.5 + N.fun)) return startTask('get_ball', {}, 'nobody is fetching, so he goes for it');
  if (!org) {
    const opts = [['train', now - HUM.lastTrain > 90 && brain.cur !== 'sleep' ? 0.25 : 0], ['pet', d.social * 0.4], ['wander', 0.25], ['chat', 0.12], ['watch', 0.18], ['call', dist2(HUM.pos, dog.pos) > 7 ? 0.15 : 0]];
    let tot = opts.reduce((s, o) => s + o[1], 0), r = RNG() * tot, choice = 'watch'; for (const [n, w] of opts) { if ((r -= w) <= 0) { choice = n; break; } }
    HUM.lastPlan = { at: now, U: Object.fromEntries(opts), U0: Object.fromEntries(opts), top: opts.filter(o => o[1] > 0).map(o => o[0]), probs: Object.fromEntries(opts.map(o => [o[0], tot ? o[1] / tot : 0])), choice, routine: null };
    humSrcNext = 'routine'; return startPlain(choice);
  }
  const R = routine(h), dayGap = TV('W.dayMin') * 60 / 24; // real seconds per game hour
  const U = {
    watch: 0.25, chat: 0.12 + 0.2 * N.dog * (brain.lookingAtYou ? 1 : 0.3), wander: 0.15 + 0.2 * N.rest * 0,
    pet: 0.15 + 0.6 * N.dog + 0.3 * d.social, call: dist2(HUM.pos, dog.pos) > 7 ? 0.2 + 0.3 * N.dog : 0,
    train: now - HUM.lastTrain > 2.5 * dayGap && brain.cur !== 'sleep' ? R.train + 0.3 * N.fun : 0,
    phone: now - HUM.lastPhone > 25 ? R.phone + 0.8 * N.screen : 0,
    stroll: now - HUM.lastStroll > 5 * dayGap ? R.stroll + 0.3 * N.dog : 0,
    errand: now - HUM.lastErrand > 10 * dayGap ? R.errand + 0.4 * N.chores : 0,
    sit: R.sit + 0.7 * N.rest,
    greet: brain.cur === 'greet' && dist2(HUM.pos, dog.pos) < 3 ? 0.7 : 0
  };
  const U0 = Object.assign({}, U);
  // repetition penalty: the same thing three times running gets dull
  for (const k in U) { const n = HUM.recent.filter(x => x === k).length; let m = 1; for (let i = 0; i < n; i++) m *= 0.55; U[k] *= m; }
  // pick at random among the top three (The Sims), weighted
  const top = Object.entries(U).filter(x => x[1] > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 3); let tot = top.reduce((s, x) => s + x[1], 0), r = RNG() * tot, choice = top[0][0];
  for (const [k, w] of top) { if ((r -= w) <= 0) { choice = k; break; } }
  HUM.lastPlan = { at: now, U: Object.assign({}, U), U0, top: top.map(x => x[0]), probs: Object.fromEntries(top.map(x => [x[0], tot ? x[1] / tot : 0])), choice, routine: R, recent: HUM.recent.slice() };
  humSrcNext = 'routine';
  HUM.recent.unshift(choice); HUM.recent.length = Math.min(HUM.recent.length, 4);
  if (choice === 'greet') return startTask('pet', { crouch: true, greet: true }, 'the dog came over to say hi, he crouches');
  if (choice === 'phone') { HUM.lastPhone = now; return startTask('phone', { dur: ORG.exg(7, 2, 8) }, 'checking his phone'); }
  if (choice === 'stroll') { HUM.lastStroll = now; return startTask('stroll', {}, 'walking the yard with the dog'); }
  if (choice === 'errand') { HUM.lastErrand = now; return startTask('errand', { hours: rnd(0.8, 3) }, 'heading out for a bit'); }
  if (choice === 'sit') return startTask('sit', { dur: ORG.exg(25, 5, 30) * (CLOCK.h > 20 || CLOCK.h < 6 ? 2.5 : 1) }, CLOCK.h > 20 || CLOCK.h < 6 ? 'evening on the porch' : 'taking a seat');
  return startPlain(choice);
}
function startPlain(choice) {
  const d = brain.d;
  if (choice === 'train') { const pair = RNG() < 0.55 ? (w => [w, w])(pick(['sit', 'down', 'spin', 'paw', 'speak'])) : pick(NEW_WORDS); return startTask('train', { word: pair[0], trick: pair[1], reps: 5 }, 'teaching "' + pair[0] + '" to mean ' + pair[1]); }
  return startTask(choice, { dur: rnd(3, 6), crouch: choice === 'pet' && RNG() < 0.5 }, { pet: 'the dog wants company ' + pct2(d.social), wander: 'stretching his legs', chat: 'thinking out loud', watch: 'watching the dog', call: 'the dog wandered off' }[choice]);
}
async function humSnap() {
  if (!HUM.eye) return null;
  const e = HUM.eye.getWorldPosition(V3()), f = headFwd(V3());
  humCam.position.copy(e).addScaledVector(f, 0.08); humCam.lookAt(e.clone().addScaledVector(f, 2)); humCam.updateMatrixWorld();
  HUM.root.visible = false;
  renderer.setRenderTarget(humRT); renderer.render(scene, humCam); renderer.setRenderTarget(null);
  HUM.root.visible = true;
  const px = await renderer.readRenderTargetPixelsAsync(humRT, 0, 0, EW, EH);
  const ctx = humView.getContext('2d'), img = ctx.createImageData(EW, EH), d = img.data, flip = !renderer.backend.isWebGPUBackend, rb = px.length / EH;
  for (let y = 0; y < EH; y++) { const sy = flip ? EH - 1 - y : y; for (let x = 0; x < EW; x++) { const si = sy * rb + x * 4, di = (y * EW + x) * 4; d[di] = srgbLUT[px[si]]; d[di + 1] = srgbLUT[px[si + 1]]; d[di + 2] = srgbLUT[px[si + 2]]; d[di + 3] = 255; } }
  ctx.putImageData(img, 0, 0);
  return humView;
}
// what his mind may answer with: the tool list the prompt inspector shows for his calls
const HUM_DO = ['throw', 'train sit', 'train down', 'train spin', 'train paw', 'train speak', 'train boop', 'pet', 'feed', 'wander', 'watch'];
async function humThink() {
  if (vlm.state !== 'ready' || HUM.thinking) return false;
  HUM.thinking = true; HUM.lastMind = now; $('humMind').textContent = 'thinking';
  const callT = now;
  try {
    const view = await humSnap(); if (!view) throw new Error('no view');
    const d = brain.d, n = $('dogName').value.trim() || 'the dog';
    const best = Object.entries(brain.W).map(([c, row]) => { const [a, w] = Object.entries(row).sort((x, y) => y[1] - x[1])[0]; return [c, a, w]; }).filter(x => x[2] > 0.45).map(x => x[0] + '=' + x[1]).slice(0, 5).join(', ') || 'not much yet';
    const ballSt = ball.held ? n + ' has the ball in its mouth' : ball.humanHeld ? 'you are holding the ball' : 'the ball is on the ground ' + dist2(bodyPos(ball), HUM.pos).toFixed(0) + ' m away';
    const prompt = `You are Moheeb, out in your backyard with your dog ${n}. The picture is what you see right now. You talk to your dog the way people do: a few plain, warm words, like Good boy, Come here, You hungry, Easy. No jokes, no slang, no emoji, no dashes.
${n} is ${brain.cur === 'obey' ? 'doing a trick' : brain.cur}. Hungry ${pct2(d.hunger)}, tired ${pct2(d.fatigue)}, wants to play ${pct2(d.play)}, wants company ${pct2(d.social)}. ${ballSt}. Food bowl is ${foodAmt > 0.1 ? 'not empty' : 'empty'}. Cues it knows: ${best}.
Reply in exactly two lines and nothing else:
SAY: one short thing you say out loud, under 14 words
DO: one of ${HUM_DO.join(', ')}`;
    const r = await vlmAsk(view, prompt, 48, HUM_DO);
    const txt = r.text.trim();
    vlmLog({ t: callT, who: 'human', kind: 'think', prompt, text: txt, ms: r.ms, tokens: r.tokens, ok: true });
    HUM.mindEv = EV.emit({ agent: 'human', kind: 'model', text: 'his mind replied in ' + (r.ms / 1000).toFixed(1) + ' s: ' + txt.replace(/\s+/g, ' ').slice(0, 90) });
    humSrcNext = 'mind';
    // only a SAY line is spoken: a small model that answers in the dog's SAW, THOUGHT or GOAL shape says nothing
    const say = ((txt.match(/^\s*SAY:\s*(.+)$/im) || [])[1] || '').replace(/^["']|["']$/g, '').replace(new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']', 'g'), ',').trim();
    const doL = ((txt.match(/DO:\s*(.+)/i) || [])[1] || '').toLowerCase();
    if (vlm.last) vlm.last.plan = { say, do: doL };
    $('humMind').textContent = 'say: ' + say + '\ndo: ' + (doL || '?') + '  (' + (r.ms / 1000).toFixed(1) + ' s)';
    let started = true;
    const tm = doL.match(/train\s+(\w+)/);
    if (tm) { const w = tm[1], nw = NEW_WORDS.find(x => x[0] === w); const trick = nw ? nw[1] : (ACTIONS.includes(w) ? w : 'sit'); startTask('train', { word: w, trick, reps: 4 }, 'his mind chose to teach "' + w + '"'); }
    else if (/throw/.test(doL)) startTask(HUM.holding ? 'throw' : 'get_ball', {}, 'his mind wants to play fetch');
    else if (/pet/.test(doL)) startTask('pet', {}, 'his mind chose pets');
    else if (/feed/.test(doL)) startTask('feed', {}, 'his mind chose feeding');
    else if (/wander/.test(doL)) startTask('wander', {}, 'his mind chose a walk');
    else if (/watch/.test(doL)) startTask('watch', { dur: 5 }, 'his mind chose to watch');
    else started = false;
    humSrcNext = null;
    if (say) humSay(say.slice(0, 110), 4.5, false, true);
    HUM.thinking = false; return started;
  } catch (e) { console.warn('human mind', e); vlmLog({ t: callT, who: 'human', kind: 'think', prompt: '', text: String(e.message || e), ms: 0, tokens: 0, ok: false }); $('humMind').textContent = 'error: ' + (e.message || e); HUM.thinking = false; return false; }
}
