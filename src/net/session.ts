// 방 하나. 누가 방장(심판)인지 정하고, 방장이 사라지면 이어받고, 길이 막히면 다른 친구를 거쳐 보낸다.
import type { Transport } from './transport';
import type { Ask, Ev, Save } from '../rules/world';
import { SCALE, unpack, type Seen } from '../rules/wire';
import type { Sheet } from '../rules/sheet';
import { type Job, party } from '../rules/data';

/** 친구에게 보이는 내 모습. gear는 [무기, 갑옷, 장신구]의 이름표와 강화, dv는 개발자 전용 모습(열쇠가 확인된 사람만 보인다) */
export interface Profile { name: string; job: Job; lv: number; xp: number; color?: string; head?: number; gear?: [string, number][]; power?: number; place?: string; pid?: string; dv?: boolean; tag?: boolean }
export interface Progress { n: number; s: number; c: number; stage: number }
/** 게임 규칙과 상관없이 친구끼리 바로 주고받는 말 */
export type Say = { t: 'chat'; text: string } | { t: 'emo'; n: number } | { t: 'ping'; x: number; z: number; what?: string } | { t: 'rank'; list: unknown[] } | { t: 'cosign'; text: string; sig: unknown };
export interface Pose { x: number; z: number; dir: number; vx: number; vz: number; act: number; seq: number; hp: number }
export interface Friend { id: string; profile: Profile; pose: Pose | null; poseAt: number; near: Set<string>; direct: boolean; hidden: boolean; heard: number; via: string; dev: boolean }
/** 심판 상자. 브라우저에서는 Web Worker, 시험에서는 그냥 함수 */
export interface Judge { ask(from: string, a: Ask, dev: boolean): void; leave(id: string): void; want(full: boolean): void; stop(): void; onOut: (snap: Uint8Array, ev: Ev[], save: Save | null, lag: number) => void }
export type MakeJudge = (save: Save | null, term: number) => Judge;
type Msg = { k: 'hi' | 'hb'; ver: string; pf: Profile; host: string; term: number; near: string[]; hid: boolean; since: number } | { k: 'ask'; a: Ask } | { k: 'ev'; e: Ev[]; term: number } | { k: 'save'; s: Save; term: number } | { k: 'give'; s: Save; term: number } | { k: 'say'; s: Say } | { k: 'chal'; n: string } | { k: 'sig'; n: string; s: string };

const JSON_ = 0, POSE = 1, SNAP = 2, VIA = 3;
const enc = new TextEncoder(), dec = new TextDecoder();
const frame = (type: number, body: Uint8Array) => { const o = new Uint8Array(body.length + 1); o[0] = type; o.set(body, 1); return o; };
const now = () => performance.now();

export class Session {
  friends = new Map<string, Friend>(); host = ''; term = 0; monsters = new Map<number, Seen>(); lastSave: Save | null = null; judge: Judge | null = null; hidden = false;
  sentBytes = 0; startedAt = Date.now(); hostLag = 0; handovers: { at: number; from: string; to: string; why: string }[] = [];
  onEvents = (_: Ev[]) => {}; onSnap = (_: { full: boolean; t: number }) => {}; onFriends = () => {}; onNotice = (_: string) => {}; onHost = (_: string) => {}; onOldVersion = () => {}; onNoRoom = () => {}; onSay = (_from: string, _s: Say) => {}; onMeet = (_id: string) => {}; sheet: Sheet | null = null; progress: Progress | null = null;
  /** 개발자 확인: 서명하기(열쇠가 있는 사람만)와 검사하기 */
  sign: ((text: string) => Promise<string>) | null = null; verify: (text: string, sig: string) => Promise<boolean> = async () => false; selfDev = false;
  private direct = new Set<string>(); private timers: ReturnType<typeof setInterval>[] = []; private lastSnap = now(); private lostAt = 0; private chal = new Map<string, string>(); private slow = 0; private over = false; private saveAt = 0;

  constructor(public net: Transport, public profile: Profile, create: boolean, private makeJudge: MakeJudge, public version: string, private patience = 2500, mine?: { sheet?: Sheet; progress?: Progress }) {
    if (mine?.sheet) this.sheet = mine.sheet; if (mine?.progress) this.progress = { ...mine.progress };
    net.onJoin = id => { this.direct.add(id); this.send(id, this.hi('hi')); this.changed(); };
    net.onLeave = id => { this.direct.delete(id); const f = this.friends.get(id); if (f) { f.direct = false; } setTimeout(() => this.prune(), 50); };
    net.onData = (from, d) => { try { this.take(from, d); } catch (e) { console.warn('이상한 메시지를 버렸어요', e); } };
    net.onProblem = t => this.onNotice(t);
    if (create) this.become(null, 1, '방을 만듦');
    else this.lastSnap = now() + 1e9;
    this.timers.push(setInterval(() => this.beat(), 1000), setInterval(() => this.watch(), 250));
    if (!create) this.timers.push(setTimeout(() => { if (!this.host && !this.over) this.onNoRoom(); }, 15000) as unknown as ReturnType<typeof setInterval>);
  }
  get me() { return this.net.id; }
  get isHost() { return this.host === this.me; }
  get people() { return this.friends.size + 1; }

  // ── 보내기 ──
  private raw(to: string, f: Uint8Array) { this.sentBytes += f.length; this.net.send(to, f); }
  private route(to: string): string { if (this.direct.has(to)) return to; for (const f of this.friends.values()) if (this.direct.has(f.id) && f.near.has(to)) return f.id; return ''; }
  private out(to: string, f: Uint8Array) {
    if (this.direct.has(to)) return this.raw(to, f);
    const via = this.route(to); if (!via) return; // 친구를 거쳐 보낸다
    const a = enc.encode(to), b = enc.encode(this.me), o = new Uint8Array(3 + a.length + b.length + f.length); o[0] = VIA; o[1] = a.length; o[2] = b.length; o.set(a, 3); o.set(b, 3 + a.length); o.set(f, 3 + a.length + b.length); this.raw(via, o);
  }
  private send(to: string, m: Msg) { this.out(to, frame(JSON_, enc.encode(JSON.stringify(m)))); }
  private all(m: Msg) { const f = frame(JSON_, enc.encode(JSON.stringify(m))); for (const id of this.friends.keys()) this.out(id, f); }
  ask(a: Ask) { if (this.isHost) this.judge?.ask(this.me, a, this.selfDev); else if (this.host) this.send(this.host, { k: 'ask', a }); }
  say(s: Say, to?: string) { if (to) this.send(to, { k: 'say', s }); else this.all({ k: 'say', s }); }
  private join(): Ask { const p = this.profile; return { q: 'join', name: p.name, job: p.job, lv: p.lv, xp: p.xp, ...(this.sheet ? { sheet: this.sheet } : {}), ...(this.progress ? { pr: this.progress } : {}) }; }
  sendPose(p: Pose) {
    const b = new Uint8Array(14), v = new DataView(b.buffer); v.setInt16(0, Math.round(p.x * SCALE)); v.setInt16(2, Math.round(p.z * SCALE)); v.setUint8(4, ((p.dir / (Math.PI * 2)) * 256) & 255); v.setInt8(5, Math.max(-127, Math.min(127, p.vx * 10))); v.setInt8(6, Math.max(-127, Math.min(127, p.vz * 10))); v.setUint8(7, p.act); v.setUint8(8, p.seq & 255); v.setUint16(9, Math.round(p.hp * 1000));
    const f = frame(POSE, b); for (const id of this.friends.keys()) this.out(id, f);
    if (this.isHost) this.judge?.ask(this.me, { q: 'pose', x: p.x, z: p.z, dir: p.dir }, false);
  }
  private hi(k: 'hi' | 'hb'): Msg { return { k, ver: this.version, pf: this.profile, host: this.host, term: this.term, near: [...this.direct], hid: this.hidden, since: this.startedAt }; }

  // ── 받기 ──
  private take(from: string, d: Uint8Array) {
    const type = d[0], body = d.subarray(1);
    if (type === VIA) { const la = d[1], lb = d[2], to = dec.decode(d.subarray(3, 3 + la)), src = dec.decode(d.subarray(3 + la, 3 + la + lb)), inner = d.subarray(3 + la + lb);
      if (inner[0] === VIA) return; if (to === this.me) this.take(src, inner); else if (this.direct.has(to)) this.raw(to, d); return; }
    if (type === POSE) { const f = this.friends.get(from); if (!f || body.length < 11) return; const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
      f.pose = { x: v.getInt16(0) / SCALE, z: v.getInt16(2) / SCALE, dir: (v.getUint8(4) / 256) * Math.PI * 2, vx: v.getInt8(5) / 10, vz: v.getInt8(6) / 10, act: v.getUint8(7), seq: v.getUint8(8), hp: v.getUint16(9) / 1000 }; f.poseAt = now(); f.heard = now();
      if (this.isHost) this.judge?.ask(from, { q: 'pose', x: f.pose.x, z: f.pose.z, dir: f.pose.dir }, false); return; }
    if (type === SNAP) { if (from !== this.host) return; this.snap(body); return; }
    if (type !== JSON_) return;
    const m = JSON.parse(dec.decode(body)) as Msg;
    if (m.k === 'hi' || m.k === 'hb') {
      if (m.ver !== this.version) { this.onOldVersion(); return; }
      let f = this.friends.get(from); const fresh = !f;
      if (!f) { if (this.friends.size + 1 >= party.최대인원) return; f = { id: from, profile: m.pf, pose: null, poseAt: 0, near: new Set(), direct: this.direct.has(from), hidden: false, heard: now(), via: '', dev: false }; this.friends.set(from, f); this.send(from, this.hi('hi')); void this.challenge(from); }
      f.profile = m.pf; f.near = new Set(m.near); f.hidden = m.hid; f.heard = now(); f.direct = this.direct.has(from); f.via = f.direct ? '' : this.route(from);
      this.claim(m.host, m.term, from);
      for (const id of m.near) if (id !== this.me && !this.friends.has(id) && !this.direct.has(id)) this.send(id, this.hi('hi')); // 직접은 안 닿아도 거쳐서 인사
      if (fresh) { this.judge?.want(true); this.changed(); this.onMeet(from); }
      return; }
    if (m.k === 'ask') { if (this.isHost) this.judge?.ask(from, m.a, !!this.friends.get(from)?.dev); return; }
    if (m.k === 'ev') { if (from === this.host) this.events(m.e); return; }
    if (m.k === 'save') { if (from === this.host) this.lastSave = m.s; return; }
    if (m.k === 'say') { if (this.friends.has(from) && m.s && typeof m.s === 'object') this.onSay(from, m.s); return; }
    if (m.k === 'give') { if (from === this.host) this.become(m.s, m.term, '방장이 넘겨줌'); return; }
    if (m.k === 'chal') { if (this.sign && m.n.length < 80) void this.sign(`rpjj|${m.n}|${this.me}|${from}`).then(s => this.send(from, { k: 'sig', n: m.n, s })); return; }
    if (m.k === 'sig') { const n = this.chal.get(from); if (n && n === m.n) { this.chal.delete(from); void this.verify(`rpjj|${n}|${from}|${this.me}`, m.s).then(ok => { const f = this.friends.get(from); if (f && ok) { f.dev = true; this.changed(); } }); } }
  }
  /** 매번 새 문제를 낸다. 답할 수 있는 것은 열쇠를 가진 사람뿐이다 */
  async challenge(id: string) { const n = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join(''); this.chal.set(id, n); this.send(id, { k: 'chal', n }); }
  announceDev() { for (const id of this.friends.keys()) this.send(id, this.hi('hi')); }
  recheck() { for (const f of this.friends.values()) if (!f.dev && !this.chal.has(f.id)) void this.challenge(f.id); else if (!f.dev) this.send(f.id, { k: 'chal', n: this.chal.get(f.id)! }); }

  private snap(b: Uint8Array) { const s = unpack(b); if (!s) return; this.lastSnap = now(); this.lostAt = 0;
    if (s.full) { const keep = new Set(s.ms.map(m => m.id)); for (const id of this.monsters.keys()) if (!keep.has(id)) this.monsters.delete(id); }
    for (const m of s.ms) this.monsters.set(m.id, m); for (const id of s.gone) this.monsters.delete(id); this.onSnap(s); }
  private events(e: Ev[]) { for (const x of e) { if (x.e === 'xp' && x.id === this.me) { this.profile.lv = x.lv; this.profile.xp = x.xp; } else if (x.e === 'sheet' && x.id === this.me) this.sheet = x.s; else if (x.e === 'gold' && x.id === this.me && this.sheet) this.sheet.gold = x.g; else if (x.e === 'heal' && x.id === this.me && this.sheet) this.sheet.pot = x.pot; else if (x.e === 'quest' || x.e === 'world') { const q = (this.progress ??= { n: 1, s: 0, c: 0, stage: 0 }); if (x.e === 'quest') Object.assign(q, x.q); else q.stage = x.stage; } } this.onEvents(e); }
  /** 남의 가방과 돈은 보내지 않는다 */
  private spread(ev: Ev[], term: number) { const own = (x: Ev) => x.e === 'sheet' || x.e === 'deny' || x.e === 'gold' || x.e === 'heal' || x.e === 'drop'; const pub = ev.filter(x => !own(x)); for (const id of this.friends.keys()) { const e = pub.length === ev.length ? ev : ev.filter(x => !own(x) || ('id' in x ? x.id : x.e === 'drop' ? x.d.to : '') === id); if (e.length) this.send(id, { k: 'ev', e, term }); } }

  // ── 방장 ──
  /** 임기(term)가 큰 쪽이 진짜 방장. 같으면 이름표가 앞선 쪽 */
  private claim(host: string, term: number, from: string) {
    if (!host || term < this.term || (term === this.term && (host === this.host || (this.host && host > this.host)))) return;
    if (host !== from && !this.friends.has(host) && host !== this.me) return; // 이미 떠난 방장의 소문은 믿지 않는다
    if (host === this.me && !this.isHost) return;
    const was = this.isHost; this.host = host; this.term = term; this.lastSnap = now(); this.lostAt = 0; if (was) { this.judge?.stop(); this.judge = null; }
    this.monsters.clear(); this.ask(this.join()); this.onHost(host); this.changed();
  }
  private become(save: Save | null, term: number, why: string) {
    const from = this.host; this.judge?.stop(); this.host = this.me; this.term = term; this.lastSnap = now(); this.lostAt = 0; this.slow = 0;
    this.handovers.push({ at: now(), from, to: this.me, why });
    const j = this.judge = this.makeJudge(save, term);
    j.onOut = (snap, ev, sv, lag) => { if (this.judge !== j) return; this.hostLag = lag; const f = frame(SNAP, snap); for (const id of this.friends.keys()) this.out(id, f); this.snap(snap); if (ev.length) { this.spread(ev, term); this.events(ev); }
      if (sv) { this.lastSave = sv; if (now() - this.saveAt > 1800) { this.saveAt = now(); this.all({ k: 'save', s: sv, term }); } } this.lagCheck(lag); };
    j.ask(this.me, this.join(), false); this.all(this.hi('hb')); this.onHost(this.me); this.changed();
  }
  /** 다른 창을 보느라 심판이 느려지면 게임을 보고 있는 친구에게 넘긴다 */
  private lagCheck(lag: number) { this.slow = this.hidden && lag > 160 ? this.slow + 1 : Math.max(0, this.slow - 1); if (this.slow > 6) { this.slow = 0; this.give('느려져서'); } }
  give(_why = '', to = [...this.friends.values()].filter(f => !f.hidden && f.direct && !this.fakes.has(f.id) && now() - f.heard < 2500).sort((a, b) => (a.id < b.id ? -1 : 1))[0]?.id) {
    if (!to || !this.isHost || !this.lastSave) return false; this.send(to, { k: 'give', s: this.lastSave, term: this.term + 1 }); return true; }
  private watch() {
    if (this.over || this.isHost || !this.host) return; const quiet = now() - this.lastSnap, gone = !this.friends.has(this.host) || !this.route(this.host);
    if (quiet < (gone ? 600 : this.patience)) { this.lostAt = 0; return; }
    this.lostAt ||= now();
    // 순서대로 나선다: 보고 있는 사람 먼저, 그다음 이름표 순서. 한 사람이 못 하면 0.7초 뒤 다음 사람
    const line = [{ id: this.me, hid: this.hidden }, ...[...this.friends.values()].filter(f => f.id !== this.host && now() - f.heard < 2600).map(f => ({ id: f.id, hid: f.hidden }))].sort((a, b) => +a.hid - +b.hid || (a.id < b.id ? -1 : 1));
    if (now() - this.lostAt >= line.findIndex(p => p.id === this.me) * 700) { const old = this.host, s = this.lastSave; if (s) s.ps = s.ps.filter(p => p.id !== old || this.friends.has(old)); this.become(s, this.term + 1, '방장이 사라짐'); this.onNotice('방장이 바뀌었어요. 그대로 이어서 하면 돼요.'); }
  }
  /** 혼자서도 여럿인 때를 시험하려고 부르는 가짜 친구(개발자, 내가 방장일 때만) */
  fakes = new Map<string, Profile>();
  fake(id: string, p: Profile, sheet: Sheet) { if (!this.isHost || this.people >= party.최대인원) return false; this.fakes.set(id, p); this.friends.set(id, { id, profile: p, pose: null, poseAt: 0, near: new Set(), direct: false, hidden: false, heard: now(), via: '', dev: false }); this.judge?.ask(id, { q: 'join', name: p.name, job: p.job, lv: p.lv, xp: p.xp, sheet }, false); this.changed(); return true; }
  fakeAsk(id: string, a: Ask) { if (this.isHost && this.fakes.has(id)) this.judge?.ask(id, a, false); }
  fakeOff() { for (const id of this.fakes.keys()) { this.friends.delete(id); this.judge?.leave(id); } this.fakes.clear(); this.changed(); }
  private beat() { this.all(this.hi('hb')); this.prune(); }
  private prune() { for (const f of [...this.friends.values()]) { if (this.fakes.has(f.id)) { f.heard = now(); continue; } f.direct = this.direct.has(f.id); if ((!f.direct && !this.route(f.id)) || now() - f.heard > (f.hidden ? 70000 : 12000)) { this.friends.delete(f.id); this.judge?.leave(f.id); this.changed(); } } }
  private changed() { this.onFriends(); }
  leave() { if (this.isHost) this.give('나감'); this.over = true; this.timers.forEach(clearInterval); this.judge?.stop(); this.net.leave(); }
}
