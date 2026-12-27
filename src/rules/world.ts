// 심판. 화면 없이 돌아간다(Web Worker, 시험, 심판 이어받기 모두 이 파일 하나).
import { type Combat, type Job, type Kind, JOBS, KINDS, attackPower, damage, defaultCombat, field, levelRow, MAX_LEVEL, maxHp, mon, monsterHp, party, village } from './data';
import { collide, solids, VILLAGE } from './terrain';

export const M = { 돌아다님: 0, 다가옴: 1, 신호: 2, 공격: 3, 틈: 4, 맞음: 5, 쓰러짐: 6, 알아챔: 7, 돌아감: 8 } as const;
export interface Monster { id: number; kind: Kind; lv: number; x: number; z: number; dir: number; hp: number; max: number; st: number; t: number; vx: number; vz: number; hx: number; hz: number; target: string; aim: number; group: number; threat: Record<string, number>; wx: number; wz: number; hitDone: boolean }
export interface Player { id: string; name: string; job: Job; lv: number; xp: number; hp: number; x: number; z: number; dir: number; safe: number }
export type Ev =
  | { e: 'hit'; m: number; by: string; d: number; crit: boolean; dir: number; dead: boolean; x: number; z: number }
  | { e: 'strike'; m: number; x: number; z: number; r: number; d: number; to: string[] }
  | { e: 'hurt'; id: string; d: number; hp: number; max: number }
  | { e: 'down' | 'up'; id: string }
  | { e: 'xp'; id: string; n: number; lv: number; xp: number; up: boolean }
  | { e: 'note'; text: string }
  | { e: 'combat'; c: Combat }
  | { e: 'world'; stage: number; time: number; rate: number };
export type Ask =
  | { q: 'join'; name: string; job: Job; lv: number; xp: number }
  | { q: 'pose'; x: number; z: number; dir: number }
  | { q: 'hit'; ids: number[]; combo: number; dir: number }
  | { q: 'hurt'; m: number }
  | { q: 'rise' }
  | { q: 'dev'; cmd: Dev };
export type Dev =
  | { c: 'spawn'; kind: Kind; n: number; x: number; z: number; lv: number }
  | { c: 'clear' } | { c: 'combat'; v: Partial<Combat> } | { c: 'world'; stage?: number; time?: number; rate?: number }
  | { c: 'god'; on: boolean } | { c: 'level'; lv: number } | { c: 'healAll' } | { c: 'freeze'; on: boolean };
/** 심판을 넘길 때 필요한 모든 것 */
export interface Save { t: number; next: number; ms: Monster[]; ps: Player[]; combat: Combat; stage: number; time: number; rate: number; dead: { g: number; at: number }[] }

const TAU = Math.PI * 2;
const turn = (a: number, b: number, k: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };

export class World {
  t = 0; next = 1; ms = new Map<number, Monster>(); ps = new Map<string, Player>(); combat = defaultCombat();
  stage = 0; time = 0.36; rate = 1; dead: { g: number; at: number }[] = []; events: Ev[] = []; god = new Set<string>(); frozen = false;
  private solid = solids(0);
  constructor(save?: Save, public rnd: () => number = Math.random) { if (save) this.restore(save); }

  restore(s: Save) {
    Object.assign(this, { t: s.t, next: s.next, combat: s.combat, stage: s.stage, time: s.time, rate: s.rate, dead: s.dead });
    this.ms = new Map(s.ms.map(m => [m.id, { ...m, threat: { ...m.threat } }])); this.ps = new Map(s.ps.map(p => [p.id, { ...p }])); this.solid = solids(s.stage);
  }
  save(): Save { return { t: this.t, next: this.next, ms: [...this.ms.values()].filter(m => m.st !== M.쓰러짐), ps: [...this.ps.values()], combat: this.combat, stage: this.stage, time: this.time, rate: this.rate, dead: this.dead }; }

  populate() {
    field.무리.forEach((g, i) => { for (let k = 0; k < g.수; k++) this.fromGroup(i); });
    village.허수아비.forEach(d => this.spawn('허수아비', VILLAGE.x + d.x, VILLAGE.z + d.z, 1, -1));
  }
  private fromGroup(i: number) { const g = field.무리[i], a = this.rnd() * TAU, r = 1 + this.rnd() * 6; return this.spawn(g.종류 as Kind, g.x + Math.cos(a) * r, g.z + Math.sin(a) * r, g.레벨, i); }
  spawn(kind: Kind, x: number, z: number, lv: number, group = -1) {
    const hp = monsterHp(kind, lv, this.combat), p = collide(x, z, mon(kind).크기, kind === '허수아비' ? { boxes: [], circles: [] } : this.solid);
    const m: Monster = { id: this.next++, kind, lv, x: p.x, z: p.z, dir: kind === '허수아비' ? 2.4 : this.rnd() * TAU, hp, max: hp, st: M.돌아다님, t: this.rnd() * 3, vx: 0, vz: 0, hx: p.x, hz: p.z, target: '', aim: 0, group, threat: {}, wx: p.x, wz: p.z, hitDone: false };
    if (this.next > 65000) this.next = 1; while (this.ms.has(this.next)) this.next++;
    this.ms.set(m.id, m); return m;
  }

  ask(from: string, a: Ask, isDev = false) {
    if (a.q === 'join') { const old = this.ps.get(from), lv = clampInt(a.lv, 1, MAX_LEVEL), job = JOBS.includes(a.job) ? a.job : '검사';
      this.ps.set(from, { id: from, name: String(a.name).slice(0, 12), job, lv, xp: Math.max(0, +a.xp || 0), hp: old?.hp ?? maxHp(job, lv), x: old?.x ?? 0, z: old?.z ?? 90, dir: 0, safe: 0 });
      this.events.push({ e: 'combat', c: this.combat }, { e: 'world', stage: this.stage, time: this.time, rate: this.rate }); return; }
    const p = this.ps.get(from); if (!p) return;
    if (a.q === 'pose') { if (![a.x, a.z, a.dir].every(Number.isFinite)) return; p.x = a.x; p.z = a.z; p.dir = a.dir; }
    else if (a.q === 'hit') this.playerHit(p, a.ids, a.combo, a.dir);
    else if (a.q === 'hurt') this.playerHurt(p, a.m);
    else if (a.q === 'rise') { p.hp = maxHp(p.job, p.lv); p.safe = this.t + 2; this.events.push({ e: 'up', id: p.id }); }
    else if (a.q === 'dev' && isDev) this.dev(p, a.cmd);
  }
  leave(id: string) { this.ps.delete(id); for (const m of this.ms.values()) { delete m.threat[id]; if (m.target === id) { m.target = ''; m.st = M.돌아감; m.t = 0; } } }

  private playerHit(p: Player, ids: number[], combo: number, dir: number) {
    if (p.hp <= 0 || !Array.isArray(ids)) return;
    const c = this.combat, mult = c.연타배율[combo] ?? 1;
    for (const id of ids.slice(0, 40)) { const m = this.ms.get(id); if (!m || m.st === M.쓰러짐) continue;
      if (Math.hypot(m.x - p.x, m.z - p.z) > c.검거리 + mon(m.kind).크기 + 3) continue;          // 인터넷이 느린 만큼 넉넉하게
      const crit = this.rnd() < c.치명타확률, d = Math.max(1, Math.round(damage(attackPower(p.job, p.lv), mult * c.피해배율 * (crit ? c.치명타배율 : 1), mon(m.kind).방어력) * (0.94 + this.rnd() * 0.12)));
      const push = c.밀리는힘 * mon(m.kind).밀림 * (combo === 2 ? 1.7 : 1), a = Math.atan2(m.x - p.x, m.z - p.z);
      const pd = turn(dir, a, 0.5); m.vx = Math.sin(pd) * push; m.vz = Math.cos(pd) * push;
      if (m.kind === '허수아비') { m.st = M.맞음; m.t = 0; } else { m.hp = Math.max(0, m.hp - d); m.threat[p.id] = (m.threat[p.id] ?? 0) + d; if (!m.target) m.target = p.id;
        if (m.hp <= 0) { m.st = M.쓰러짐; m.t = 0; this.reward(m); if (m.group >= 0) this.dead.push({ g: m.group, at: this.t + c.다시채움 }); }
        else if (!(m.kind === '뿔멧돼지' && m.st === M.공격)) { m.st = M.맞음; m.t = 0; } }
      this.events.push({ e: 'hit', m: id, by: p.id, d, crit, dir: pd, dead: m.st === M.쓰러짐, x: m.x, z: m.z });
    }
  }
  /** 경험치는 나누지 않는다. 뒤처진 친구는 두 배 */
  private reward(m: Monster) {
    const top = Math.max(...[...this.ps.values()].map(p => p.lv));
    for (const p of this.ps.values()) { if (p.lv >= MAX_LEVEL) continue;
      const n = Math.round(levelRow(m.lv).몬스터경험치 * this.combat.경험치배율 * (top - p.lv >= party.따라잡기차이 ? party.따라잡기배율 : 1)); p.xp += n; let up = false;
      while (p.lv < MAX_LEVEL && p.xp >= levelRow(p.lv).다음까지) { p.xp -= levelRow(p.lv).다음까지; p.lv++; up = true; }
      if (up) p.hp = maxHp(p.job, p.lv);
      this.events.push({ e: 'xp', id: p.id, n, lv: p.lv, xp: p.xp, up }); }
  }
  private playerHurt(p: Player, mid: number) {
    const m = this.ms.get(mid); if (!m || p.hp <= 0 || this.god.has(p.id) || this.t < p.safe) return;
    const d = Math.max(1, Math.round(levelRow(m.lv).체력 * mon(m.kind).공격배율 * this.combat.몬스터공격배율)); p.hp = Math.max(0, p.hp - d); p.safe = this.t + 0.35;
    this.events.push({ e: 'hurt', id: p.id, d, hp: p.hp, max: maxHp(p.job, p.lv) }); if (p.hp <= 0) this.events.push({ e: 'down', id: p.id });
  }
  private dev(p: Player, d: Dev) {
    if (d.c === 'spawn') for (let i = 0; i < clampInt(d.n, 1, 60) && this.ms.size < 160; i++) { const a = this.rnd() * TAU, r = 2 + Math.sqrt(this.rnd()) * (2 + d.n * 0.12); this.spawn(d.kind, d.x + Math.cos(a) * r, d.z + Math.sin(a) * r, clampInt(d.lv, 1, MAX_LEVEL)); }
    else if (d.c === 'clear') for (const m of [...this.ms.values()]) { if (m.kind !== '허수아비') this.ms.delete(m.id); }
    else if (d.c === 'combat') { Object.assign(this.combat, d.v); this.events.push({ e: 'combat', c: this.combat }); }
    else if (d.c === 'world') { if (d.stage !== undefined) { this.stage = clampInt(d.stage, 0, 4); this.solid = solids(this.stage); } if (d.time !== undefined) this.time = ((d.time % 1) + 1) % 1; if (d.rate !== undefined) this.rate = d.rate; this.events.push({ e: 'world', stage: this.stage, time: this.time, rate: this.rate }); }
    else if (d.c === 'god') { if (d.on) this.god.add(p.id); else this.god.delete(p.id); }
    else if (d.c === 'level') { p.lv = clampInt(d.lv, 1, MAX_LEVEL); p.xp = 0; p.hp = maxHp(p.job, p.lv); this.events.push({ e: 'xp', id: p.id, n: 0, lv: p.lv, xp: 0, up: true }); }
    else if (d.c === 'healAll') for (const q of this.ps.values()) { q.hp = maxHp(q.job, q.lv); this.events.push({ e: 'up', id: q.id }); }
    else if (d.c === 'freeze') this.frozen = d.on;
  }

  step(dt: number) {
    this.t += dt; this.time = (this.time + (dt * this.rate) / (24 * 60)) % 1;
    if (this.dead.length && this.ps.size) { // 보이지 않는 곳에서만 다시 채운다. 사람이 많으면 더 많이
      const want = party.몬스터수배율[Math.min(this.ps.size, 6) - 1];
      this.dead = this.dead.filter(d => { const g = field.무리[d.g]; if (d.at > this.t || [...this.ps.values()].some(p => Math.hypot(p.x - g.x, p.z - g.z) < 38)) return true;
        const live = [...this.ms.values()].filter(m => m.group === d.g).length; for (let i = live; i < Math.round(g.수 * want); i++) this.fromGroup(d.g); return false; }); }
    if (this.frozen) return;
    const attackers: Record<string, number> = {}; for (const m of this.ms.values()) if (m.st === M.신호 || m.st === M.공격) attackers[m.target] = (attackers[m.target] ?? 0) + 1;
    const all = [...this.ms.values()];
    for (const m of all) this.think(m, dt, all, attackers);
  }

  private think(m: Monster, dt: number, all: Monster[], attackers: Record<string, number>) {
    const s = mon(m.kind), c = this.combat; m.t += dt;
    // 맞아서 밀리는 힘은 어떤 상태에서든 남는다
    const drag = Math.exp(-7 * dt); m.x += m.vx * dt; m.z += m.vz * dt; m.vx *= drag; m.vz *= drag;
    if (m.kind === '허수아비') { m.x = m.hx; m.z = m.hz; m.vx = m.vz = 0; if (m.st === M.맞음 && m.t > 0.5) m.st = M.돌아다님; return; }
    if (m.st === M.쓰러짐) { if (m.t > 0.9) this.ms.delete(m.id); return; }
    if (m.st === M.맞음) { if (m.t > 0.42) this.set(m, m.target ? M.다가옴 : M.돌아다님); return this.fix(m, s.크기, all, dt); }
    let foe = this.ps.get(m.target); if (foe && foe.hp <= 0) { m.target = ''; foe = undefined; }
    const home = Math.hypot(m.x - m.hx, m.z - m.hz);
    if (foe && m.st !== M.신호 && m.st !== M.공격) { // 가장 많이 때린 사람을 노린다
      let best = m.threat[foe.id] ?? 0; for (const id in m.threat) { const q = this.ps.get(id); if (q && q.hp > 0 && m.threat[id] > best * 1.2) { best = m.threat[id]; m.target = id; foe = q; } } }
    const go = (x: number, z: number, v: number) => { const a = Math.atan2(x - m.x, z - m.z); m.dir = turn(m.dir, a, Math.min(1, dt * 9)); const hop = m.kind === '슬라임' ? Math.max(0, Math.sin(this.t * 7.5 + m.id)) * 1.7 : 1; m.x += Math.sin(m.dir) * v * hop * c.몬스터속도배율 * dt; m.z += Math.cos(m.dir) * v * hop * c.몬스터속도배율 * dt; };
    switch (m.st) {
      case M.돌아다님: {
        for (const p of this.ps.values()) if (p.hp > 0 && Math.hypot(p.x - m.x, p.z - m.z) < s.알아챔) { m.target = p.id; m.threat[p.id] ??= 0; this.set(m, M.알아챔); return; }
        if (m.t > 2.5 + (m.id % 5)) { m.t = 0; const a = this.rnd() * TAU, r = this.rnd() * 5; m.wx = m.hx + Math.cos(a) * r; m.wz = m.hz + Math.sin(a) * r; }
        if (Math.hypot(m.wx - m.x, m.wz - m.z) > 0.4) go(m.wx, m.wz, s.속도 * 0.4); break; }
      case M.알아챔: if (foe) m.dir = turn(m.dir, Math.atan2(foe.x - m.x, foe.z - m.z), Math.min(1, dt * 12)); if (m.t > 0.45) this.set(m, M.다가옴); break;
      case M.다가옴: {
        if (!foe || home > 34) { m.target = ''; m.threat = {}; this.set(m, M.돌아감); break; }
        const d = Math.hypot(foe.x - m.x, foe.z - m.z), free = (attackers[foe.id] ?? 0) < c.동시공격;
        if (d < s.사거리 * (m.kind === '뿔멧돼지' ? 1 : 0.92) && free && (m.kind !== '뿔멧돼지' || d > 2.5 || m.t > 1.5)) { attackers[foe.id] = (attackers[foe.id] ?? 0) + 1; m.aim = Math.atan2(foe.x - m.x, foe.z - m.z); this.set(m, M.신호); break; }
        // 자리가 없으면 둘러싸고 기회를 본다
        const ring = free ? Math.min(1.3, s.사거리 * 0.85) : 3.6 + (m.id % 3) * 0.7, a = Math.atan2(m.x - foe.x, m.z - foe.z) + (free ? 0 : Math.sin(this.t * 0.6 + m.id * 2) * 0.35);
        const tx = foe.x + Math.sin(a) * ring, tz = foe.z + Math.cos(a) * ring; if (Math.hypot(tx - m.x, tz - m.z) > 0.25) go(tx, tz, s.속도); else m.dir = turn(m.dir, a + Math.PI, Math.min(1, dt * 8)); break; }
      case M.신호: m.dir = turn(m.dir, m.aim, Math.min(1, dt * 14)); if (m.t > s.신호) { m.hitDone = false; this.set(m, M.공격); } break;
      case M.공격: {
        if (m.kind === '뿔멧돼지') { m.x += Math.sin(m.aim) * 11 * dt; m.z += Math.cos(m.aim) * 11 * dt; const b = { x: m.x, z: m.z }; this.fix(m, s.크기, all, dt, false);
          if (!m.hitDone && this.strike(m, m.x + Math.sin(m.aim) * 0.7, m.z + Math.cos(m.aim) * 0.7, 1.15)) m.hitDone = true;
          if (Math.hypot(b.x - m.x, b.z - m.z) > 0.08) { this.events.push({ e: 'note', text: '' }); this.set(m, M.틈); m.t = -1.4; break; }  // 벽에 부딪히면 오래 넘어져 있다
          if (m.t > 1.05) this.set(m, M.틈); return; }
        const lunge = m.kind === '슬라임' ? 5.2 : 3; if (m.t < 0.22) { m.x += Math.sin(m.aim) * lunge * dt; m.z += Math.cos(m.aim) * lunge * dt; }
        if (!m.hitDone && m.t > 0.14) { m.hitDone = true; this.strike(m, m.x + Math.sin(m.aim) * 0.75, m.z + Math.cos(m.aim) * 0.75, 1.05); }
        if (m.t > 0.35) this.set(m, M.틈); break; }
      case M.틈: if (m.t > s.틈) this.set(m, M.다가옴); break;
      case M.돌아감: m.hp = Math.min(m.max, m.hp + m.max * 0.5 * dt); if (home < 1.5 || m.t > 12) this.set(m, M.돌아다님); else go(m.hx, m.hz, s.속도 * 1.4); break;
    }
    this.fix(m, s.크기, all, dt);
  }
  private set(m: Monster, st: number) { m.st = st; m.t = 0; }
  /** 때리는 자리를 알린다. 실제로 피했는지는 맞는 사람의 화면에서 정한다(느린 인터넷에서도 억울하지 않게) */
  private strike(m: Monster, x: number, z: number, r: number) {
    const to = [...this.ps.values()].filter(p => p.hp > 0 && Math.hypot(p.x - x, p.z - z) < r + 2.2).map(p => p.id);
    if (to.length) this.events.push({ e: 'strike', m: m.id, x, z, r, d: 0, to }); return to.some(id => { const p = this.ps.get(id)!; return Math.hypot(p.x - x, p.z - z) < r + 0.4; });
  }
  private fix(m: Monster, r: number, all: Monster[], dt: number, crowd = true) {
    if (crowd) for (const o of all) { if (o === m || o.st === M.쓰러짐) continue; const dx = m.x - o.x, dz = m.z - o.z, need = (r + mon(o.kind).크기) * 0.95, d2 = dx * dx + dz * dz; if (d2 < need * need && d2 > 1e-6) { const d = Math.sqrt(d2), k = ((need - d) / d) * Math.min(1, dt * 10) * 0.5; m.x += dx * k; m.z += dz * k; } }
    if (crowd && m.st !== M.공격) for (const q of this.ps.values()) { if (q.hp <= 0) continue; const dx = m.x - q.x, dz = m.z - q.z, d = Math.hypot(dx, dz), need = r + 0.85; if (d < need && d > 1e-3) { const k = ((need - d) / d) * Math.min(1, dt * 14); m.x += dx * k; m.z += dz * k; } } // 사람과 겹치지 않게
    const p = collide(m.x, m.z, r * 0.8, this.solid); m.x = p.x; m.z = p.z;
  }
  drain() { const e = this.events; this.events = []; return e; }
}
const clampInt = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(+v || a)));
export { KINDS };
