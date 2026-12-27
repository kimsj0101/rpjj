// 망토. 작은 점들을 실로 묶어 매 순간 흔들리게 한다. 달릴 때 늦게 따라온다.
import * as T from 'three';
import { B, type Pose, type Rig } from './skeleton';
import type { CapeSpec } from './heroes';
import { paintMat, U } from './paint';
const NX = 9, NY = 13, q = new T.Quaternion(), v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3();
export class Cape {
  mesh: T.Mesh; private p: Float32Array; private o: Float32Array; private pins: T.Vector3[] = []; private links: [number, number, number][] = []; private acc = 0; private fresh = true; private rest: T.Vector3[] = []; flow = new T.Vector3(); legR = 0.115; extra: [string, string, number][] = [];
  constructor(private c: CapeSpec, private rig: Rig, sil: { value: number }, fade: { value: number }) {
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const u = i / (NX - 1) - 0.5, t = j / (NY - 1), w = c.width * (1 + (c.spread - 1) * t); this.rest.push(new T.Vector3(u * w, c.y - t * c.length, c.z - t * 0.12 + (1 - t * 0.4) * u * u * 4 * Math.min(0.13, c.width * 0.26))); }
    for (let i = 0; i < NX; i++) this.pins.push(this.rest[i].clone().sub(rig.rest[B.spine3]));
    const L = (x: number, y: number) => this.links.push([x, y, this.rest[x].distanceTo(this.rest[y])]);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (i < NX - 1) L(k, k + 1); if (j < NY - 1) L(k, k + NX); if (i < NX - 1 && j < NY - 1) { L(k, k + NX + 1); L(k + 1, k + NX); } if (j < NY - 2) L(k, k + NX * 2); }
    this.p = new Float32Array(NX * NY * 3); this.o = new Float32Array(NX * NY * 3);
    const g = new T.BufferGeometry(), idx: number[] = [], uv: number[] = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { uv.push(i / (NX - 1), j / (NY - 1)); if (i < NX - 1 && j < NY - 1) { const k = j * NX + i; idx.push(k, k + 1, k + NX, k + 1, k + NX + 1, k + NX); } }
    g.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(NX * NY * 3), 3));
    const m = paintMat({ vertexColors: false, two: true, rim: 0.1, silhouette: sil, fade, key: 'cape' + (c.stars ? 's' : ''), pars: 'varying vec2 vC;', vertex: 'vC = uv; vObj = vec3(uv*vec2(.6,1.1),0.);', uniforms: { uOut: { value: new T.Color(c.color) }, uIn: { value: new T.Color(c.inner) }, uTrim: { value: new T.Color(c.trim ?? c.color) }, uTorn: { value: c.torn }, uSc: { value: c.width * 12 } },
      discard: 'float e_ = 1. - uTorn*(.05+.17*pow(vn(vec2(vC.x*uSc*1.3,3.)),1.6)+.05*vn(vec2(vC.x*uSc*5.,9.))); if (vC.y > e_) discard;',
      frag: `diffuseColor.rgb = (gl_FrontFacing ? uOut : uIn) * (.72+.28*smoothstep(0.,.25,vC.y)) * (1.-.3*smoothstep(.55,1.,vC.y)); if (${c.trim ? 'true' : 'false'} && (vC.y>.955||vC.x<.05||vC.x>.95)) diffuseColor.rgb=uTrim;${c.stars ? ' if (!gl_FrontFacing) { vec2 g_=vC*vec2(9.,20.), i_=floor(g_), f_=fract(g_)-.5; float q_=h21(i_), s_=smoothstep(.2,.0,length(f_-(vec2(h21(i_+3.),h21(i_+7.))-.5)*.6))*step(.55,q_)*(.6+.4*sin(uTime*2.+q_*40.)); diffuseColor.rgb = mix(vec3(.05,.10,.30), vec3(.35,.22,.5), fbm(vC*vec2(3.,5.)+uTime*.03)) + vec3(1.,.93,.7)*s_*1.6; }' : ''}`, });
    const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old(s, r); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uOut,uIn,uTrim; uniform float uTorn,uSc;'); };
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
  }
  update(dt: number, m: T.Matrix4, pose: Pose, ground: number) {
    this.rig.solve(pose); const W = this.rig.world, P = this.p, O = this.o; q.fromArray(pose.q, B.spine3 * 4);
    const pin = (i: number) => v.copy(this.pins[i]).applyQuaternion(q).add(W[B.spine3]).applyMatrix4(m);
    pin(4); if (this.fresh || Math.hypot(v.x - P[12], v.z - P[14]) > 2.5) { this.fresh = false; this.rest.forEach((r, i) => { v.copy(r).sub(this.rig.rest[B.spine3]).applyQuaternion(q).add(W[B.spine3]).applyMatrix4(m); v.toArray(P, i * 3); v.toArray(O, i * 3); }); }
    const cap: [T.Vector3, T.Vector3, number][] = ([['hips', 'spine3', 0.165 * this.rig.body.어깨], ['spine3', 'neck', 0.15], ['thighL', 'shinL', this.legR], ['thighR', 'shinR', this.legR], ['shinL', 'footL', 0.09], ['shinR', 'footR', 0.09], ...this.extra] as [string, string, number][]).map(([x, y, r]) => [W[B[x]].clone().applyMatrix4(m), W[B[y]].clone().applyMatrix4(m), r]);
    this.acc = Math.min(0.05, this.acc + dt); const h = 1 / 90; const t = U.uTime.value;
    const upright = a.set(0, 1, 0).applyQuaternion(q).y > 0.55, lim = 0.045; while (this.acc >= h) { this.acc -= h;
      for (let i = NX; i < NX * NY; i++) { const k = i * 3, gust = 0.7 + 0.8 * Math.sin(t * 1.7 + P[k] * 0.4) + 0.5 * Math.sin(t * 4.1 + P[k + 1] * 5 + P[k + 2] * 2), row = Math.floor(i / NX) / NY;
        for (let c = 0; c < 3; c++) { const vel = (P[k + c] - O[k + c]) * 0.98; O[k + c] = P[k + c]; P[k + c] += Math.max(-lim, Math.min(lim, vel)) + (c === 1 ? -13 + gust * 0.5 * row : (c === 0 ? U.uWind.value.x : U.uWind.value.y) * gust * 1.5 * row - (c === 0 ? this.flow.x : this.flow.z) * 3.2 * row) * h * h; } }
      for (let i = 0; i < NX; i++) { pin(i).toArray(P, i * 3); }
      for (let it = 0; it < 5; it++) { for (const [x, y, len] of this.links) { const i = x * 3, j = y * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, wi = x < NX ? 0 : 1, wj = y < NX ? 0 : 1; if (!(wi + wj)) continue; const f = (l - len) / l / (wi + wj); P[i] += dx * f * wi; P[i + 1] += dy * f * wi; P[i + 2] += dz * f * wi; P[j] -= dx * f * wj; P[j + 1] -= dy * f * wj; P[j + 2] -= dz * f * wj; }
        if (it > 2) for (let i = NX; i < NX * NY; i++) { const k = i * 3; v.set(P[k], P[k + 1], P[k + 2]); for (const [s, e, r] of cap) { a.subVectors(v, s); b.subVectors(e, s); const u = Math.max(0, Math.min(1, a.dot(b) / b.lengthSq())); d.copy(s).addScaledVector(b, u); a.subVectors(v, d); const l = a.length(); if (l < r) { v.copy(d).addScaledVector(a, r / (l || 1e-5)); } } if (v.y < ground + 0.03) v.y = ground + 0.03; if (upright) { const top = P[(i % NX) * 3 + 1] - 0.028 * Math.floor(i / NX); if (v.y > top) v.y = top; } v.toArray(P, k); } } }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}
