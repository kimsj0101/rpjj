// 화면에 서 있는 모험가 하나. 동작을 섞고, 몸을 기울이고, 손을 무기에 맞춘다.
import * as T from 'three';
import type { Job } from '../rules/data';
import { ACT, BOLTS, COMBO, LEAP } from '../rules/moves';
import { Cape } from './cape';
import { BODIES, type Design, design, OLD, type Style } from './heroes';
import { paintMat } from './paint';
import { B, blend, clips, Pose, Rig, rotate, sample, Smoother, UPPER } from './skeleton';
export interface Motion { x: number; y: number; z: number; dir: number; vx: number; vz: number; act: number; seq: number; actT: number }
const UPV = new T.Vector3(0, 1, 0), ax = new T.Vector3(), t1 = new T.Vector3(), t2 = new T.Vector3(), t3 = new T.Vector3(), pole = new T.Vector3(), m4 = new T.Matrix4();
const sm01 = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const all0 = (n: string) => (/^(thigh|shin)/.test(n) ? 0.4 : /^(foot|toe)/.test(n) ? 0 : /^(neck|head)/.test(n) ? 0.3 : 1);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 손 방향: 쥔 것의 축(grip)과 손가락 쪽(finger) */
const handQ = (S: 'L' | 'R', grip: T.Vector3, finger: T.Vector3) => { const z = grip.clone().normalize(), f = finger.clone().addScaledVector(z, -finger.dot(z)).normalize(), x = S === 'R' ? f.negate() : f, y = new T.Vector3().crossVectors(z, x); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); };
/** 긴 옷을 입는 직업: 옷 주름을 그려 넣는다 */
const ROBE: Job[] = ['마법사', '치유사'];
export class Hero {
  group = new T.Group(); rig: Rig; mesh: T.SkinnedMesh; capes: Cape[]; sil = { value: 0 }; fade = { value: 1 }; pose = new Pose(); speed = 0; phase = 0; stepped = 0;
  private tmp = new Pose(); private act2 = new Pose(); private smooth = new Smoother(); private carry = 1; private move = 0; private seq = -1; private wasAct = 0; private leg = 0; private ax = 0; private az = 0; private px = 0; private pz = 0; private t = Math.random() * 3; private run = 0; private bank = 0; private pdir = 0; private lastFoot = 0; private wasRun = false; private brace = 9; braked = 0;
  private d: Design;
  constructor(public job: Job, scene: T.Object3D, public style: Style = OLD) {
    this.rig = new Rig(BODIES[job]); const d = (this.d = design(job, style)), mat = paintMat({ hasMat: true, silhouette: this.sil, fade: this.fade, key: 'hero' + (ROBE.includes(job) ? 'R' : ''), brush: 1.4, rim: 0.5, frag: ROBE.includes(job) ? '{ float an_=atan(vObj.x,vObj.z), lo_=smoothstep(1.15,.35,vObj.y)*step(vMat.x,.1), q_=sin(an_*13.+fbm(vec2(an_*2.,vObj.y*1.7))*5.); diffuseColor.rgb*=1.+lo_*(.22*smoothstep(-.2,.9,q_)-.24*smoothstep(.1,-.9,q_)); float w_=fbm(vec2(vObj.x*34.,vObj.y*9.)); diffuseColor.rgb*=.90+.2*w_; }' : undefined });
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
    const acting = m.act !== ACT.없음; if (m.seq !== this.seq || m.act !== this.wasAct) { this.smooth.start(m.act >= 1 && m.act <= 3 ? 0.085 : m.act === ACT.구르기 || m.act === ACT.돌진 || m.act === ACT.튕김 ? 0.07 : m.act >= ACT.회전 && m.act < ACT.살리기 ? 0.1 : m.act === ACT.없음 ? 0.24 : 0.09); this.seq = m.seq; this.wasAct = m.act; }
    const runNow = runT > 0.45; if (!acting && runNow !== this.wasRun) { this.smooth.start(runNow ? 0.13 : 0.2); if (!runNow) { this.brace = 0; this.braked++; } } this.brace += dt; if (runNow || acting) this.brace = 9; this.wasRun = runNow;
    this.move += ((acting && (m.act <= 3 || m.act === ACT.회전 || (m.act >= ACT.이동 && m.act <= ACT.별)) && this.speed > 1.6 ? 1 : 0) - this.move) * Math.min(1, dt * 14);
    let spin = 0, leap = 0; if (acting) { const A = this.act2, at = m.actT;
      if (m.act <= 3 && job === '마법사') this.bolt(m.act, at, A);
      else if (m.act <= 3) { const c = COMBO[m.act - 1], t = m.actT * c.rate; if (c.rest && t > clips[c.clip].dur) sample(c.rest, t - clips[c.clip].dur, false, A); else sample(c.clip, t, false, A); A.hip[2] = -0.03; this.tmp.copy(P); if (m.act === ACT.베기3) blend(A, this.tmp, 0.9 * sm01(t, c.hit + 0.16, c.hit + 0.62)); P.copy(A); if (this.move > 0.01) { blend(this.tmp, A, 1, UPPER); blend(P, this.tmp, this.move); } }
      else if (m.act === ACT.구르기) { sample('roll', 0.1 + m.actT * 1.72, false, A); A.hip[2] = -0.03; P.copy(A); { const u = m.actT / 0.62, k = sm01(u, 0.1, 0.3) * (1 - sm01(u, 0.55, 0.85)); rotate(P, ax.set(1, 0, 0), 1, n => k * (/^thigh/.test(n) ? -0.75 : /^(shin|foot|toe)/.test(n) ? 0.95 : n === 'spine2' ? 0.18 : n === 'spine3' ? 0.32 : /^(neck|head|clav|arm|fore|hand)/.test(n) ? 0.42 : 0)); P.hip[1] += 0.06 * k; } }
      else if (m.act === ACT.맞음) { sample('hit', m.actT, false, A); blend(P, A, Math.max(0, 1 - m.actT * 2.6), UPPER); }
      else if (m.act === ACT.쓰러짐) { sample('down', m.actT, false, A); P.copy(A); }
      // 회전 베기: 팔을 뻗은 채 온몸으로 두 바퀴 가까이 돈다
      else if (m.act === ACT.회전) { sample('swordB', 0.24, false, A); A.hip[2] = 0; const u = Math.min(1, at / 0.56), e = u < 0.16 ? -0.35 * (u / 0.16) : -0.35 + (Math.PI * 4 + 0.35) * sm01(u, 0.12, 1.12) / sm01(1, 0.12, 1.12); spin = u >= 1 ? 0 : -e; this.tmp.copy(P); P.copy(A); if (this.move > 0.01) { blend(this.tmp, A, 1, UPPER); blend(P, this.tmp, this.move); } P.hip[1] -= 0.09 * Math.sin(u * Math.PI); }
      // 돌진 찌르기: 몸을 낮추고 칼끝을 앞으로
      else if (m.act === ACT.돌진) { sample('sprint', 0.16 + Math.min(at, 0.3) * 0.5, true, A); blend(P, A, 0.9); const k = sm01(at, 0, 0.09) * (1 - sm01(at, 0.36, 0.6)); rotate(P, ax.set(1, 0, 0), 0.62 * k, n => (/^(spine|clav|arm|fore|hand)/.test(n) ? 1 : n === 'hips' ? 0.45 : /^(neck|head)/.test(n) ? 0.2 : 0)); P.hip[1] -= 0.16 * k; }
      // 새벽 가르기: 높이 뛰어올라 내려친다
      else if (m.act === ACT.필살) { const c = 0.5, t = at < 0.66 ? c * (at / 0.66) ** 1.25 : c + (at - 0.66) * 1.35; sample('swordC', t, false, A); A.hip[2] = 0; P.copy(A); const u = Math.max(0, Math.min(1, (at - 0.12) / 0.52)), h = u < 0.62 ? Math.sin((u / 0.62) * Math.PI * 0.5) : 1 - ((u - 0.62) / 0.38) ** 2; leap = LEAP * h; const f = Math.min(1, h * 1.4); rotate(P, ax.set(1, 0, 0), 1, n => f * (n === 'thighL' ? -0.95 : n === 'shinL' ? 0.5 : n === 'thighR' ? 0.35 : n === 'shinR' ? 1.1 : /^foot/.test(n) ? 0.6 : 0)); const bk = sm01(at, 0.08, 0.36) * (1 - sm01(at, 0.5, 0.64)), dn = sm01(at, 0.56, 0.68) * (1 - sm01(at, 0.8, 1.1)); rotate(P, ax.set(1, 0, 0), -0.62 * bk + 0.55 * dn, n => (/^(spine|neck|clav|arm|fore|hand)/.test(n) ? 1 : n === 'hips' ? 0.35 : 0)); P.hip[1] -= 0.3 * dn; }
      else if (m.act === ACT.튕김) { sample('block', 0.22 + at * 0.9, false, A); blend(P, A, (1 - sm01(at, 0.3, 0.46)) * 0.95, UPPER); rotate(P, ax.set(1, 0, 0), 0.12 * (1 - sm01(at, 0.3, 0.46)), all0); P.hip[1] -= 0.06 * (1 - sm01(at, 0.3, 0.46)); }
      else if (m.act === ACT.이동) { rotate(P, ax.set(1, 0, 0), 0.4 * (1 - sm01(at, 0, 0.24)), all0); }
      else if (m.act === ACT.불 || m.act === ACT.얼음) { this.bolt(3, at * 1.25, A); const q = this.push as { k: number; wind: number; how?: string } | null, f = m.act === ACT.불; if (q) { q.how = f ? '불' : '얼음'; const go = q.k - q.wind; rotate(P, ax.set(1, 0, 0), f ? -0.34 * q.wind + 0.36 * go : 0.42 * q.wind - 0.26 * go, n => (/^(spine|neck|clav)/.test(n) ? 1 : 0)); P.hip[1] -= (f ? 0.04 : 0.16) * q.wind; if (!f) leap = 0.22 * go; } }
      // 별불: 두 팔을 하늘로 들어 올리고 떠오른다
      else if (m.act === ACT.별) { const k = sm01(at, 0, 0.35) * (1 - sm01(at, 0.75, 1.15)), dn = sm01(at, 0.44, 0.58) * (1 - sm01(at, 0.8, 1.1)); leap = 0.85 * k; for (const S of ['L', 'R']) { const x = S === 'L' ? 1 : -1, arm = (n: string) => (n === 'arm' + S || n === 'fore' + S || n === 'hand' + S ? 1 : 0); rotate(P, ax.set(0, 0, 1), x * 2.05 * k * (1 - dn * 0.55), arm); rotate(P, ax.set(1, 0, 0), -0.5 * k + -0.9 * dn, arm); } rotate(P, ax.set(1, 0, 0), -0.3 * k + 0.5 * dn, n => (/^(spine|neck|head)/.test(n) ? 1 : 0)); }
      else if (m.act === ACT.살리기) { sample('interact', Math.min(1.6, at * 1.1), false, A); blend(P, A, sm01(at, 0, 0.2)); P.hip[1] -= 0.34 * sm01(at, 0, 0.25); rotate(P, ax.set(1, 0, 0), 0.4 * sm01(at, 0, 0.25), all0); rotate(P, ax.set(1, 0, 0), sm01(at, 0, 0.25), n => (n === 'thighL' ? -1.15 : n === 'shinL' ? 0.15 : n === 'thighR' ? 0.1 : n === 'shinR' ? 1.45 : 0)); }
      else if (m.act === ACT.춤) { sample('dance', this.t, true, A); blend(P, A, sm01(at, 0, 0.25)); }
      else if (m.act === ACT.인사 || m.act === ACT.환호) { const k = sm01(at, 0, 0.2) * (1 - sm01(at, 1.8, 2.2)); for (const S of m.act === ACT.인사 ? ['L'] : ['L', 'R']) { const x = S === 'L' ? 1 : -1, arm = (n: string) => (n === 'arm' + S || n === 'fore' + S || n === 'hand' + S ? 1 : 0); rotate(P, ax.set(0, 0, 1), x * (2.1 + (m.act === ACT.환호 ? Math.sin(at * 11) * 0.2 : 0)) * k, arm); rotate(P, ax.set(0, 0, 1), Math.sin(at * 12) * 0.35 * k * +(m.act === ACT.인사), n => (n === 'fore' + S || n === 'hand' + S ? 1 : 0)); } if (m.act === ACT.환호) leap = Math.abs(Math.sin(at * 5.5)) * 0.35 * k; } }
    // ── 기울기: 빨라지면 앞으로, 멈추면 뒤로, 돌면 안쪽으로
    if (dt > 0) { const k = Math.min(1, dt * 9), gx = (lx - this.px) / dt, gz = (lz - this.pz) / dt; this.ax += (Math.max(-30, Math.min(30, gx)) - this.ax) * k; this.az += (Math.max(-34, Math.min(30, gz)) - this.az) * k; this.px = lx; this.pz = lz; this.bank += (Math.max(-7, Math.min(7, wrap(m.dir - this.pdir) / dt)) * this.run - this.bank) * Math.min(1, dt * 7); this.pdir = m.dir; }
    if (m.act !== ACT.구르기 && m.act !== ACT.쓰러짐 && m.act !== ACT.필살) { const all = (n: string) => (/^(thigh|shin)/.test(n) ? 0.45 : /^(foot|toe)/.test(n) ? 0 : /^(neck|head)/.test(n) ? 0.35 : 1); const fwd = this.run * (job === '검사' ? 0.13 : job === '도적' ? 0.42 : job === '마법사' ? 0.2 : 0.1) * Math.max(0, Math.cos(this.leg)) * back + this.az * 0.0085; rotate(P, ax.set(1, 0, 0), Math.max(-0.26, Math.min(0.5, fwd)), all); rotate(P, ax.set(0, 0, 1), -this.ax * 0.006 + this.bank * -0.035, all); P.hip[1] -= Math.max(0, -this.az) * 0.0022; }
    // ── 멈출 때: 앞발로 버티고 몸이 뒤로 젖혀졌다 돌아온다
    if (this.brace < 0.62) { const u = this.brace / 0.62, b = Math.sin(Math.min(1, u * 2.6) * Math.PI * 0.5) * (1 - sm01(u, 0.28, 1)), o = Math.sin(Math.max(0, u - 0.55) / 0.45 * Math.PI) * 0.05; rotate(P, ax.set(1, 0, 0), -0.33 * b + o, n => (/^(hips|spine)/.test(n) ? 1 : /^(neck|head)/.test(n) ? 0.2 : /^(clav|arm|fore|hand)/.test(n) ? 1 : 0)); rotate(P, ax.set(1, 0, 0), -0.62 * b, n => (n === 'thighL' ? 1 : n === 'shinL' ? 0.45 : 0)); rotate(P, ax.set(1, 0, 0), 0.4 * b, n => (n === 'thighR' ? 0.35 : n === 'shinR' ? 1.3 : 0)); P.hip[1] -= 0.085 * b; }
    // ── 세 번째 베기: 크게 치켜들었다가 온몸으로 내려친다
    if (m.act === ACT.베기3) { const c = COMBO[2], t = m.actT * c.rate, up = sm01(t, 0.02, 0.3) * (1 - sm01(t, c.hit - 0.13, c.hit)), dn = sm01(t, c.hit - 0.09, c.hit + 0.04) * (1 - sm01(t, c.hit + 0.12, c.hit + 0.42)); const top = (n: string) => (/^(spine|neck|clav|arm|fore|hand)/.test(n) ? 1 : n === 'head' ? 0.4 : n === 'hips' ? 0.25 : 0); rotate(P, ax.set(1, 0, 0), -0.42 * up + 0.34 * dn, top); P.hip[1] += 0.13 * up - 0.1 * dn; }
    // ── 무기 드는 자세
    const busy = acting && m.act !== ACT.맞음 && m.act !== ACT.이동 && m.act !== ACT.인사; this.carry += ((busy ? 0 : 1) - this.carry) * Math.min(1, dt * (busy ? 26 : 7)); this.weaponPose(this.carry); if (m.act === ACT.돌진 && job === '검사') this.thrust(sm01(m.actT, 0, 0.08) * (1 - sm01(m.actT, 0.34, 0.56)));
    this.smooth.apply(P, dt); this.rig.pose(P);
    const lift = float ? 0.07 + Math.sin(this.t * 1.8) * 0.015 : 0; this.group.position.set(m.x, m.y + lift + leap, m.z); this.group.rotation.y = m.dir + spin; this.group.updateMatrixWorld(true);
    for (const c of this.capes) c.update(dt, this.group.matrixWorld, P, m.y);
  }
  /** 마법사가 쏘는 몸짓: 왼손, 오른손, 두 손 */
  private bolt(n: number, t: number, A: Pose) { const P = this.pose, b = BOLTS[n - 1], k = sm01(t, 0, b.hit * 0.7) * (1 - sm01(t, b.hit + 0.12, b.end + 0.1)), wind = sm01(t, 0, b.hit * 0.6) * (1 - sm01(t, b.hit * 0.6, b.hit)); this.tmp.copy(P); sample('spellShoot', Math.min(0.48, t * (0.2 / b.hit)), false, A); blend(P, A, 0.55 * k, UPPER); rotate(P, UPV, (n === 1 ? 0.5 : n === 2 ? -0.5 : 0) * wind - (n === 1 ? 0.35 : n === 2 ? -0.35 : 0) * (k - wind), nm => (/^(spine2|spine3|neck|clav|arm|fore|hand)/.test(nm) ? 1 : nm === 'spine1' ? 0.4 : 0)); this.push = { n, k, wind }; }
  private push: { n: number; k: number; wind: number; how?: string } | null = null;
  private thrust(k: number) { if (k < 0.01) return; const P = this.pose, R = this.rig; R.solve(P); const c = R.world[B.spine3]; R.reach(P, B.armR, B.foreR, B.handR, t1.copy(c).add(t2.set(-0.12, -0.06, 0.62)).clone(), new T.Vector3(-0.8, -0.4, -0.2), k, handQ('R', new T.Vector3(0.02, 0.05, 1), new T.Vector3(0.3, -0.9, 0))); R.reach(P, B.armL, B.foreL, B.handL, t1.copy(c).add(t2.set(0.42, -0.02, -0.38)).clone(), new T.Vector3(0.6, -0.5, -0.6), k); }
  private weaponPose(k: number) {
    const p = this.push; this.push = null; if (k < 0.01 && !p) return; const P = this.pose, R = this.rig, c = B.spine3, q = new T.Quaternion(), bob = Math.sin(this.t * 1.6) * 0.006; R.solve(P); q.fromArray(P.q, c * 4);
    const from = (x: number, y: number, z: number) => t1.set(x, y, z).applyQuaternion(q).add(R.world[c]).clone(), dir = (x: number, y: number, z: number) => t2.set(x, y, z).applyQuaternion(q).normalize().clone(), r = this.run;
    if (this.job === '검사') { // 대검을 오른쪽 어깨에 걸친다. 달리면 조금 눕는다
      R.reach(P, B.armR, B.foreR, B.handR, from(-0.235, -0.115 + bob, 0.29), dir(-0.75, -0.75, -0.1), k, handQ('R', dir(-0.2, 0.66 - r * 0.3, -0.72 - r * 0.1), dir(0.45, 0.62, 0.5))); if (r < 0.98) R.reach(P, B.armL, B.foreL, B.handL, from(0.315, -0.43, 0.1), dir(0.9, 0, -0.5), k * (1 - r) * 0.75, handQ('L', dir(-0.3, 0.05, 1), dir(-0.5, -0.8, 0))); }
    else if (this.job === '궁수') R.reach(P, B.armL, B.foreL, B.handL, from(0.37, -0.24 + bob, 0.2 - r * 0.12), dir(0.8, -0.5, -0.7), k * 0.95, handQ('L', dir(0.16 + r * 0.1, 0.95 - r * 0.8, 0.12 + r * 0.9), dir(0.95 - r * 0.85, -0.12, 0.35 + r * 0.5)));
    else if (this.job === '마법사') { R.reach(P, B.armR, B.foreR, B.handR, from(-0.34, -0.24 + bob * 2, 0.24 - r * 0.5), dir(-0.35, -1, -0.3), k * 0.8); R.reach(P, B.armL, B.foreL, B.handL, from(0.33, -0.2 - bob * 2, 0.26 - r * 0.52), dir(0.35, -1, -0.3), k * 0.8); if (p) for (const S of ['L', 'R'] as const) { const x = S === 'L' ? 1 : -1, on = p.n === 3 || (p.n === 1) === (S === 'L'); R.reach(P, S === 'L' ? B.armL : B.armR, S === 'L' ? B.foreL : B.foreR, S === 'L' ? B.handL : B.handR, on ? (p.how === '불' ? from(x * (0.14 + p.wind * 0.16), 0.02 + p.wind * 0.62, 0.62 - p.wind * 0.6) : p.how === '얼음' ? from(x * (0.4 + p.wind * 0.16), 0.52 - p.wind * 0.9, 0.42 - p.wind * 0.14) : from(x * (0.12 + p.wind * 0.2), 0.02 + p.wind * 0.12, 0.62 - p.wind * 0.5)) : from(x * 0.36, -0.24, -0.12), dir(x * 0.6, -0.8, -0.2), p.k); } }
    else if (this.job === '도적') { const sp = this.t * 2.2, f = r; R.reach(P, B.armR, B.foreR, B.handR, from(-0.36, -0.2 - f * 0.01, 0.2 - f * 0.63), dir(-0.9, -0.3 + f * 0.7, -0.5), k * 0.92, handQ('R', dir(-0.75 + f * 0.7, 0.5 + Math.sin(sp) * 0.25 * (1 - f) - f * 0.65, 0.5 - f * 1.1), dir(0.3, -0.5, 0.6))); R.reach(P, B.armL, B.foreL, B.handL, from(0.36, -0.36 + f * 0.15, 0.12 - f * 0.55), dir(0.9, -0.2 + f * 0.6, -0.5), k * 0.92, handQ('L', dir(0.8 - f * 0.75, -0.35 + f * 0.1, 0.5 - f * 1.15), dir(-0.2, -0.8, 0.2))); }
    else { const g = r * 0.75; const a = t3.set(-0.3, -0.15 + bob, 0.28 - g * 0.1), ga = dir(-0.3 - g * 0.15, 1, 0.05 + g * 0.5); R.reach(P, B.armR, B.foreR, B.handR, from(a.x, a.y, a.z), pole.set(-0.9, -0.6, -0.2).clone(), k * 0.97, handQ('R', ga, dir(0.9, 0.1, 0.35))); if (r < 0.9) R.reach(P, B.armL, B.foreL, B.handL, from(-0.2, -0.36 + bob, 0.28), pole.set(0.9, -0.6, -0.2).clone(), k * 0.97 * (1 - r), handQ('L', ga, dir(-0.9, 0.1, 0.35))); }
    void m4;
  }
}
