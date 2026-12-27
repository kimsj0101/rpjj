// 내 모험가. 움직임은 기다리지 않고 내 화면에서 바로 처리한다.
import type { Combat } from '../rules/data';
import { ACT, COMBO } from '../rules/moves';
import { collide, slope, type solids } from '../rules/terrain';
import { travel } from '../view/skeleton';
export interface Input { mx: number; mz: number; aim: number; attack: boolean; roll: boolean; hold: boolean }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Player {
  x = -8; z = 92; dir = Math.PI; vx = 0; vz = 0; act: number = 0; actT = 0; seq = 0; hp = 1; stop = 0; rolls = 3; private rollRest = 0; private want = 0; private wantRoll = 0; private hitDone = false; private goal = 0; private shoveX = 0; private shoveZ = 0; fast = 1; ghost = false; steps = 0;
  onSwing = (_: number) => {}; onHit = (_: number) => {}; onRoll = () => {};
  /** 살짝 도와주는 조준: 겨눈 쪽에 가까운 적이 있으면 그쪽을 본다 */
  assist: (x: number, z: number, dir: number) => { dir: number; dist: number } | null = () => null;
  get safe() { return this.act === ACT.구르기 && this.actT < this.guard; } private guard = 0.25;
  get down() { return this.act === ACT.쓰러짐; }
  private begin(a: number) { this.act = a; this.actT = 0; this.seq = (this.seq + 1) & 255; this.hitDone = false; }
  hurt(fx: number, fz: number, dead: boolean) { const d = Math.hypot(this.x - fx, this.z - fz) || 1; this.shoveX = ((this.x - fx) / d) * 5; this.shoveZ = ((this.z - fz) / d) * 5; if (dead) this.begin(ACT.쓰러짐); else if (this.act === ACT.없음) this.begin(ACT.맞음); }
  rise() { if (this.down) this.begin(ACT.없음); }
  update(real: number, i: Input, c: Combat, solid: ReturnType<typeof solids>) {
    this.guard = c.구르기무적; this.stop = Math.max(0, this.stop - real); const dt = this.stop > 0 ? real * 0.04 : real; this.actT += dt; this.want = i.attack ? 0.28 : Math.max(0, this.want - real); this.wantRoll = i.roll ? 0.2 : Math.max(0, this.wantRoll - real);
    this.rollRest -= dt; if (this.rollRest <= 0) this.rolls = c.구르기연속; const len = Math.hypot(i.mx, i.mz), mv = len > 0.1, mdir = Math.atan2(i.mx, i.mz), swing = this.act >= 1 && this.act <= 3, S = swing ? COMBO[this.act - 1] : null;
    // 구르기: 휘두르다가도 바로 구를 수 있다
    if (this.wantRoll > 0 && this.rolls > 0 && !this.down && !(this.act === ACT.구르기 && this.actT < c.구르기시간 * 0.8) && this.stop <= 0) { this.wantRoll = 0; this.want = 0; this.rolls--; this.rollRest = c.구르기회복; this.goal = mv ? mdir : this.dir; this.dir = this.goal; this.begin(ACT.구르기); this.onRoll(); }
    else if ((this.want > 0 || i.hold) && !this.down && this.act !== ACT.구르기 && (!S || this.actT * S.rate > S.next)) { const n = S && this.actT * S.rate < (S.rest ? S.end + 0.45 : S.end + 0.1) ? (this.act % 3) + 1 : 1; this.want = 0; const base = mv ? mdir : i.aim, a = this.assist(this.x, this.z, base); this.goal = a ? a.dir : base; this.begin(n); this.onSwing(n); }
    let tx = 0, tz = 0, acc = 60;
    if (this.act === ACT.구르기) { const k = this.actT / c.구르기시간; if (k >= 1) this.begin(ACT.없음); const v = (c.구르기거리 / c.구르기시간) * 1.55 * Math.max(0.28, 1 - k * 0.72); tx = Math.sin(this.goal) * v; tz = Math.cos(this.goal) * v; acc = 400; }
    else if (S && swing) { const t = this.actT * S.rate; if (!this.hitDone && t >= S.hit) { this.hitDone = true; this.onHit(this.act); } this.dir += wrap(this.goal - this.dir) * Math.min(1, dt * 22);
      if (mv && t < S.end + 0.02) { const v = c.달리기속도 * c.공격중속도; tx = Math.sin(mdir) * v; tz = Math.cos(mdir) * v; acc = 45; } else if (t <= S.end + (S.rest ? 0.5 : 0)) { // 동작 속 발걸음 그대로 나아간다(발이 미끄러지지 않는다)
        const e = 0.02, cl = t < (S.rest ? S.end : 9) ? S.clip : S.rest, u = cl === S.clip ? t : t - S.end; let v = cl ? ((travel(cl, u) - travel(cl, u - e)) / e) * S.rate : 0; const a = this.assist(this.x, this.z, this.goal); if (a && a.dist < 1.5) v = Math.min(v, 0); tx = Math.sin(this.goal) * v; tz = Math.cos(this.goal) * v; acc = 200; }
      if (t > S.end + (S.rest ? 0.62 : 0) || (mv && t > S.next + 0.04 && this.want <= 0 && !i.hold)) this.begin(ACT.없음); }
    else if (this.act === ACT.맞음 && this.actT > 0.35) this.begin(ACT.없음);
    if (this.act === ACT.없음 || this.act === ACT.맞음) { if (mv) { const v = c.달리기속도 * this.fast * Math.min(1, len); this.dir += wrap(mdir - this.dir) * Math.min(1, dt * 13); const f = 0.55 + 0.45 * Math.max(0, Math.cos(wrap(mdir - this.dir))); tx = Math.sin(this.dir) * v * f; tz = Math.cos(this.dir) * v * f; acc = 30 * this.fast; } else acc = 21; }
    const dx = tx - this.vx, dz = tz - this.vz, d = Math.hypot(dx, dz), k = d > acc * dt ? (acc * dt) / d : 1; this.vx += dx * k; this.vz += dz * k;
    const sl = slope(this.x, this.z), up = 1 - Math.max(-0.12, Math.min(0.3, (sl.x * this.vx + sl.z * this.vz) / (Math.hypot(this.vx, this.vz) || 1))) * 0.5; this.x += (this.vx * up + this.shoveX) * dt; this.z += (this.vz * up + this.shoveZ) * dt; const g = Math.exp(-9 * dt); this.shoveX *= g; this.shoveZ *= g;
    if (!this.ghost) { const p = collide(this.x, this.z, 0.42, solid); if (dt > 0) { const bx = p.x - this.x, bz = p.z - this.z, l = Math.hypot(bx, bz); if (l > 1e-4) { const n = (this.vx * bx + this.vz * bz) / l; if (n < 0) { this.vx -= (bx / l) * n; this.vz -= (bz / l) * n; } } } this.x = p.x; this.z = p.z; }
    return dt;
  }
}
