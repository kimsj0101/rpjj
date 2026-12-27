// 심판. 화면 없이 돌아간다(Web Worker, 시험, 심판 이어받기 모두 이 파일 하나).
import { type BossName, type Combat, type Job, type Kind, JOBS, KINDS, damage, defaultCombat, field, levelRow, MAX_LEVEL, maxHp, mon, monsterHp, party, village } from './data';
import { ARENA, collide, inArena, solids, VILLAGE } from './terrain';
import { deal, type Deal, def, fixSheet, items, openSkills, roll, type Sheet, type SkillKey, skills, stats, type Stats, add } from './sheet';
import { blow, type Zone, zoneStep } from './skills';
import { type Quest, questGrab, questJoin, questKill, questStep, questTalk, questBuy, questClimb, setQuest } from './quest';
import { type Surprise, supHit, supKill, supShard, supStart, supStep, supThink } from './surprise';
import { bossStep, bossTake, type Raid, raidEnter, raidGone, raidRedo, raidStart } from './boss';

export const M = { 돌아다님: 0, 다가옴: 1, 신호: 2, 공격: 3, 틈: 4, 맞음: 5, 쓰러짐: 6, 알아챔: 7, 돌아감: 8, 달아남: 9 } as const;
export interface Monster { id: number; kind: Kind; lv: number; x: number; z: number; dir: number; hp: number; max: number; st: number; t: number; vx: number; vz: number; hx: number; hz: number; target: string; aim: number; group: number; threat: Record<string, number>; wx: number; wz: number; hitDone: boolean; burn: number; burnD: number; by: string; slow: number; ice: number; cold: number; stun: number; sp?: boolean }
export interface Score { 피해: number; 유인: number; 살림: number; 튕김: number; 조합: number; 맞음: number; 쓰러짐: number }
export interface Player { id: string; name: string; job: Job; lv: number; xp: number; hp: number; x: number; z: number; dir: number; safe: number; sheet: Sheet; score: Score; boost: boolean; spin: { t: number; x: number; z: number }; tick: number }
export interface Drop { u: number; to: string; id: string; x: number; z: number; t: number }
export interface Lobby { boss: BossName; by: string; ready: string[] }
export type Ev =
  | { e: 'hit'; m: number; by: string; d: number; crit: boolean; dir: number; dead: boolean; x: number; z: number; how?: string }
  | { e: 'strike'; m: number; x: number; z: number; r: number; d: number; to: string[] }
  | { e: 'tele'; k: 'circle' | 'lane'; x: number; z: number; r: number; dir: number; len: number; t: number }
  | { e: 'boom'; x: number; z: number; r: number; k: string }
  | { e: 'hurt'; id: string; d: number; hp: number; max: number }
  | { e: 'heal'; id: string; hp: number; max: number; pot: number }
  | { e: 'down' | 'up'; id: string; by?: string }
  | { e: 'xp'; id: string; n: number; lv: number; xp: number; up: boolean; learn?: SkillKey[] }
  | { e: 'gold'; id: string; n: number; g: number }
  | { e: 'sheet'; id: string; s: Sheet }
  | { e: 'deny'; id: string; text: string }
  | { e: 'cast'; id: string; k: string; lv: number; x: number; z: number; dir: number; tx: number; tz: number }
  | { e: 'zone'; z: Zone } | { e: 'zoneOff'; id: number }
  | { e: 'combo'; id: string; name: string }
  | { e: 'parry'; id: string; m: number }
  | { e: 'drop'; d: Drop } | { e: 'took'; u: number; to: string; id: string }
  | { e: 'quest'; q: Quest; did?: string; done?: string }
  | { e: 'sacks'; on: number[] }
  | { e: 'sup'; s: Surprise | null; end?: 'win' | 'late' }
  | { e: 'scene'; k: string; ids: string[] }
  | { e: 'lobby'; l: Lobby | null }
  | { e: 'raid'; st: string; r: RaidView | null; i?: number; x?: number; z?: number; ms?: number; at?: number; who?: string[]; praise?: { id: string; text: string }[]; loot?: Record<string, string[]>; dev?: boolean }
  | { e: 'warp'; ids: string[]; x: number; z: number }
  | { e: 'note'; text: string }
  | { e: 'notice'; text: string }
  | { e: 'kick'; id: string }
  | { e: 'combat'; c: Combat }
  | { e: 'world'; stage: number; time: number; rate: number; weather: number; pace: number };
export interface RaidView { boss: BossName; hp: number; max: number; phase: number; st: string; t: number; who: string[] }
export type Ask =
  | { q: 'join'; name: string; job: Job; lv: number; xp: number; sheet?: Sheet; pr?: { n: number; s: number; c: number; stage: number } }
  | { q: 'pose'; x: number; z: number; dir: number }
  | { q: 'hit'; ids: number[]; combo: number; dir: number }
  | { q: 'cast' | 'blow'; k: string; x: number; z: number; dir: number; tx: number; tz: number }
  | { q: 'parry'; m: number } | { q: 'dodge' }
  | { q: 'hurt'; m: number; d?: number }
  | { q: 'rise' } | { q: 'revive'; id: string } | { q: 'pot' }
  | { q: 'deal'; a: Deal } | { q: 'give'; to: string; u: number }
  | { q: 'take'; u: number }
  | { q: 'talk'; npc: string } | { q: 'grab'; i: number } | { q: 'climb' } | { q: 'shard'; i: number }
  | { q: 'raid'; a: 'open' | 'ready' | 'close' | 'enter' | 'leave'; boss?: BossName; on?: boolean }
  | { q: 'skipIntro' }
  | { q: 'dev'; cmd: Dev };
export type Dev =
  | { c: 'spawn'; kind: Kind; n: number; x: number; z: number; lv: number }
  | { c: 'clear' } | { c: 'combat'; v: Partial<Combat> } | { c: 'world'; stage?: number; time?: number; rate?: number; weather?: number; pace?: number }
  | { c: 'god'; on: boolean } | { c: 'power'; on: boolean } | { c: 'level'; lv: number } | { c: 'job'; job: Job } | { c: 'healAll' } | { c: 'freeze'; on: boolean }
  | { c: 'gold'; n: number } | { c: 'item'; id: string; plus: number } | { c: 'gift'; id: string } | { c: 'engrave'; id: string } | { c: 'notice'; text: string } | { c: 'summon' } | { c: 'sup'; k: string } | { c: 'quest'; n: number; s: number }
  | { c: 'raid'; boss: BossName; phase: number } | { c: 'bossHp'; k: number } | { c: 'bossOnly'; k: string } | { c: 'kick'; id: string };
/** 심판을 넘길 때 필요한 모든 것 */
export interface Save { t: number; next: number; ms: Monster[]; ps: Player[]; combat: Combat; stage: number; time: number; rate: number; weather: number; pace: number; dead: { g: number; at: number; now?: boolean }[]; quest: Quest; sup: Surprise | null; supAt: number; drops: Drop[]; sacks: number[]; lobby: Lobby | null; raid: Raid | null; fresh: boolean; ambush: boolean }

const TAU = Math.PI * 2;
export const turn = (a: number, b: number, k: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };
const clampInt = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(+v || a)));
const score0 = (): Score => ({ 피해: 0, 유인: 0, 살림: 0, 튕김: 0, 조합: 0, 맞음: 0, 쓰러짐: 0 });
export const isBoss = (k: Kind) => k === '거대 멧돼지' || k === '고블린 왕';

export class World {
  t = 0; next = 1; ms = new Map<number, Monster>(); ps = new Map<string, Player>(); combat = defaultCombat();
  stage = 0; time = 0.3; rate = 1; weather = 0; pace = 1; dead: { g: number; at: number; now?: boolean }[] = []; events: Ev[] = []; god = new Set<string>(); mighty = new Set<string>(); frozen = false;
  quest: Quest = { n: 1, s: 0, c: 0 }; sup: Surprise | null = null; supAt = 1e9; drops: Drop[] = []; sacks: number[] = []; lobby: Lobby | null = null; raid: Raid | null = null; zones: Zone[] = []; fresh = true; ambush = false; bossOnly = '';
  solid = solids(0);
  constructor(save?: Save, public rnd: () => number = Math.random) { if (save) this.restore(save); }

  restore(s: Save) {
    const { ms, ps, ...rest } = structuredClone(s); Object.assign(this, rest);
    this.ms = new Map(ms.map(m => [m.id, m])); this.ps = new Map(ps.map(p => [p.id, p])); this.solid = solids(s.stage); if (this.raid) raidRedo(this, false);
  }
  save(): Save { return { t: this.t, next: this.next, ms: [...this.ms.values()].filter(m => m.st !== M.쓰러짐), ps: [...this.ps.values()], combat: this.combat, stage: this.stage, time: this.time, rate: this.rate, weather: this.weather, pace: this.pace, dead: this.dead, quest: this.quest, sup: this.sup, supAt: this.supAt, drops: this.drops, sacks: this.sacks, lobby: this.lobby, raid: this.raid, fresh: this.fresh, ambush: this.ambush }; }
  out(e: Ev) { this.events.push(e); }
  stats(p: Player): Stats { return stats(p.job, p.lv, p.sheet); }
  maxHp(p: Player) { return this.stats(p).hp; }

  populate() {
    field.무리.forEach((g, i) => { const n = Math.round(g.수); for (let k = 0; k < n; k++) this.fromGroup(i); });
    village.허수아비.forEach(d => this.spawn('허수아비', VILLAGE.x + d.x, VILLAGE.z + d.z, 1, -1));
  }
  private fromGroup(i: number) { const g = field.무리[i], a = this.rnd() * TAU, r = 1 + this.rnd() * 6; const gold = g.종류 === '슬라임' && this.rnd() < field.황금슬라임.확률; return this.spawn(gold ? '황금 슬라임' : (g.종류 as Kind), g.x + Math.cos(a) * r, g.z + Math.sin(a) * r, g.레벨, i); }
  spawn(kind: Kind, x: number, z: number, lv: number, group = -1) {
    const hp = monsterHp(kind, lv, this.combat), p = collide(x, z, mon(kind).크기, kind === '허수아비' ? { boxes: [], circles: [] } : this.solid);
    const m: Monster = { id: this.next++, kind, lv, x: p.x, z: p.z, dir: kind === '허수아비' ? 2.4 : this.rnd() * TAU, hp, max: hp, st: M.돌아다님, t: this.rnd() * 3, vx: 0, vz: 0, hx: p.x, hz: p.z, target: '', aim: 0, group, threat: {}, wx: p.x, wz: p.z, hitDone: false, burn: 0, burnD: 0, by: '', slow: 0, ice: 0, cold: 0, stun: 0 };
    if (this.next > 65000) this.next = 1; while (this.ms.has(this.next)) this.next++;
    this.ms.set(m.id, m); return m;
  }

  ask(from: string, a: Ask, isDev = false) {
    if (!a || typeof a !== 'object') return;
    if (a.q === 'join') { const old = this.ps.get(from), lv = clampInt(a.lv, 1, MAX_LEVEL), job = JOBS.includes(a.job) ? a.job : '검사', sheet = old && !a.sheet ? old.sheet : fixSheet(a.sheet, job);
      const p: Player = { id: from, name: String(a.name).slice(0, 12), job, lv, xp: Math.max(0, +a.xp || 0), hp: 0, x: old?.x ?? 0, z: old?.z ?? 90, dir: 0, safe: 0, sheet, score: old?.score ?? score0(), boost: false, spin: { t: -9, x: 0, z: 0 }, tick: 0 }; openSkills(lv, sheet); p.hp = Math.min(old?.hp ?? 1e9, this.maxHp(p)); this.ps.set(from, p);
      if (this.fresh) { this.fresh = false; questJoin(this, a.pr); }
      this.out({ e: 'combat', c: this.combat }); this.tellWorld(); this.out({ e: 'sheet', id: from, s: sheet }); this.out({ e: 'quest', q: this.quest }); this.out({ e: 'sacks', on: this.sacks }); if (this.sup) this.out({ e: 'sup', s: this.sup }); if (this.lobby) this.out({ e: 'lobby', l: this.lobby }); if (this.raid) this.out({ e: 'raid', st: 'info', r: this.raidView() }); for (const d of this.drops) if (d.to === from) this.out({ e: 'drop', d }); return; }
    const p = this.ps.get(from); if (!p) return;
    switch (a.q) {
      case 'pose': if (![a.x, a.z, a.dir].every(Number.isFinite)) return; p.x = a.x; p.z = a.z; p.dir = a.dir; return;
      case 'hit': return this.playerHit(p, a.ids, a.combo, a.dir);
      case 'cast': case 'blow': if (![a.x, a.z, a.dir, a.tx, a.tz].every(Number.isFinite) || p.hp <= 0) return; if (a.q === 'cast') { if (a.k === 'Q' && p.job === '검사') p.spin = { t: this.t, x: a.x, z: a.z }; this.out({ e: 'cast', id: from, k: String(a.k).slice(0, 4), lv: p.sheet.sk[a.k as SkillKey] ?? 1, x: a.x, z: a.z, dir: a.dir, tx: a.tx, tz: a.tz }); } else blow(this, p, a); return;
      case 'parry': { const m = this.ms.get(a.m); if (!m || p.hp <= 0) return; const q = skills.검사.우; p.score.튕김++; this.out({ e: 'parry', id: from, m: m.id }); if (m.kind !== '거대 멧돼지') { this.wound(m, p, q.배율, Math.atan2(m.x - p.x, m.z - p.z), 'parry', 1.4); if (!isBoss(m.kind)) m.stun = q.기절; else if (this.raid) this.raid.wait = Math.max(this.raid.wait, 1.6); } return; }
      case 'dodge': p.boost = true; return;
      case 'hurt': return this.playerHurt(p, a.m, a.d);
      case 'rise': if (p.hp > 0 || this.raid?.who.includes(from)) return; p.hp = this.maxHp(p); p.safe = this.t + 2; this.out({ e: 'up', id: from }); return;
      case 'revive': { const q = this.ps.get(a.id); if (!q || q.hp > 0 || p.hp <= 0 || Math.hypot(q.x - p.x, q.z - p.z) > 6) return; q.hp = Math.round(this.maxHp(q) * 0.5); q.safe = this.t + 2; p.score.살림++; this.out({ e: 'up', id: q.id, by: from }); this.out({ e: 'heal', id: q.id, hp: q.hp, max: this.maxHp(q), pot: q.sheet.pot }); return; }
      case 'pot': { const mx = this.maxHp(p); if (p.hp <= 0 || p.sheet.pot < 1 || p.hp >= mx) return; p.sheet.pot--; p.hp = Math.min(mx, p.hp + Math.round(mx * items.물약.회복)); this.out({ e: 'heal', id: from, hp: p.hp, max: mx, pot: p.sheet.pot }); return; }
      case 'deal': { if (!a.a) return; const before = this.maxHp(p), no = deal(p.sheet, p.job, p.lv, this.stage, a.a); if (no) { this.out({ e: 'deny', id: from, text: no }); return; } const mx = this.maxHp(p); p.hp = Math.min(mx, p.hp > 0 ? p.hp + Math.max(0, mx - before) : 0); this.tell(p); if (a.a.d === 'buy') questBuy(this, def(a.a.id)!.칸); return; }
      case 'give': { const q = this.ps.get(a.to), i = p.sheet.bag.findIndex(x => x.u === a.u); if (!q || i < 0 || q === p) return; if (q.sheet.bag.length >= items.가방칸) { this.out({ e: 'deny', id: from, text: '친구의 가방이 가득 찼어요' }); return; } const [it] = p.sheet.bag.splice(i, 1), n = add(q.sheet, it.id, it.plus); this.tell(p); this.tell(q); this.out({ e: 'took', u: n.u, to: q.id, id: n.id }); this.out({ e: 'note', text: `${p.name} 님이 ${q.name} 님에게 「${def(it.id)!.이름}」을 주었어요` }); return; }
      case 'take': { const i = this.drops.findIndex(d => d.u === a.u && d.to === from); if (i >= 0) this.collect(this.drops[i]); return; }
      case 'talk': return questTalk(this, String(a.npc));
      case 'grab': return questGrab(this, p, a.i);
      case 'climb': return questClimb(this, p);
      case 'shard': return supShard(this, p, a.i);
      case 'raid': return this.raidAsk(p, a);
      case 'skipIntro': if (this.quest.n === 1) { this.gain(p, levelRow(1).다음까지); p.sheet.gold += 130; this.tell(p); setQuest(this, 2, 0); } return;
      case 'dev': if (isDev) this.dev(p, a.cmd); return;
    }
  }
  leave(id: string) { this.ps.delete(id); for (const m of this.ms.values()) { delete m.threat[id]; if (m.target === id) { m.target = ''; if (!isBoss(m.kind)) { m.st = M.돌아감; m.t = 0; } } } if (this.lobby) { this.lobby.ready = this.lobby.ready.filter(x => x !== id); this.checkReady(); } this.drops = this.drops.filter(d => d.to !== id); if (this.raid) raidGone(this, id); }
  tell(p: Player) { this.out({ e: 'sheet', id: p.id, s: structuredClone(p.sheet) }); }
  tellWorld() { this.out({ e: 'world', stage: this.stage, time: this.time, rate: this.rate, weather: this.weather, pace: this.pace }); }
  setStage(n: number) { this.stage = clampInt(n, 0, 4); this.solid = solids(this.stage); this.tellWorld(); }
  raidView(): RaidView | null { const r = this.raid; return r && { boss: r.boss, hp: Math.round(r.hp), max: r.max, phase: r.phase, st: r.st, t: r.time, who: r.who }; }

  private raidAsk(p: Player, a: Extract<Ask, { q: 'raid' }>) {
    if (a.a === 'enter') { if (this.raid && !this.raid.who.includes(p.id)) raidEnter(this, p); return; }
    if (a.a === 'leave') { if (this.raid) { raidGone(this, p.id); this.out({ e: 'warp', ids: [p.id], x: VILLAGE.x, z: VILLAGE.z - 26 }); } return; }
    if (this.raid) return;
    if (a.a === 'open') { if (this.quest.n < 5) { this.out({ e: 'deny', id: p.id, text: '전송문은 아직 잠들어 있어요' }); return; } if (!this.lobby) this.lobby = { boss: a.boss ?? '고블린 왕', by: p.id, ready: [] }; this.out({ e: 'lobby', l: this.lobby }); }
    else if (a.a === 'close') { this.lobby = null; this.out({ e: 'lobby', l: null }); }
    else if (this.lobby) { this.lobby.ready = this.lobby.ready.filter(x => x !== p.id); if (a.on !== false) this.lobby.ready.push(p.id); this.out({ e: 'lobby', l: this.lobby }); this.checkReady(); }
  }
  private checkReady() { const l = this.lobby; if (!l || !this.ps.size) return; if ([...this.ps.keys()].every(id => l.ready.includes(id))) { this.lobby = null; this.out({ e: 'lobby', l: null }); raidStart(this, l.boss); } }

  private playerHit(p: Player, ids: number[], combo: number, dir: number) {
    if (p.hp <= 0 || !Array.isArray(ids) || !Number.isFinite(dir)) return;
    const c = this.combat, mage = p.job === '마법사', base = skills.마법사기본, mult = (mage ? base.배율 : c.연타배율)[combo] ?? 1, fx = this.stats(p).fx, reach = mage ? base.거리 + 4 : c.검거리 + 3;
    for (const id of ids.slice(0, 40)) { const m = this.ms.get(id); if (!m || m.st === M.쓰러짐) continue;
      if (Math.hypot(m.x - p.x, m.z - p.z) > reach + mon(m.kind).크기) continue;          // 인터넷이 느린 만큼 넉넉하게
      const a = Math.atan2(m.x - p.x, m.z - p.z); this.wound(m, p, mult, turn(dir, a, 0.5), '', combo === 2 ? 1.7 : 1); if (combo === 2 && fx.has('불꽃')) this.burn(m, p, 1); }
    p.boost = false;
  }
  burn(m: Monster, p: Player, k: number) { if (m.kind === '허수아비') return; m.burn = skills.상태.불시간; m.burnD = Math.max(1, this.stats(p).atk * skills.상태.불배율 * k); m.by = p.id; }
  chill(m: Monster, dt: number) { if (isBoss(m.kind) || m.kind === '허수아비') return; m.slow = 0.6; m.cold += dt; if (m.cold > skills.상태.얼어붙는데 && m.ice <= 0) { m.cold = -2; m.ice = skills.상태.얼음시간 * (mon(m.kind).체력배율 > 5 ? 0.5 : 1); } }
  /** 모든 피해는 여기를 지난다 */
  wound(m: Monster, p: Player | null, mult: number, dir: number, how = '', shove = 1, flat = 0) {
    if (m.st === M.쓰러짐) return; const c = this.combat, st = p ? this.stats(p) : null, crit = !!st && !flat && this.rnd() < c.치명타확률 + st.crit, low = p && p.boost && st!.fx.has('왕의기세') ? 2 : 1;
    let d = flat || Math.max(1, Math.round(damage(st!.atk, mult * low * c.피해배율 * (crit ? c.치명타배율 : 1), mon(m.kind).방어력) * (0.94 + this.rnd() * 0.12))); if (p && this.mighty.has(p.id)) d = 99999;
    const push = c.밀리는힘 * mon(m.kind).밀림 * shove; if (push > 0 && !flat) { m.vx = Math.sin(dir) * push; m.vz = Math.cos(dir) * push; }
    if (isBoss(m.kind)) { bossTake(this, m, p, d, crit, dir, how); return; }
    if (m.kind === '허수아비') { m.st = M.맞음; m.t = 0; } else { m.hp = Math.max(0, m.hp - d); if (p) { m.threat[p.id] = (m.threat[p.id] ?? 0) + d; if (!m.target) m.target = p.id; }
      if (m.kind === '보물 고블린' && p) supHit(this, m);
      if (m.hp <= 0) this.die(m, p); else if (!flat && !(m.kind === '뿔멧돼지' && m.st === M.공격) && mon(m.kind).밀림 > 0.25 && m.kind !== '보물 고블린') { m.st = M.맞음; m.t = 0; } else if (!flat && m.st === M.돌아다님) { m.st = m.kind === '보물 고블린' ? M.달아남 : M.알아챔; m.t = 0; } }
    this.out({ e: 'hit', m: m.id, by: p?.id ?? m.by, d, crit, dir, dead: m.st === M.쓰러짐, x: m.x, z: m.z, how: how || undefined });
  }
  private die(m: Monster, p: Player | null) {
    m.st = M.쓰러짐; m.t = 0; const k = mon(m.kind), n = levelRow(m.lv).몬스터경험치 * k.경험치;
    for (const q of this.ps.values()) { this.gain(q, n); const fx = this.stats(q).fx, r = roll(k.종류, q.job, m.lv, fx, this.rnd); this.gold(q, r.gold); for (const id of r.items) this.dropFor(q, id, m.x, m.z); }
    if (p && this.stats(p).fx.has('흡수')) { const mx = this.maxHp(p); p.hp = Math.min(mx, p.hp + mx * 0.03); this.out({ e: 'heal', id: p.id, hp: p.hp, max: mx, pot: p.sheet.pot }); }
    if (m.group >= 0) this.dead.push({ g: m.group, at: this.t + this.combat.다시채움 * (k.종류 === '강한적' ? 2 : 1) }); questKill(this, m); supKill(this, m);
  }
  dropFor(p: Player, id: string, x: number, z: number) { const a = this.rnd() * TAU, r = 0.6 + this.rnd() * 1.2, d: Drop = { u: Math.floor(this.rnd() * 1e9) + 1, to: p.id, id, x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, t: 0 }; this.drops.push(d); this.out({ e: 'drop', d }); }
  private collect(d: Drop) { const p = this.ps.get(d.to); if (!p) return; if (p.sheet.bag.length >= items.가방칸) { if (d.t < 200) { this.out({ e: 'deny', id: p.id, text: '가방이 가득 찼어요' }); return; } } this.drops.splice(this.drops.indexOf(d), 1); if (p.sheet.bag.length < items.가방칸 + 10) add(p.sheet, d.id); this.tell(p); this.out({ e: 'took', u: d.u, to: p.id, id: d.id }); }
  gold(p: Player, n: number) { n = Math.round(n); if (!n) return; p.sheet.gold += n; this.out({ e: 'gold', id: p.id, n, g: p.sheet.gold }); }
  /** 경험치는 나누지 않는다. 뒤처진 친구는 두 배 */
  gain(p: Player, base: number, flat = false) {
    if (p.lv >= MAX_LEVEL) return; const top = Math.max(...[...this.ps.values()].map(q => q.lv)), many = party.사람수경험치[Math.min(this.ps.size, 6) - 1] ?? 1;
    const n = Math.round(base * this.combat.경험치배율 * (flat ? 1 : many) * (top - p.lv >= party.따라잡기차이 ? party.따라잡기배율 : 1)); if (!n) return; p.xp += n; let up = false;
    while (p.lv < MAX_LEVEL && p.xp >= levelRow(p.lv).다음까지) { p.xp -= levelRow(p.lv).다음까지; p.lv++; up = true; }
    let learn: SkillKey[] = []; if (up) { p.hp = this.maxHp(p); learn = openSkills(p.lv, p.sheet); } this.out({ e: 'xp', id: p.id, n, lv: p.lv, xp: p.xp, up, learn: learn.length ? learn : undefined }); if (up) this.tell(p);
  }
  private playerHurt(p: Player, mid: number, ratio = 0) {
    const m = this.ms.get(mid); if (!m || p.hp <= 0 || this.god.has(p.id) || this.t < p.safe) return; const st = this.stats(p); p.boost = false;
    let d = levelRow(m.lv).체력 * (ratio > 0 ? Math.min(1, ratio) : mon(m.kind).공격배율) * this.combat.몬스터공격배율 * 100 / (100 + st.def); if (st.fx.has('버팀') && p.hp < st.hp * 0.35) d *= 0.6; d = Math.max(1, Math.round(d)); p.hp = Math.max(0, p.hp - d); p.safe = this.t + 0.35; p.score.맞음 += d; p.tick = this.t;
    this.out({ e: 'hurt', id: p.id, d, hp: p.hp, max: st.hp }); if (p.hp <= 0) { p.score.쓰러짐++; this.out({ e: 'down', id: p.id }); }
  }
  private dev(p: Player, d: Dev) {
    const tellAll = (t: string) => this.out({ e: 'note', text: `개발자 ${p.name}: ${t}` }), many = this.ps.size > 1; if (this.raid && !['world', 'notice'].includes(d.c)) this.raid.dev = true;
    switch (d.c) {
      case 'spawn': for (let i = 0; i < clampInt(d.n, 1, 60) && this.ms.size < 200; i++) { const a = this.rnd() * TAU, r = 2 + Math.sqrt(this.rnd()) * (2 + d.n * 0.12); if (KINDS.includes(d.kind) && !isBoss(d.kind)) this.spawn(d.kind, d.x + Math.cos(a) * r, d.z + Math.sin(a) * r, clampInt(d.lv, 1, MAX_LEVEL)); } break;
      case 'clear': for (const m of [...this.ms.values()]) if (m.kind !== '허수아비' && !isBoss(m.kind)) this.ms.delete(m.id); break;
      case 'combat': Object.assign(this.combat, d.v); this.out({ e: 'combat', c: this.combat }); break;
      case 'world': if (d.stage !== undefined) this.setStage(d.stage); if (d.time !== undefined) this.time = ((d.time % 1) + 1) % 1; if (d.rate !== undefined) this.rate = d.rate; if (d.weather !== undefined) this.weather = clampInt(d.weather, 0, 2); if (d.pace !== undefined) { this.pace = Math.max(0, Math.min(1, d.pace)); if (many) tellAll(d.pace ? (d.pace < 1 ? '시간을 느리게 했어요' : '시간이 다시 흘러요') : '시간을 멈췄어요'); } this.tellWorld(); break;
      case 'god': if (d.on) this.god.add(p.id); else this.god.delete(p.id); break;
      case 'power': if (d.on) this.mighty.add(p.id); else this.mighty.delete(p.id); break;
      case 'level': p.lv = clampInt(d.lv, 1, MAX_LEVEL); p.xp = 0; for (const k of ['Q', 'E', 'V'] as SkillKey[]) p.sheet.sk[k] = k === 'Q' ? 1 : 0; openSkills(p.lv, p.sheet); p.hp = this.maxHp(p); this.out({ e: 'xp', id: p.id, n: 0, lv: p.lv, xp: 0, up: true }); this.tell(p); break;
      case 'job': if (!JOBS.includes(d.job)) break; p.job = d.job; { const f = fixSheet(null, d.job), old = p.sheet.gear.무기; if (old) p.sheet.bag.push(old); p.sheet.gear.무기 = { ...f.gear.무기!, u: p.sheet.next++ }; } this.tell(p); break;
      case 'healAll': for (const q of this.ps.values()) { q.hp = this.maxHp(q); this.out({ e: 'up', id: q.id }); } if (many) tellAll('모두 살렸어요'); break;
      case 'freeze': this.frozen = d.on; break;
      case 'gold': p.sheet.gold = clampInt(d.n, 0, 9999999); this.tell(p); break;
      case 'item': if (def(d.id)) { add(p.sheet, d.id, clampInt(d.plus, 0, 5)); this.tell(p); } break;
      case 'gift': if (def(d.id)) { for (const q of this.ps.values()) if (q !== p || !many) this.dropFor(q, d.id, q.x, q.z); tellAll(`모두에게 「${def(d.id)!.이름}」을 선물했어요`); } break;
      case 'engrave': { const q = this.ps.get(d.id), g = q?.sheet.gear.무기; if (q && g) { g.mark = q.name.slice(0, 10); this.tell(q); this.out({ e: 'note', text: `${q.name} 님의 무기에 기념 문장을 새겼어요` }); } break; }
      case 'notice': this.out({ e: 'notice', text: String(d.text).slice(0, 80) }); break;
      case 'summon': this.out({ e: 'warp', ids: [...this.ps.keys()].filter(i => i !== p.id), x: p.x, z: p.z }); tellAll('모두를 곁으로 불렀어요'); break;
      case 'sup': supStart(this, d.k, p); break;
      case 'quest': setQuest(this, clampInt(d.n, 1, 6), clampInt(d.s, 0, 3)); break;
      case 'raid': this.lobby = null; this.out({ e: 'lobby', l: null }); raidStart(this, d.boss, clampInt(d.phase, 1, 2)); this.raid!.dev = true; if (many) tellAll('레이드를 시작했어요'); break;
      case 'bossHp': if (this.raid) { this.raid.hp = this.raid.max * Math.max(0.01, Math.min(1, d.k)); this.out({ e: 'raid', st: 'hp', r: this.raidView() }); } break;
      case 'bossOnly': this.bossOnly = d.k; break;
      case 'kick': if (this.ps.has(d.id) && d.id !== p.id) { tellAll(`${this.ps.get(d.id)!.name} 님을 방에서 내보냈어요`); this.out({ e: 'kick', id: d.id }); } break;
    }
  }

  step(dt: number) {
    dt *= this.pace; if (!dt) return; this.t += dt; this.time = (this.time + (dt * this.rate) / (24 * 60)) % 1;
    if (this.dead.length && this.ps.size) { // 보이지 않는 곳에서만 다시 채운다. 사람이 많으면 더 많이
      const want = party.몬스터수배율[Math.min(this.ps.size, 6) - 1];
      this.dead = this.dead.filter(d => { const g = field.무리[d.g]; if (d.at > this.t || (!d.now && (this.t < d.at + 45 || [...this.ms.values()].some(m => m.st !== M.쓰러짐 && Math.hypot(m.x - g.x, m.z - g.z) < 30)) && [...this.ps.values()].some(p => Math.hypot(p.x - g.x, p.z - g.z) < 38))) return true;
        const live = [...this.ms.values()].filter(m => m.group === d.g).length; for (let i = live; i < Math.round(g.수 * (g.종류 === '고블린 대장' ? 1 : want)); i++) this.fromGroup(d.g); return false; }); }
    for (const d of [...this.drops]) { d.t += dt; if (d.t > 75) this.collect(d); }
    for (const p of this.ps.values()) this.rest(p, dt);
    questStep(this); supStep(this, dt); this.zones = this.zones.filter(z => zoneStep(this, z, dt));
    if (this.raid) bossStep(this, this.raid, dt);
    const attackers: Record<string, number> = {}; for (const m of this.ms.values()) if (m.st === M.신호 || m.st === M.공격) attackers[m.target] = (attackers[m.target] ?? 0) + 1;
    const all = [...this.ms.values()], ps = [...this.ps.values()];
    for (const m of all) { if (isBoss(m.kind)) continue; if (m.burn > 0) { m.burn -= dt; const b = Math.floor((m.burn + dt) * 2), n = Math.floor(m.burn * 2); if (b !== n && m.st !== M.쓰러짐) this.wound(m, null, 0, 0, 'burn', 0, Math.max(1, Math.round(m.burnD))); }
      if (this.frozen && m.st !== M.쓰러짐) continue; if (m.group >= 0 && m.st === M.돌아다님 && !ps.some(p => Math.abs(p.x - m.x) < 75 && Math.abs(p.z - m.z) < 75)) continue; this.think(m, dt, all, attackers); }
  }
  /** 마을과 모닥불 곁에서는 쉬면서 낫고 물약이 찬다 */
  private rest(p: Player, dt: number) {
    if (p.hp <= 0) return; const home = Math.hypot(p.x - VILLAGE.x, p.z - VILLAGE.z) < 41, fire = home || field.모닥불.some(f => Math.hypot(p.x - f.x, p.z - f.z) < 5); if (!fire) return;
    if (home && p.sheet.pot < items.물약.처음) { p.sheet.pot = items.물약.처음; this.out({ e: 'heal', id: p.id, hp: p.hp, max: this.maxHp(p), pot: p.sheet.pot }); }
    const mx = this.maxHp(p); if (p.hp < mx && this.t - p.tick > 1) { p.tick = this.t; p.hp = Math.min(mx, p.hp + mx * 0.08); this.out({ e: 'heal', id: p.id, hp: p.hp, max: mx, pot: p.sheet.pot }); } void dt;
  }

  private think(m: Monster, dt: number, all: Monster[], attackers: Record<string, number>) {
    const s = mon(m.kind), c = this.combat;
    if (m.kind !== '허수아비' && m.st !== M.쓰러짐) { m.slow = Math.max(0, m.slow - dt); m.cold = m.slow > 0 ? m.cold : Math.min(0, m.cold + dt); if (m.ice > 0 || m.stun > 0) { m.ice = Math.max(0, m.ice - dt); m.stun = Math.max(0, m.stun - dt); if (m.st === M.신호 || m.st === M.공격) this.set(m, M.틈); const g = Math.exp(-7 * dt); m.x += m.vx * dt; m.z += m.vz * dt; m.vx *= g; m.vz *= g; return this.fix(m, s.크기, all, dt); } }
    const slow = m.slow > 0 ? 1 - skills.상태.느려짐 : 1; m.t += dt * slow;
    // 맞아서 밀리는 힘은 어떤 상태에서든 남는다
    const drag = Math.exp(-7 * dt); m.x += m.vx * dt; m.z += m.vz * dt; m.vx *= drag; m.vz *= drag;
    if (m.kind === '허수아비') { m.x = m.hx; m.z = m.hz; m.vx = m.vz = 0; if (m.st === M.맞음 && m.t > 0.5) m.st = M.돌아다님; return; }
    if (m.st === M.쓰러짐) { if (m.t > 0.9) this.ms.delete(m.id); return; }
    if (m.st === M.맞음) { if (m.t > 0.42) this.set(m, m.target ? M.다가옴 : M.돌아다님); return this.fix(m, s.크기, all, dt); }
    let foe = this.ps.get(m.target); if (foe && foe.hp <= 0) { m.target = ''; foe = undefined; }
    const home = Math.hypot(m.x - m.hx, m.z - m.hz);
    if (foe && m.st !== M.신호 && m.st !== M.공격) { // 가장 많이 때린 사람을 노린다
      let best = m.threat[foe.id] ?? 0; for (const id in m.threat) { const q = this.ps.get(id); if (q && q.hp > 0 && m.threat[id] > best * 1.2) { best = m.threat[id]; m.target = id; foe = q; } } }
    const slimy = m.kind === '슬라임' || m.kind === '황금 슬라임' || m.kind === '거대 슬라임';
    const go = (x: number, z: number, v: number) => { const a = Math.atan2(x - m.x, z - m.z); m.dir = turn(m.dir, a, Math.min(1, dt * 9)); const hop = slimy ? Math.max(0, Math.sin(this.t * (m.kind === '거대 슬라임' ? 4 : 7.5) + m.id)) * 1.7 : 1; const k = v * hop * slow * c.몬스터속도배율 * dt; m.x += Math.sin(m.dir) * k; m.z += Math.cos(m.dir) * k; };
    if (m.kind === '보물 고블린') { supThink(this, m, go); return this.fix(m, s.크기, all, dt); }
    const far = m.group < 0 ? 90 : 34;
    switch (m.st) {
      case M.돌아다님: {
        for (const p of this.ps.values()) if (p.hp > 0 && Math.hypot(p.x - m.x, p.z - m.z) < s.알아챔) { m.target = p.id; m.threat[p.id] ??= 0; this.set(m, M.알아챔); return; }
        if (m.t > 2.5 + (m.id % 5)) { m.t = 0; const a = this.rnd() * TAU, r = this.rnd() * 5; m.wx = m.hx + Math.cos(a) * r; m.wz = m.hz + Math.sin(a) * r; }
        if (Math.hypot(m.wx - m.x, m.wz - m.z) > 0.4) go(m.wx, m.wz, s.속도 * 0.4); break; }
      case M.알아챔: if (foe) m.dir = turn(m.dir, Math.atan2(foe.x - m.x, foe.z - m.z), Math.min(1, dt * 12)); if (m.t > 0.45) this.set(m, m.kind === '황금 슬라임' && this.rnd() < 0.7 ? M.달아남 : M.다가옴); break;
      case M.달아남: { if (!foe || m.t > 5) { this.set(m, M.다가옴); break; } const a = Math.atan2(m.x - foe.x, m.z - foe.z) + Math.sin(this.t * 2 + m.id) * 0.5; go(m.x + Math.sin(a) * 4, m.z + Math.cos(a) * 4, s.속도); break; }
      case M.다가옴: {
        if (!foe || home > far) { m.target = ''; m.threat = {}; this.set(m, M.돌아감); break; }
        // 고블린은 혼자 남아 다치면 겁먹고 달아난다
        if (m.kind === '고블린' && m.hp < m.max * 0.35 && m.cold === 0 && this.rnd() < 0.012) { this.set(m, M.달아남); m.t = 2.8; break; }
        const d = Math.hypot(foe.x - m.x, foe.z - m.z), free = (attackers[foe.id] ?? 0) < c.동시공격;
        if (d < s.사거리 * (m.kind === '뿔멧돼지' ? 1 : 0.92) && free && (m.kind !== '뿔멧돼지' || d > 2.5 || m.t > 1.5)) { attackers[foe.id] = (attackers[foe.id] ?? 0) + 1; m.aim = Math.atan2(foe.x - m.x, foe.z - m.z); this.set(m, M.신호); break; }
        // 자리가 없으면 둘러싸고 기회를 본다
        const ring = free ? Math.max(s.크기 + 0.7, Math.min(1.3, s.사거리 * 0.85)) : 3.6 + (m.id % 3) * 0.7, a = Math.atan2(m.x - foe.x, m.z - foe.z) + (free ? 0 : Math.sin(this.t * 0.6 + m.id * 2) * 0.35);
        const tx = foe.x + Math.sin(a) * ring, tz = foe.z + Math.cos(a) * ring; if (Math.hypot(tx - m.x, tz - m.z) > 0.25) go(tx, tz, s.속도); else m.dir = turn(m.dir, a + Math.PI, Math.min(1, dt * 8)); break; }
      case M.신호: m.dir = turn(m.dir, m.aim, Math.min(1, dt * 14)); if (m.t > s.신호) { m.hitDone = false; this.set(m, M.공격); } break;
      case M.공격: {
        if (m.kind === '뿔멧돼지') { m.x += Math.sin(m.aim) * 11 * dt; m.z += Math.cos(m.aim) * 11 * dt; const b = { x: m.x, z: m.z }; this.fix(m, s.크기, all, dt, false);
          if (!m.hitDone && this.strike(m, m.x + Math.sin(m.aim) * 0.7, m.z + Math.cos(m.aim) * 0.7, 1.15)) m.hitDone = true;
          if (Math.hypot(b.x - m.x, b.z - m.z) > 0.08) { this.out({ e: 'boom', x: m.x, z: m.z, r: 1.6, k: '쿵' }); this.set(m, M.틈); m.t = -1.4; break; }  // 벽에 부딪히면 오래 넘어져 있다
          if (m.t > 1.05) this.set(m, M.틈); return; }
        const big = m.kind === '거대 슬라임', chief = m.kind === '고블린 대장', lunge = big ? 7 : slimy ? 5.2 : 3, at = big ? 0.42 : chief ? 0.2 : 0.14; if (m.t < (big ? 0.4 : 0.22)) { m.x += Math.sin(m.aim) * lunge * dt; m.z += Math.cos(m.aim) * lunge * dt; }
        if (!m.hitDone && m.t > at) { m.hitDone = true; const q = big ? 0.6 : chief ? 1.5 : 0.75; this.strike(m, m.x + Math.sin(m.aim) * q, m.z + Math.cos(m.aim) * q, big ? 3.4 : chief ? 2.1 : 1.05); if (big || chief) this.out({ e: 'boom', x: m.x + Math.sin(m.aim) * q, z: m.z + Math.cos(m.aim) * q, r: big ? 3.4 : 2.1, k: '쿵' }); }
        if (m.t > at + 0.21) this.set(m, M.틈); break; }
      case M.틈: if (m.t > s.틈) this.set(m, M.다가옴); break;
      case M.돌아감: m.hp = Math.min(m.max, m.hp + m.max * 0.5 * dt); if (home < 1.5 || m.t > 12) this.set(m, M.돌아다님); else go(m.hx, m.hz, s.속도 * 1.4); break;
    }
    this.fix(m, s.크기, all, dt);
  }
  set(m: Monster, st: number) { m.st = st; m.t = 0; }
  /** 때리는 자리를 알린다. 실제로 피했는지는 맞는 사람의 화면에서 정한다(느린 인터넷에서도 억울하지 않게) */
  strike(m: Monster, x: number, z: number, r: number, d = 0) {
    const to = [...this.ps.values()].filter(p => p.hp > 0 && Math.hypot(p.x - x, p.z - z) < r + 2.2).map(p => p.id);
    if (to.length) this.out({ e: 'strike', m: m.id, x, z, r, d, to }); return to.some(id => { const p = this.ps.get(id)!; return Math.hypot(p.x - x, p.z - z) < r + 0.4; });
  }
  fix(m: Monster, r: number, all: Monster[], dt: number, crowd = true) {
    if (crowd) for (const o of all) { if (o === m || o.st === M.쓰러짐) continue; const dx = m.x - o.x, dz = m.z - o.z, need = (r + mon(o.kind).크기) * 0.95; if (Math.abs(dx) > need || Math.abs(dz) > need) continue; const d2 = dx * dx + dz * dz; if (d2 < need * need && d2 > 1e-6) { const d = Math.sqrt(d2), k = ((need - d) / d) * Math.min(1, dt * 10) * 0.5; m.x += dx * k; m.z += dz * k; } }
    if (crowd && m.st !== M.공격) for (const q of this.ps.values()) { if (q.hp <= 0) continue; const dx = m.x - q.x, dz = m.z - q.z, d = Math.hypot(dx, dz), need = r + 0.85; if (d < need && d > 1e-3) { const k = ((need - d) / d) * Math.min(1, dt * 14); m.x += dx * k; m.z += dz * k; } } // 사람과 겹치지 않게
    const p = collide(m.x, m.z, r * 0.8, this.solid); m.x = p.x; m.z = p.z;
  }
  /** 싸움터(레이드장)에 있는 사람 */
  fighters() { return [...this.ps.values()].filter(p => this.raid?.who.includes(p.id) && inArena(p.x)); }
  drain() { const e = this.events; this.events = []; return e; }
}
export { ARENA, KINDS, maxHp };
