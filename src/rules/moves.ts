// 검사 3연타의 박자(초). 맞는 순간은 실제 동작에서 손이 가장 빠른 때에 맞췄다.
export const COMBO = [
  { clip: 'swordA', rest: 'swordARec', rate: 0.98, hit: 0.23, next: 0.4, end: 0.44, turn: 1 },
  { clip: 'swordB', rest: 'swordBRec', rate: 1.0, hit: 0.27, next: 0.46, end: 0.53, turn: -1 },
  { clip: 'swordC', rest: '', rate: 1.32, hit: 0.5, next: 1.0, end: 1.32, turn: 1 },
] as const;
/** 마법사 세 발의 박자. 세 번째는 더 크고 터진다 */
export const BOLTS = [
  { rate: 1, hit: 0.15, next: 0.33, end: 0.42 }, { rate: 1, hit: 0.15, next: 0.33, end: 0.42 }, { rate: 1, hit: 0.3, next: 0.62, end: 0.75 },
] as const;
export const ACT = { 없음: 0, 베기1: 1, 베기2: 2, 베기3: 3, 구르기: 4, 맞음: 5, 쓰러짐: 6, 회전: 7, 돌진: 8, 필살: 9, 튕김: 10, 이동: 11, 불: 12, 얼음: 13, 별: 14, 살리기: 15, 인사: 16, 춤: 17, 환호: 18 } as const;
/** 기술 하나의 박자: 언제 때리고(blow) 언제 끝나고(end) 언제부터 다른 것을 할 수 있나(next) */
export interface Beat { act: number; blow: number; next: number; end: number; safe?: boolean }
export const BEATS: Record<string, Record<'Q' | 'E' | 'V' | 'R', Beat>> = {
  검사: { Q: { act: ACT.회전, blow: 0.16, next: 0.5, end: 0.66 }, E: { act: ACT.돌진, blow: 0.3, next: 0.42, end: 0.6 }, V: { act: ACT.필살, blow: 0.66, next: 0.98, end: 1.2, safe: true }, R: { act: ACT.튕김, blow: 9, next: 0.3, end: 0.46 } },
  마법사: { Q: { act: ACT.불, blow: 0.22, next: 0.4, end: 0.56 }, E: { act: ACT.얼음, blow: 0.24, next: 0.42, end: 0.6 }, V: { act: ACT.별, blow: 0.5, next: 0.9, end: 1.15, safe: true }, R: { act: ACT.이동, blow: 0, next: 0.14, end: 0.24, safe: true } },
};
export const LEAP = 3.2;
