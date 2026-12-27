// 장비 그림: 게임 속 모형을 그대로 작게 찍어 쓴다. 기술 그림은 선으로 그린다.
import * as T from 'three';
import { allItems } from '../rules/sheet';
import { meshOf } from './house';
import { paintMat, U } from './paint';
import { itemKit } from './props';
const pics = new Map<string, string>();
export const itemPic = (id: string) => pics.get(id) ?? '';
/** 게임을 시작할 때 한 번 찍는다. 끝나면 화면 하나를 돌려준다 */
export function shootItems() { if (pics.size) return; const S = 144, c = document.createElement('canvas'); c.width = c.height = S; const r = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(S, S, false); const s = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.1, 20), sun = new T.DirectionalLight('#ffeccc', 3); sun.position.set(-2, 4, 5); s.add(sun, new T.HemisphereLight('#cfe0ff', '#8a6f55', 1.9)); const old = [U.uSun.value.clone(), U.uNight.value] as const; U.uSun.value.set(-0.4, 0.6, 0.7).normalize(); U.uNight.value = 0; const mat = paintMat({ hasMat: true, key: 'item', brush: 1.6, rim: 0.6 });
  for (const d of allItems) { const m = meshOf(itemKit(d.id).s, mat), g = new T.Group(); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!, mid = b.getCenter(new T.Vector3()), size = b.getSize(new T.Vector3()); m.position.copy(mid).negate(); g.add(m); g.rotation.set(d.칸 === '무기' ? 0 : 0.15, d.칸 === '무기' ? 0.35 : -0.45, d.칸 === '무기' ? -0.72 : 0); s.add(g); const h = d.칸 === '무기' ? size.y * 0.42 : Math.max(size.x, size.y) * 0.62; cam.position.set(0, 0, h / Math.tan((13 * Math.PI) / 180)); cam.lookAt(0, 0, 0); r.render(s, cam); pics.set(d.id, c.toDataURL('image/png')); g.removeFromParent(); m.geometry.dispose(); }
  U.uSun.value.copy(old[0]); U.uNight.value = old[1]; r.dispose(); r.forceContextLoss(); }
const G = (b: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${b}</svg>`, ln = (d: string, w = 3, c = 'currentColor') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, fl = (d: string, c = 'currentColor', o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
export const ICON: Record<string, string> = {
  검사Q: G(ln('M10 30a15 15 0 1 1 8 8', 4, '#e8b04a') + fl('M13 43l-7-13 13 3z', '#e8b04a') + fl('M22 27L38 9l3 3-16 18z', '#f4f0e4') + ln('M18 27l6 6M20 32l-5 5', 3, '#c9502a')),
  검사E: G(fl('M6 27l27-6-2-6 13 9-13 9 2-6-27 4z', '#f4f0e4') + ln('M4 16h14M8 37h12M3 21h8', 2.6, '#ff8a4a')),
  검사V: G(fl('M22 3h4l2 26-4 7-4-7z', '#fff4cf') + ln('M15 30h18', 3, '#e8b04a') + ln('M5 44l9-7M43 44l-9-7M24 45v-7M2 34l8-1M46 34l-8-1', 3, '#ffc24a')),
  검사R: G(fl('M24 5l15 5c0 16-4 26-15 33C13 36 9 26 9 10z', '#9aa7b8') + fl('M24 5l15 5c0 16-4 26-15 33z', '#6f7d90') + ln('M33 6l9-4M38 13l8 1M31 3l2-3', 2.6, '#ffe28a')),
  마법사Q: G(fl('M25 4c3 8 13 12 13 24a14 14 0 0 1-28 0c0-7 4-9 5-15 4 2 5 5 6 8 3-4 5-9 4-17z', '#ff7a2a') + fl('M24 22c2 5 7 7 7 13a7 7 0 0 1-14 0c0-6 6-7 7-13z', '#ffe28a')),
  마법사E: G(ln('M24 5v38M7.500 14.500l33 19M7.500 33.500l33-19', 3, '#bfeaff') + ln('M19 9l5 5 5-5M19 39l5-5 5 5M9 21l6-3-1-7M39 27l-6 3 1 7M9 27l6 3-1 7M39 21l-6-3 1-7', 2.4, '#8fd4f4')),
  마법사V: G([[13, 33, 7], [27, 24, 6], [36, 38, 6]].map(([x, y, r]) => fl(`M${x} ${y - r}l${r * 0.3} ${r * 0.65} ${r * 0.7} ${r * 0.35}-${r * 0.7} ${r * 0.35}-${r * 0.3} ${r * 0.65}-${r * 0.3}-${r * 0.65}-${r * 0.7}-${r * 0.35} ${r * 0.7}-${r * 0.35}z`, '#ffe28a') + ln(`M${x + 4} ${y - r}L${x + 12} ${y - r - 14}`, 3, '#ff8a3a')).join('')),
  마법사R: G(ln('M12 40c-5-9-2-20 7-25', 3.4, '#8fa9ff') + fl('M27 5l3 8 8 3-8 3-3 8-3-8-8-3 8-3z', '#e9f0ff') + ln('M30 41c6-2 10-8 10-14', 3.4, '#8fa9ff') + fl('M17 30l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500z', '#c9d6ff')),
  물약: G(fl('M19 5h10v3h-2v8c6 3 10 8 10 15 0 8-5 12-13 12S11 39 11 31c0-7 4-12 10-15V8h-2z', '#e9efe6') + fl('M14 28h20c2 9-2 13-10 13s-12-4-10-13z', '#d2403a') + fl('M17 31c-1 4 0 6 2 7', '#ff9a86', 0.9)),
  검: G(ln('M10 38L34 10M10 32l8 8', 3.4)), 해골: G(ln('M8 24a16 16 0 1 1 32 0c0 5-3 8-6 9v6H14v-6c-3-1-6-4-6-9z', 3)), 잠금: G(ln('M15 22v-6a9 9 0 0 1 18 0v6', 3.6) + fl('M11 21h26v20H11z')), 모닥불: G(fl('M24 6c2 7 10 10 10 19a10 10 0 0 1-20 0c0-6 4-7 5-12 3 2 4 4 5 6 1-4 1-8 0-13z', '#ff8a2e') + ln('M9 42l30-7M39 42L9 35', 4, '#a8794a')),
};
/** 감정 표현 여덟 가지. 그림 글자 대신 직접 그린 얼굴과 손짓 */
const face = (m: string) => G(`<circle cx="24" cy="24" r="19" fill="#f2cf7a" stroke="#6a4320" stroke-width="3"/>${m}`);
export const EMOS: { name: string; act: number; svg: string }[] = [
  { name: '안녕', act: 16, svg: G(fl('M15 27l-4-9c-1-3 3-4 4-2l4 8-3-13c-1-3 3-4 4-1l3 12V9c0-3 4-3 4 0v13l3-10c1-3 5-2 4 1l-4 18c-1 7-5 11-11 11-5 0-9-3-11-8l-5-6c-2-3 2-5 4-3z', '#f2cf7a') + ln('M39 8l4-3M41 15h5', 2.6, '#c9742a')) },
  { name: '좋아', act: 0, svg: G(fl('M19 22l7-15c4 0 5 3 4 6l-2 8h11c3 0 4 3 2 5 2 1 2 4 0 5 1 2 0 4-2 5 0 2-1 4-4 4H25l-6-3z', '#f2cf7a') + fl('M8 21h9v20H8z', '#b3322a')) },
  { name: '신난다', act: 18, svg: face(ln('M15 20l4-4 4 4M26 20l4-4 4 4', 3, '#4a2a14') + fl('M14 26h20c0 7-4 11-10 11s-10-4-10-11z', '#8a2a20')) },
  { name: '춤추자', act: 17, svg: G(ln('M17 36V11l20-5v25', 3.6, '#f2cf7a') + fl('M17 36a6 5 0 1 1-6-5c4 0 6 2 6 5zM37 31a6 5 0 1 1-6-5c4 0 6 2 6 5z', '#e59a2e')) },
  { name: '도와줘', act: 16, svg: G(fl('M24 3l21 39H3z', '#d2403a') + ln('M24 17v12M24 35v1', 4.400, '#fff4d8')) },
  { name: '미안', act: 0, svg: face(ln('M14 17l6 3M34 17l-6 3M17 35c4-5 10-5 14 0', 3, '#4a2a14') + fl('M35 22c3 5 4 8 1 9s-4-4-1-9z', '#5fa8d8')) },
  { name: '놀랐어', act: 0, svg: face(fl('M15 21a3 4 0 1 0 6 0 3 4 0 1 0-6 0zM27 21a3 4 0 1 0 6 0 3 4 0 1 0-6 0zM19 33a5 6 0 1 0 10 0 5 6 0 1 0-10 0z', '#4a2a14')) },
  { name: '최고야', act: 18, svg: G(fl('M12 6h24v9c0 9-4 14-10 16v5h8v6H14v-6h8v-5c-6-2-10-7-10-16z', '#e8b04a') + ln('M12 10H5c0 8 3 12 9 13M36 10h7c0 8-3 12-9 13', 3, '#e8b04a')) },
];
