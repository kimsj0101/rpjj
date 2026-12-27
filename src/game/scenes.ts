// 짧은 장면들: 눈뜸, 풍차 위, 마을의 평화, 레이드 시작과 끝. 카메라를 잠깐 빌리고, 언제든 넘길 수 있다.
import * as T from 'three';
import { KINDS } from '../rules/data';
import { ARENA, height, MILL, START, VILLAGE } from '../rules/terrain';
import { BS } from '../rules/boss';
import type { Seen } from '../rules/wire';
import { Monsters } from '../view/monsters';
import { scenes as TEXT } from './talk';
import { sfx } from './sound';
import type { Game } from './game';
export interface Scene { t: number; len: number; text: string[]; cam: (t: number, c: T.PerspectiveCamera, look: T.Vector3) => void; step?: (t: number, dt: number) => void; end?: () => void; keep?: boolean; small?: boolean; at?: (x: number, z: number, dir: number) => void }
const E = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export function wakeUp(): Scene { return { t: 0, len: 6.5, text: TEXT.일어남, cam: (t, c, L) => { const k = E(0, 6.3, t), y = height(START.x, START.z); c.position.set(START.x + mix(1.6, 0, k), y + mix(0.9, 4.4, k), START.z + mix(3.2, 13.2, k)); L.set(START.x + mix(0.5, 0, k), y + mix(3.2, 2.7, k), START.z - mix(30, 0, k * k)); } }; }
export function millTop(g: Game): Scene {
  const mobs = new Monsters(g.outside), seen = new Map<number, Seen>(), y = height(MILL.x, MILL.z) + 10.5; const put = (t: number) => { const u = t / 8, x = mix(-22, 78, u), z = mix(48, -32, u) + Math.sin(u * 5) * 6, dir = Math.atan2(100, -80 + Math.cos(u * 5) * 30); seen.set(1, { id: 1, kind: KINDS.indexOf('거대 멧돼지'), x, z, dir, st: BS.돌진, hp: 1, lv: 5, fl: 0 }); seen.set(2, { id: 2, kind: KINDS.indexOf('고블린 왕'), x, z, dir, st: BS.탐, hp: 1, lv: 5, fl: 0 }); return { x, z, dir }; };
  return { t: 0, len: 8, text: TEXT.풍차위, cam: (t, c, L) => { const p = put(t), k = E(0, 2.4, t); const a = Math.atan2(p.x - MILL.x, p.z - MILL.z), f = E(2.8, 5.2, t) * (1 - E(6.8, 7.8, t)); c.position.set(MILL.x + Math.sin(a) * mix(4.5, 38, f), mix(mix(y - 5, y, k), height(p.x, p.z) + 9, f), MILL.z + Math.cos(a) * mix(4.5, 38, f)); c.fov = mix(42, 30, f); L.set(p.x, height(p.x, p.z) + 2, p.z); }, at: (x, z, dir) => { for (const s of seen.values()) { s.x = x; s.z = z; s.dir = dir; } }, step: (t, dt) => { if (t >= 0) put(t); mobs.update(seen, dt, 0); for (const m of mobs.mobs.values()) { g.fieldPress(m.x, m.z, 2.4); if (Math.random() < 0.6) g.fx.chaff(m.x, m.y + 0.6, m.z, 3, 0, 1); } }, end: () => { seen.clear(); mobs.update(seen, 0, 0); g.camera.fov = 42; g.camera.updateProjectionMatrix(); } };
}
export function peace(): Scene { const X = VILLAGE.x, Z = VILLAGE.z; return { t: 0, len: 10, text: TEXT.평화, cam: (t, c, L) => { if (t < 4.6) { const k = E(0, 4.8, t); c.position.set(X + mix(9, 13, k), 9.5 + k * 3.2, Z + mix(37, 33, k)); L.set(X + 33, 12.5, Z + 24); } else { const k = E(4.6, 10, t); c.position.set(X + mix(-9, -3, k), 6 + mix(6.4, 4.6, k), Z + mix(17, 13, k)); L.set(X + mix(11, 9, k), 8.2, Z - 2); } } }; }
export function raidIntro(g: Game): Scene { return { t: 0, len: 3.3, text: [], keep: true, small: true, cam: (t, c, L) => { const k = E(0, 3.0, t), b = g.boss(), x = b?.x ?? ARENA.x, z = b?.z ?? ARENA.z - 5, a = mix(0.95, 0.1, k), r = mix(5.6, 13.5, k * k), y = height(ARENA.x, ARENA.z); c.position.set(x + Math.sin(a) * r, y + mix(1.2, 3.6, k), z + Math.cos(a) * r); L.set(x, y + mix(3.6, 2.9, k), z); } }; }
export function raidWin(g: Game): Scene { return { t: 0, len: 3.6, text: [], keep: true, small: true, cam: (t, c, L) => { const m = g.mobKind('고블린 왕'), x = m?.x ?? ARENA.x, z = m?.z ?? ARENA.z, y = height(x, z), a = 0.5 + t * 0.32; c.position.set(x + Math.sin(a) * 7.5, y + 2.6, z + Math.cos(a) * 7.5); L.set(x, y + 1.3, z); } }; }
/** 길드 앞에서 찍는 단체 사진 */
export function photo(x: number, z: number): Scene { return { t: 0, len: 3.4, text: [], keep: true, small: true, cam: (_t, c, L) => { const y = height(x, z); c.position.set(x + 4.3, y + 1.55, z + 5.3); L.set(x - 0.4, y + 1.95, z - 0.5); } }; }
/** 레이드를 고르는 동안: 보스가 제 땅에서 몸을 크게 움직인다 */
export function bossStage(g: Game): Scene {
  const mobs = new Monsters(g.scene), seen = new Map<number, Seen>(), X = ARENA.x, Z = ARENA.z - 3, y = height(X, Z), acts: [number, number, number][] = [[0, BS.걷기, 2.6], [2.6, BS.포효, 2.2], [4.8, BS.걷기, 2.2], [7, BS.돌진신호, 1.3], [8.3, BS.걷기, 1.8], [10.1, BS.구르기신호, 1.2], [11.3, BS.걷기, 1.7]]; let roar = false;
  const put = (t: number) => { const u = t % 13, a = [...acts].reverse().find(q => u >= q[0])!; if (a[1] === BS.포효 && !roar) { roar = true; sfx.roar(0.55); } if (a[1] !== BS.포효) roar = false; const dir = 0.42 + Math.sin(t * 0.3) * 0.12; seen.set(1, { id: 1, kind: KINDS.indexOf('거대 멧돼지'), x: X, z: Z, dir, st: a[1], hp: 1, lv: 5, fl: 0 }); seen.set(2, { id: 2, kind: KINDS.indexOf('고블린 왕'), x: X, z: Z, dir, st: BS.탐, hp: 1, lv: 5, fl: 0 }); };
  put(0); return { t: 0, len: 1e9, text: [], keep: true, cam: (t, c, L) => { const k = E(0, 1.6, t), a = 0.36 + Math.sin(t * 0.17) * 0.09, r = mix(12.5, 9.6, k), side = c.aspect > 1.3 ? 1.9 : 0; c.position.set(X + Math.sin(a) * r, y + 1.7, Z + Math.cos(a) * r); L.set(X - Math.cos(a) * side, y + 2.7, Z + Math.sin(a) * side); }, step: (t, dt) => { put(t); mobs.update(seen, dt, 0); if (g.stageCam === null) { seen.clear(); mobs.update(seen, 0, 0); } }, end: () => { seen.clear(); mobs.update(seen, 0, 0); } };
}
