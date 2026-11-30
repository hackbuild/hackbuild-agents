// the human: his state, his eye camera, the rig setup, and the two bone IK and aim helpers of his body.
const hq = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], hv = [V3(), V3(), V3(), V3(), V3(), V3(), V3(), V3()];
// his model calls go through @hackbuild/drives InferenceScheduler, at least 25 s apart, one at a time
const humMindSched = new HDRIVE.InferenceScheduler({ minInterval: 25 });
const HUM = {
  root: new THREE.Group(), ready: false, av: null, map: null, pos: PORCH.clone(), yaw: Math.PI, v: 0, w: 0, legs: [], phase: 0, standing: true,
  crouch: 0, crouchT: 0, bend: 0, holding: false, throwT: -1, throwTo: null, released: false, reach: null, look: null, task: null, lines: [],
  line: '', sayT: 0, lastTrain: -30, lastMind: -99, ballIdle: 0, petT: 0, hasLegs: false, headRestQ: null, eye: null, moving: 0,
  motor: { mode: 'stop', target: V3(), speed: 1.3, stopDist: 0.5, face: null, done: false },
  vs: ORG.S(), ws: ORG.S(), lookingAtDog: false, threat: 0, gazeDir: V3(0, 0, 1), point: null, reachS: null, plan: null, locks: [null, null], lw: [0, 0], ankRest: 0.08,
  mood: { pleased: ORG.S(), frus: ORG.S(), tired: ORG.S() }, brPh: 0, brJ: new ORG.OU(4, 0.12), swX: new ORG.Pink(1.2, 4), swZ: new ORG.Pink(1.2, 4),
  train: { word: '', trick: '', tries: 0, ok: 0, hist: [] }
};
scene.add(HUM.root);
const humCam = new THREE.PerspectiveCamera(62, 2, 0.05, 60);
const humRT = new THREE.RenderTarget(EW, EH);
const humView = document.createElement('canvas'); humView.width = EW; humView.height = EH;

function setupHuman(gltf, pack) {
  const obj = gltf.scene;
  obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const m = o.material; if (m && m.map) m.map.colorSpace = THREE.SRGBColorSpace; if (m) { m.metalness = 0; m.roughness = 0.85; } } });
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true), sc = 1.75 / (box.max.y - box.min.y);
  obj.scale.multiplyScalar(sc); obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj, true), c = b2.getCenter(V3());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b2.min.y;
  const body = new THREE.Group(); body.add(obj); HUM.root.add(body); HUM.body = body;
  // role map, same rule as the offline bake
  const depth = o => { let d = 0; while (o.parent) { d++; o = o.parent; } return d; };
  const m = {}, sp = [];
  obj.traverse(o => { if (!o.isBone) return; const k = RIG.classifyBone(o.name); if (!k) return; if (k === 'spine') { sp.push(o); return; } if (!m[k] || depth(o) < depth(m[k])) m[k] = o; });
  sp.sort((a, b) => depth(a) - depth(b)); if (sp[0]) m.spine = sp[0]; if (sp[1]) m.chest = sp[1]; if (sp[2]) m.upperChest = sp[2];
  HUM.map = m; HA.bones = m;
  haLoad(pack);
  HUM.root.position.set(0, 0, 0); HUM.root.rotation.set(0, 0, 0); HUM.root.updateMatrixWorld(true);
  HUM.headRestQ = m.head ? m.head.getWorldQuaternion(new THREE.Quaternion()) : null;
  HUM.hipH = m.hips ? m.hips.getWorldPosition(V3()).y : 0.96; HA.hipH = HUM.hipH;
  HUM.legs = [];
  for (const s2 of ['L', 'R']) {
    const up = m['upperLeg' + s2], mid = m['lowerLeg' + s2], end = m['foot' + s2];
    if (!up || !mid || !end) continue;
    const A = up.getWorldPosition(V3()), B = mid.getWorldPosition(V3()), C = end.getWorldPosition(V3());
    HUM.legs.push({ s: s2, up, mid, end, l1: A.distanceTo(B), l2: B.distanceTo(C) });
  }
  HUM.hasLegs = HUM.legs.length === 2;
  if (HUM.hasLegs) HUM.ankRest = Math.min(...HUM.legs.map(l => l.end.getWorldPosition(V3()).y));
  HUM.eye = obj.getObjectByName('headfront') || m.head;
  HUM.hand = m.handR || m.lowerArmR;
  if (m.handR) { const ph = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.009), new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.4 })); ph.visible = false; m.handR.add(ph); const s = 1 / m.handR.getWorldScale(V3()).x; ph.scale.setScalar(s); ph.position.set(0, 0.09 * s, 0.03 * s); HUM.phoneMesh = ph; }
  HUM.root.position.copy(HUM.pos).setY(H(HUM.pos.x, HUM.pos.z)); HUM.root.rotation.y = HUM.yaw; HUM.root.updateMatrixWorld(true);
  HUM.ready = true;
}
function ik2(up, mid, end, T, l1, l2, poleW) {
  const A = up.getWorldPosition(hv[0]), B = mid.getWorldPosition(hv[1]), C = end.getWorldPosition(hv[2]);
  const dv = hv[3].copy(T).sub(A); let d = dv.length(); const dn = dv.divideScalar(d || 1).clone();
  d = clamp(d, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const pole = hv[4].copy(poleW); pole.sub(dn.clone().multiplyScalar(pole.dot(dn))).normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const Bn = A.clone().addScaledVector(dn, a).addScaledVector(pole, h), Cn = A.clone().addScaledVector(dn, d);
  rotateBoneWorld(up, hq[0].setFromUnitVectors(B.clone().sub(A).normalize(), Bn.sub(A).normalize()));
  mid.getWorldPosition(B); end.getWorldPosition(C);
  rotateBoneWorld(mid, hq[0].setFromUnitVectors(C.clone().sub(B).normalize(), Cn.sub(B).normalize()));
}
function humForward(out = V3()) { return out.set(Math.sin(HUM.yaw), 0, Math.cos(HUM.yaw)); }
function headFwd(out = V3()) {
  const h = HUM.map.head; if (!h || !HUM.headRestQ) return humForward(out);
  h.getWorldQuaternion(hq[1]); hq[1].multiply(hq[2].copy(HUM.headRestQ).invert());
  return out.set(0, 0, 1).applyQuaternion(hq[1]).normalize();
}
function aimBone(bone, child, target, k) {
  if (!bone || !child) return;
  const a = bone.getWorldPosition(hv[5]), c = child.getWorldPosition(hv[6]);
  const cur = c.sub(a).normalize(), want = hv[7].copy(target).sub(a).normalize();
  hq[2].identity().slerp(hq[1].setFromUnitVectors(cur, want), k);
  rotateBoneWorld(bone, hq[2]);
}
function swingBone(bone, axisW, ang) { if (!bone || !ang) return; rotateBoneWorld(bone, hq[2].setFromAxisAngle(axisW, ang)); }
