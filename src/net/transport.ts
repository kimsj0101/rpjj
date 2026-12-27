// 전송 방식의 약속. 나중에 다른 방식으로 바꾸려면 이 약속만 지키면 된다.
export interface Transport {
  id: string;
  send(to: string, data: Uint8Array): void;
  leave(): void;
  onJoin: (id: string) => void; onLeave: (id: string) => void; onData: (from: string, data: Uint8Array) => void; onProblem: (text: string) => void;
}
/** 시험용: 같은 프로그램 안의 가짜 인터넷. 지연과 막힌 길을 흉내 낸다 */
export class FakeNet {
  nodes = new Map<string, FakeTransport>(); blocked = new Set<string>(); bytes = 0;
  constructor(public delay = 0, public jitter = 0) {}
  open(a: string, b: string) { return !this.blocked.has([a, b].sort().join('|')); }
  join(id: string) { const t = new FakeTransport(id, this); this.nodes.set(id, t);
    for (const o of this.nodes.values()) if (o !== t && this.open(id, o.id)) setTimeout(() => { if (!this.nodes.has(id) || !this.nodes.has(o.id)) return; o.onJoin(id); t.onJoin(o.id); }, 5); return t; }
  /** 인사 없이 사라짐(창을 갑자기 닫음) */
  drop(id: string, notice = 800) { this.nodes.delete(id); setTimeout(() => { for (const o of this.nodes.values()) if (this.open(id, o.id)) o.onLeave(id); }, notice); }
}
class FakeTransport implements Transport {
  onJoin = (_: string) => {}; onLeave = (_: string) => {}; onData = (_: string, __: Uint8Array) => {}; onProblem = (_: string) => {};
  private lane = new Map<string, number>();
  constructor(public id: string, private net: FakeNet) {}
  send(to: string, d: Uint8Array) { const n = this.net; if (!n.nodes.has(to) || !n.nodes.has(this.id) || !n.open(this.id, to)) return; n.bytes += d.length; const c = d.slice();
    const at = Math.max(performance.now() + n.delay + Math.random() * n.jitter, this.lane.get(to) ?? 0); this.lane.set(to, at); // 순서는 지킨다
    setTimeout(() => n.nodes.get(to)?.onData(this.id, c), at - performance.now()); }
  leave() { this.net.drop(this.id, 5); }
}
