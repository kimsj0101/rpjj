// data/ 폴더의 숫자를 규칙에서 쓰기 좋게 꺼내는 곳
import levels from '../../data/levels.json';
import jobs from '../../data/jobs.json';
import monsters from '../../data/monsters.json';
import combat from '../../data/combat.json';
import party from '../../data/party.json';
import field from '../../data/field.json';
import village from '../../data/village.json';
import quests from '../../data/quests.json';
import surprise from '../../data/surprise.json';
import king from '../../data/bosses/goblin-king.json';

export const JOBS = ['검사', '궁수', '마법사', '도적', '치유사'] as const;
export type Job = (typeof JOBS)[number];
export const KINDS = ['슬라임', '고블린', '뿔멧돼지', '허수아비', '고블린 대장', '황금 슬라임', '보물 고블린', '거대 슬라임', '거대 멧돼지', '고블린 왕'] as const;
export type Kind = (typeof KINDS)[number];
export type Combat = Omit<typeof combat, '설명'>;
export const defaultCombat = (): Combat => { const { 설명: _, ...c } = structuredClone(combat); return c; };
export { party, field, village, jobs, quests, surprise, king };
export const BOSSES = { '고블린 왕': king } as const; export type BossName = keyof typeof BOSSES;

type Row = (typeof levels)['표'][number];
export const MAX_LEVEL = levels.최고레벨;
/** 표에 없는 레벨은 앞뒤 값 사이를 같은 비율로 채운다 */
export function levelRow(level: number): Row {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.round(level))), t = levels.표;
  const i = t.findIndex(r => r.레벨 >= lv), b = t[i];
  if (b.레벨 === lv) return b;
  const a = t[i - 1], k = (lv - a.레벨) / (b.레벨 - a.레벨);
  const mix = (x: number, y: number) => Math.round(x * Math.pow((y || x * 1.35) / x, k));
  return { 레벨: lv, 체력: mix(a.체력, b.체력), 공격력: mix(a.공격력, b.공격력), 몬스터체력: mix(a.몬스터체력, b.몬스터체력),
    몬스터경험치: mix(a.몬스터경험치, b.몬스터경험치), 다음까지: mix(a.다음까지, b.다음까지) };
}
export const maxHp = (job: Job, level: number) => Math.round(levelRow(level).체력 * jobs[job].체력배율);
export const attackPower = (job: Job, level: number) => levelRow(level).공격력 * jobs[job].공격력배율;

type Mon = { 체력배율: number; 공격배율: number; 방어력: number; 속도: number; 크기: number; 알아챔: number; 사거리: number; 신호: number; 틈: number; 밀림: number; 경험치: number; 종류: string };
const dummy: Mon = { 체력배율: 1e6, 공격배율: 0, 방어력: 0, 속도: 0, 크기: 0.5, 알아챔: 0, 사거리: 0, 신호: 1, 틈: 1, 밀림: 0, 경험치: 0, 종류: '' };
export const mon = (k: Kind): Mon => (k === '허수아비' ? dummy : monsters[k]);
export const monsterHp = (k: Kind, level: number, c: Combat) => Math.round(levelRow(level).몬스터체력 * mon(k).체력배율 * c.몬스터체력배율);
/** 피해 = 공격력 × 기술 배율 × 100 ÷ (100 + 방어력) */
export const damage = (atk: number, mult: number, def: number) => (atk * mult * 100) / (100 + def);
