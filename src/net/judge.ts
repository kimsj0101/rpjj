// 심판을 돌리는 두 가지 방법. 규칙(world.ts)은 하나다.
import { type Ask, type Ev, type Save, World } from '../rules/world';
import { Packer } from '../rules/wire';
import { party } from '../rules/data';
import type { Judge } from './session';

/** 1초에 15번 계산하고 그때마다 바뀐 것을 내보낸다. 늦게 깨어나면 밀린 만큼 나눠서 계산한다 */
export function runJudge(save: Save | null, term: number, out: (snap: Uint8Array, ev: Ev[], save: Save | null, lag: number) => void) {
  const w = new World(save ?? undefined), pk = new Packer(), gap = 1000 / party.몬스터보내기; if (!save) w.populate();
  let last = performance.now(), fullAt = 0, saveAt = 0, want = true;
  const tick = () => { const n = performance.now(), el = Math.min(1000, n - last), lag = n - last; last = n; const steps = Math.max(1, Math.round(el / 33)); for (let i = 0; i < steps; i++) w.step(el / 1000 / steps);
    const full = want || n - fullAt > 2000; if (full) { fullAt = n; want = false; } const sv = n - saveAt > 900 ? ((saveAt = n), w.save()) : null; out(pk.pack(w.ms.values(), term, w.t, full), w.drain(), sv, lag); };
  const timer = setInterval(tick, gap);
  return { world: w, ask: (f: string, a: Ask, d: boolean) => w.ask(f, a, d), leave: (id: string) => w.leave(id), want: () => { want = true; }, stop: () => clearInterval(timer) };
}
export const inlineJudge = (save: Save | null, term: number): Judge & { world: World } => { const j = { onOut: (() => {}) as Judge['onOut'] }, r = runJudge(save && structuredClone(save), term, (...a) => j.onOut(...a)); return Object.assign(j, r); };
export function workerJudge(save: Save | null, term: number): Judge {
  const w = new Worker(new URL('./judge.worker.ts', import.meta.url), { type: 'module' });
  const j: Judge = { onOut: () => {}, ask: (from, a, dev) => w.postMessage({ k: 'ask', from, a, dev }), leave: id => w.postMessage({ k: 'leave', id }), want: () => w.postMessage({ k: 'want' }), stop: () => w.terminate() };
  w.onmessage = e => j.onOut(e.data.snap, e.data.ev, e.data.save, e.data.lag); w.postMessage({ k: 'start', save, term }); return j;
}
