// 몬스터 상태를 작은 묶음으로. 바뀐 것만 보내고, 2초마다 전체를 한 번 보낸다.
import { KINDS } from './data';
import type { Monster } from './world';
export interface Seen { id: number; kind: number; x: number; z: number; dir: number; st: number; hp: number; lv: number; fl: number }
const SIZE = 13, HEAD = 9;
/** 상태 표시: 불 1, 느려짐 2, 얼음 4, 기절 8, 특별 16 */
export const FLAG = { 불: 1, 느림: 2, 얼음: 4, 기절: 8, 특별: 16 } as const; export const SCALE = 50;
type Rec = [number, number, number, number, number, number, number, number, number]; // id kind x z dir st hp lv 상태
const rec = (m: Monster): Rec => [m.id, KINDS.indexOf(m.kind), Math.round(m.x * SCALE), Math.round(m.z * SCALE), ((Math.round((m.dir / (Math.PI * 2)) * 256) % 256) + 256) % 256, m.st, Math.min(65535, m.kind === '허수아비' ? 1000 : Math.ceil((m.hp / m.max) * 1000)), m.lv, (m.burn > 0 ? 1 : 0) | (m.slow > 0 ? 2 : 0) | (m.ice > 0 ? 4 : 0) | (m.stun > 0 ? 8 : 0) | (m.sp ? 16 : 0)];
export class Packer {
  private last = new Map<number, Rec>();
  /** 머리: [전체인가 1][임기 2][시각 4][개수 2] */
  pack(ms: Iterable<Monster>, term: number, t: number, full: boolean): Uint8Array {
    const now = new Map<number, Rec>(), out: Rec[] = [], gone: number[] = [];
    for (const m of ms) { const r = rec(m); now.set(m.id, r); const o = this.last.get(m.id); if (full || !o || r.some((v, i) => v !== o[i])) out.push(r); }
    if (!full) for (const id of this.last.keys()) if (!now.has(id)) gone.push(id);
    this.last = now;
    const b = new Uint8Array(HEAD + out.length * SIZE + gone.length * 2), v = new DataView(b.buffer);
    v.setUint8(0, full ? 1 : 0); v.setUint16(1, term); v.setUint32(3, Math.round(t * 1000)); v.setUint16(7, out.length);
    let p = HEAD;
    for (const r of out) { v.setUint16(p, r[0]); v.setUint8(p + 2, r[1]); v.setInt16(p + 3, r[2]); v.setInt16(p + 5, r[3]); v.setUint8(p + 7, r[4]); v.setUint8(p + 8, r[5]); v.setUint16(p + 9, r[6]); v.setUint8(p + 11, r[7]); v.setUint8(p + 12, r[8]); p += SIZE; }
    for (const id of gone) { v.setUint16(p, id); p += 2; }
    return b;
  }
}
export function unpack(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint16(7), ms: Seen[] = [], gone: number[] = [];
  if (HEAD + n * SIZE > b.byteLength) return null;
  let p = HEAD;
  for (let i = 0; i < n; i++, p += SIZE) { ms.push({ id: v.getUint16(p), kind: v.getUint8(p + 2), lv: v.getUint8(p + 11), fl: v.getUint8(p + 12), x: v.getInt16(p + 3) / SCALE, z: v.getInt16(p + 5) / SCALE, dir: (v.getUint8(p + 7) / 256) * Math.PI * 2, st: v.getUint8(p + 8), hp: v.getUint16(p + 9) / 1000 }); }
  for (; p + 1 < b.byteLength; p += 2) gone.push(v.getUint16(p));
  return { full: v.getUint8(0) === 1, term: v.getUint16(1), t: v.getUint32(3) / 1000, ms, gone };
}
