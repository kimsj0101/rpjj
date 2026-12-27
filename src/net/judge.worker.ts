// 창이 가려져도 느려지지 않도록 심판을 따로 돌린다
import { runJudge } from './judge';
let j: ReturnType<typeof runJudge> | null = null;
self.onmessage = e => { const m = e.data;
  if (m.k === 'start') j = runJudge(m.save, m.term, (snap, ev, save, lag) => (self as unknown as Worker).postMessage({ snap, ev, save, lag }));
  else if (m.k === 'ask') j?.ask(m.from, m.a, m.dev); else if (m.k === 'leave') j?.leave(m.id); else if (m.k === 'want') j?.want(); };
