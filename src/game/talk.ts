// 마을 사람이 지금 할 말을 고른다. 글은 data/talk.json에 있다.
import talk from '../../data/talk.json';
import type { Quest } from '../rules/quest';
interface Line { 퀘스트?: string; 단계?: number; 레벨이상?: number; 등급?: string; 친구?: number; 밤?: boolean; 말: string[] }
const turn = new Map<string, number>();
export const scenes = talk.문장;
export function pickTalk(who: string, o: { q: Quest; stage: number; lv: number; grade: string; people: number; night: boolean; name: string; friend: string }): string[] {
  const all = ((talk as unknown as Record<string, Line[]>)[who] ?? []).filter(l => { if (l.퀘스트) { const [n, s] = l.퀘스트.split('.'); if (+n !== o.q.n || (s !== undefined && +s !== o.q.s)) return false; } if (l.단계 !== undefined && o.stage < l.단계) return false; if (l.레벨이상 && o.lv < l.레벨이상) return false; if (l.등급 && l.등급 !== o.grade) return false; if (l.친구 && o.people < l.친구) return false; return !(l.밤 && !o.night); });
  if (!all.length) return ['…']; const main = all.find(l => l.퀘스트); if (main) return say(main, o); // 큰길 이야기가 먼저다
  const n = turn.get(who) ?? 0; turn.set(who, n + 1); return say(all[n % all.length], o);
}
const say = (l: Line, o: { name: string; friend: string }) => l.말.map(t => t.replaceAll('{이름}', o.name).replaceAll('{친구}', o.friend));
