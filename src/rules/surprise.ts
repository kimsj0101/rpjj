// 돌발 상황: 습격, 보물 고블린, 거대 슬라임, 유성. 숫자와 글은 data/surprise.json
import { mon, party, surprise } from './data';
import { inArena, VILLAGE } from './terrain';
import { M, type Monster, type Player, type World } from './world';
export interface Surprise { k: '습격' | '보물 고블린' | '거대 슬라임' | '유성'; left: number; x: number; z: number; ids: number[]; stars: { x: number; z: number; on: boolean }[] }
export const SUPS = ['습격', '보물 고블린', '거대 슬라임', '유성'] as const;
const inField = (p: Player) => p.hp > 0 && !inArena(p.x) && Math.hypot(p.x - VILLAGE.x, p.z - VILLAGE.z) > 48;
export function supStep(w: World, dt: number) {
  const s = w.sup; if (s) { s.left -= dt; if (s.k === '습격') s.ids = s.ids.filter(i => w.ms.has(i) && w.ms.get(i)!.st !== M.쓰러짐); const m = w.ms.get(s.ids[0]); if (m) { s.x = m.x; s.z = m.z; } if (s.left <= 0) end(w, false); return; }
  if (w.raid || !w.ps.size) return; const out = [...w.ps.values()].filter(inField); if (!out.length) return; w.supAt -= dt; if (w.supAt <= 0) { const p = out[Math.floor(w.rnd() * out.length)]; supStart(w, SUPS[Math.floor(w.rnd() * SUPS.length)], p); }
}
export function supStart(w: World, k: string, p: Player) {
  if (w.sup || !SUPS.includes(k as Surprise['k'])) return; const c = surprise[k as Surprise['k']] as { 이름: string; 시간: number; 수?: number }, lv = Math.max(1, Math.min(6, Math.round([...w.ps.values()].reduce((a, q) => a + q.lv, 0) / w.ps.size))), a0 = w.rnd() * 6.283, s: Surprise = { k: k as Surprise['k'], left: c.시간, x: p.x, z: p.z, ids: [], stars: [] };
  const put = (kind: Parameters<World['spawn']>[0], a: number, r: number) => { const m = w.spawn(kind, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, lv); m.sp = true; m.target = p.id; m.threat[p.id] = 0; m.st = M.알아챔; m.t = -0.3; m.dir = a + Math.PI; s.ids.push(m.id); return m; };
  if (k === '습격') { const n = Math.round(c.수! * party.몬스터수배율[Math.min(w.ps.size, 6) - 1]); for (let i = 0; i < n; i++) put('고블린', a0 + (i / n) * 2.4, 15 + (i % 3) * 2); } else if (k === '보물 고블린') { const m = put('보물 고블린', a0, 9); m.st = M.달아남; m.hp = m.max *= party.보스체력배율[Math.min(w.ps.size, 6) - 1]; } else if (k === '거대 슬라임') { const m = put('거대 슬라임', a0, 15); m.hp = m.max *= party.보스체력배율[Math.min(w.ps.size, 6) - 1]; }
  else for (let i = 0; i < c.수!; i++) { const a = a0 + i * 2.4, r = 6 + i * 2.6; s.stars.push({ x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r, on: true }); }
  w.sup = s; w.out({ e: 'sup', s });
}
function end(w: World, win: boolean) { const s = w.sup; if (!s) return; w.sup = null; w.supAt = surprise.사이; const c = surprise[s.k]; if (win && s.k !== '유성') for (const p of w.ps.values()) { w.gain(p, c.경험치, true); w.gold(p, c.돈); } if (!win) for (const i of s.ids) { const m = w.ms.get(i); if (m && m.kind !== '고블린') w.ms.delete(i); else if (m) { m.target = ''; m.sp = false; m.st = M.돌아감; } } w.out({ e: 'sup', s: null, end: win ? 'win' : 'late' }); }
export function supKill(w: World, m: Monster) {
  if (m.kind === '거대 슬라임') for (let i = 0; i < 6; i++) { const a = i * 1.047, q = w.spawn('슬라임', m.x + Math.sin(a) * 1.6, m.z + Math.cos(a) * 1.6, m.lv); q.vx = Math.sin(a) * 9; q.vz = Math.cos(a) * 9; q.st = M.맞음; q.t = -0.3; }
  const s = w.sup; if (!s || !s.ids.includes(m.id)) return; s.ids = s.ids.filter(i => i !== m.id); if (!s.ids.length) end(w, true);
}
/** 맞을 때마다 동전을 흘린다 */
export function supHit(w: World, m: Monster) { for (const p of w.ps.values()) if (Math.hypot(p.x - m.x, p.z - m.z) < 40) w.gold(p, 3 + m.lv); }
export function supThink(w: World, m: Monster, go: (x: number, z: number, v: number) => void) { let q: Player | null = null, d = 1e9; for (const p of w.ps.values()) { const e = Math.hypot(p.x - m.x, p.z - m.z); if (p.hp > 0 && e < d) { d = e; q = p; } } if (!q || d > 24) return; m.st = M.달아남; let a = Math.atan2(m.x - q.x, m.z - q.z) + Math.sin(w.t * 1.3 + m.id) * 0.9; const r = Math.hypot(m.x, m.z); if (r > 130) a = Math.atan2(-m.x, -m.z) + 0.8; go(m.x + Math.sin(a) * 5, m.z + Math.cos(a) * 5, mon(m.kind).속도 * (d < 5 ? 1.12 : 0.86)); }
export function supShard(w: World, p: Player, i: number) { const s = w.sup, q = s?.stars[i]; if (!s || !q?.on || Math.hypot(p.x - q.x, p.z - q.z) > 4) return; q.on = false; for (const o of w.ps.values()) { w.gain(o, surprise.유성.경험치, true); w.gold(o, surprise.유성.돈); } w.out({ e: 'sup', s }); if (s.stars.every(o => !o.on)) end(w, true); }
