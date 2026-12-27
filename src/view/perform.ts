// 기술을 쓰는 모습: 나, 친구, 길드 홀의 허수아비 앞이 모두 같은 그림을 쓴다.
import * as T from 'three';
import type { Job } from '../rules/data';
import { BEATS } from '../rules/moves';
import { skills } from '../rules/sheet';
import { height } from '../rules/terrain';
import { sfx } from '../game/sound';
import type { SkillFx } from './skillfx';
import type { Fx } from './fx';
const after = (s: number, f: () => void) => setTimeout(f, s * 1000);
/** 불덩이가 날아갈 곳들. 3단계에서는 세 갈래 */
export const spread = (lv: number, x: number, z: number, tx: number, tz: number) => { if (lv < 3) return [{ tx, tz }]; const a = Math.atan2(tx - x, tz - z), d = Math.hypot(tx - x, tz - z); return [-0.34, 0, 0.34].map(o => ({ tx: x + Math.sin(a + o) * d, tz: z + Math.cos(a + o) * d })); };
export const handOf = (x: number, z: number, dir: number, up = 1.35) => new T.Vector3(x + Math.sin(dir) * 0.7, height(x, z) + up, z + Math.cos(dir) * 0.7);
/** al: 내 것은 1, 친구의 것은 옅게. land는 불덩이가 닿았을 때 */
export function perform(s: SkillFx, fx: Fx, job: Job, k: string, lv: number, x: number, z: number, dir: number, tx: number, tz: number, al: number, near: number, ref?: () => { x: number; y: number; z: number }, land?: (tx: number, tz: number) => void) {
  const y = height(x, z), key = k[0], b = BEATS[job]?.[key === '우' ? 'R' : (key as 'Q')]; if (!b) return; const vol = Math.max(0, 1 - near / 40) * (al < 1 ? 0.5 : 1);
  if (job === '검사') {
    if (key === 'Q') { after(0.07, () => s.spin(x, y, z, skills.검사.Q.넓이[lv - 1] ?? 3.5, al, false, ref)); sfx.spin(vol); }
    else if (key === 'E') { sfx.dash(vol); after(b.blow, () => { const p = ref?.() ?? { x: tx, z: tz }; s.dash(x, z, p.x, p.z, al, false); }); }
    else if (key === 'V') { sfx.rise(vol); for (let i = 0; i < 5; i++) after(i * 0.09, () => { const p = ref?.() ?? { x, y, z }; s.charge(p.x, p.y + 2.6, p.z, '#ffe28a', Math.ceil(5 * al)); }); }
    else sfx.guard(vol);
  } else if (job === '마법사') {
    if (key === 'Q') { sfx.fire(vol); s.charge(x + Math.sin(dir) * 0.6, y + 1.3, z + Math.cos(dir) * 0.6, '#ffb545', 6); after(b.blow, () => { const h = handOf(ref?.().x ?? x, ref?.().z ?? z, dir); for (const q of spread(lv, x, z, tx, tz)) s.bolt(h, new T.Vector3(q.tx, height(q.tx, q.tz) + 0.5, q.tz), 24, 1, al, () => land?.(q.tx, q.tz)); }); }
    else if (key === 'E') { sfx.ice(vol); s.charge(tx, height(tx, tz) + 0.8, tz, '#bfeaff', 10); }
    else if (key === 'V') { sfx.rise(vol); for (let i = 0; i < 8; i++) after(i * 0.07, () => { const p = ref?.() ?? { x, y, z }; s.charge(p.x, p.y + 2.9, p.z, i % 2 ? '#ffd76a' : '#ff9a4a', Math.ceil(5 * al)); }); fx.shock(x, y, z, 2.4, '#ffd76a'); }
    else { sfx.blink(vol); s.blink(x, y, z, al); after(0.03, () => { const p = ref?.() ?? { x: tx, y: height(tx, tz), z: tz }; s.blink(p.x, height(p.x, p.z), p.z, al); }); }
  }
}
