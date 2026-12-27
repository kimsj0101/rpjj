// 서버 없는 연결: Trystero(WebRTC). 공개 중계소는 처음 인사할 때만 쓰고, 게임 내용은 브라우저끼리 직접 오간다.
import { clearUserIdentity, joinRoom } from 'trystero';
import type { Transport } from './transport';
import { RELAY } from './relay-config';

/** 친구를 이만큼(밀리초) 못 만나면 방에 새로 들어간다. 중계소가 인사를 한 번 잃어버리면 라이브러리는 57초를 기다리기 때문이다 */
const RETRY = 6000, APP = 'rpjj-party-rpg-v1';

/** seek: 이미 열린 방을 찾아가는 쪽이면 true */
export async function openTrystero(code: string, seek = false): Promise<Transport & { stats: () => Promise<{ sent: number; got: number }> }> {
  const join = () => joinRoom({ appId: APP, password: code, identity: 'none', ...(RELAY.turnConfig.length ? { turnConfig: RELAY.turnConfig } : {}) } as Parameters<typeof joinRoom>[0], code.slice(0, 8));
  let room = join(), act = room.makeAction<Uint8Array>('m'), met = false, gone = false;
  const t = {
    id: (await room.getSelf()).peerId, onJoin: (_: string) => {}, onLeave: (_: string) => {}, onData: (_: string, __: Uint8Array) => {}, onProblem: (_: string) => {},
    send(to: string, d: Uint8Array) { if (room.getPeers()[to]) act.send(d, { target: to }).catch(() => {}); },
    leave() { gone = true; void room.leave(); },
    async stats() { let sent = 0, got = 0; for (const p of Object.values(room.getPeers())) { const r = await p.connection?.getStats(); r?.forEach(s => { if (s.type === 'transport') { sent += s.bytesSent ?? 0; got += s.bytesReceived ?? 0; } }); } return { sent, got }; },
  };
  const bind = () => {
    act.onMessage((d, c) => t.onData(c.peerId, d instanceof Uint8Array ? d : new Uint8Array(d as ArrayBuffer)));
    room.onPeerJoin(c => { met = true; t.onJoin(c.peerId); }); room.onPeerLeave(c => t.onLeave(c.peerId));
    room.onError(e => { if (e.code === 'relay-failed') t.onProblem('인사를 도와주는 중계소에 닿지 못했어요. 인터넷 연결을 확인해 주세요.'); else if (e.code === 'peer-connect-failed') t.onProblem('한 친구와 바로 연결되지 않아요. 다른 친구를 거쳐 연결해 볼게요.'); });
  };
  const again = async () => {
    if (met || gone) return;
    await room.leave(); await clearUserIdentity(APP); if (gone) return; // 이름표도 새로 받는다. 같은 이름표면 방장 쪽이 23초 동안 답하지 않는다
    room = join(); act = room.makeAction<Uint8Array>('m'); bind();
    t.id = (await room.getSelf()).peerId;
    setTimeout(() => void again(), RETRY);
  };
  // 붙이는 사람이 손잡이를 달 시간을 준 다음 알린다
  queueMicrotask(bind); if (seek) setTimeout(() => void again(), RETRY);
  addEventListener('pagehide', () => t.leave());
  return t;
}
