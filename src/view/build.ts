// 모양을 빚는 도구. T자 자세 위에 갑옷과 옷을 얹고 뼈에 붙인다.
import * as T from 'three';
import { N } from './skeleton';
export type V3 = [number, number, number];
export type Weights = (p: T.Vector3) => [number, number][]; // [뼈, 무게]
export interface Look { color: string; metal?: number; glow?: number; shade?: (p: T.Vector3, n: T.Vector3) => number; two?: boolean }
const c1 = new T.Color();
export class Sculpt {
  pos: number[] = []; nor: number[] = []; col: number[] = []; mat: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = [];
  add(g: T.BufferGeometry, w: number | Weights, look: Look, m?: T.Matrix4) {
    if (m) g.applyMatrix4(m); if (!g.attributes.normal) g.computeVertexNormals();
    const base = this.pos.length / 3, P = g.attributes.position, Q = g.attributes.normal, p = new T.Vector3(), n = new T.Vector3(); c1.set(look.color);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); n.fromBufferAttribute(Q, i).normalize(); const s = look.shade ? look.shade(p, n) : 1;
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c1.r * s, c1.g * s, c1.b * s); this.mat.push(look.metal ?? 0, look.glow ?? 0);
      const ws = typeof w === 'number' ? [[w, 1]] : w(p).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = ws.reduce((a, x) => a + x[1], 0) || 1; for (let k = 0; k < 4; k++) { this.si.push(ws[k]?.[0] ?? 0); this.sw.push((ws[k]?.[1] ?? 0) / sum); } }
    const I = g.index; if (I) for (let i = 0; i < I.count; i++) this.idx.push(base + I.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    if (look.two) { // 안쪽 면은 뒤집힌 법선과 그늘진 색으로 따로 만든다
      const n0 = this.idx.length, cnt = I ? I.count : P.count, nb = this.pos.length / 3; for (let i = base; i < nb; i++) { const j = i * 3; this.pos.push(this.pos[j], this.pos[j + 1], this.pos[j + 2]); this.nor.push(-this.nor[j], -this.nor[j + 1], -this.nor[j + 2]); this.col.push(this.col[j] * 0.42, this.col[j + 1] * 0.4, this.col[j + 2] * 0.46); this.mat.push(0, this.mat[i * 2 + 1]); for (let k = 0; k < 4; k++) { this.si.push(this.si[i * 4 + k]); this.sw.push(this.sw[i * 4 + k]); } }
      for (let i = n0 - cnt; i < n0; i += 3) this.idx.push(this.idx[i] - base + nb, this.idx[i + 2] - base + nb, this.idx[i + 1] - base + nb); }
    g.dispose(); return this;
  }
  /** 왼쪽 모양을 만들면 오른쪽도 함께 */
  pair(f: (s: 1 | -1, S: 'L' | 'R') => void) { f(1, 'L'); f(-1, 'R'); return this; }
  geometry() { const g = new T.BufferGeometry(); const f = (n: string, a: number[], k: number) => g.setAttribute(n, new T.Float32BufferAttribute(a, k)); f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aMat', this.mat, 2); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4)); f('skinWeight', this.sw, 4); g.setIndex(this.idx); if (this.si.some(i => i >= N)) throw new Error('없는 뼈'); return g; }
}
const v = (a: V3) => new T.Vector3(...a);
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

/** 고리를 이어 만든 통: 팔, 다리, 몸통, 옷자락. 고리마다 [중심, 좌우 반지름, 앞뒤 반지름, 네모난 정도] */
export type Ring = { p: V3; rx: number; rz: number; sq?: number; up?: V3; wave?: number; n?: number };
export function loft(rings: Ring[], seg = 16, capA = true, capB = true, arc = Math.PI * 2, from = 0): T.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], C = rings.map(r => v(r.p)), X = new T.Vector3(), Z = new T.Vector3();
  rings.forEach((r, i) => { const dir = C[Math.min(i + 1, C.length - 1)].clone().sub(C[Math.max(i - 1, 0)]).normalize(), ref = r.up ? v(r.up) : Math.abs(dir.y) > 0.75 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 0, 1); X.crossVectors(dir, ref).normalize(); Z.crossVectors(X, dir).normalize(); if (dir.y > 0) X.negate(); X.negate();
    for (let s = 0; s <= seg; s++) { const a = from + (s / seg) * arc, e = 2 / (2 + (r.sq ?? 0) * 3), ca = Math.cos(a), sa = Math.sin(a), w = 1 + (r.wave ?? 0) * Math.sin(a * (r.n ?? 9)); const cx = Math.sign(ca) * Math.abs(ca) ** e * r.rx * w, cz = Math.sign(sa) * Math.abs(sa) ** e * r.rz * w; pos.push(C[i].x + X.x * cx + Z.x * cz, C[i].y + X.y * cx + Z.y * cz, C[i].z + X.z * cx + Z.z * cz); } });
  const W = seg + 1, d0 = C[1].clone().sub(C[0]); // 바깥을 보게 감기 방향을 고른다
  { const a = new T.Vector3().fromArray(pos, 0), b = new T.Vector3().fromArray(pos, 3), nn = b.clone().sub(a).cross(d0), out = a.clone().sub(C[0]); const flip = nn.dot(out) < 0;
    for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < seg; s++) { const p = i * W + s, q = p + 1, r = p + W, t = r + 1; if (flip) idx.push(p, r, q, q, r, t); else idx.push(p, q, r, q, t, r); }
    const cap = (i: number, rev: boolean) => { const c = pos.length / 3; pos.push(C[i].x, C[i].y, C[i].z); for (let s = 0; s < seg; s++) { const p = i * W + s; if (rev !== flip) idx.push(c, p, p + 1); else idx.push(c, p + 1, p); } };
    if (capA && arc > 6.2) cap(0, true); if (capB && arc > 6.2) cap(rings.length - 1, false); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (arc > 6.2) { const n = g.attributes.normal; for (let i = 0; i < rings.length; i++) { const a = i * W, b = a + seg, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
/** 구부러진 뿔, 밧줄, 테두리 */
export function horn(pts: V3[], r0: number, r1: number, seg = 10, steps = 18, ridge = 0): T.BufferGeometry { const c = new T.CatmullRomCurve3(pts.map(v)), rings: Ring[] = []; for (let i = 0; i <= steps; i++) { const t = i / steps, r = r0 + (r1 - r0) * t, k = r * (1 + ridge * (i % 2 ? 1 : -1)); rings.push({ p: c.getPoint(t).toArray() as V3, rx: k, rz: k }); } return loft(rings, seg); }
/** 휘어진 판금. 가로(각도)와 세로로 휜 두께 있는 조각 */
export function plate(o: { r: number; h: number; arc: number; bulge?: number; flare?: number; thick?: number; point?: number; u?: number; vv?: number; rz?: number }): T.BufferGeometry {
  const U = o.u ?? 14, Vv = o.vv ?? 6, th = o.thick ?? 0.012, pos: number[] = [], idx: number[] = [];
  const pt = (u: number, w: number, off: number) => { const a = (u - 0.5) * o.arc, k = 1 - Math.abs(u - 0.5) * 2, y = (0.5 - w) * o.h - (o.point ?? 0) * k * w * o.h, r = o.r + (o.bulge ?? 0) * Math.sin(w * Math.PI) + (o.flare ?? 0) * w * w + off; return [Math.sin(a) * r, y, Math.cos(a) * r * (o.rz ?? 1)]; };
  for (const off of [0, -th]) for (let j = 0; j <= Vv; j++) for (let i = 0; i <= U; i++) pos.push(...pt(i / U, j / Vv, off));
  const W = U + 1, H = (Vv + 1) * W; for (let j = 0; j < Vv; j++) for (let i = 0; i < U; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1, H + a, H + a + 1, H + a + W, H + a + 1, H + a + W + 1, H + a + W); }
  const edge = (a: number, b: number) => idx.push(a, b, H + a, b, H + b, H + a); for (let i = 0; i < U; i++) { edge(i, i + 1); edge(Vv * W + i + 1, Vv * W + i); } for (let j = 0; j < Vv; j++) { edge((j + 1) * W, j * W); edge(j * W + U, (j + 1) * W + U); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** 모서리를 살짝 깎은 상자 */
export function block(w: number, h: number, d: number, bev = 0.01): T.BufferGeometry { const s = new T.Shape(), x = w / 2 - bev, y = h / 2 - bev; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, d - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 }); g.translate(0, 0, -(d - bev * 2) / 2); return g; }
export const ball = (r: number, sx = 1, sy = 1, sz = 1, a = 18, b = 12) => new T.SphereGeometry(r, a, b).scale(sx, sy, sz);
export const ringBand = (r: number, t: number, rx = 1, rz = 1) => new T.TorusGeometry(r, t, 8, 28).rotateX(Math.PI / 2).scale(rx, 1, rz);
/** 칼날처럼 납작한 모양. pts는 [길이 방향, 반너비, 반두께] */
export function blade(pts: [number, number, number][], fuller = 0): T.BufferGeometry { const pos: number[] = []; const quad = (a: number[], b: number[], c: number[], d: number[]) => { pos.push(...a, ...b, ...c, ...b, ...d, ...c); };
  for (let i = 0; i < pts.length - 1; i++) { const [y0, w0, t0] = pts[i], [y1, w1, t1] = pts[i + 1], f = fuller;
    for (const s of [1, -1]) { const z0 = t0 * s, z1 = t1 * s, A = [-w0, y0, 0], B = [-w0 * 0.45, y0, z0], C = [w0 * 0.45, y0, z0], D = [w0, y0, 0], E = [-w1, y1, 0], F = [-w1 * 0.45, y1, z1], G = [w1 * 0.45, y1, z1], H = [w1, y1, 0], M = [0, y0, z0 * (1 - f)], K = [0, y1, z1 * (1 - f)];
      if (s > 0) { quad(A, B, E, F); quad(B, M, F, K); quad(M, C, K, G); quad(C, D, G, H); } else { quad(B, A, F, E); quad(M, B, K, F); quad(C, M, G, K); quad(D, C, H, G); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; }
