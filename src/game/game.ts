// 게임 한 판: 방(session)과 화면(view)을 이어 준다.
import * as T from 'three';
import { type Combat, defaultCombat, KINDS, levelRow, maxHp, mon } from '../rules/data';
import { ACT, COMBO } from '../rules/moves';
import { height, solids, START, wheat } from '../rules/terrain';
import { M, type Ev } from '../rules/world';
import type { Session } from '../net/session';
import { Field, QUALITY } from '../view/field';
import { Fx } from '../view/fx';
import { Hero, type Motion } from '../view/hero';
import { Monsters } from '../view/monsters';
import { U } from '../view/paint';
import { Sky } from '../view/sky';
import { OLD } from '../view/heroes';
import { Village } from '../view/village';
import { loadClips } from '../view/skeleton';
import { DevPanel } from '../dev/panel';
import { Hud } from '../ui/hud';
import { Controls } from './input';
import { Player } from './player';
import { sfx } from './sound';
interface Avatar { hero: Hero | BoxHero; m: Motion; tag: T.Sprite | null; seq: number }
/** 연결 시험용 네모난 모험가 */
class BoxHero { group = new T.Group(); capes: never[] = []; stepped = 0; private arm: T.Mesh; constructor(color: string, s: T.Scene) { const m = new T.MeshLambertMaterial({ color }), a = new T.Mesh(new T.BoxGeometry(0.7, 1.7, 0.5).translate(0, 0.85, 0), m); this.arm = new T.Mesh(new T.BoxGeometry(0.12, 0.12, 1.6).translate(0, 0, 0.8), new T.MeshLambertMaterial({ color: '#dddddd' })); this.arm.position.set(-0.4, 1.1, 0); a.castShadow = true; this.group.add(a, this.arm); s.add(this.group); } dispose() { this.group.removeFromParent(); } update(m: Motion) { this.group.position.set(m.x, m.y, m.z); this.group.rotation.y = m.dir; this.arm.rotation.y = m.act >= 1 && m.act <= 3 ? 1.4 - m.actT * 7 : 0; this.group.rotation.x = 0; this.group.scale.y = m.act === ACT.구르기 ? 0.45 : m.act === ACT.쓰러짐 ? 0.2 : 1; } weapon(a: T.Vector3, b: T.Vector3) { this.group.updateMatrixWorld(); a.set(-0.4, 1.1, 1.6).applyMatrix4(this.arm.matrixWorld.clone().setPosition(this.group.position)); b.copy(this.group.position); } }
export interface Options { quality: string; box: boolean; bot: boolean; demo: boolean; dev: boolean }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Game {
  scene = new T.Scene(); camera = new T.PerspectiveCamera(42, 1, 0.1, 4000); renderer: T.WebGLRenderer; input: Controls; player = new Player(); combat: Combat = defaultCombat(); session!: Session; hud!: Hud; dev: DevPanel | null = null; freeCam = false; showRange = false; menu = true; fps = 60; frame = 0;
  private sky!: Sky; private field: Field | null = null; private village!: Village; private fx!: Fx; private mobs!: Monsters; private av = new Map<string, Avatar>(); private me!: Avatar; private solid = solids(0); private stage = 0; private time = 0.36; private rate = 1; private shake = 0; private last = 0; private look = new T.Vector3(START.x, 11, START.z); private range: T.Mesh; private tip = new T.Vector3(); private base = new T.Vector3(); private dead = 0; private step0 = 0; private brake0 = 0; private kick = new T.Vector2(); private calm = 0; private t = 0; private menuT = 0; private noAim = 0;
  /** 시험과 영상 촬영에서 손 대신 조작한다 */
  pilot: ((g: Game, dt: number) => { mx: number; mz: number; attack: boolean; roll: boolean; aim?: number } | null) | null = null; camPilot: ((g: Game, dt: number) => boolean) | null = null;
  constructor(public canvas: HTMLCanvasElement, public o: Options) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFShadowMap; this.input = new Controls(canvas);
    this.range = new T.Mesh(new T.RingGeometry(0.4, 1, 40, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#4fd1ff', transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false })); this.range.visible = false; this.scene.add(this.range);
  }
  async load(tell: (t: string) => void) {
    const q = QUALITY[this.o.quality] ?? QUALITY.높음; tell('동작을 불러오는 중'); await loadClips(import.meta.env.BASE_URL); await document.fonts.load("700 20px 'Gowun Batang'", '가').catch(() => {}); tell('밀을 심는 중'); await new Promise(r => setTimeout(r, 20));
    this.sky = new Sky(this.scene, this.renderer, this.o.box ? 0 : q.shadow); this.village = new Village(this.scene); this.fx = new Fx(this.scene); this.mobs = new Monsters(this.scene);
    if (this.o.box) { const g = new T.PlaneGeometry(400, 400, 100, 100).rotateX(-Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, height(P.getX(i), P.getZ(i))); g.computeVertexNormals(); this.scene.add(new T.Mesh(g, new T.MeshLambertMaterial({ color: '#c9a040' }))); } else this.field = new Field(this.scene, q);
    this.mobs.onNotice = m => { if (Math.hypot(m.x - this.player.x, m.z - this.player.z) < 18) sfx.notice(); }; this.mobs.onGone = m => { if (m.kind === '슬라임') this.fx.goo(m.x, m.y, m.z, '#7fdc98'); else this.fx.dust(m.x, m.y + 0.3, m.z, 9, 0.6); sfx.pop(); };
    this.hook(); this.resize(); addEventListener('resize', () => this.resize());
  }
  private resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.o.quality === '최고' ? 2 : this.o.quality === '낮음' ? 0.8 : 1.25)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  start(s: Session, color: string) {
    this.session = s; this.menu = false; this.hud = new Hud(this); this.me = { hero: this.hero(color), m: { x: 0, y: 0, z: 0, dir: 0, vx: 0, vz: 0, act: 0, seq: 0, actT: 0 }, tag: null, seq: 0 }; this.player.x = START.x + (Math.random() - 0.5) * 3; this.player.z = START.z + (Math.random() - 0.5) * 3; this.input.enabled = true; this.input.yaw = Math.PI;
    s.onEvents = e => this.events(e); s.onFriends = () => this.friends(); s.onNotice = t => this.hud.toast(t); s.onHost = () => this.friends(); if (this.o.dev) this.dev = new DevPanel(this); this.friends();
    setInterval(() => this.sendPose(), 1000 / 18); setInterval(() => { this.fps = this.frame; this.frame = 0; }, 1000); document.addEventListener('visibilitychange', () => { s.hidden = document.hidden; });
  }
  /** 화면이 바뀌지 않아도 계산만 확인할 때 쓴다 */
  unlockDev() { this.o.dev = true; this.dev ??= new DevPanel(this); }
  private hero(color: string) { return this.o.box ? new BoxHero(color, this.scene) : new Hero('검사', this.scene, { ...OLD, c: color }); }
  private sendPose() { const p = this.player; if (this.session.host) this.session.sendPose({ x: p.x, z: p.z, dir: ((p.dir % 6.28319) + 6.28319) % 6.28319, vx: p.vx, vz: p.vz, act: p.act, seq: p.seq, hp: p.hp }); }
  private friends() { const fs = this.session.friends; for (const f of fs.values()) if (!this.av.has(f.id)) { const [name, color] = f.profile.name.split('\u0001'); this.av.set(f.id, { hero: this.hero(color || '#2f5fa8'), m: { x: f.pose?.x ?? START.x, y: 0, z: f.pose?.z ?? START.z, dir: 0, vx: 0, vz: 0, act: 0, seq: 0, actT: 0 }, tag: this.hud.nameTag(name, this.scene), seq: 0 }); this.hud.toast(`${name} 님이 왔어요`); } for (const [id, a] of this.av) if (!fs.has(id)) { a.hero.dispose(); a.tag?.removeFromParent(); this.av.delete(id); } this.hud.party(); }
  warp(x: number, z: number) { this.player.x = x; this.player.z = z; this.player.vx = this.player.vz = 0; this.look.set(x, height(x, z), z); }
  get lv() { return this.session.profile.lv; }
  private hook() {
    const p = this.player; p.assist = (x, z, dir) => { let best: { dir: number; dist: number } | null = null, sc = 1e9; for (const m of this.mobs.mobs.values()) { if (m.st === M.쓰러짐) continue; const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz) - mon(m.kind).크기; if (d > 3.4) continue; const a = Math.atan2(dx, dz), off = Math.abs(wrap(a - dir)); if (off > 1.15) continue; const s = d + off * 1.6; if (s < sc) { sc = s; best = { dir: a, dist: d }; } } return best; };
    p.onSwing = n => { sfx.swing(n); this.calm = 5; }; p.onRoll = () => { sfx.roll(); this.fx.dust(p.x, height(p.x, p.z), p.z, 7, 0.55); if (wheat(p.x, p.z) > 0.4) this.fx.chaff(p.x, height(p.x, p.z) + 0.4, p.z, 14, p.dir, 0.8); };
    p.onHit = n => { const c = this.combat, half = ((c.검각도 * (n === 3 ? 0.75 : 1)) / 2) * (Math.PI / 180), ids: number[] = [], y = height(p.x, p.z), R = c.검거리 * (n === 3 ? 1.12 : 1); let first = true; for (const m of this.mobs.mobs.values()) { if (m.st === M.쓰러짐) continue; const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz); if (d - mon(m.kind).크기 > R || (d > 0.8 && Math.abs(wrap(Math.atan2(dx, dz) - p.dir)) > half)) continue; ids.push(m.id); this.mobs.hurt(m.id, p.dir, n === 3); const k = Math.max(0, 1 - 0.55 / (d || 1)); if (m.kind === '슬라임') this.fx.goo(m.x, m.y, m.z, '#7fdc98', n === 3 ? 12 : 7); this.fx.sparks(p.x + dx * k, m.y + 0.65, p.z + dz * k, p.dir + (n === 2 ? 0.9 : n === 1 ? -0.9 : 0), n === 3); if (first) { sfx.hit(n === 3, false); first = false; } }
      if (ids.length) { p.stop = n === 3 ? c.세번째멈춤 : c.멈춤시간; this.shake = Math.max(this.shake, n === 3 ? 0.55 : 0.24); this.kick.set(Math.sin(p.dir), Math.cos(p.dir)).multiplyScalar(n === 3 ? 0.22 : 0.09); this.session.ask({ q: 'hit', ids, combo: n - 1, dir: p.dir }); }
      const cut = this.field?.cut(p.x, p.z, p.dir, R + 0.25, half) ?? 0; if (cut > 6) this.fx.chaff(p.x + Math.sin(p.dir) * 1.7, y + 0.5, p.z + Math.cos(p.dir) * 1.7, Math.min(46, Math.round(cut / 4)), p.dir + (n === 2 ? 0.8 : -0.8), 1.1); if (n === 3) { this.fx.dust(p.x + Math.sin(p.dir) * 1.9, height(p.x + Math.sin(p.dir) * 1.9, p.z + Math.cos(p.dir) * 1.9), p.z + Math.cos(p.dir) * 1.9, 8, 0.7); this.shake = Math.max(this.shake, 0.22); } };
  }
  private events(e: Ev[]) {
    const p = this.player, me = this.session.me;
    for (const x of e) { if (x.e === 'hit') { const m = this.mobs.mobs.get(x.m), y = (m?.y ?? height(x.x, x.z)) + 1.2, mine = x.by === me; this.hud.number(x.x, y, x.z, x.d, x.crit, mine); if (mine) { if (x.crit) { sfx.hit(true, true); this.shake = Math.max(this.shake, 0.4); this.fx.shock(x.x, y - 1, x.z, 1.6, '#ffe39a'); } this.calm = 5; } else this.mobs.hurt(x.m, x.dir, false); }
      else if (x.e === 'strike') { if (x.to.includes(me) && p.hp > 0 && Math.hypot(p.x - x.x, p.z - x.z) < x.r + 0.38 && !p.safe) this.session.ask({ q: 'hurt', m: x.m }); else if (x.to.includes(me) && p.safe && Math.hypot(p.x - x.x, p.z - x.z) < x.r + 1.4) this.hud.pop('피했다!', p.x, height(p.x, p.z) + 2.3, p.z); }
      else if (x.e === 'hurt') { if (x.id === me) { p.hp = x.hp / x.max; p.hurt(p.x - Math.sin(p.dir), p.z - Math.cos(p.dir), false); this.shake = Math.max(this.shake, 0.45); sfx.hurt(); this.hud.hurt(); this.calm = 5; } }
      else if (x.e === 'down') { if (x.id === me) { p.hp = 0; p.hurt(p.x, p.z + 1, true); this.dead = 3.2; this.hud.toast('쓰러졌어요. 곧 다시 일어납니다.'); } }
      else if (x.e === 'up') { if (x.id === me) { p.hp = 1; p.rise(); this.dead = 0; } }
      else if (x.e === 'xp') { if (x.id === me) this.hud.xp(x.n); if (x.up) { const a = x.id === me ? this.me.m : this.av.get(x.id)?.m; if (a) this.fx.pillar(a.x, height(a.x, a.z), a.z); if (x.id === me) { p.hp = 1; sfx.level(); this.hud.level(x.lv); } } }
      else if (x.e === 'combat') { Object.assign(this.combat, x.c); this.dev?.sync(); }
      else if (x.e === 'world') { this.time = x.time; this.rate = x.rate; if (x.stage !== this.stage) { this.stage = x.stage; this.village.set(x.stage); this.solid = solids(x.stage); } } }
  }
  run() { this.last = performance.now(); const loop = () => { const n = performance.now(), dt = Math.min(0.05, (n - this.last) / 1000); this.last = n; this.tick(dt); requestAnimationFrame(loop); }; loop(); }
  tick(dt: number) {
    this.frame++; this.t += dt; U.uTime.value += dt; this.time = (this.time + (dt * this.rate) / 1440) % 1; const cam = this.camera;
    if (this.menu) { this.menuT += dt; const a = this.menuT * 0.02; cam.position.set(START.x + 5.5 + Math.sin(a) * 1.5, height(START.x, START.z) + 3.1, START.z + 9); cam.lookAt(START.x + 1 + Math.sin(a * 0.7) * 2, height(START.x, START.z) - 0.6, START.z - 26); this.look.set(START.x, height(START.x, START.z), START.z); this.scenery(dt); return; }
    const p = this.player, I = this.input; let inp = { mx: 0, mz: 0, attack: false, roll: false, aim: I.yaw as number | undefined }; const auto = this.pilot?.(this, dt); if (auto) inp = { aim: I.yaw, ...auto }; else if (!this.freeCam) inp = { ...I.move(), ...I.take(), aim: I.yaw }; else I.take(); if (this.dead > 0) { this.dead -= dt; if (this.dead <= 0) this.session.ask({ q: 'rise' }); }
    const pd = p.update(dt, { ...inp, aim: inp.aim ?? I.yaw, hold: !auto && I.held && !this.freeCam && (I.locked || this.noAim > 0) }, this.combat, this.solid); const y = height(p.x, p.z);
    Object.assign(this.me.m, { x: p.x, y, z: p.z, dir: p.dir, vx: p.vx, vz: p.vz, act: p.act, seq: p.seq, actT: p.actT }); this.me.hero.update(this.me.m, pd || 1e-4); if (this.me.hero.stepped !== this.step0) { this.step0 = this.me.hero.stepped; const w = wheat(p.x, p.z) > 0.4; sfx.step(w); if (w) this.fx.chaff(p.x, y + 0.45, p.z, 2, p.dir, 0.4); else this.fx.dust(p.x, y, p.z, 1, 0.3); }
    if (this.me.hero instanceof Hero && this.me.hero.braked !== this.brake0) { this.brake0 = this.me.hero.braked; const fx = p.x + Math.sin(p.dir) * 0.45, fz = p.z + Math.cos(p.dir) * 0.45; this.fx.dust(fx, y, fz, 7, 0.55); if (wheat(p.x, p.z) > 0.4) this.fx.chaff(fx, y + 0.35, fz, 7, p.dir, 0.7); }
    const sw = p.act >= 1 && p.act <= 3, S = sw ? COMBO[p.act - 1] : null, tt = p.actT * (S?.rate ?? 1); this.me.hero.weapon(this.tip, this.base); this.fx.trail(!!S && tt > S.hit - 0.13 && tt < S.hit + 0.12, this.tip, this.base); this.field?.press(p.x, p.z, p.act === ACT.구르기 ? 1.15 : 0.85); this.range.visible = this.showRange; if (this.showRange) { this.range.position.set(p.x, y + 0.15, p.z); this.range.scale.setScalar(this.combat.검거리); }
    for (const f of this.session.friends.values()) { const a = this.av.get(f.id); if (!a || !f.pose) continue; const m = a.m, age = Math.min(0.25, (performance.now() - f.poseAt) / 1000), tx = f.pose.x + f.pose.vx * age, tz = f.pose.z + f.pose.vz * age, far = Math.hypot(tx - m.x, tz - m.z) > 5, k = far ? 1 : 1 - Math.exp(-dt * 11); m.x += (tx - m.x) * k; m.z += (tz - m.z) * k; m.dir += wrap(f.pose.dir - m.dir) * Math.min(1, dt * 13); m.vx += (f.pose.vx - m.vx) * Math.min(1, dt * 12); m.vz += (f.pose.vz - m.vz) * Math.min(1, dt * 12); m.y = height(m.x, m.z); if (f.pose.seq !== a.seq) { a.seq = f.pose.seq; m.act = f.pose.act; m.seq = f.pose.seq; m.actT = 0; } else m.actT += dt; if (m.act >= 1 && m.act <= 3 && m.actT > 1.5) m.act = 0; a.hero.update(m, dt); this.field?.press(m.x, m.z, 0.8); if (a.tag) a.tag.position.set(m.x, m.y + 2.55, m.z); }
    this.mobs.update(this.session.monsters, dt, p.stop); if (this.field) for (const m of this.mobs.mobs.values()) if (m.speed > 0.4 && Math.hypot(m.x - p.x, m.z - p.z) < 34) this.field.press(m.x, m.z, mon(m.kind).크기 * 0.95 + 0.15);
    // ── 카메라: 뒤에서 비스듬히. 맞는 순간에만 살짝 흔들린다
    this.shake = Math.max(0, this.shake - dt * 2.6); this.kick.multiplyScalar(Math.exp(-dt * 11)); if (this.camPilot?.(this, dt)) { /* 촬영용 */ } else if (this.freeCam) { const { f, r } = I.axis(), v = (I.keys.has('ShiftLeft') ? 40 : 12) * dt, F = I.free, cy = Math.cos(I.pitch); F.x += (Math.sin(I.yaw) * cy * f - Math.cos(I.yaw) * r) * v; F.z += (Math.cos(I.yaw) * cy * f + Math.sin(I.yaw) * r) * v; F.y += (-Math.sin(I.pitch) * f + +I.keys.has('KeyE') - +I.keys.has('KeyQ')) * v; cam.position.set(F.x, F.y, F.z); cam.lookAt(F.x + Math.sin(I.yaw) * cy, F.y - Math.sin(I.pitch), F.z + Math.cos(I.yaw) * cy); }
    else { const k = 1 - Math.exp(-dt * 11); this.look.x += (p.x + p.vx * 0.12 - this.look.x) * k; this.look.z += (p.z + p.vz * 0.12 - this.look.z) * k; this.look.y += (y - this.look.y) * (1 - Math.exp(-dt * 7)); const L = this.look, d = I.dist, cp = Math.cos(I.pitch), ox = -Math.sin(I.yaw) * cp * d, oz = -Math.cos(I.yaw) * cp * d; let cy = L.y + 1.5 + Math.sin(I.pitch) * d; cy = Math.max(cy, height(L.x + ox, L.z + oz) + 2.4); const s = this.shake * this.shake * 0.55 * (this.hud.calmShake ? 0.2 : 1); cam.position.set(L.x + ox + Math.sin(this.t * 61) * s + this.kick.x, cy + Math.sin(this.t * 53 + 1) * s, L.z + oz + Math.sin(this.t * 47 + 2) * s + this.kick.y); cam.lookAt(L.x + this.kick.x, L.y + 2.75, L.z + this.kick.y); }
    this.scenery(dt); this.calm -= dt; this.hud.tick(dt, this.calm > 0);
  }
  private scenery(dt: number) { this.sky.update(this.time, dt, this.camera.position, this.look); this.camera.getWorldDirection(this.tip); U.uFocus.value.set(this.look.x, this.look.y + 1.1, this.look.z); const e = this.base.copy(this.look).addScaledVector(this.tip.setY(0).normalize(), 15); if (this.freeCam || this.menu) e.copy(this.camera.position).addScaledVector(this.tip, 24); this.field?.update(dt, e); this.village.update(dt, this.camera.position); this.fx.update(dt, this.camera); this.renderer.render(this.scene, this.camera); }
  /** 가까운 적을 찾아 싸우는 자동 조작(가짜 친구, 시험) */
  static bot(): NonNullable<Game['pilot']> { let t = 0, a = Math.random() * 6; return (g, dt) => { t += dt; const p = g.player; let b: { x: number; z: number; d: number } | null = null; for (const m of g.session.monsters.values()) { if (KINDS[m.kind] === '허수아비' || m.st === M.쓰러짐) continue; const d = Math.hypot(m.x - p.x, m.z - p.z); if (!b || d < b.d) b = { x: m.x, z: m.z, d }; } if (!b) { a += dt * 0.3; return { mx: Math.sin(a) * 0.7, mz: Math.cos(a) * 0.7, attack: false, roll: false }; } const dx = (b.x - p.x) / (b.d || 1), dz = (b.z - p.z) / (b.d || 1), go = b.d > 1.9; return { mx: go ? dx : 0, mz: go ? dz : 0, attack: b.d < 2.7 && Math.sin(t * 20) > 0, roll: b.d < 4 && Math.random() < dt * 0.15, aim: Math.atan2(dx, dz) }; }; }
  status() { const s = this.session, r = this.renderer.info.render; return `초당 프레임 ${this.fps}   그린 삼각형 ${(r.triangles / 1e6).toFixed(2)}백만 (${r.calls}번)\n몬스터 ${s.monsters.size}   자리 ${this.player.x.toFixed(1)}, ${this.player.z.toFixed(1)}\n방장 ${s.isHost ? '나' : s.host.slice(0, 6) || '찾는 중'}   임기 ${s.term}   심판 간격 ${s.hostLag.toFixed(0)}ms`; }
  get myMax() { return maxHp('검사', this.lv); } get need() { return levelRow(this.lv).다음까지; }
}
