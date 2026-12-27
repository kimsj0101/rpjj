// 큰길 퀘스트. 파티가 함께 받고 함께 나아간다. 이야기는 data/quests.json에 있다.
import { field, quests } from './data';
import { def } from './sheet';
import { MILL, START } from './terrain';
import { M, type Monster, type Player, type World } from './world';
/** n번째 퀘스트(1부터)의 s번째 할 일(0부터), 지금까지 c개 */
export interface Quest { n: number; s: number; c: number }
export interface Todo { 종류: string; 대상: string | string[]; 수?: number; 글: string; 곳?: { x: number; z: number }; 사람?: string; 레벨?: number; 사냥터?: { x: number; z: number; 대상: string[] }; 경험치: number; 돈: number }
export const LAST = quests.큰길.length;
export const todo = (q: Quest): Todo | null => (quests.큰길[q.n - 1]?.할일[q.s] as Todo | undefined) ?? null;
const is = (t: Todo | null, k: string, v?: string): t is Todo => !!t && t.종류 === k && (v === undefined || t.대상 === v || (Array.isArray(t.대상) && t.대상.includes(v)));
export function setQuest(w: World, n: number, s: number, did?: string, done?: string) {
  w.quest = { n, s, c: 0 }; const t = todo(w.quest); w.sacks = is(t, '줍기') ? quests.곡식자루.map((_, i) => i) : []; w.out({ e: 'quest', q: w.quest, did, done }); w.out({ e: 'sacks', on: w.sacks });
  if (n >= 3 && w.supAt > 1e8) w.supAt = 200; if (is(t, '사기') && [...w.ps.values()].some(p => (def(p.sheet.gear.무기?.id ?? '')?.공격 ?? 0) > 0)) advance(w);
}
export function questJoin(w: World, pr?: { n: number; s: number; c: number; stage: number }) {
  if (!pr) return; const n = Math.max(1, Math.min(LAST + 1, Math.round(+pr.n || 1))), s = Math.max(0, Math.min((quests.큰길[n - 1]?.할일.length ?? 1) - 1, Math.round(+pr.s || 0))); if (+pr.stage) w.setStage(pr.stage); setQuest(w, n, s); if (w.quest.n === n && w.quest.s === s) w.quest.c = Math.max(0, Math.min((todo(w.quest)?.수 ?? 1) - 1, Math.round(+pr.c || 0)));
}
export function advance(w: World) {
  const t = todo(w.quest); if (!t) return; for (const p of w.ps.values()) { w.gain(p, t.경험치, true); w.gold(p, t.돈); } const q = quests.큰길[w.quest.n - 1], end = w.quest.s + 1 >= q.할일.length; if (end) setQuest(w, w.quest.n + 1, 0, t.글, q.이름); else setQuest(w, w.quest.n, w.quest.s + 1, t.글);
}
const count = (w: World, t: Todo) => { w.quest.c++; if (w.quest.c >= (t.수 ?? 1)) advance(w); else w.out({ e: 'quest', q: w.quest }); };
export function questKill(w: World, m: Monster) { const t = todo(w.quest); if (is(t, '잡기', m.kind)) count(w, t); }
export function questTalk(w: World, npc: string) { const t = todo(w.quest); if (is(t, '말하기', npc)) advance(w); }
export function questBuy(w: World, slot: string) { const t = todo(w.quest); if (is(t, '사기', slot)) advance(w); }
export function questGrab(w: World, p: Player, i: number) { const t = todo(w.quest), s = quests.곡식자루[i]; if (!is(t, '줍기') || !s || !w.sacks.includes(i) || Math.hypot(p.x - s.x, p.z - s.z) > 4.5) return; w.sacks = w.sacks.filter(k => k !== i); w.out({ e: 'sacks', on: w.sacks }); count(w, t); }
export function questClimb(w: World, p: Player) { const t = todo(w.quest); if (!is(t, '오르기') || Math.hypot(p.x - MILL.x, p.z - MILL.z) > 8) return; w.out({ e: 'scene', k: '풍차위', ids: [...w.ps.values()].filter(q => Math.hypot(q.x - MILL.x, q.z - MILL.z) < 60).map(q => q.id) }); advance(w); }
export function questRaid(w: World, boss: string) { const t = todo(w.quest); if (is(t, '레이드', boss)) advance(w); }
/** 처음 언덕을 내려오면 슬라임 떼가 밀밭에서 튀어나온다 */
/** 지금 사냥할 곳과 상대. 레이드 앞에서 레벨이 모자라면 힘을 기를 사냥터 */
export function huntAt(q: Quest, lv: number): { x: number; z: number; 대상: string[] } | null { const t = todo(q); if (t?.종류 === '잡기' && t.곳) return { ...t.곳, 대상: [t.대상].flat() }; return t?.사냥터 && (t.레벨 ?? 0) > lv ? t.사냥터 : null; }
/** 잡아야 할 상대가 그 근처에 하나도 없으면(먼저 다 잡아 버렸으면) 사람이 곁에 있어도 곧 다시 나온다 */
function restock(w: World) {
  if (!w.dead.length) return; const o = huntAt(w.quest, Math.min(...[...w.ps.values()].map(p => p.lv))); if (!o) return; for (const m of w.ms.values()) if (m.st !== M.쓰러짐 && o.대상.includes(m.kind) && Math.hypot(m.x - o.x, m.z - o.z) < quests.다시부르기.둘레) return;
  for (const d of w.dead) { const g = field.무리[d.g]; if (!d.now && o.대상.includes(g.종류) && Math.hypot(g.x - o.x, g.z - o.z) < quests.다시부르기.둘레) { d.now = true; d.at = Math.min(d.at, w.t + quests.다시부르기.기다림); } }
}
export function questStep(w: World) {
  restock(w);
  if (w.ambush || w.quest.n !== 1 || w.quest.s !== 0) return; for (const p of w.ps.values()) if (p.x < 200 && p.z < START.z - 17 && p.z > 0) { w.ambush = true; const d = Math.atan2(5 - p.x, 50 - p.z); for (let i = 0; i < 6; i++) { const a = d + (i - 2.5) * 0.42, r = 7.5 + (i % 2) * 2, m = w.spawn('슬라임', p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 1); m.target = p.id; m.threat[p.id] = 0; m.st = M.알아챔; m.t = -0.35 - i * 0.12; m.dir = a + Math.PI; } w.out({ e: 'scene', k: '첫슬라임', ids: [p.id] }); return; }
}
