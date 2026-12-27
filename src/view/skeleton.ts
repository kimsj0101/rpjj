// 뼈대와 동작. 모든 직업이 같은 동작을 쓰고 체형만 다르다.
import * as T from 'three';
import raw from '../../public/assets/clips.json';
export const BONES = raw.bones.map(b => b.name); export const N = BONES.length;
export const B = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<string, number>;
const PARENT = raw.bones.map(b => b.parent);
export interface Body { 어깨: number; 팔: number; 몸통: number; 다리: number; 머리: number }
/** 체형에 맞춘 T자 자세의 뼈 위치(미터) */
export function restPositions(b: Body): T.Vector3[] {
  const src = raw.bones.map(x => new T.Vector3(...(x.pos as [number, number, number]))), out: T.Vector3[] = [];
  const legLen = src[B.thighL].y - src[B.footL].y, lift = legLen * (b.다리 - 1);
  src.forEach((p, i) => { const pa = PARENT[i]; if (pa < 0) { out.push(p.clone().add(new T.Vector3(0, lift, 0))); return; }
    const d = p.clone().sub(src[pa]), n = BONES[i];
    if (/^(clav|arm)/.test(n)) d.x *= b.어깨; else if (/^(fore|hand)/.test(n)) d.multiplyScalar(b.팔); else if (/^(shin|foot)/.test(n)) d.multiplyScalar(b.다리); else if (/^(spine|neck)/.test(n)) d.y *= b.몸통; else if (/^thigh/.test(n)) d.x *= 0.6 + 0.4 * b.어깨;
    out.push(out[pa].clone().add(d)); });
  return out;
}

// ── 동작 자료 ──
export interface Clip { name: string; frames: number; dur: number; speed: number; q: Int16Array; hip: Float32Array }
export const clips: Record<string, Clip> = {};
const HIP0 = raw.bones[0].pos;
export async function loadClips(base: string) {
  if (clips.idle) return; const buf = await (await fetch(base + 'assets/clips.bin')).arrayBuffer();
  for (const c of raw.clips) { const a = c.frames * N * 4 * 2, o = c.off + a + ((4 - (a % 4)) % 4); clips[c.name] = { ...c, q: new Int16Array(buf, c.off, c.frames * N * 4), hip: new Float32Array(buf, o, c.frames * 3) }; }
}
/** 자세 = 뼈마다 '기본 자세에서 월드로 얼마나 돌았나' + 골반 위치 */
export class Pose {
  q = new Float32Array(N * 4); hip = new Float32Array(3);
  constructor() { for (let i = 0; i < N; i++) this.q[i * 4 + 3] = 1; }
  copy(p: Pose) { this.q.set(p.q); this.hip.set(p.hip); return this; }
}
const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion();
function nlerp(o: Float32Array, oi: number, a: ArrayLike<number>, ai: number, b: ArrayLike<number>, bi: number, k: number) {
  const s = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3] < 0 ? -1 : 1; let l = 0;
  for (let c = 0; c < 4; c++) { const v = a[ai + c] * (1 - k) + b[bi + c] * s * k; o[oi + c] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) o[oi + c] *= l;
}
export function sample(name: string, t: number, loop: boolean, out: Pose) {
  const c = clips[name], u = loop ? (((t / c.dur) % 1) + 1) % 1 : Math.max(0, Math.min(1, t / c.dur)), f = u * (c.frames - 1), i = Math.min(c.frames - 2, Math.floor(f)), k = f - i;
  for (let b = 0; b < N; b++) nlerp(out.q, b * 4, c.q, (i * N + b) * 4, c.q, ((i + 1) * N + b) * 4, k);
  for (let a = 0; a < 3; a++) out.hip[a] = c.hip[i * 3 + a] * (1 - k) + c.hip[(i + 1) * 3 + a] * k - HIP0[a];
  return out;
}
/** 동작 안에서 몸이 앞으로 나아간 거리 */
export const travel = (name: string, t: number) => { const c = clips[name], f = Math.max(0, Math.min(1, t / c.dur)) * (c.frames - 1), i = Math.min(c.frames - 2, Math.floor(f)); return c.hip[i * 3 + 2] + (c.hip[(i + 1) * 3 + 2] - c.hip[i * 3 + 2]) * (f - i); };
export type Mask = Float32Array;
export const mask = (f: (n: string) => number): Mask => Float32Array.from(BONES, f);
export const UPPER = mask(n => (n === 'spine1' ? 0.45 : n === 'spine2' ? 0.8 : /^(spine3|neck|head|clav|arm|fore|hand)/.test(n) ? 1 : 0));
export function blend(o: Pose, b: Pose, k: number, m?: Mask) {
  if (k <= 0) return; for (let i = 0; i < N; i++) { const w = m ? k * m[i] : k; if (w > 0) nlerp(o.q, i * 4, o.q, i * 4, b.q, i * 4, w); }
  const w = m ? 0 : k; for (let a = 0; a < 3; a++) o.hip[a] += (b.hip[a] - o.hip[a]) * w;
}
/** 월드 축으로 돌린다(뼈마다 세기를 다르게) */
export function rotate(p: Pose, axis: T.Vector3, ang: number, m: (n: string) => number) { if (Math.abs(ang) < 1e-4) return; for (let i = 0; i < N; i++) { const w = m(BONES[i]); if (!w) continue; qa.setFromAxisAngle(axis, ang * w); qb.fromArray(p.q, i * 4).premultiply(qa).toArray(p.q, i * 4); } }

/** 동작이 바뀔 때 뚝 끊기지 않게: 이전 자세와의 차이를 남겨 두고 서서히 없앤다 */
export class Smoother {
  private off = new Float32Array(N * 4); private hip = new Float32Array(3); private t = 1; private dur = 0.2; private last = new Pose(); private has = false;
  start(dur: number) { this.dur = dur; this.t = -1; }
  apply(p: Pose, dt: number) {
    if (this.t < 0 && this.has) { for (let i = 0; i < N; i++) { qa.fromArray(this.last.q, i * 4); qb.fromArray(p.q, i * 4).invert(); qa.multiply(qb); if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w); qa.toArray(this.off, i * 4); } for (let a = 0; a < 3; a++) this.hip[a] = this.last.hip[a] - p.hip[a]; this.t = 0; }
    if (this.t >= 0 && this.t < this.dur) { const u = this.t / this.dur, k = 1 - u * u * (3 - 2 * u); qc.identity(); for (let i = 0; i < N; i++) { qa.fromArray(this.off, i * 4); qb.copy(qc).slerp(qa, k); qa.fromArray(p.q, i * 4).premultiply(qb).toArray(p.q, i * 4); } for (let a = 0; a < 3; a++) p.hip[a] += this.hip[a] * k; this.t += dt; }
    this.last.copy(p); this.has = true;
  }
}

export class Rig {
  bones: T.Bone[]; root: T.Bone; skeleton: T.Skeleton; rest: T.Vector3[]; world: T.Vector3[]; private hipScale: number;
  constructor(public body: Body) {
    this.rest = restPositions(body); this.world = this.rest.map(v => v.clone()); this.hipScale = this.rest[0].y / HIP0[1];
    this.bones = BONES.map(n => { const b = new T.Bone(); b.name = n; return b; });
    this.bones.forEach((b, i) => { const p = PARENT[i]; b.position.copy(this.rest[i]); if (p >= 0) { b.position.sub(this.rest[p]); this.bones[p].add(b); } }); this.root = this.bones[0];
    this.skeleton = new T.Skeleton(this.bones, this.rest.map(v => new T.Matrix4().makeTranslation(-v.x, -v.y, -v.z)));
  }
  /** 자세를 뼈에 넣기 전에 각 뼈의 위치를 구한다(손 위치 맞추기에 쓴다) */
  solve(p: Pose) { this.world[0].set(this.rest[0].x + p.hip[0] * this.hipScale, this.rest[0].y + p.hip[1] * this.hipScale, this.rest[0].z + p.hip[2] * this.hipScale); for (let i = 1; i < N; i++) { const a = PARENT[i]; qa.fromArray(p.q, a * 4); this.world[i].copy(this.rest[i]).sub(this.rest[a]).applyQuaternion(qa).add(this.world[a]); } }
  /** 두 마디 팔/다리를 목표 지점에 닿게 굽힌다. pole은 팔꿈치/무릎이 향할 쪽 */
  reach(p: Pose, a: number, b: number, c: number, target: T.Vector3, pole: T.Vector3, k: number, endQ?: T.Quaternion) {
    if (k <= 0.001) return; this.solve(p); const A = this.world[a], la = this.rest[b].distanceTo(this.rest[a]), lb = this.rest[c].distanceTo(this.rest[b]);
    const to = target.clone().sub(A), d = Math.min(to.length(), (la + lb) * 0.998), dir = to.normalize(), x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), elbow = A.clone().addScaledVector(dir, x).addScaledVector(side, h), end = A.clone().addScaledVector(dir, d);
    const aim = (i: number, j: number, from: T.Vector3, to2: T.Vector3) => { const cur = this.rest[j].clone().sub(this.rest[i]).applyQuaternion(qa.fromArray(p.q, i * 4)).normalize(), want = to2.clone().sub(from).normalize(); qb.setFromUnitVectors(cur, want).multiply(qa); qc.fromArray(p.q, i * 4).slerp(qb, k).toArray(p.q, i * 4); return qb.clone(); };
    aim(a, b, A, elbow); aim(b, c, elbow, end); if (endQ) { qc.fromArray(p.q, c * 4).slerp(endQ, k).toArray(p.q, c * 4); }
  }
  pose(p: Pose) {
    this.root.position.set(this.rest[0].x + p.hip[0] * this.hipScale, this.rest[0].y + p.hip[1] * this.hipScale, this.rest[0].z + p.hip[2] * this.hipScale);
    for (let i = 0; i < N; i++) { qa.fromArray(p.q, i * 4); const a = PARENT[i]; if (a >= 0) { qb.fromArray(p.q, a * 4).invert(); qa.premultiply(qb); } this.bones[i].quaternion.copy(qa); }
  }
}
