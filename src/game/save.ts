// 캐릭터 저장: 자리 세 개, 늘 두 벌. 하나가 깨지면 다른 하나로 연다.
import { type Job, JOBS, MAX_LEVEL } from '../rules/data';
import { fixSheet, newSheet, type Sheet } from '../rules/sheet';
import { LAST } from '../rules/quest';
import type { Progress } from '../net/session';
import { del, get, put } from './db';
export interface Char { v: 1; name: string; job: Job; color: string; head: number; lv: number; xp: number; sheet: Sheet; progress: Progress; x: number; z: number; place: string; fires: number[]; combos: string[]; seen: string[]; at: number; made: number; dev?: boolean; dress?: boolean }
export const SLOTS = [1, 2, 3] as const;
const num = (v: unknown, a: number, b: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map(x => x.slice(0, 40)).slice(0, 200) : []);
export const cleanName = (s: string) => s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 10);
export function fixChar(x: unknown): Char | null {
  if (!x || typeof x !== 'object') return null; const o = x as Partial<Char>; if (!JOBS.includes(o.job as Job)) return null; const job = o.job as Job, p = (o.progress ?? {}) as Partial<Progress>;
  return { v: 1, name: cleanName(String(o.name ?? '')) || '모험가', job, color: /^#[0-9a-f]{6}$/i.test(String(o.color)) ? o.color! : '#a8262e', head: Math.round(num(o.head, 0, 2, 0)), lv: Math.round(num(o.lv, 1, MAX_LEVEL, 1)), xp: Math.round(num(o.xp, 0, 1e7, 0)), sheet: fixSheet(o.sheet, job), progress: { n: Math.round(num(p.n, 1, LAST + 1, 1)), s: Math.round(num(p.s, 0, 9, 0)), c: Math.round(num(p.c, 0, 99, 0)), stage: Math.round(num(p.stage, 0, 4, 0)) }, x: num(o.x, -190, 190, -8), z: num(o.z, -190, 190, 92), place: String(o.place ?? '시작 언덕').slice(0, 20), fires: Array.isArray(o.fires) ? o.fires.filter(n => Number.isInteger(n) && n >= 0 && n < 20) : [], combos: texts(o.combos), seen: texts(o.seen), at: num(o.at, 0, 1e14, 0), made: num(o.made, 0, 1e14, 0), ...(o.dev ? { dev: true } : {}), ...(o.dress ? { dress: true } : {}) };
}
export const newChar = (name: string, job: Job, color: string, head: number): Char => ({ v: 1, name, job, color, head, lv: 1, xp: 0, sheet: newSheet(job), progress: { n: 1, s: 0, c: 0, stage: 0 }, x: -8, z: 92, place: '시작 언덕', fires: [], combos: [], seen: [], at: Date.now(), made: Date.now() });
const key = (slot: number, dev = false) => `${dev ? 'dev' : 'char'}${slot}`;
export async function load(slot: number, dev = false): Promise<{ c: Char | null; saved: boolean }> { const [a, b] = await Promise.all([get(key(slot, dev) + 'a'), get(key(slot, dev) + 'b')]), xs = [a, b].map(v => { try { return fixChar(v); } catch { return null; } }).filter((c): c is Char => !!c).sort((p, q) => q.at - p.at); return { c: xs[0] ?? null, saved: !!(a || b) && !xs.length }; }
let turn = 0;
export async function save(slot: number, c: Char, dev = false) { c.at = Date.now(); const k = key(slot, dev); turn ^= 1; return put(k + (turn ? 'a' : 'b'), structuredClone(c)); }
export async function erase(slot: number) { for (const d of [false, true]) for (const s of ['a', 'b']) await del(key(slot, d) + s); }
/** 자기보다 앞선 방에서 놀아도 내 진행이 뒤로 가지 않게, 더 멀리 간 쪽을 남긴다 */
export function further(a: Progress, b: Progress): Progress { const v = (p: Progress) => p.n * 10000 + p.s * 100 + p.c, m = v(a) >= v(b) ? a : b; return { n: m.n, s: m.s, c: m.c, stage: Math.max(a.stage, b.stage) }; }
export async function exportFile() { const out: Record<string, Char> = {}; for (const s of SLOTS) { const { c } = await load(s); if (c) out[s] = c; } return new Blob([JSON.stringify({ RPJJ: 1, 때: new Date().toISOString(), 캐릭터: out }, null, 1)], { type: 'application/json' }); }
export async function readFile(f: File): Promise<Record<number, Char>> { if (f.size > 4e6) throw new Error('너무 큰 파일'); const j = JSON.parse(await f.text()) as { RPJJ?: number; 캐릭터?: Record<string, unknown> }, o: Record<number, Char> = {}; if (!j.RPJJ || !j.캐릭터) throw new Error('RPJJ 저장 파일이 아님'); for (const s of SLOTS) { const c = fixChar(j.캐릭터[s]); if (c) o[s] = c; } return o; }
export const download = (b: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
