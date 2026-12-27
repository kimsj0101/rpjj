// 내 모험가의 움직임. 누른 것을 잠깐 기억해서(선입력) 언제 눌러도 이어지게 한다.
import type { Combat, Job } from '../rules/data';
import { ACT, BEATS, BOLTS, COMBO, type Beat } from '../rules/moves';
import { skills } from '../rules/sheet';
import { collide, slope, type solids } from '../rules/terrain';
import { travel } from '../view/skeleton';
export type Key = 'Q' | 'E' | 'V' | 'R';
export interface Input { mx: number; mz: number; aim: number; attack: boolean; roll: boolean; hold: boolean; skill?: Key | null }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Player {
  x = -8; z = 92; dir = Math.PI; vx = 0; vz = 0; act: number = 0; actT = 0; seq = 0; hp = 1; stop = 0; rolls = 3; job: Job = '검사'; lv: Record<Key, number> = { Q: 1, E: 0, V: 0, R: 1 }; cd: Record<Key, number> = { Q: 0, E: 0, V: 0, R: 0 }; gauge = 0; swift = 0; free = false; locked = false; carry: { x: number; z: number; v: number } | null = null;
  private rollRest = 0; private want = 0; private wantRoll = 0; private wantKey: Key | null = null; private keyT = 0; private hitDone = false; private goal = 0; private shoveX = 0; private shoveZ = 0; fast = 1; ghost = false; private cast: { k: Key; b: Beat; x: number; z: number; tx: number; tz: number; len: number } | null = null; private combo = 0; private comboT = 0;
  onSwing = (_: number) => {}; onHit = (_: number) => {}; onRoll = () => {}; onCast = (_k: Key, _tx: number, _tz: number) => {}; onBlow = (_k: Key, _c: { x: number; z: number; tx: number; tz: number }) => {}; onDeny = (_k: Key, _why: 'cd' | 'gauge' | 'learn') => {};
  /** 살짝 도와주는 조준: 겨눈 쪽에 가까운 적이 있으면 그쪽을 본다 */
  assist: (x: number, z: number, dir: number, reach?: number) => { dir: number; dist: number } | null = () => null;
  get safe() { return (this.act === ACT.구르기 && this.actT < this.guard) || (!!this.cast?.b.safe && this.actT < this.cast.b.blow + 0.25); } private guard = 0.25;
  get down() { return this.act === ACT.쓰러짐; }
  /** 튕겨낼 수 있는 짧은 순간 */
  get parrying() { return this.act === ACT.튕김 && this.actT < skills.검사.우.시간; }
  cooldown(k: Key) { const s = (skills as unknown as Record<string, Record<string, { 대기: number[] }>>)[this.job]?.[k === 'R' ? '우' : k]; return s ? s.대기[Math.min(s.대기.length, Math.max(1, this.lv[k])) - 1] : 1; }
  private begin(a: number) { this.act = a; this.actT = 0; this.seq = (this.seq + 1) & 255; this.hitDone = false; if (a !== this.cast?.b.act) this.cast = null; }
  play(a: number) { if (!this.down) this.begin(a); }
  hurt(fx: number, fz: number, dead: boolean) { const d = Math.hypot(this.x - fx, this.z - fz) || 1; this.shoveX = ((this.x - fx) / d) * 5; this.shoveZ = ((this.z - fz) / d) * 5; if (dead) this.begin(ACT.쓰러짐); else if (this.act === ACT.없음 || this.act >= ACT.살리기) this.begin(ACT.맞음); }
  rise() { if (this.down) this.begin(ACT.없음); }
  reset() { this.cd = { Q: 0, E: 0, V: 0, R: 0 }; this.vx = this.vz = this.shoveX = this.shoveZ = 0; if (!this.down) this.begin(ACT.없음); }
  private start(k: Key, aim: number, mv: boolean, mdir: number) {
    const b = BEATS[this.job][k], S = (skills as unknown as Record<string, Record<string, { 거리?: number[] | number }>>)[this.job][k === 'R' ? '우' : k], lv = Math.max(1, this.lv[k]) - 1, D = typeof S.거리 === 'number' ? S.거리 : S.거리?.[lv] ?? 0; this.wantKey = null; this.want = 0;
    const mage = this.job === '마법사', face = k === 'R' && mage && mv ? mdir : k === 'E' && !mage && mv ? mdir : aim, a = k === 'R' ? null : this.assist(this.x, this.z, face, mage ? D + 2 : k === 'E' ? D + 1 : k === 'V' ? 8 : 4), dir = a ? a.dir : face; let len = 0;
    if (mage) len = k === 'R' ? D : a ? Math.min(D, Math.max(k === 'Q' ? 1.5 : 0.5, a.dist + 0.3)) : k === 'Q' ? D : Math.min(D, 7); else if (k === 'E') len = D; else if (k === 'V') len = a ? Math.min(6, Math.max(0, a.dist - 0.6)) : 3.5;
    this.goal = dir; if (k !== 'R' || !mage) this.dir += wrap(dir - this.dir) * 0.6; this.cast = { k, b, x: this.x, z: this.z, tx: this.x + Math.sin(dir) * len, tz: this.z + Math.cos(dir) * len, len }; this.begin(b.act); if (!this.free) { this.cd[k] = this.cooldown(k); if (k === 'V') this.gauge = 0; } this.onCast(k, this.cast.tx, this.cast.tz);
  }
  update(real: number, i: Input, c: Combat, solid: ReturnType<typeof solids>) {
    this.guard = c.구르기무적; this.stop = Math.max(0, this.stop - real); const dt = this.stop > 0 ? real * 0.04 : real; this.actT += dt; this.want = i.attack ? 0.28 : Math.max(0, this.want - real); this.wantRoll = i.roll ? 0.2 : Math.max(0, this.wantRoll - real); for (const k of ['Q', 'E', 'V', 'R'] as Key[]) this.cd[k] = Math.max(0, this.cd[k] - real);
    if (i.skill) { this.wantKey = i.skill; this.keyT = 0.3; } else if ((this.keyT -= real) < 0) this.wantKey = null; if (this.locked) { this.want = this.wantRoll = 0; this.wantKey = null; }
    this.rollRest -= dt; if (this.rollRest <= 0) this.rolls = c.구르기연속; this.comboT -= dt; const mage = this.job === '마법사', len = this.locked ? 0 : Math.hypot(i.mx, i.mz), mv = len > 0.1, mdir = Math.atan2(i.mx, i.mz), swing = this.act >= 1 && this.act <= 3, S = swing ? (mage ? BOLTS : COMBO)[this.act - 1] : null, K = this.cast, casting = !!K && this.act === K.b.act, busy = casting && this.actT < K!.b.next, run = c.달리기속도 * (1 + this.swift);
    // 기술: 휘두르는 중에도 바로 나간다. 대기가 끝나지 않았으면 잠깐 기억했다가 나간다
    if (this.wantKey && !this.down && this.stop <= 0 && !busy && !(this.act === ACT.구르기 && this.actT < c.구르기시간 * 0.6)) { const k = this.wantKey, need = this.lv[k] < 1 && k !== 'R' ? 'learn' : k === 'V' && this.gauge < 1 && !this.free ? 'gauge' : this.cd[k] > 0.02 ? 'cd' : null; if (!need) this.start(k, k === 'R' && !mage ? i.aim : i.aim, mv, mdir); else if (need !== 'cd' || this.cd[k] > 0.3) { this.wantKey = null; this.onDeny(k, need); } }
    // 구르기: 휘두르다가도 바로 구를 수 있다
    else if (this.wantRoll > 0 && this.rolls > 0 && !this.down && !(busy && (K!.k === 'V' || K!.k === 'E')) && !(this.act === ACT.구르기 && this.actT < c.구르기시간 * 0.8) && this.stop <= 0) { this.wantRoll = 0; this.want = 0; this.rolls--; this.rollRest = c.구르기회복; this.goal = mv ? mdir : this.dir; this.dir = this.goal; this.begin(ACT.구르기); this.onRoll(); }
    else if ((this.want > 0 || (i.hold && !this.locked)) && !this.down && !busy && this.act !== ACT.구르기 && (!S || this.actT * S.rate > S.next)) { const rest = !mage && !!COMBO[Math.max(0, this.act - 1)]?.rest, n = S && this.actT * S.rate < (rest ? S.end + 0.45 : S.end + 0.1) ? (this.act % 3) + 1 : this.comboT > 0 ? (this.combo % 3) + 1 : 1; this.want = 0; const base = mv && !mage ? mdir : i.aim, a = this.assist(this.x, this.z, base, mage ? skills.마법사기본.거리 : undefined); this.goal = a ? a.dir : base; this.begin(n); this.combo = n; this.comboT = mage ? 1 : 0; this.onSwing(n); }
    let tx = 0, tz = 0, acc = 60; const C = this.cast && this.act === this.cast.b.act ? this.cast : null, go = (d: number, v: number) => { tx = Math.sin(d) * v; tz = Math.cos(d) * v; };
    if (this.act === ACT.구르기) { const k = this.actT / c.구르기시간; if (k >= 1) this.begin(ACT.없음); go(this.goal, (c.구르기거리 / c.구르기시간) * 1.55 * Math.max(0.28, 1 - k * 0.72)); acc = 400; }
    else if (C) { const t = this.actT, b = C.b; if (!(C.k === 'R' && mage)) this.dir += wrap(this.goal - this.dir) * Math.min(1, dt * 24);
      if (C.k === 'E' && !mage) { if (t > 0.08 && t <= b.blow) { go(this.goal, C.len / (b.blow - 0.08)); acc = 1e4; } else acc = 220; } else if (C.k === 'V' && !mage) { if (t > 0.16 && t < b.blow) { go(this.goal, C.len / (b.blow - 0.16)); acc = 900; } else acc = 400; } else if (C.k === 'Q' && !mage) { if (this.lv.Q >= 3) go(this.goal, 4.2); else if (mv) go(mdir, run * 0.62); acc = 60; }
      else if (C.k === 'R' && mage) { if (!this.hitDone) { const st = 8; for (let n = 0; n < st; n++) { const p = this.ghost ? { x: this.x + (Math.sin(this.goal) * C.len) / st, z: this.z + (Math.cos(this.goal) * C.len) / st } : collide(this.x + (Math.sin(this.goal) * C.len) / st, this.z + (Math.cos(this.goal) * C.len) / st, 0.42, solid); this.x = p.x; this.z = p.z; } this.dir = this.goal; } if (mv) go(mdir, run * 0.8); acc = 90; } else if (mv && t > b.blow) { go(mdir, run * 0.5); acc = 45; }
      if (!this.hitDone && t >= b.blow) { this.hitDone = true; if (C.k === 'E' && !mage) { C.tx = this.x; C.tz = this.z; } if (C.k === 'V' && !mage) { C.tx = this.x + Math.sin(this.dir) * 1.4; C.tz = this.z + Math.cos(this.dir) * 1.4; } if (C.k === 'Q' && !mage) { C.tx = C.x = this.x; C.tz = C.z = this.z; } this.onBlow(C.k, C); }
      if (t > b.end || (mv && t > b.next + 0.03)) this.begin(ACT.없음); }
    else if (S && swing && mage) { const t = this.actT; if (!this.hitDone && t >= S.hit) { this.hitDone = true; this.onHit(this.act); } this.dir += wrap(this.goal - this.dir) * Math.min(1, dt * 24); if (mv) { go(mdir, run * Math.max(0.55, c.공격중속도)); acc = 45; } else acc = 30; if (t > S.end + 0.1 || (mv && t > S.next && this.want <= 0 && !i.hold)) this.begin(ACT.없음); }
    else if (S && swing) { const q = COMBO[this.act - 1], t = this.actT * q.rate; if (!this.hitDone && t >= q.hit) { this.hitDone = true; this.onHit(this.act); } this.dir += wrap(this.goal - this.dir) * Math.min(1, dt * 22);
      if (mv && t < q.end + 0.02) { go(mdir, run * c.공격중속도); acc = 45; } else if (t <= q.end + (q.rest ? 0.5 : 0)) { // 동작 속 발걸음 그대로 나아간다(발이 미끄러지지 않는다)
        const e = 0.02, cl = t < (q.rest ? q.end : 9) ? q.clip : q.rest, u = cl === q.clip ? t : t - q.end; let v = cl ? ((travel(cl, u) - travel(cl, u - e)) / e) * q.rate : 0; const a = this.assist(this.x, this.z, this.goal); if (a && a.dist < 1.5) v = Math.min(v, 0); go(this.goal, v); acc = 200; }
      if (t > q.end + (q.rest ? 0.62 : 0) || (mv && t > q.next + 0.04 && this.want <= 0 && !i.hold)) this.begin(ACT.없음); }
    else if (this.act === ACT.맞음 && this.actT > 0.35) this.begin(ACT.없음); else if (this.act >= ACT.살리기 && ((mv && this.act !== ACT.살리기) || this.actT > (this.act === ACT.춤 ? 8 : 2.2))) this.begin(ACT.없음);
    if (this.act === ACT.없음 || this.act === ACT.맞음) { if (mv) { const v = run * this.fast * Math.min(1, len); this.dir += wrap(mdir - this.dir) * Math.min(1, dt * 13); const f = 0.55 + 0.45 * Math.max(0, Math.cos(wrap(mdir - this.dir))); tx = Math.sin(this.dir) * v * f; tz = Math.cos(this.dir) * v * f; acc = 30 * this.fast; } else acc = 21; }
    const dx = tx - this.vx, dz = tz - this.vz, d = Math.hypot(dx, dz), k = d > acc * dt ? (acc * dt) / d : 1; this.vx += dx * k; this.vz += dz * k;
    const sl = slope(this.x, this.z), up = 1 - Math.max(-0.12, Math.min(0.3, (sl.x * this.vx + sl.z * this.vz) / (Math.hypot(this.vx, this.vz) || 1))) * 0.5; this.x += (this.vx * up + this.shoveX) * dt; this.z += (this.vz * up + this.shoveZ) * dt; const g = Math.exp(-9 * dt); this.shoveX *= g; this.shoveZ *= g;
    if (!this.ghost) { const p = collide(this.x, this.z, 0.42, solid); if (dt > 0) { const bx = p.x - this.x, bz = p.z - this.z, l = Math.hypot(bx, bz); if (l > 1e-4) { const n = (this.vx * bx + this.vz * bz) / l; if (n < 0) { this.vx -= (bx / l) * n; this.vz -= (bz / l) * n; } } } this.x = p.x; this.z = p.z; }
    return dt;
  }
}
