// 화면에 서 있는 모험가 하나. 동작을 섞고, 몸을 기울이고, 손을 무기에 맞춘다.
import * as T from 'three';
import type { Job } from '../rules/data';
import { ACT, COMBO } from '../rules/moves';
import { Cape } from './cape';
import { BODIES, type Design, design, OLD, type Style } from './heroes';
import { paintMat } from './paint';
import { B, blend, clips, Pose, Rig, rotate, sample, Smoother, UPPER } from './skeleton';
export interface Motion { x: number; y: number; z: number; dir: number; vx: number; vz: number; act: number; seq: number; actT: number }
const UPV = new T.Vector3(0, 1, 0), ax = new T.Vector3(), t1 = new T.Vector3(), t2 = new T.Vector3(), t3 = new T.Vector3(), pole = new T.Vector3(), m4 = new T.Matrix4();
const sm01 = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 손 방향: 쥔 것의 축(grip)과 손가락 쪽(finger) */
const handQ = (S: 'L' | 'R', grip: T.Vector3, finger: T.Vector3) => { const z = grip.clone().normalize(), f = finger.clone().addScaledVector(z, -finger.dot(z)).normalize(), x = S === 'R' ? f.negate() : f, y = new T.Vector3().crossVectors(z, x); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); };
export class Hero {
  group = new T.Group(); rig: Rig; mesh: T.SkinnedMesh; capes: Cape[]; sil = { value: 0 }; fade = { value: 1 }; pose = new Pose(); speed = 0; phase = 0; stepped = 0;
  private tmp = new Pose(); private act2 = new Pose(); private smooth = new Smoother(); private carry = 1; private move = 0; private seq = -1; private wasAct = 0; private leg = 0; private ax = 0; private az = 0; private px = 0; private pz = 0; private t = Math.random() * 3; private run = 0; private bank = 0; private pdir = 0; private lastFoot = 0; private wasRun = false; private brace = 9; braked = 0;
  private d: Design;
  constructor(public job: Job, scene: T.Object3D, public style: Style = OLD) {
    this.rig = new Rig(BODIES[job]); const d = (this.d = design(job, style)), mat = paintMat({ hasMat: true, silhouette: this.sil, fade: this.fade, key: 'hero', brush: 1.4, rim: 0.5 });
    this.mesh = new T.SkinnedMesh(d.geo, mat); this.mesh.add(this.rig.root); this.mesh.bind(this.rig.skeleton, new T.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.group.add(this.mesh); scene.add(this.group);
    this.capes = d.capes.map(c => { const k = new Cape(c, this.rig, this.sil, this.fade); scene.add(k.mesh); if (job === '검사') k.extra = [['clavL', 'armL', 0.175], ['clavR', 'armR', 0.16]]; if (job === '치유사') { k.legR = 0.24; k.extra = [['clavL', 'armL', 0.12], ['clavR', 'armR', 0.12]]; } return k; });
  }
  dispose() { this.group.removeFromParent(); this.capes.forEach(c => c.mesh.removeFromParent()); }
  set visible(v: boolean) { this.group.visible = v; this.capes.forEach(c => (c.mesh.visible = v)); }
  /** 칼끝과 칼 밑동의 월드 위치(궤적 그리기용) */
  weapon(tip: T.Vector3, base: T.Vector3) { const d = this.d, h = B.handR, q = new T.Quaternion().fromArray(this.pose.q, h * 4); this.rig.solve(this.pose); for (const [o, s] of [[tip, d.tip], [base, d.base]] as const) o.copy(s).sub(this.rig.rest[h]).applyQuaternion(q).add(this.rig.world[h]).applyMatrix4(this.group.matrixWorld); }
  update(m: Motion, dt: number) {
    const P = this.pose, job = this.job; this.t += dt; this.speed = Math.hypot(m.vx, m.vz);
    const sd = Math.sin(m.dir), cd = Math.cos(m.dir), lx = m.vx * cd - m.vz * sd, lz = m.vx * sd + m.vz * cd; // 몸 기준 속도: 옆, 앞
    // ── 다리: 발이 미끄러지지 않게 재생 속도를 실제 빠르기에 맞춘다
    let rel = this.speed > 0.3 ? Math.atan2(lx, lz) : 0, back = 1; if (Math.abs(rel) > 1.85) { rel = wrap(rel + Math.PI); back = -1; } this.leg += wrap(rel - this.leg) * Math.min(1, dt * 12);
    const runT = Math.min(1, this.speed / 2.4); this.run += (runT - this.run) * Math.min(1, dt * 16); const float = job === '마법사';
    this.phase = (this.phase + (back * dt * Math.max(this.speed, this.run * 2.0)) / clips.jog.speed / clips.jog.dur / 0.86 + 1) % 1; const foot = Math.floor(this.phase * 2); if (foot !== this.lastFoot && this.run > 0.6) this.stepped++; this.lastFoot = foot;
    const idle = job === '검사' ? 'idle' : 'idle'; sample(idle, this.t, true, P);
    if (job === '도적' || job === '궁수') { sample('crouchIdle', this.t, true, this.tmp); blend(P, this.tmp, job === '도적' ? 0.3 : 0.14); }
    if (job === '마법사') { sample('spellIdle', this.t, true, this.tmp); blend(P, this.tmp, 0.25, UPPER); }
    if (this.run > 0.002) { sample('jog', this.phase * clips.jog.dur, true, this.tmp); if (job === '도적') { sample('sprint', this.phase * clips.sprint.dur, true, this.act2); blend(this.tmp, this.act2, 0.75); } if (!float) { blend(P, this.tmp, this.run * 0.86); P.hip[1] -= this.run * (0.028 + 0.03 * Math.cos(this.phase * Math.PI * 4 - 0.6)); } else blend(P, this.tmp, this.run * 0.22); }
    const legW = (n: string) => (/^(hips|thigh|shin|foot|toe)/.test(n) ? 1 : n === 'spine1' ? 0.6 : n === 'spine2' ? 0.28 : 0); rotate(P, UPV, this.leg * this.run, legW);
    // ── 행동
    const acting = m.act !== ACT.없음; if (m.seq !== this.seq || m.act !== this.wasAct) { this.smooth.start(m.act >= 1 && m.act <= 3 ? 0.085 : m.act === ACT.구르기 ? 0.07 : m.act === ACT.없음 ? 0.24 : 0.09); this.seq = m.seq; this.wasAct = m.act; }
    const runNow = runT > 0.45; if (!acting && runNow !== this.wasRun) { this.smooth.start(runNow ? 0.13 : 0.2); if (!runNow) { this.brace = 0; this.braked++; } } this.brace += dt; if (runNow || acting) this.brace = 9; this.wasRun = runNow;
    this.move += ((acting && m.act <= 3 && this.speed > 1.6 ? 1 : 0) - this.move) * Math.min(1, dt * 14);
    if (acting) { const A = this.act2;
      if (m.act <= 3) { const c = COMBO[m.act - 1], t = m.actT * c.rate; if (c.rest && t > clips[c.clip].dur) sample(c.rest, t - clips[c.clip].dur, false, A); else sample(c.clip, t, false, A); A.hip[2] = -0.03; this.tmp.copy(P); if (m.act === ACT.베기3) blend(A, this.tmp, 0.9 * sm01(t, c.hit + 0.16, c.hit + 0.62)); P.copy(A); if (this.move > 0.01) { blend(this.tmp, A, 1, UPPER); blend(P, this.tmp, this.move); } }
      else if (m.act === ACT.구르기) { sample('roll', 0.1 + m.actT * 1.72, false, A); A.hip[2] = -0.03; P.copy(A); { const u = m.actT / 0.62, k = sm01(u, 0.1, 0.3) * (1 - sm01(u, 0.55, 0.85)); rotate(P, ax.set(1, 0, 0), 1, n => k * (/^thigh/.test(n) ? -0.75 : /^(shin|foot|toe)/.test(n) ? 0.95 : n === 'spine2' ? 0.18 : n === 'spine3' ? 0.32 : /^(neck|head|clav|arm|fore|hand)/.test(n) ? 0.42 : 0)); P.hip[1] += 0.06 * k; } }
      else if (m.act === ACT.맞음) { sample('hit', m.actT, false, A); blend(P, A, Math.max(0, 1 - m.actT * 2.6), UPPER); }
      else if (m.act === ACT.쓰러짐) { sample('down', m.actT, false, A); P.copy(A); } }
    // ── 기울기: 빨라지면 앞으로, 멈추면 뒤로, 돌면 안쪽으로
    if (dt > 0) { const k = Math.min(1, dt * 9), gx = (lx - this.px) / dt, gz = (lz - this.pz) / dt; this.ax += (Math.max(-30, Math.min(30, gx)) - this.ax) * k; this.az += (Math.max(-34, Math.min(30, gz)) - this.az) * k; this.px = lx; this.pz = lz; this.bank += (Math.max(-7, Math.min(7, wrap(m.dir - this.pdir) / dt)) * this.run - this.bank) * Math.min(1, dt * 7); this.pdir = m.dir; }
    if (m.act !== ACT.구르기 && m.act !== ACT.쓰러짐) { const all = (n: string) => (/^(thigh|shin)/.test(n) ? 0.45 : /^(foot|toe)/.test(n) ? 0 : /^(neck|head)/.test(n) ? 0.35 : 1); const fwd = this.run * (job === '검사' ? 0.13 : job === '도적' ? 0.42 : job === '마법사' ? 0.2 : 0.1) * Math.max(0, Math.cos(this.leg)) * back + this.az * 0.0085; rotate(P, ax.set(1, 0, 0), Math.max(-0.26, Math.min(0.5, fwd)), all); rotate(P, ax.set(0, 0, 1), -this.ax * 0.006 + this.bank * -0.035, all); P.hip[1] -= Math.max(0, -this.az) * 0.0022; }
    // ── 멈출 때: 앞발로 버티고 몸이 뒤로 젖혀졌다 돌아온다
    if (this.brace < 0.62) { const u = this.brace / 0.62, b = Math.sin(Math.min(1, u * 2.6) * Math.PI * 0.5) * (1 - sm01(u, 0.28, 1)), o = Math.sin(Math.max(0, u - 0.55) / 0.45 * Math.PI) * 0.05; rotate(P, ax.set(1, 0, 0), -0.33 * b + o, n => (/^(hips|spine)/.test(n) ? 1 : /^(neck|head)/.test(n) ? 0.2 : /^(clav|arm|fore|hand)/.test(n) ? 1 : 0)); rotate(P, ax.set(1, 0, 0), -0.62 * b, n => (n === 'thighL' ? 1 : n === 'shinL' ? 0.45 : 0)); rotate(P, ax.set(1, 0, 0), 0.4 * b, n => (n === 'thighR' ? 0.35 : n === 'shinR' ? 1.3 : 0)); P.hip[1] -= 0.085 * b; }
    // ── 세 번째 베기: 크게 치켜들었다가 온몸으로 내려친다
    if (m.act === ACT.베기3) { const c = COMBO[2], t = m.actT * c.rate, up = sm01(t, 0.02, 0.3) * (1 - sm01(t, c.hit - 0.13, c.hit)), dn = sm01(t, c.hit - 0.09, c.hit + 0.04) * (1 - sm01(t, c.hit + 0.12, c.hit + 0.42)); const top = (n: string) => (/^(spine|neck|clav|arm|fore|hand)/.test(n) ? 1 : n === 'head' ? 0.4 : n === 'hips' ? 0.25 : 0); rotate(P, ax.set(1, 0, 0), -0.42 * up + 0.34 * dn, top); P.hip[1] += 0.13 * up - 0.1 * dn; }
    // ── 무기 드는 자세
    const busy = acting && m.act !== ACT.맞음; this.carry += ((busy ? 0 : 1) - this.carry) * Math.min(1, dt * (busy ? 26 : 7)); this.weaponPose(this.carry);
    this.smooth.apply(P, dt); this.rig.pose(P);
    const lift = float ? 0.07 + Math.sin(this.t * 1.8) * 0.015 : 0; this.group.position.set(m.x, m.y + lift, m.z); this.group.rotation.y = m.dir; this.group.updateMatrixWorld(true);
    for (const c of this.capes) c.update(dt, this.group.matrixWorld, P, m.y);
  }
  private weaponPose(k: number) {
    if (k < 0.01) return; const P = this.pose, R = this.rig, c = B.spine3, q = new T.Quaternion(), bob = Math.sin(this.t * 1.6) * 0.006; R.solve(P); q.fromArray(P.q, c * 4);
    const from = (x: number, y: number, z: number) => t1.set(x, y, z).applyQuaternion(q).add(R.world[c]).clone(), dir = (x: number, y: number, z: number) => t2.set(x, y, z).applyQuaternion(q).normalize().clone(), r = this.run;
    if (this.job === '검사') { // 대검을 오른쪽 어깨에 걸친다. 달리면 조금 눕는다
      R.reach(P, B.armR, B.foreR, B.handR, from(-0.235, -0.115 + bob, 0.29), dir(-0.75, -0.75, -0.1), k, handQ('R', dir(-0.2, 0.66 - r * 0.3, -0.72 - r * 0.1), dir(0.45, 0.62, 0.5))); if (r < 0.98) R.reach(P, B.armL, B.foreL, B.handL, from(0.315, -0.43, 0.1), dir(0.9, 0, -0.5), k * (1 - r) * 0.75, handQ('L', dir(-0.3, 0.05, 1), dir(-0.5, -0.8, 0))); }
    else if (this.job === '궁수') R.reach(P, B.armL, B.foreL, B.handL, from(0.37, -0.24 + bob, 0.2 - r * 0.12), dir(0.8, -0.5, -0.7), k * 0.95, handQ('L', dir(0.16 + r * 0.1, 0.95 - r * 0.8, 0.12 + r * 0.9), dir(0.95 - r * 0.85, -0.12, 0.35 + r * 0.5)));
    else if (this.job === '마법사') { R.reach(P, B.armR, B.foreR, B.handR, from(-0.34, -0.24 + bob * 2, 0.24 - r * 0.5), dir(-0.35, -1, -0.3), k * 0.8); R.reach(P, B.armL, B.foreL, B.handL, from(0.33, -0.2 - bob * 2, 0.26 - r * 0.52), dir(0.35, -1, -0.3), k * 0.8); }
    else if (this.job === '도적') { const sp = this.t * 2.2, f = r; R.reach(P, B.armR, B.foreR, B.handR, from(-0.36, -0.2 - f * 0.01, 0.2 - f * 0.63), dir(-0.9, -0.3 + f * 0.7, -0.5), k * 0.92, handQ('R', dir(-0.75 + f * 0.7, 0.5 + Math.sin(sp) * 0.25 * (1 - f) - f * 0.65, 0.5 - f * 1.1), dir(0.3, -0.5, 0.6))); R.reach(P, B.armL, B.foreL, B.handL, from(0.36, -0.36 + f * 0.15, 0.12 - f * 0.55), dir(0.9, -0.2 + f * 0.6, -0.5), k * 0.92, handQ('L', dir(0.8 - f * 0.75, -0.35 + f * 0.1, 0.5 - f * 1.15), dir(-0.2, -0.8, 0.2))); }
    else { const g = r * 0.75; const a = t3.set(-0.3, -0.15 + bob, 0.28 - g * 0.1), ga = dir(-0.3 - g * 0.15, 1, 0.05 + g * 0.5); R.reach(P, B.armR, B.foreR, B.handR, from(a.x, a.y, a.z), pole.set(-0.9, -0.6, -0.2).clone(), k * 0.97, handQ('R', ga, dir(0.9, 0.1, 0.35))); if (r < 0.9) R.reach(P, B.armL, B.foreL, B.handL, from(-0.2, -0.36 + bob, 0.28), pole.set(0.9, -0.6, -0.2).clone(), k * 0.97 * (1 - r), handQ('L', ga, dir(-0.9, 0.1, 0.35))); }
    void m4;
  }
}
