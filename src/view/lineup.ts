// 다섯 직업을 나란히 세워 보는 화면. 색 있는 그림과 그림자만 남긴 그림을 바로 바꿔 본다.
import * as T from 'three';
import { JOBS } from '../rules/data';
import { Hero } from './hero';
import { loadClips } from './skeleton';
import { U } from './paint';
export async function lineup(canvas: HTMLCanvasElement, q: URLSearchParams) {
  await loadClips(import.meta.env.BASE_URL); const r = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
  const s = new T.Scene(), only = q.get('job'), jobs = JOBS.filter(j => !only || j === only), cam = new T.PerspectiveCamera(24, 1, 0.1, 100); s.background = new T.Color('#d9c9a3');
  U.uSun.value.set(-0.5, 0.62, 0.6).normalize(); const sun = new T.DirectionalLight('#ffe9c4', 2.5); sun.position.copy(U.uSun.value).multiplyScalar(12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 1, far: 30 }); sun.shadow.normalBias = 0.02; s.add(sun, new T.HemisphereLight('#b9d3ff', '#8a6f55', 1.55));
  const floor = new T.Mesh(new T.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: '#cbb487' })); floor.receiveShadow = true; s.add(floor); s.fog = new T.Fog('#d9c9a3', 14, 30);
  const gap = 1.42, hs = jobs.map(j => new Hero(j, s)); let mode = q.get('sil') ? 1 : 0, run = !!q.get('run'), spin = +(q.get('turn') ?? 0), auto = false;
  const set = () => { hs.forEach(h => { h.sil.value = mode; h.mesh.castShadow = !mode; h.capes.forEach(c => (c.mesh.castShadow = !mode)); }); s.background = new T.Color(mode ? '#efe7d6' : '#d9c9a3'); (s.fog as T.Fog).color.set(mode ? '#efe7d6' : '#d9c9a3'); (floor.material as T.MeshLambertMaterial).color.set(mode ? '#efe7d6' : '#cbb487'); floor.visible = !mode; }; set();
  let last = performance.now(), t = 0;
  const size = () => { const w = innerWidth, h = innerHeight; r.setSize(w, h, false); cam.aspect = w / h; const n = jobs.length, half = (n * gap) / 2 + 0.05, dist = Math.max(2.6 / (2 * Math.tan((cam.fov * Math.PI) / 360)), half / (Math.tan((cam.fov * Math.PI) / 360) * cam.aspect)); cam.position.set(0, 1.45, dist + 0.4); cam.lookAt(0, 1.12, 0); cam.updateProjectionMatrix(); }; size(); addEventListener('resize', size);
  const draw = (dt: number) => { t += dt; U.uTime.value = t; if (auto) spin += dt * 0.6; hs.forEach((h, i) => { if (run) h.capes.forEach(c => c.flow.set(Math.sin(spin + 0.28) * 5.9, 0, Math.cos(spin + 0.28) * 5.9)); else h.capes.forEach(c => c.flow.set(-2.4 - Math.sin(t * 0.9) * 0.6, 0, 1.2)); const d = spin + (n => (n > 1 ? (i - (n - 1) / 2) * -0.1 : 0.0))(hs.length) + 0.28; h.update({ x: (i - (hs.length - 1) / 2) * gap, y: 0, z: 0, dir: d, vx: run ? Math.sin(d) * 5.9 : 0, vz: run ? Math.cos(d) * 5.9 : 0, act: 0, seq: 0, actT: 0 }, dt); }); r.render(s, cam); };
  const loop = () => { const n = performance.now(); draw(Math.min(0.05, (n - last) / 1000)); last = n; requestAnimationFrame(loop); }; if (q.get('still')) { for (let i = 0; i < 100; i++) draw(1 / 60); document.title = 'ready'; } else loop();
  return { sil: () => { mode = mode ? 0 : 1; set(); return !!mode; }, run: () => (run = !run), turn: () => (auto = !auto) };
}
