// ---------- the human: Moheeb (rig core from the owner's earlier voice app, biped gait with leg IK, task planner, optional VLM mind) ----------
// Body animation: Quaternius Universal Animation Library (CC0) clips, retargeted offline onto his rig by world space deltas from a shared T-pose
const RIG = (() => {
const PREFIX = new Set(['mixamorig', 'bip', 'cc', 'base', 'j', 'bi', 'c', 'def', 'org', 'armature', 'root', 'rig', 'skeleton', 'bone', 'jnt', 'joint', 'sk']);
function classifyBone(raw) {
  if (!raw) return null;
  let n = String(raw).replace(/^.*[|:]/, '');
  const toks = n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[^A-Za-z]+/).filter(Boolean).map(s => s.toLowerCase());
  let side = '';
  const rest = [];
  for (const t of toks) {
    if (t === 'left' || t === 'l') side = 'L';
    else if (t === 'right' || t === 'r') side = 'R';
    else if (PREFIX.has(t) && rest.length === 0) continue;
    else rest.push(t);
  }
  const part = rest.join('');
  const key = {
    hips: 'hips', pelvis: 'hips', hip: side ? 'upperLeg' : 'hips', spine: 'spine', chest: 'chest', upperchest: 'upperChest',
    neck: 'neck', head: 'head', jaw: 'jaw',
    shoulder: 'shoulder', clavicle: 'shoulder', collar: 'shoulder',
    arm: 'upperArm', upperarm: 'upperArm', uparm: 'upperArm', forearm: 'lowerArm', lowerarm: 'lowerArm', lowarm: 'lowerArm',
    hand: 'hand', thigh: 'upperLeg', upleg: 'upperLeg', upperleg: 'upperLeg', leg: 'lowerLeg', calf: 'lowerLeg', shin: 'lowerLeg', lowerleg: 'lowerLeg', lowleg: 'lowerLeg',
    foot: 'foot', eye: 'eye',
  }[part];
  if (!key) return null;
  const sided = ['shoulder', 'upperArm', 'lowerArm', 'hand', 'upperLeg', 'lowerLeg', 'foot', 'eye'];
  if (sided.includes(key)) return side ? key + side : null;
  return key;
}


  return { classifyBone };
})();
