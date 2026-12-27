// 무료 동작 묶음(CC0, Quaternius)에서 쓰는 동작만 골라 작은 파일로 굽는다.
// 쓰는 법: node tools/build-clips.mjs <1번 묶음.glb> <2번 묶음.glb>
import fs from 'node:fs';
import * as T from 'three';
const [f1, f2] = process.argv.slice(2);
const UE = { hips:'pelvis', spine1:'spine_01', spine2:'spine_02', spine3:'spine_03', neck:'neck_01', head:'Head' };
const DEF = { hips:'DEF-hips', spine1:'DEF-spine.001', spine2:'DEF-spine.002', spine3:'DEF-spine.003', neck:'DEF-neck', head:'DEF-head' };
for (const [s, S] of [['l','L'],['r','R']]) {
  const m = { ['clav'+S]:['clavicle_','DEF-shoulder.'], ['arm'+S]:['upperarm_','DEF-upper_arm.'], ['fore'+S]:['lowerarm_','DEF-forearm.'], ['hand'+S]:['hand_','DEF-hand.'],
    ['thigh'+S]:['thigh_','DEF-thigh.'], ['shin'+S]:['calf_','DEF-shin.'], ['foot'+S]:['foot_','DEF-foot.'], ['toe'+S]:['ball_','DEF-toe.'] };
  for (const k in m) { UE[k] = m[k][0]+s; DEF[k] = m[k][1]+S; }
}
const BONES = ['hips','spine1','spine2','spine3','neck','head','clavL','armL','foreL','handL','clavR','armR','foreR','handR','thighL','shinL','footL','toeL','thighR','shinR','footR','toeR'];
const WANT = {
  1: { Idle_Loop:'idle', Walk_Loop:'walk', Jog_Fwd_Loop:'jog', Sprint_Loop:'sprint', Roll:'roll', Sword_Idle:'swordIdle', Sword_Attack:'swordHeavy', Hit_Chest:'hit', Death01:'down', Spell_Simple_Idle_Loop:'spellIdle', Spell_Simple_Shoot:'spellShoot', Crouch_Idle_Loop:'crouchIdle', Interact:'interact', Idle_Talking_Loop:'talk', Dance_Loop:'dance' },
  2: { Sword_Regular_A:'swordA', Sword_Regular_A_Rec:'swordARec', Sword_Regular_B:'swordB', Sword_Regular_B_Rec:'swordBRec', Sword_Regular_C:'swordC', Sword_Block:'block', LayToIdle:'getUp', Hit_Knockback:'knock' },
};
function load(f) {
  const b = fs.readFileSync(f), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20+n)), bin = b.subarray(20+n+8);
  const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = {SCALAR:1,VEC3:3,VEC4:4}[a.type];
    if (a.componentType !== 5126) throw new Error('float만 읽음');
    const o = (v.byteOffset||0)+(a.byteOffset||0); return new Float32Array(bin.buffer.slice(bin.byteOffset+o, bin.byteOffset+o+a.count*c*4)); };
  return { j, read };
}
const FPS = 30, chunks = [], index = []; let off = 0, rest = null;
for (const [k, f] of [[1,f1],[2,f2]]) {
  const { j, read } = load(f), map = k === 1 ? DEF : UE;
  const obj = j.nodes.map(x => { const g = new T.Object3D(); g.name = x.name; g.position.fromArray(x.translation||[0,0,0]); g.quaternion.fromArray(x.rotation||[0,0,0,1]); g.scale.fromArray(x.scale||[1,1,1]); return g; });
  j.nodes.forEach((x,i) => x.children?.forEach(c => obj[i].add(obj[c])));
  const top = obj.find(o => !o.parent), by = Object.fromEntries(obj.map(o => [o.name, o]));
  const bone = BONES.map(n => by[map[n]] ?? (() => { throw new Error(n) })());
  const restQ = obj.map(o => [o.position.clone(), o.quaternion.clone()]);
  top.updateMatrixWorld(true);
  const wp = b => new T.Vector3().setFromMatrixPosition(b.matrixWorld), wq = b => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(b.matrixWorld));
  if (!rest) rest = bone.map((b,i) => ({ name: BONES[i], parent: BONES.indexOf(Object.keys(map).find(n => map[n] === b.parent?.name)), pos: wp(b).toArray(), quat: wq(b).toArray() }));
  // 기본 자세(T)에서 월드로 얼마나 돌았는지를 저장한다: 체형이 달라도 그대로 옮길 수 있다
  const restInv = bone.map(b => wq(b).invert());
  for (const a of j.animations) {
    const name = WANT[k][a.name]; if (!name) continue;
    const tr = a.channels.map(c => { const s = a.samplers[c.sampler], ti = read(s.input), va = read(s.output), p = c.target.path;
      if (p === 'scale') return null;
      const I = s.interpolation === 'STEP' ? T.InterpolateDiscrete : T.InterpolateLinear;
      if (s.interpolation === 'CUBICSPLINE') throw new Error('cubic');
      const K = p === 'rotation' ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
      return { o: obj[c.target.node], p, it: new K('x.y', ti, va, I).createInterpolant() }; }).filter(Boolean);
    const dur = Math.max(...a.samplers.map(s => j.accessors[s.input].max[0])), N = Math.max(2, Math.round(dur*FPS)+1);
    const q16 = new Int16Array(N*BONES.length*4), hip = new Float32Array(N*3), feet = [], hands = [], toes = [];
    for (let fr = 0; fr < N; fr++) {
      obj.forEach((o,i) => { o.position.copy(restQ[i][0]); o.quaternion.copy(restQ[i][1]); });
      const t = dur*fr/(N-1);
      for (const c of tr) { const v = c.it.evaluate(t); if (c.p === 'rotation') c.o.quaternion.fromArray(v).normalize(); else c.o.position.fromArray(v); }
      top.updateMatrixWorld(true);
      bone.forEach((b,i) => { const q = wq(b).multiply(restInv[i]); for (let c = 0; c < 4; c++) q16[(fr*BONES.length+i)*4+c] = Math.round(q.toArray()[c]*32767); });
      wp(bone[0]).toArray(hip, fr*3);
      feet.push([wp(bone[16]), wp(bone[20])]); toes.push([wp(bone[17]), wp(bone[21])]); hands.push(wp(bone[13]));
    }
    // 땅에 닿은 발이 뒤로 밀리는 빠르기 = 이 동작의 자연스러운 달리기 속도
    let v = 0, c = 0; for (let fr = 1; fr < N; fr++) for (const s of [0,1]) if (toes[fr][s].y < .045 && toes[fr-1][s].y < .045) { v += (toes[fr-1][s].z-toes[fr][s].z)*(N-1)/dur; c++; }
    const hs = hands.map((h,i) => i ? h.distanceTo(hands[i-1])*(N-1)/dur : 0), pk = hs.indexOf(Math.max(...hs));
    index.push({ name, frames: N, dur: +dur.toFixed(4), off, speed: +(c ? v/c : 0).toFixed(3) });
    console.log(name.padEnd(12), 'dur', dur.toFixed(2), 'footSpeed', (c?v/c:0).toFixed(2), 'handPeak', (pk/(N-1)*dur).toFixed(2), hs[pk].toFixed(1), 'hipZ', hip[2].toFixed(2), '->', hip[(N-1)*3+2].toFixed(2), 'minY', Math.min(...Array.from({length:N},(_,i)=>hip[i*3+1])).toFixed(2));
    const A = Buffer.from(q16.buffer), B = Buffer.from(hip.buffer); const pad = Buffer.alloc((4 - A.length%4)%4);
    chunks.push(A, pad, B); off += A.length+pad.length+B.length;
  }
}
fs.writeFileSync('public/assets/clips.bin', Buffer.concat(chunks));
fs.writeFileSync('public/assets/clips.json', JSON.stringify({ fps: FPS, bones: rest, clips: index }));
console.log('총', (off/1024).toFixed(0), 'KB');
