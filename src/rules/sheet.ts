// 캐릭터 한 장: 돈, 기술 점수, 장비, 가방. 화면을 모르는 순수한 계산만 있다.
import items from '../../data/items.json';
import skills from '../../data/skills.json';
import drops from '../../data/drops.json';
import { attackPower, type Job, JOBS, levelRow, maxHp, MAX_LEVEL } from './data';
export { items, skills, drops };
export type Slot = '무기' | '갑옷' | '장신구'; export const SLOTS: Slot[] = ['무기', '갑옷', '장신구'];
export type Grade = '보통' | '고급' | '희귀' | '전설'; export const GRADES: Grade[] = ['보통', '고급', '희귀', '전설'];
export interface ItemDef { id: string; 이름: string; 칸: Slot; 직업?: Job; 등급: Grade; 레벨: number; 공격?: number; 방어?: number; 체력?: number; 치명?: number; 속도?: number; 효과?: string; 효과글?: string; 모습: number; 값: number; 떨어짐: string[]; 글: string }
/** mark: 개발자가 새겨 준 기념 이름. 모습만 특별하고 능력은 같다 */
export interface Item { u: number; id: string; plus: number; lock?: boolean; mark?: string }
export type SkillKey = 'Q' | 'E' | 'V'; export const SKILL_KEYS: SkillKey[] = ['Q', 'E', 'V'];
export interface Sheet { gold: number; sk: Record<SkillKey, number>; gear: Record<Slot, Item | null>; bag: Item[]; pot: number; wins: Record<string, number>; pick: number; next: number }
const LIST = items.목록 as ItemDef[], MAP = new Map(LIST.map(i => [i.id, i]));
export const def = (id: string): ItemDef | undefined => MAP.get(id);
export const allItems = LIST;
export const START_JOBS: Job[] = ['검사', '마법사'];

export const add = (s: Sheet, id: string, plus = 0): Item => { const it = { u: s.next++, id, plus }; s.bag.push(it); return it; };
export function newSheet(job: Job): Sheet {
  const s: Sheet = { gold: items.처음돈, sk: { Q: 1, E: 0, V: 0 }, gear: { 무기: null, 갑옷: null, 장신구: null }, bag: [], pot: items.물약.처음, wins: {}, pick: 0, next: 1 };
  const w = LIST.find(i => i.칸 === '무기' && i.직업 === job && i.모습 === 0) ?? LIST[0]; s.gear.무기 = { u: s.next++, id: w.id, plus: 0 }; s.gear.갑옷 = { u: s.next++, id: '옷0', plus: 0 }; return s;
}
const num = (v: unknown, a: number, b: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
/** 깨진 저장이나 이상한 값이 와도 쓸 수 있는 모양으로 고친다 */
export function fixSheet(x: unknown, job: Job): Sheet {
  const o = newSheet(job), s = (x && typeof x === 'object' ? x : {}) as Partial<Sheet>, seen = new Set<number>(); let top = 0;
  const item = (i: unknown): Item | null => { const q = i as Item; if (!q || typeof q !== 'object' || !MAP.has(q.id)) return null; let u = num(q.u, 1, 1e9, 0); while (!u || seen.has(u)) u = ++top + 100000; seen.add(u); top = Math.max(top, u % 100000); return { u, id: q.id, plus: num(q.plus, 0, items.강화.최고, 0), ...(q.lock ? { lock: true } : {}), ...(typeof q.mark === 'string' && q.mark ? { mark: q.mark.replace(/[<>\u0000-\u001f]/g, '').slice(0, 10) } : {}) }; };
  o.gold = num(s.gold, 0, 99999999, items.처음돈); o.pot = num(s.pot, 0, items.물약.최고, items.물약.처음); o.pick = num(s.pick, 0, 99, 0);
  for (const k of SKILL_KEYS) o.sk[k] = num(s.sk?.[k], k === 'Q' ? 1 : 0, skills.최고단계, k === 'Q' ? 1 : 0);
  if (s.gear && typeof s.gear === 'object') for (const k of SLOTS) { const it = item(s.gear[k]); if (it && def(it.id)!.칸 === k) o.gear[k] = it; else if (!it && k === '장신구') o.gear[k] = null; }
  if (Array.isArray(s.bag)) o.bag = s.bag.map(item).filter((i): i is Item => !!i).slice(0, items.가방칸 + 20);
  if (s.wins && typeof s.wins === 'object') for (const [k, v] of Object.entries(s.wins).slice(0, 20)) o.wins[k.slice(0, 20)] = num(v, 0, 99999, 0);
  o.next = Math.max(num(s.next, 1, 1e9, 1), ...[...seen].map(u => u + 1)); return o;
}
export interface Stats { atk: number; def: number; hp: number; crit: number; speed: number; fx: Set<string> }
const up = (i: Item) => 1 + i.plus * items.강화.하나당;
/** 장비 하나의 숫자. 강화하면 하나당 7%씩 좋아진다(공격은 조금 더 얹는다) */
export function itemStats(i: Item) { const d = def(i.id)!, k = up(i); return { 공격: +(((d.공격 ?? 0) + (d.칸 === '무기' ? i.plus * 0.5 : 0)) * k).toFixed(1), 방어: Math.round((d.방어 ?? 0) * k + (d.칸 === '갑옷' ? i.plus : 0)), 체력: Math.round((d.체력 ?? 0) * k + (d.칸 !== '무기' ? i.plus * 2 : 0)), 치명: d.치명 ?? 0, 속도: d.속도 ?? 0 }; }
export function stats(job: Job, level: number, s: Sheet): Stats {
  const o: Stats = { atk: attackPower(job, level), def: 0, hp: maxHp(job, level), crit: 0, speed: 0, fx: new Set() };
  for (const k of SLOTS) { const it = s.gear[k]; if (!it) continue; const q = itemStats(it), d = def(it.id)!; o.atk += q.공격; o.def += q.방어; o.hp += q.체력; o.crit += q.치명 / 100; o.speed += q.속도 / 100; if (d.효과) o.fx.add(d.효과); } return o;
}
/** 전투력: 능력치와 장비를 한 숫자로 */
export function power(job: Job, level: number, s: Sheet) { const t = stats(job, level, s); return Math.round(t.atk * 14 + t.hp * 0.7 + t.def * 5 + t.crit * 260 + t.speed * 160 + (s.sk.Q + s.sk.E + s.sk.V) * 8); }
/** 이 장비로 바꾸면 전투력이 얼마나 달라지나 */
export function better(job: Job, level: number, s: Sheet, it: Item) { const d = def(it.id)!; if (d.직업 && d.직업 !== job) return -1; const n = { ...s, gear: { ...s.gear, [d.칸]: it } }; return power(job, level, n) - power(job, level, s); }
export const points = (level: number, s: Sheet) => Math.max(0, level - 1 - ((s.sk.Q - 1) + Math.max(0, s.sk.E - 1) + Math.max(0, s.sk.V - 1)));
/** 레벨이 되면 새 기술은 저절로 열린다 */
export function openSkills(level: number, s: Sheet) { const o: SkillKey[] = []; for (const k of SKILL_KEYS) if (level >= skills.열리는레벨[k] && s.sk[k] < 1) { s.sk[k] = 1; o.push(k); } return o; }
export const sellPrice = (i: Item) => { const d = def(i.id)!, base = d.값 || { 보통: 60, 고급: 190, 희귀: 520, 전설: 1500 }[d.등급]; return Math.max(4, Math.round(base * items.파는값비율 * (1 + i.plus * 0.3))); };
export const upCost = (i: Item) => (i.plus >= items.강화.최고 ? 0 : Math.round(items.강화.값[i.plus] * (def(i.id)!.칸 === '무기' ? 1 : 0.8)));
export const shopList = (npc: string, stage: number): string[] => { const s = (items.상점 as Record<string, Record<string, string[]>>)[npc]; if (!s) return []; const k = Object.keys(s).filter(n => +n <= stage).sort((a, b) => +b - +a)[0]; return k === undefined ? [] : s[k]; };

export type Deal = { d: 'buy'; npc: string; id: string } | { d: 'pot' } | { d: 'sell'; u: number } | { d: 'sellAll' } | { d: 'lock'; u: number } | { d: 'equip'; u: number } | { d: 'off'; slot: Slot } | { d: 'up'; u: number } | { d: 'skill'; k: SkillKey } | { d: 'reset' } | { d: 'pick'; id: string };
/** 사고팔고 바꾸기. 되면 빈 글, 안 되면 이유 */
export function deal(s: Sheet, job: Job, level: number, stage: number, a: Deal): string {
  const find = (u: number) => s.bag.find(i => i.u === u), any = (u: number) => find(u) ?? SLOTS.map(k => s.gear[k]).find(i => i?.u === u);
  switch (a.d) {
    case 'buy': { const d = def(a.id); if (!d || !shopList(a.npc, stage).includes(a.id)) return '지금은 팔지 않아요'; if (s.gold < d.값) return '돈이 모자라요'; if (s.bag.length >= items.가방칸) return '가방이 가득 찼어요'; s.gold -= d.값; const it = add(s, a.id); if ((!d.직업 || d.직업 === job) && level >= d.레벨 && better(job, level, s, it) > 0) deal(s, job, level, stage, { d: 'equip', u: it.u }); return ''; }
    case 'pot': if (s.pot >= items.물약.최고) return '더 들 수 없어요'; if (s.gold < items.물약.값) return '돈이 모자라요'; s.gold -= items.물약.값; s.pot++; return '';
    case 'sell': { const i = find(a.u); if (!i) return '없는 물건이에요'; if (i.lock) return '잠가 둔 물건이에요'; s.gold += sellPrice(i); s.bag.splice(s.bag.indexOf(i), 1); return ''; }
    case 'sellAll': { const out = s.bag.filter(i => !i.lock && ['보통', '고급'].includes(def(i.id)!.등급) && better(job, level, s, i) <= 0); if (!out.length) return '팔 물건이 없어요'; for (const i of out) s.gold += sellPrice(i); s.bag = s.bag.filter(i => !out.includes(i)); return ''; }
    case 'lock': { const i = any(a.u); if (!i) return '없는 물건이에요'; if (i.lock) delete i.lock; else i.lock = true; return ''; }
    case 'equip': { const i = find(a.u); if (!i) return '없는 물건이에요'; const d = def(i.id)!; if (d.직업 && d.직업 !== job) return `${d.직업}만 쓸 수 있어요`; if (level < d.레벨) return `${d.레벨}레벨부터 쓸 수 있어요`; const old = s.gear[d.칸], at = s.bag.indexOf(i); if (old) s.bag[at] = old; else s.bag.splice(at, 1); s.gear[d.칸] = i; return ''; }
    case 'off': { const i = s.gear[a.slot]; if (!i || a.slot !== '장신구') return '벗을 수 없어요'; if (s.bag.length >= items.가방칸) return '가방이 가득 찼어요'; s.bag.push(i); s.gear[a.slot] = null; return ''; }
    case 'up': { const i = any(a.u); if (!i) return '없는 물건이에요'; const c = upCost(i); if (!c) return '더 강화할 수 없어요'; if (s.gold < c) return '돈이 모자라요'; s.gold -= c; i.plus++; return ''; }
    case 'skill': { if (s.sk[a.k] < 1) return '아직 배우지 않았어요'; if (s.sk[a.k] >= skills.최고단계) return '끝까지 올렸어요'; if (points(level, s) < 1) return '기술 점수가 없어요'; s.sk[a.k]++; return ''; }
    case 'reset': for (const k of SKILL_KEYS) s.sk[k] = Math.min(1, s.sk[k]); return '';
    case 'pick': { const d = def(a.id); if (s.pick < 1 || !d || d.등급 !== '전설') return '아직 고를 수 없어요'; s.pick--; add(s, a.id); return ''; }
  }
}
type Table = { 돈배율: number; 보통: number; 고급: number; 희귀: number; 전설: number };
/** 각자 따로 굴린다 */
export function roll(table: string, job: Job, level: number, fx: Set<string>, rnd: () => number): { gold: number; items: string[] } {
  const t = (drops as unknown as Record<string, Table>)[table]; if (!t) return { gold: 0, items: [] };
  const gold = Math.max(1, Math.round((drops.돈바탕 + drops.돈더하기 * level) * t.돈배율 * (0.8 + rnd() * 0.4) * (fx.has('행운') ? 1.25 : 1))), out: string[] = [];
  const pick = (g: Grade) => { const all = LIST.filter(i => i.등급 === g && i.떨어짐.includes(table)); if (!all.length) return; const own = all.filter(i => !i.직업 || i.직업 === job), other = all.filter(i => i.직업 && i.직업 !== job && JOBS.includes(i.직업)), from = other.length && rnd() > drops.자기직업 ? other : own.length ? own : all; out.push(from[Math.floor(rnd() * from.length)].id); };
  if (table === '고블린왕') { pick('희귀'); if (rnd() < t.전설) pick('전설'); } else { const r = rnd(); let a = 0; for (const g of ['전설', '희귀', '고급', '보통'] as Grade[]) { a += t[g]; if (r < a) { pick(g); break; } } }
  return { gold, items: out };
}
export { levelRow, MAX_LEVEL };
