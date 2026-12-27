// 보여 주기용 자동 조작: 달리기 → 멈추기 → 구르기 → 3연타 (영상과 사진 촬영에 쓴다)
import type { Game } from './game';
import { height } from '../rules/terrain';
export function demo(g: Game, kind: string) {
  document.body.classList.add('nohud'); const S = g.session; S.selfDev = true; const dev = (cmd: object) => S.ask({ q: 'dev', cmd } as never); if (kind === 'none') return; let t = 0; g.pilot = () => ({ mx: 0, mz: 0, attack: false, roll: false });
  setTimeout(() => { dev({ c: 'clear' }); dev({ c: 'world', time: 0.42, rate: 0 }); dev({ c: 'god', on: true }); }, 200); const X = -27, Z = 62; g.warp(X, Z); g.player.dir = Math.PI; g.input.pitch = 0.3; g.input.dist = 10.5; g.input.yaw = Math.PI - 0.35; let called = false, go = false; Object.assign(window, { __go: () => { g.warp(X, Z); t = 0; called = false; go = true; } }); if (kind !== 'wait') go = true;
  g.pilot = (_, dt) => { if (!go) return { mx: 0, mz: 0, attack: false, roll: false }; t += dt; const p = g.player; g.input.yaw += dt * (t < 9 ? 0.045 : 0.1); let mx = 0, mz = 0, attack = false, roll = false, aim = Math.PI;
    if (t > 0.5 && t < 3.0) { const a = Math.PI + Math.sin((t - 0.5) * 1.5) * 0.55; mx = Math.sin(a); mz = Math.cos(a); } else if (t > 4.1 && t < 5.9) { mz = -1; mx = 0.25; roll = (t > 4.7 && t < 4.75) || (t > 5.35 && t < 5.4); } if (t > 5.2 && !called) { called = true; for (const [x, z] of [[0, -8.6], [1.5, -9.2], [-1.4, -9.0], [0.4, -10.6]]) dev({ c: 'spawn', kind: '슬라임', n: 1, x: p.x + 2 + x, z: p.z + z + 1, lv: 1 }); }
    if (t > 6.6) { let b = null as null | { x: number; z: number; d: number }; for (const m of S.monsters.values()) if (m.kind < 3 && m.st !== 6) { const d = Math.hypot(m.x - p.x, m.z - p.z); if (!b || d < b.d) b = { x: m.x, z: m.z, d }; } if (b && b.d < 14) { aim = Math.atan2(b.x - p.x, b.z - p.z); if (b.d > 2.2 && !(p.act >= 1 && p.act <= 3)) { mx = Math.sin(aim); mz = Math.cos(aim); } attack = b.d < 2.7 && Math.floor(t * 20) % 2 === 0; } else if (t > 12) { mz = -1; mx = -0.3; } }
    return { mx, mz, attack, roll, aim }; }; void height;
}
