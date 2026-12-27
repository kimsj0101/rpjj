// 기술이 실제로 때리는 곳. 언제 때리는지는 쓰는 사람의 화면이, 누가 얼마나 맞는지는 심판이 정한다.
import { mon } from './data';
import { skills } from './sheet';
import { M, type Monster, type Player, type World, isBoss } from './world';
export interface Zone { id: number; k: '불' | '얼음' | '회오리' | '불회오리' | '별불'; x: number; z: number; r: number; t: number; life: number; by: string; mult: number; dir: number; lv: number; beat: number }
const near = (w: World, x: number, z: number, r: number) => [...w.ms.values()].filter(m => m.st !== M.쓰러짐 && Math.hypot(m.x - x, m.z - z) < r + mon(m.kind).크기 + 0.25);
const zone = (w: World, z: Omit<Zone, 'id' | 't' | 'beat'>) => { const o: Zone = { ...z, id: Math.floor(w.rnd() * 1e9), t: 0, beat: 0 }; w.zones.push(o); if (w.zones.length > 40) w.zones.shift(); w.out({ e: 'zone', z: o }); return o; };
const away = (m: Monster, x: number, z: number) => Math.atan2(m.x - x, m.z - z);
const combo = (w: World, p: Player, name: string) => { p.score.조합++; w.out({ e: 'combo', id: p.id, name }); };
/** 점에서 선분까지 */
const seg = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };

export function blow(w: World, p: Player, a: { k: string; x: number; z: number; dir: number; tx: number; tz: number }) {
  if (Math.hypot(a.x - p.x, a.z - p.z) > 12 || Math.hypot(a.tx - p.x, a.tz - p.z) > 26) return;
  const lv = Math.max(1, p.sheet.sk[a.k as 'Q'] ?? 1) - 1, fire = (x: number, z: number, r: number) => w.zones.find(o => o.k === '불' && Math.hypot(o.x - x, o.z - z) < o.r + r * 0.7), V = skills.필살기;
  if (p.sheet.sk[a.k as 'Q'] === 0) return;
  const chain = a.k.startsWith('V') && a.k.endsWith('+') ? V.이어쓰면배율 : 1, key = a.k[0];
  if (p.job === '검사') {
    if (key === 'Q') { const s = skills.검사.Q, r = s.넓이[lv], hot = fire(a.x, a.z, r); if (hot) combo(w, p, '불의 회오리'); const k = hot ? skills.조합['불의 회오리'].배율 : 1;
      for (const m of near(w, a.x, a.z, r)) { w.wound(m, p, s.배율[lv] * k, away(m, a.x, a.z), 'spin', 1.5); if (hot) w.burn(m, p, 1.4); }
      if (hot || lv >= 2) zone(w, { k: hot ? '불회오리' : '회오리', x: a.x + Math.sin(a.dir) * 1.5, z: a.z + Math.cos(a.dir) * 1.5, r: hot ? 3 : 2.4, life: hot ? 2.6 : 1.7, by: p.id, mult: hot ? 0.75 : 0.6, dir: a.dir, lv }); }
    else if (key === 'E') { const s = skills.검사.E, ice = w.zones.some(o => o.k === '얼음' && seg(o.x, o.z, a.x, a.z, a.tx, a.tz) < o.r); if (ice) combo(w, p, '얼음길 질주'); const k = ice ? skills.조합['얼음길 질주'].배율 : 1;
      for (const m of [...w.ms.values()]) if (m.st !== M.쓰러짐 && seg(m.x, m.z, a.x, a.z, a.tx, a.tz) < 1.35 + mon(m.kind).크기) { w.wound(m, p, s.배율[lv] * k, a.dir, 'dash', 1.2); if (!isBoss(m.kind)) m.stun = s.기절[lv]; if (ice) m.slow = 2; }
      if (lv >= 2) { w.out({ e: 'boom', x: a.tx, z: a.tz, r: 3, k: '땅' }); for (const m of near(w, a.tx, a.tz, 3)) w.wound(m, p, 1.1, away(m, a.tx, a.tz), 'dash', 1.3); } }
    else if (key === 'V') { const s = skills.검사.V; w.out({ e: 'boom', x: a.tx, z: a.tz, r: s.넓이[lv], k: '새벽' }); for (const m of near(w, a.tx, a.tz, s.넓이[lv])) { w.wound(m, p, s.배율[lv] * chain, away(m, a.tx, a.tz), 'ult', 2); if (!isBoss(m.kind)) m.stun = 1.2; } if (lv >= 2) zone(w, { k: '별불', x: a.tx, z: a.tz, r: s.넓이[lv], life: 0.5, by: p.id, mult: 2.5 * chain, dir: 0, lv: -1 }); }
    else if (key === '검') for (const m of [...w.ms.values()]) if (m.st !== M.쓰러짐 && seg(m.x, m.z, a.x, a.z, a.tx, a.tz) < 1.5 + mon(m.kind).크기) w.wound(m, p, 0.9, a.dir, 'wave', 0.7);
  } else if (p.job === '마법사') {
    if (key === 'Q') { const s = skills.마법사.Q, r = s.넓이[lv], spin = [...w.ps.values()].find(q => q.job === '검사' && w.t - q.spin.t < 1.1 && Math.hypot(q.spin.x - a.tx, q.spin.z - a.tz) < r + 3), whirl = w.zones.find(o => o.k === '회오리' && Math.hypot(o.x - a.tx, o.z - a.tz) < o.r + r); w.out({ e: 'boom', x: a.tx, z: a.tz, r, k: '불' });
      for (const m of near(w, a.tx, a.tz, r)) { w.wound(m, p, s.배율[lv], away(m, a.tx, a.tz), 'fire', 1.5); w.burn(m, p, 1); }
      if (whirl) { whirl.k = '불회오리'; whirl.r += 0.8; whirl.mult *= 1.4; whirl.life += 1; w.out({ e: 'zone', z: whirl }); combo(w, p, '불의 회오리'); } else if (spin) { spin.spin.t = -9; combo(w, p, '불의 회오리'); zone(w, { k: '불회오리', x: a.tx, z: a.tz, r: 3, life: 2.6, by: p.id, mult: 0.75, dir: a.dir, lv }); }
      else zone(w, { k: '불', x: a.tx, z: a.tz, r: r * 0.75, life: 3, by: p.id, mult: 0.25, dir: 0, lv }); }
    else if (key === 'E') { const s = skills.마법사.E; zone(w, { k: '얼음', x: a.tx, z: a.tz, r: s.넓이[lv], life: s.시간[lv], by: p.id, mult: s.배율[lv], dir: 0, lv }); for (const m of near(w, a.tx, a.tz, s.넓이[lv])) { w.wound(m, p, s.배율[lv], away(m, a.tx, a.tz), 'ice', 0.2); w.chill(m, 0.4); } }
    else if (key === 'V') { const s = skills.마법사.V; zone(w, { k: '별불', x: a.tx, z: a.tz, r: s.넓이[lv], life: 2.4, by: p.id, mult: s.배율[lv] * chain, dir: 0, lv }); }
  }
}
/** 바닥에 남는 기술. 끝나면 false */
export function zoneStep(w: World, z: Zone, dt: number): boolean {
  z.t += dt; z.beat += dt; const p = w.ps.get(z.by); if (!p) { w.out({ e: 'zoneOff', id: z.id }); return false; }
  if (z.k === '회오리' || z.k === '불회오리') { z.x += Math.sin(z.dir) * 5 * dt; z.z += Math.cos(z.dir) * 5 * dt; const all = near(w, z.x, z.z, z.r); for (const m of all) if (!isBoss(m.kind) && m.kind !== '허수아비' && mon(m.kind).밀림 > 0.2) { const a = away(m, z.x, z.z) + Math.PI + 0.9; m.vx += Math.sin(a) * 26 * dt; m.vz += Math.cos(a) * 26 * dt; } if (z.beat > 0.32) { z.beat = 0; for (const m of all) { w.wound(m, p, z.mult, z.dir, 'whirl', 0.1); if (z.k === '불회오리') w.burn(m, p, 1); } } }
  else if (z.k === '불') { if (z.beat > 0.6) { z.beat = 0; for (const m of near(w, z.x, z.z, z.r)) { w.wound(m, p, z.mult, 0, 'burn', 0); w.burn(m, p, 0.8); } } }
  else if (z.k === '얼음') { for (const m of near(w, z.x, z.z, z.r)) w.chill(m, dt); if (z.t >= z.life && z.lv >= 2) { w.out({ e: 'boom', x: z.x, z: z.z, r: z.r, k: '얼음' }); for (const m of near(w, z.x, z.z, z.r)) w.wound(m, p, 1.9, away(m, z.x, z.z), 'ice', 0.8); } }
  else if (z.k === '별불' && z.lv >= 0) { if (z.t > 0.5 && z.beat > 0.36) { z.beat = 0; const a = w.rnd() * 6.283, r = Math.sqrt(w.rnd()) * z.r * 0.55, x = z.x + Math.sin(a) * r, y = z.z + Math.cos(a) * r; w.out({ e: 'boom', x, z: y, r: 3.6, k: '별' }); for (const m of near(w, x, y, 4.2)) { w.wound(m, p, z.mult, away(m, x, y), 'ult', 0.6); w.burn(m, p, 1); } } if (z.t >= z.life && z.lv >= 2) { w.out({ e: 'boom', x: z.x, z: z.z, r: z.r, k: '큰별' }); for (const m of near(w, z.x, z.z, z.r)) w.wound(m, p, z.mult * 2.2, away(m, z.x, z.z), 'ult', 2); } }
  else if (z.k === '별불' && z.t >= z.life) { w.out({ e: 'boom', x: z.x, z: z.z, r: z.r, k: '새벽' }); for (const m of near(w, z.x, z.z, z.r)) w.wound(m, p, z.mult, away(m, z.x, z.z), 'ult', 1); }
  if (z.t < z.life) return true; w.out({ e: 'zoneOff', id: z.id }); return false;
}
