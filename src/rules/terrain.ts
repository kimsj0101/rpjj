// 땅의 높이, 길, 밀이 자라는 곳, 부딪히는 것. 화면과 심판이 같은 함수를 쓴다.
import { field, king, village } from './data';
const V = village.가운데, R = village.반지름;
export const WORLD = 190;                 // 걸어 다닐 수 있는 반지름
export const START = { x: -8, z: 92 };    // 처음 눈을 뜨는 언덕
export const VILLAGE = V;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export { smooth };
/** 레이드가 열리는 풍차 언덕. 밀밭과 멀리 떨어진 자리라 서로 보이지 않는다 */
export const ARENA = { x: 500, z: 0, r: king.바닥반지름 }; export const inArena = (x: number) => x > 380;
export const MILL = field.언덕풍차;

export function height(x: number, z: number): number {
  if (inArena(x)) { const d = Math.hypot(x - ARENA.x, z - ARENA.z), e = Math.max(0, d - ARENA.r - 3); return 4 - Math.min(26, e * e * 0.045) + (Math.sin(x * 0.4) * Math.cos(z * 0.35) * 0.14) * smooth(4, 12, d); }
  const roll = Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) * 1.5 + Math.sin(x * 0.047 - z * 0.031) * 0.55;
  const dv = Math.hypot(x - V.x, z - V.z), ds = Math.hypot(x - START.x, (z - START.z) * 1.1);
  const vill = 1 - smooth(R + 3, R + 38, dv);
  const hill = Math.pow(1 - smooth(4, 52, ds), 1.4) * 10.5;
  const mill = Math.pow(1 - smooth(5, 34, Math.hypot(x - MILL.x, z - MILL.z)), 1.2) * 6.5; // 언덕 풍차
  const rim = smooth(150, 330, Math.hypot(x, z)) * 9;   // 멀리는 낮은 언덕으로 감싼다
  return roll * (1 - vill) + vill * 6 + hill + mill + rim;
}
export function slope(x: number, z: number) { const e = 0.4; return { x: (height(x + e, z) - height(x - e, z)) / (2 * e), z: (height(x, z + e) - height(x, z - e)) / (2 * e) }; }

// 시작 언덕 → 마을 문까지 구불구불한 길
const PATH: [number, number][] = [[-8, 100], [-8, 86], [-3, 70], [7, 52], [9, 34], [2, 14], [-6, -6], [-6, -26], [0, -46], [0, -58]];
// 갈림길: 서쪽 언덕 풍차로, 동쪽 고블린 밭으로
const WEST: [number, number][] = [[-5, 0], [-20, -3], [-42, -9], [-58, -14], [-68, -17]], EAST: [number, number][] = [[7, 30], [20, 20], [36, 17], [52, 12], [64, 8]];
const bend = (PATH: [number, number][]) => { const line: [number, number][] = [];
for (let i = 0; i < PATH.length - 1; i++) {
  const p = (k: number) => PATH[Math.max(0, Math.min(PATH.length - 1, k))], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  for (let s = 0; s < 8; s++) { const t = s / 8, f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); line.push([f(0), f(1)]); }
}
line.push(PATH[PATH.length - 1]); return line; };
export const ROADS = [bend(PATH), bend(WEST), bend(EAST)];
export function roadDistance(x: number, z: number): number {
  let m = 1e9;
  for (const line of ROADS) for (let i = 0; i < line.length - 1; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return m;
}
/** 0이면 풀이나 길, 1이면 밀이 빽빽한 밭 */
export function wheat(x: number, z: number): number {
  const wob = Math.sin(x * 0.31) * 0.5 + Math.sin(z * 0.27 + x * 0.1) * 0.5;
  const road = smooth(1.7, 3.0, roadDistance(x, z) + wob * 0.45);
  const vil = smooth(R + 9, R + 14, Math.hypot(x - V.x, z - V.z) + wob * 2);
  const start = smooth(5, 8, Math.hypot(x - START.x, z - START.z) + wob);
  const edge = 1 - smooth(172, 180, Math.hypot(x, z) + wob * 4); let camp = smooth(7, 10, Math.hypot(x - MILL.x, z - MILL.z) + wob); for (const f of field.모닥불) camp *= smooth(3, 5, Math.hypot(x - f.x, z - f.z) + wob * 0.6);
  return road * vil * start * edge * camp;
}

export type Box = { x: number; z: number; hw: number; hd: number; cos: number; sin: number };
export type Circle = { x: number; z: number; r: number };
const rad = (d: number) => (d * Math.PI) / 180;
export function solids(stage: number): { boxes: Box[]; circles: Circle[] } {
  const boxes = village.건물.filter(b => b.단계 <= stage).map(b => ({ x: V.x + b.x, z: V.z + b.z, hw: b.너비 / 2, hd: b.깊이 / 2, cos: Math.cos(rad(b.돌림)), sin: Math.sin(rad(b.돌림)) }));
  const circles: Circle[] = [{ x: V.x, z: V.z, r: 3.1 }, { x: V.x + 33, z: V.z + 24, r: 3.2 }, { x: V.x - 3.6, z: V.z - 33, r: 0.9 }, { x: V.x + 3.6, z: V.z - 33, r: 0.9 },
    { x: V.x + village.모닥불.x, z: V.z + village.모닥불.z, r: 0.9 }, { x: V.x - 4.2, z: V.z + 38, r: 1 }, { x: V.x + 4.2, z: V.z + 38, r: 1 },
    ...HAY.map(h => ({ x: h.x, z: h.z, r: 1.25 })), { x: MILL.x, z: MILL.z, r: 3.1 }, ...field.모닥불.map(f => ({ x: f.x, z: f.z, r: 0.8 })), ...ARENA_MILLS];
  // 마을 울타리: 남쪽 문만 열려 있다
  for (let a = 0; a < 72; a++) { const t = (a / 72) * Math.PI * 2, x = Math.sin(t) * R, z = Math.cos(t) * R; if (Math.abs(x) < 5 && z > 0) continue; circles.push({ x: V.x + x, z: V.z + z, r: 1.8 }); }
  return { boxes, circles };
}
/** 레이드장의 풍차 세 채 */
export const ARENA_MILLS: Circle[] = king.풍차.map(m => ({ x: ARENA.x + m.x, z: ARENA.z + m.z, r: 2.6 }));
export const HAY = [{ x: 15, z: 60 }, { x: 17.6, z: 57.5 }, { x: -14, z: 28 }, { x: 14.5, z: 14 }, { x: -17, z: -10 }, { x: -19.5, z: -12.2 }, { x: 34, z: 52 }, { x: -40, z: 40 }];

/** 부딪히면 벽을 따라 미끄러진다 */
export function collide(x: number, z: number, r: number, s: ReturnType<typeof solids>) {
  for (const c of s.circles) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-5) { x = c.x + (dx / d) * m; z = c.z + (dz / d) * m; } }
  for (const b of s.boxes) { const dx = x - b.x, dz = z - b.z, lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos, ox = b.hw + r - Math.abs(lx), oz = b.hd + r - Math.abs(lz);
    if (ox > 0 && oz > 0) { let nx = lx, nz = lz; if (ox < oz) nx += Math.sign(lx || 1) * ox; else nz += Math.sign(lz || 1) * oz; x = b.x + nx * b.cos + nz * b.sin; z = b.z - nx * b.sin + nz * b.cos; } }
  if (inArena(x)) { const dx = x - ARENA.x, dz = z - ARENA.z, d = Math.hypot(dx, dz), m = ARENA.r - r * 0.5; if (d > m) { x = ARENA.x + (dx / d) * m; z = ARENA.z + (dz / d) * m; } return { x, z }; }
  const d = Math.hypot(x, z); if (d > WORLD) { x *= WORLD / d; z *= WORLD / d; }
  return { x, z };
}
