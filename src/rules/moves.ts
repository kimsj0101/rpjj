// 검사 3연타의 박자(초). 맞는 순간은 실제 동작에서 손이 가장 빠른 때에 맞췄다.
export const COMBO = [
  { clip: 'swordA', rest: 'swordARec', rate: 0.98, hit: 0.23, next: 0.4, end: 0.44, turn: 1 },
  { clip: 'swordB', rest: 'swordBRec', rate: 1.0, hit: 0.27, next: 0.46, end: 0.53, turn: -1 },
  { clip: 'swordC', rest: '', rate: 1.32, hit: 0.5, next: 1.0, end: 1.32, turn: 1 },
] as const;
export const ACT = { 없음: 0, 베기1: 1, 베기2: 2, 베기3: 3, 구르기: 4, 맞음: 5, 쓰러짐: 6 } as const;
