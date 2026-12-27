// 레이드: 고블린 왕과 거대 멧돼지. 돌진을 풍차로 유인해 왕을 떨어뜨리고 몰아친다. 숫자는 data/bosses/goblin-king.json
import { type BossName, king as K, levelRow, mon, party } from './data';
import { roll } from './sheet';
import { ARENA, ARENA_MILLS, collide, VILLAGE } from './terrain';
import { questRaid } from './quest';
import { M, type Monster, type Player, turn, type World } from './world';
/** 멧돼지의 상태 20번대, 왕의 상태 30번대 */
export const BS = { 걷기: 20, 돌진신호: 21, 돌진: 22, 구르기신호: 23, 구르기: 24, 폭탄신호: 25, 폭탄: 26, 기절: 27, 멈춤: 28, 포효: 29, 탐: 30, 떨어짐: 31, 어질: 32, 휘두르기신호: 33, 휘두르기: 34, 휘파람: 35, 쓰러짐: 36 } as const;
export interface Raid { boss: BossName; hp: number; max: number; phase: number; st: 'intro' | 'ride' | 'fallen' | 'down' | 'win'; t: number; wait: number; time: number; who: string[]; boar: number; king: number; turn: number; left: number; bombs: { x: number; z: number; t: number }[]; adds: number; begin: number; dev: boolean; lure: string; from: number; size: number }
const size = (n: number) => party.보스체력배율[Math.min(Math.max(1, n), 6) - 1];
const at = (i: number, n: number) => { const a = Math.PI + (i - (n - 1) / 2) * 0.16; return { x: ARENA.x + Math.sin(a) * -22, z: ARENA.z + Math.cos(a) * -22 }; };
const tell = (w: World, st: string, o: Partial<Extract<import('./world').Ev, { e: 'raid' }>> = {}) => w.out({ e: 'raid', st, r: w.raidView(), ...o });
export function raidStart(w: World, boss: BossName, phase = 1) {
  if (w.raid) clear(w); const who = [...w.ps.keys()], n = size(who.length), max = Math.round(K.체력 * n * w.combat.몬스터체력배율);
  w.raid = { boss, hp: max, max, phase, st: 'intro', t: 0, wait: 0, time: 0, who, boar: 0, king: 0, turn: 0, left: 0, bombs: [], adds: 0, begin: phase > 1 ? max * K.둘째단계 : max, dev: false, lure: '', from: 0, size: n };
  for (const p of w.ps.values()) p.score = { 피해: 0, 유인: 0, 살림: 0, 튕김: 0, 조합: 0, 맞음: 0, 쓰러짐: 0 }; if (w.sup) { w.sup = null; w.out({ e: 'sup', s: null }); } place(w, w.raid); tell(w, 'start');
}
function clear(w: World) { for (const m of [...w.ms.values()]) if (m.x > 380) w.ms.delete(m.id); w.zones = []; }
/** 보스와 사람을 제자리에 세운다 */
function place(w: World, r: Raid) {
  clear(w); const b = w.spawn('거대 멧돼지', ARENA.x, ARENA.z - 5, K.권장레벨), k = w.spawn('고블린 왕', ARENA.x, ARENA.z - 5, K.권장레벨); b.st = BS.포효; k.st = BS.탐; b.dir = k.dir = 0; b.t = k.t = 0; r.boar = b.id; r.king = k.id; r.st = 'intro'; r.t = 0; r.wait = 0; r.bombs = []; r.hp = r.begin; r.adds = r.phase > 1 ? 1 : 0; r.turn = 0; r.left = 0;
  r.who.forEach((id, i) => { const p = w.ps.get(id); if (!p) return; const q = at(i, r.who.length); p.x = q.x; p.z = q.z; p.hp = w.maxHp(p); p.safe = w.t + 3; w.out({ e: 'warp', ids: [id], x: q.x, z: q.z }); w.out({ e: 'up', id }); });
}
/** 방장이 바뀌거나 모두 쓰러지면 그 단계의 처음부터 */
export function raidRedo(w: World, warp = true) { const r = w.raid!; if (r.st === 'win') { finish(w); return; } r.who = r.who.filter(i => w.ps.has(i)); place(w, r); tell(w, 'retry'); void warp; }
export function raidEnter(w: World, p: Player) { const r = w.raid!, old = r.size; r.who.push(p.id); r.size = size(r.who.length); const k = r.size / old; r.hp *= k; r.max = Math.round(r.max * k); r.begin *= k; const q = at(r.who.length - 1, r.who.length); p.hp = w.maxHp(p); w.out({ e: 'warp', ids: [p.id], x: q.x, z: q.z }); tell(w, 'info'); }
export function raidGone(w: World, id: string) { const r = w.raid!; r.who = r.who.filter(x => x !== id); if (!r.who.length) { clear(w); w.raid = null; w.out({ e: 'raid', st: 'end', r: null }); } else tell(w, 'info'); }

export function bossTake(w: World, m: Monster, p: Player | null, d: number, crit: boolean, dir: number, how: string) {
  const r = w.raid; if (!r || r.st === 'win' || r.st === 'intro' || r.st === 'down') return; const open = r.st === 'fallen' && m.kind === '고블린 왕', n = Math.max(1, Math.round(d * (open ? K.떨어져받는피해 : m.kind === '거대 멧돼지' && r.st === 'fallen' ? 0.4 : K.탄채로받는피해)));
  r.hp = Math.max(0, r.hp - n); if (p) { p.score.피해 += n; m.threat[p.id] = (m.threat[p.id] ?? 0) + n; } w.out({ e: 'hit', m: m.id, by: p?.id ?? '', d: n, crit: crit && open, dir, dead: r.hp <= 0, x: m.x, z: m.z, how: open ? how || undefined : 'block' });
  if (r.hp <= 0) win(w, r);
}
function win(w: World, r: Raid) {
  r.st = 'win'; r.t = 0; r.bombs = []; const k = w.ms.get(r.king)!, b = w.ms.get(r.boar)!; k.st = BS.쓰러짐; k.t = 0; b.st = BS.기절; b.t = 0; if (Math.hypot(k.x - b.x, k.z - b.z) < K.쓰러진사이) { const a = Math.atan2(ARENA.x - b.x, ARENA.z - b.z); k.x = b.x + Math.sin(a) * K.쓰러진사이; k.z = b.z + Math.cos(a) * K.쓰러진사이; k.dir = a; } for (const m of [...w.ms.values()]) if (m.x > 380 && m.kind === '고블린') { m.hp = 0; m.st = M.쓰러짐; m.t = 0; }
  const loot: Record<string, string[]> = {}, ps = r.who.map(i => w.ps.get(i)).filter((p): p is Player => !!p);
  for (const p of ps) { const o = roll('고블린왕', p.job, K.권장레벨, w.stats(p).fx, w.rnd); p.sheet.wins[r.boss] = (p.sheet.wins[r.boss] ?? 0) + 1; if (p.sheet.wins[r.boss] % 4 === 0) p.sheet.pick++; for (const id of o.items) p.sheet.bag.push({ u: p.sheet.next++, id, plus: 0 }); loot[p.id] = o.items; w.gain(p, K.경험치, true); w.gold(p, o.gold); if (p.hp <= 0) { p.hp = w.maxHp(p); w.out({ e: 'up', id: p.id }); } w.tell(p); }
  tell(w, 'win', { ms: Math.round(r.time * 1000), at: Date.now(), who: ps.map(p => p.id), praise: praise(ps), loot, dev: r.dev });
}
/** 잘한 점을 한 사람에 하나씩. 순위는 말하지 않는다 */
export function praise(ps: Player[]) {
  const left = new Set(ps.map(p => p.id)), out: { id: string; text: string }[] = []; const best = (f: (p: Player) => number, text: (n: number) => string) => { let b: Player | null = null; for (const p of ps) if (left.has(p.id) && f(p) > 0 && (!b || f(p) > f(b))) b = p; if (b) { left.delete(b.id); out.push({ id: b.id, text: text(f(b)) }); } };
  best(p => p.score.살림, n => `쓰러진 친구를 ${n}번 일으켰어요`); best(p => p.score.유인, n => `멧돼지를 풍차로 ${n}번 이끌었어요`); best(p => p.score.조합, n => `친구와 기술을 ${n}번 이어 터뜨렸어요`); best(p => p.score.튕김, n => `공격을 ${n}번 튕겨냈어요`); best(p => p.score.피해, () => '왕을 가장 매섭게 몰아쳤어요'); best(p => 100000 - p.score.맞음, () => '발걸음이 가장 가벼웠어요');
  for (const p of ps) if (left.has(p.id)) out.push({ id: p.id, text: '끝까지 곁을 지켜 준 든든한 친구예요' }); return out;
}
function finish(w: World) { const r = w.raid!; clear(w); w.raid = null; w.out({ e: 'raid', st: 'end', r: null }); r.who.forEach((id, i) => { const p = w.ps.get(id); if (!p) return; p.hp = w.maxHp(p); const x = VILLAGE.x + (i - 2) * 1.6, z = VILLAGE.z + 11; p.x = x; p.z = z; w.out({ e: 'warp', ids: [id], x, z }); }); if (w.stage < 1) { w.setStage(1); w.out({ e: 'scene', k: '평화', ids: r.who }); } questRaid(w, r.boss); }

export function bossStep(w: World, r: Raid, dt: number) {
  const b = w.ms.get(r.boar), k = w.ms.get(r.king); if (!b || !k) { place(w, r); return; } r.t += dt; b.t += dt; k.t += dt; if (r.st === 'ride' || r.st === 'fallen') r.time += dt; b.hp = k.hp = Math.max(1, (r.hp / r.max) * k.max); if (!r.who.length) return;
  if (r.st === 'win') { if (r.t > 26) finish(w); return; }
  const live = r.who.map(i => w.ps.get(i)).filter((p): p is Player => !!p && p.hp > 0 && p.x > 380);
  if (r.st === 'down') { if (r.t > 4) { w.raid!.time = r.time; place(w, r); tell(w, 'retry'); } return; }
  if (!live.length && r.st !== 'intro') { r.st = 'down'; r.t = 0; tell(w, 'wipe'); return; }
  if (r.st === 'intro') { if (r.t > 3.4) { r.st = 'ride'; r.wait = 0.4; b.st = BS.걷기; } return; }
  r.wait -= dt; const fast = r.phase > 1 ? 0.82 : 1, frac = r.hp / r.max;
  for (const q of [...r.bombs]) { q.t -= dt; if (q.t <= 0) { r.bombs.splice(r.bombs.indexOf(q), 1); w.out({ e: 'boom', x: q.x, z: q.z, r: K.냄비폭탄.넓이, k: '냄비' }); w.strike(k, q.x, q.z, K.냄비폭탄.넓이, K.냄비폭탄.피해); } }
  if (r.adds < K.부하.때.length && frac < K.부하.때[r.adds]) { r.adds++; const n = Math.round(K.부하.수 * party.몬스터수배율[Math.min(r.who.length, 6) - 1]); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r.t, m = w.spawn('고블린', ARENA.x + Math.sin(a) * 25, ARENA.z + Math.cos(a) * 25, K.권장레벨); m.target = live[i % live.length].id; m.threat[m.target] = 0; m.st = M.알아챔; m.t = -0.4; } tell(w, 'adds'); }
  if (r.phase === 1 && frac <= K.둘째단계) { r.phase = 2; r.begin = r.hp; if (r.st === 'fallen') r.left = Math.min(r.left, 1.2); tell(w, 'phase'); }
  const pick = () => { const o = live.slice().sort((p, q) => Math.hypot(q.x - b.x, q.z - b.z) - Math.hypot(p.x - b.x, p.z - b.z)); return w.rnd() < 0.55 ? o[0] : live[Math.floor(w.rnd() * live.length)]; };
  if (r.st === 'fallen') return fallen(w, r, b, k, live, dt);
  k.x = b.x; k.z = b.z; k.dir = b.dir; if (k.st !== BS.탐) { k.st = BS.탐; k.t = 0; }
  const move = (v: number, a: number) => { b.dir = turn(b.dir, a, Math.min(1, dt * 3.2)); b.x += Math.sin(b.dir) * v * dt; b.z += Math.cos(b.dir) * v * dt; const q = collide(b.x, b.z, 1.9, w.solid); b.x = q.x; b.z = q.z; };
  switch (b.st) {
    case BS.걷기: { let foe = live[0], d = 1e9; for (const p of live) { const e = Math.hypot(p.x - b.x, p.z - b.z); if (e < d) { d = e; foe = p; } } const a = Math.atan2(foe.x - b.x, foe.z - b.z); if (d > 5) move(mon('거대 멧돼지').속도, a); else b.dir = turn(b.dir, a, Math.min(1, dt * 2.5));
      if (r.wait > 0) break; const list = ['돌진', '폭탄', '돌진', d < 7 ? '발구르기' : '폭탄'], next = w.bossOnly || list[r.turn++ % list.length];
      if (next === '돌진') charge(w, r, b, pick(), fast); else if (next === '발구르기') { b.st = BS.구르기신호; b.t = 0; w.out({ e: 'tele', k: 'circle', x: b.x, z: b.z, r: K.발구르기.넓이, dir: 0, len: 0, t: K.발구르기.신호 * fast }); } else { b.st = BS.폭탄신호; b.t = 0; } break; }
    case BS.돌진신호: b.dir = turn(b.dir, b.aim, Math.min(1, dt * 7)); if (b.t > K.돌진.신호 * fast) { b.st = BS.돌진; b.t = 0; b.dir = b.aim; } break;
    case BS.돌진: { const step = K.돌진.빠르기 * dt; b.x += Math.sin(b.aim) * step; b.z += Math.cos(b.aim) * step; w.strike(b, b.x + Math.sin(b.aim) * 1.2, b.z + Math.cos(b.aim) * 1.2, K.돌진.반너비, K.돌진.피해);
      const i = ARENA_MILLS.findIndex(c => Math.hypot(b.x - c.x, b.z - c.z) < c.r + 1.7); if (i >= 0) { crash(w, r, b, k, i); break; }
      const out = Math.hypot(b.x - ARENA.x, b.z - ARENA.z) > ARENA.r - 1.5; if (out || b.t > K.돌진.시간) { const q = collide(b.x, b.z, 1.9, w.solid); b.x = q.x; b.z = q.z; if (r.left > 0) { r.left--; charge(w, r, b, pick(), 0.7); } else { b.st = BS.멈춤; b.t = 0; } } break; }
    case BS.멈춤: if (b.t > 1.1) rest(r, b); break;
    case BS.구르기신호: if (b.t > K.발구르기.신호 * fast) { b.st = BS.구르기; b.t = 0; w.out({ e: 'boom', x: b.x, z: b.z, r: K.발구르기.넓이, k: '발' }); w.strike(b, b.x, b.z, K.발구르기.넓이, K.발구르기.피해); } break;
    case BS.구르기: if (b.t > 0.9) rest(r, b); break;
    case BS.폭탄신호: if (b.t > 0.55) { const n = K.냄비폭탄.개수 + (r.phase > 1 ? 2 : 0) + Math.max(0, live.length - 2); for (let i = 0; i < n; i++) { const p = live[i % live.length], a = w.rnd() * 6.283, q = i < live.length ? 0.4 : 2.5 + w.rnd() * 3.5, x = p.x + Math.sin(a) * q, z = p.z + Math.cos(a) * q, t = K.냄비폭탄.신호 * fast + i * 0.14; r.bombs.push({ x, z, t }); w.out({ e: 'tele', k: 'circle', x, z, r: K.냄비폭탄.넓이, dir: b.id, len: 1, t }); } b.st = BS.폭탄; b.t = 0; } break;
    case BS.폭탄: if (b.t > 1.5) rest(r, b); break;
    default: b.st = BS.걷기;
  }
}
const rest = (r: Raid, b: Monster) => { b.st = BS.걷기; b.t = 0; r.wait = K.쉬는시간[r.phase - 1]; r.left = r.phase > 1 ? K.돌진.둘째번이어달리기 - 1 : 0; };
function charge(w: World, r: Raid, b: Monster, p: Player, fast: number) { b.st = BS.돌진신호; b.t = 0; b.aim = Math.atan2(p.x - b.x, p.z - b.z); r.lure = p.id; if (fast < 0.75) b.t = K.돌진.신호 * 0.25; w.out({ e: 'tele', k: 'lane', x: b.x, z: b.z, r: K.돌진.반너비, dir: b.aim, len: K.돌진.빠르기 * K.돌진.시간, t: K.돌진.신호 * (fast < 0.75 ? 0.57 : fast) }); }
/** 쿵! 풍차를 들이받고 왕이 굴러떨어진다 */
function crash(w: World, r: Raid, b: Monster, k: Monster, i: number) { const c = ARENA_MILLS[i], p = w.ps.get(r.lure); if (p) p.score.유인++; const a = Math.atan2(b.x - c.x, b.z - c.z); b.x = c.x + Math.sin(a) * (c.r + 2.4); b.z = c.z + Math.cos(a) * (c.r + 2.4); b.st = BS.기절; b.t = 0; r.st = 'fallen'; r.left = K.떨어져있는시간; k.st = BS.떨어짐; k.t = 0; const toC = Math.atan2(ARENA.x - b.x, ARENA.z - b.z); k.x = b.x + Math.sin(toC) * 5; k.z = b.z + Math.cos(toC) * 5; k.dir = toC; const d = Math.round(r.max * K.풍차에부딪힌피해); r.hp = Math.max(1, r.hp - d); w.out({ e: 'boom', x: c.x, z: c.z, r: 5, k: '풍차' }); tell(w, 'mill', { i, x: k.x, z: k.z }); }
function fallen(w: World, r: Raid, b: Monster, k: Monster, live: Player[], dt: number) {
  r.left -= dt; const whistle = 1.3; if (r.left <= whistle && k.st !== BS.휘파람) { k.st = BS.휘파람; k.t = 0; tell(w, 'mount'); }
  if (k.st === BS.휘파람) { const a = Math.atan2(b.x - k.x, b.z - k.z), d = Math.hypot(b.x - k.x, b.z - k.z); k.dir = turn(k.dir, a, Math.min(1, dt * 8)); if (d > 0.5) { k.x += Math.sin(a) * Math.min(d, 9 * dt); k.z += Math.cos(a) * Math.min(d, 9 * dt); } if (r.left <= 0) { r.st = 'ride'; rest(r, b); b.st = BS.포효; b.t = 0; b.st = BS.걷기; k.st = BS.탐; k.t = 0; } return; }
  let foe = live[0], d = 1e9; for (const p of live) { const e = Math.hypot(p.x - k.x, p.z - k.z); if (e < d) { d = e; foe = p; } }
  if (k.st === BS.떨어짐) { if (k.t > 1) { k.st = BS.어질; k.t = 0; } } else if (k.st === BS.어질) { if (k.t > (r.phase > 1 ? 2.4 : 3.6) && d < 4.5) { k.st = BS.휘두르기신호; k.t = 0; k.aim = Math.atan2(foe.x - k.x, foe.z - k.z); w.out({ e: 'tele', k: 'circle', x: k.x + Math.sin(k.aim) * 1.6, z: k.z + Math.cos(k.aim) * 1.6, r: K.휘두르기.넓이 * 0.8, dir: 0, len: 0, t: K.휘두르기.신호 }); } else if (k.t > 1.4 && d > 3) { const a = Math.atan2(foe.x - k.x, foe.z - k.z); k.dir = turn(k.dir, a, Math.min(1, dt * 4)); k.x += Math.sin(k.dir) * 1.4 * dt; k.z += Math.cos(k.dir) * 1.4 * dt; } }
  else if (k.st === BS.휘두르기신호) { k.dir = turn(k.dir, k.aim, Math.min(1, dt * 9)); if (k.t > K.휘두르기.신호) { k.st = BS.휘두르기; k.t = 0; const x = k.x + Math.sin(k.aim) * 1.6, z = k.z + Math.cos(k.aim) * 1.6; w.out({ e: 'boom', x, z, r: K.휘두르기.넓이 * 0.8, k: '쿵' }); w.strike(k, x, z, K.휘두르기.넓이 * 0.8, K.휘두르기.피해); } } else if (k.st === BS.휘두르기 && k.t > 0.7) { k.st = BS.어질; k.t = r.phase > 1 ? 1 : 1.6; }
  const g = Math.exp(-7 * dt); k.x += k.vx * dt; k.z += k.vz * dt; k.vx *= g; k.vz *= g; for (const p of live) { const dx = k.x - p.x, dz = k.z - p.z, e = Math.hypot(dx, dz), need = 1.75; if (e < need && e > 1e-3) { k.x += (dx / e) * (need - e) * Math.min(1, dt * 6); k.z += (dz / e) * (need - e) * Math.min(1, dt * 6); } } const q = collide(k.x, k.z, 1, w.solid); k.x = q.x; k.z = q.z; void levelRow;
}
