// 지도: 땅의 높이와 밀밭, 길로 한 번 그려 두고 작은 지도와 큰 지도가 함께 쓴다.
import { field as F, village } from '../rules/data';
import { height, MILL, roadDistance, START, VILLAGE, wheat } from '../rules/terrain';
export const SPAN = 400, PX = 800; let base: HTMLCanvasElement | null = null;
export const toMap = (x: number, z: number): [number, number] => [((x + SPAN / 2) / SPAN) * PX, ((z + SPAN / 2) / SPAN) * PX];
export function mapBase() {
  if (base) return base; const N = 400, s = document.createElement('canvas'); s.width = s.height = N; const x = s.getContext('2d')!, d = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const X = (i / N - 0.5) * SPAN, Z = (j / N - 0.5) * SPAN, h = height(X, Z), l = 1 + Math.max(-0.35, Math.min(0.35, (h - height(X + 1.5, Z + 1.5)) * 0.32)), w = wheat(X, Z), road = roadDistance(X, Z), edge = Math.max(0, Math.min(1, (Math.hypot(X, Z) - 176) / 22)); let c = w > 0.35 ? [224, 182, 88] : [158, 168, 96]; if (Math.hypot(X - VILLAGE.x, Z - VILLAGE.z) < 41) c = [196, 176, 128]; if (road < 2.6) c = [240, 222, 176]; const k = (j * N + i) * 4; for (let q = 0; q < 3; q++) d.data[k + q] = (c[q] * l) * (1 - edge) + [214, 192, 146][q] * edge; d.data[k + 3] = 255; }
  x.putImageData(d, 0, 0); base = document.createElement('canvas'); base.width = base.height = PX; const g = base.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, PX, PX);
  const V = VILLAGE; for (const b of village.건물) { if (b.단계 > 1) continue; const [a, c] = toMap(V.x + b.x, V.z + b.z); g.save(); g.translate(a, c); g.rotate((-b.돌림 * Math.PI) / 180); g.fillStyle = b.지붕; g.strokeStyle = 'rgba(60,32,16,.8)'; g.lineWidth = 1.2; g.fillRect(-b.너비, -b.깊이, b.너비 * 2, b.깊이 * 2); g.strokeRect(-b.너비, -b.깊이, b.너비 * 2, b.깊이 * 2); g.beginPath(); g.moveTo(-b.너비, 0); g.lineTo(b.너비, 0); g.stroke(); g.restore(); }
  for (const [mx, mz] of [[MILL.x, MILL.z], [V.x + 33, V.z + 24]]) { const [a, c] = toMap(mx, mz); g.save(); g.translate(a, c); g.rotate(0.5); g.fillStyle = '#f2e3bd'; g.strokeStyle = '#5a3218'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); g.stroke(); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillRect(-2, 5, 5, 13); g.strokeRect(-2, 5, 5, 13); } g.restore(); }
  void START; void F; return base;
}
