// 마우스, 글쇠, 게임패드. 화면을 누르면 마우스가 시점이 된다(Esc로 풀린다). 글쇠는 설정에서 바꿀 수 있다.
export const KEYS = { 앞: 'KeyW', 뒤: 'KeyS', 왼쪽: 'KeyA', 오른쪽: 'KeyD', 구르기: 'Space', '기술 1': 'KeyQ', '기술 2': 'KeyE', 필살기: 'KeyV', 물약: 'Digit1', '말 걸기': 'KeyG', '위치 알리기': 'KeyX', '감정 표현': 'KeyT', 내정보: 'KeyC', 가방: 'KeyI', 기술창: 'KeyK', 퀘스트: 'KeyJ', 지도: 'KeyM', 파티: 'KeyP', 랭킹: 'KeyL', 채팅: 'Enter' };
export type Act = keyof typeof KEYS; export const ACTS = Object.keys(KEYS) as Act[];
const DEFAULT = { ...KEYS };
try { const s = JSON.parse(localStorage.getItem('rpjj.keys') ?? '{}'); for (const k of ACTS) if (typeof s[k] === 'string' && s[k].length < 20) KEYS[k] = s[k]; } catch { /* 처음 값 그대로 */ }
export const bind = (a: Act, code: string) => { const old = KEYS[a], other = ACTS.find(k => k !== a && KEYS[k] === code); KEYS[a] = code; if (other) KEYS[other] = old; localStorage.setItem('rpjj.keys', JSON.stringify(KEYS)); };
export const resetKeys = () => { Object.assign(KEYS, DEFAULT); localStorage.removeItem('rpjj.keys'); };
const NAMES: Record<string, string> = { Space: 'Space', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', Backquote: '`', Comma: ',', Period: '.', Slash: '/', Semicolon: ';' };
export const keyName = (a: Act) => NAMES[KEYS[a]] ?? KEYS[a].replace(/^(Key|Digit|Numpad)/, '');
export type PadKey = 'Q' | 'E' | 'V' | 'R';
export class Controls {
  keys = new Set<string>(); yaw = Math.PI; pitch = 0.21; dist = 14; click = false; space = false; held = false; skill: PadKey | null = null; free = { x: 0, y: 0, z: 0 }; enabled = false; onKey = (_: string) => false; sense = +(localStorage.getItem('rpjj.sense') ?? 1) || 1; flip = localStorage.getItem('rpjj.flip') === '1'; pad = false; hold = false;
  private stick = { x: 0, y: 0 }; private was: boolean[] = []; private drag = false; onMiddle = () => {}; onPad = (_: string) => {};
  constructor(private c: HTMLCanvasElement) {
    addEventListener('keydown', e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return; if (['Space', 'F10', 'Tab', 'AltLeft', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.pad = false; if (this.onKey(e.code)) { e.preventDefault(); return; } this.keys.add(e.code); if (e.code === KEYS.구르기) this.space = true; const s = { [KEYS['기술 1']]: 'Q', [KEYS['기술 2']]: 'E', [KEYS.필살기]: 'V' }[e.code]; if (s && this.enabled) this.skill = s as PadKey; });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.held = false; });
    c.addEventListener('mousedown', e => { if (!this.enabled) return; this.pad = false; if (document.pointerLockElement !== c) { this.lock(); if (!this.drag) { this.drag = true; return; } } if (e.button === 0) { this.click = true; this.held = true; } else if (e.button === 2) this.skill = 'R'; else if (e.button === 1) { e.preventDefault(); this.onMiddle(); } });
    addEventListener('mouseup', () => { this.held = false; this.drag = false; }); addEventListener('mousemove', e => { if (!this.enabled || document.pointerLockElement !== c) return; this.turn(e.movementX * 0.0024 * this.sense, e.movementY * 0.0019 * this.sense); });
    c.addEventListener('wheel', e => { e.preventDefault(); this.dist = Math.max(4, Math.min(26, this.dist * (1 + Math.sign(e.deltaY) * 0.09))); }, { passive: false }); c.addEventListener('contextmenu', e => e.preventDefault());
  }
  private turn(dx: number, dy: number) { this.yaw -= dx; this.pitch = Math.max(-0.08, Math.min(1.25, this.pitch + dy * (this.flip ? -1 : 1))); }
  lock() { void (this.c.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); }
  get locked() { return document.pointerLockElement === this.c; }
  axis() { const k = this.keys, f = +(k.has(KEYS.앞) || k.has('ArrowUp')) - +(k.has(KEYS.뒤) || k.has('ArrowDown')), r = +(k.has(KEYS.오른쪽) || k.has('ArrowRight')) - +(k.has(KEYS.왼쪽) || k.has('ArrowLeft')), l = Math.hypot(f, r); if (!l) return { f: -this.stick.y, r: this.stick.x }; return { f: f / l, r: r / l }; }
  /** 카메라 기준 이동 방향 → 세상 기준 */
  move() { const { f, r } = this.axis(), s = Math.sin(this.yaw), c = Math.cos(this.yaw); return { mx: f * s - r * c, mz: f * c + r * s }; }
  take() { const o = { attack: this.click, roll: this.space, skill: this.skill }; this.click = this.space = false; this.skill = null; return o; }
  /** 게임패드: 왼쪽 막대 이동, 오른쪽 막대 시점, X 공격, A 구르기, Y·RB 기술, LB 튕겨내기, RT 필살기, B 말 걸기, 위 물약 */
  poll(dt: number) { const g = navigator.getGamepads?.().find(p => p?.connected); if (!g) { this.stick.x = this.stick.y = 0; return; } const dz = (v: number) => (Math.abs(v) < 0.17 ? 0 : (v - Math.sign(v) * 0.17) / 0.83), b = g.buttons.map(q => q.pressed), hit = (i: number) => b[i] && !this.was[i]; const x = dz(g.axes[0] ?? 0), y = dz(g.axes[1] ?? 0), rx = dz(g.axes[2] ?? 0), ry = dz(g.axes[3] ?? 0); if (x || y || rx || ry || b.some(Boolean)) this.pad = true; this.stick.x = x; this.stick.y = y; if (this.enabled) { this.turn(rx * dt * 3.2 * this.sense, ry * dt * 2.1 * this.sense); if (hit(2)) this.click = true; if (hit(0)) this.space = true; if (hit(3)) this.skill = 'Q'; if (hit(5)) this.skill = 'E'; if (hit(7)) this.skill = 'V'; if (hit(4) || hit(6)) this.skill = 'R'; if (this.pad) this.held = !!b[2]; } for (const [i, k] of [[0, 'ok'], [1, 'talk'], [12, 'pot'], [9, 'menu'], [8, 'map'], [13, 'emo'], [14, 'prev'], [15, 'next']] as [number, string][]) if (hit(i)) this.onPad(k); this.was = b; }
}
