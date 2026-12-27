// 몬스터 상태를 작은 묶음으로. 바뀐 것만 보내고, 2초마다 전체를 한 번 보낸다.
import { KINDS } from './data';
import type { Monster } from './world';
export interface Seen { id: number; kind: number; x: number; z: number; dir: number; st: number; hp: number; lv: number }
const SIZE = 12, HEAD = 9;
type Rec = [number, number, number, number, number, number, number, number]; // id kind x z dir st hp lv
const rec = (m: Monster): Rec => [m.id, KINDS.indexOf(m.kind), Math.round(m.x * 100), Math.round(m.z * 100), ((Math.round((m.dir / (Math.PI * 2)) * 256) % 256) + 256) % 256, m.st, Math.min(65535, m.kind === '허수아비' ? 1000 : Math.ceil((m.hp / m.max) * 1000)), m.lv];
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
    for (const r of out) { v.setUint16(p, r[0]); v.setUint8(p + 2, (r[1] << 5) | (r[7] & 31)); v.setInt16(p + 3, r[2]); v.setInt16(p + 5, r[3]); v.setUint8(p + 7, r[4]); v.setUint8(p + 8, r[5]); v.setUint16(p + 9, r[6]); v.setUint8(p + 11, 0); p += SIZE; }
    for (const id of gone) { v.setUint16(p, id); p += 2; }
    return b;
  }
}
export function unpack(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint16(7), ms: Seen[] = [], gone: number[] = [];
  if (HEAD + n * SIZE > b.byteLength) return null;
  let p = HEAD;
  for (let i = 0; i < n; i++, p += SIZE) { const k = v.getUint8(p + 2); ms.push({ id: v.getUint16(p), kind: k >> 5, lv: k & 31, x: v.getInt16(p + 3) / 100, z: v.getInt16(p + 5) / 100, dir: (v.getUint8(p + 7) / 256) * Math.PI * 2, st: v.getUint8(p + 8), hp: v.getUint16(p + 9) / 1000 }); }
  for (; p + 1 < b.byteLength; p += 2) gone.push(v.getUint16(p));
  return { full: v.getUint8(0) === 1, term: v.getUint16(1), t: v.getUint32(3) / 1000, ms, gone };
}
