// 마우스와 글쇠. 화면을 누르면 마우스가 시점이 된다(Esc로 풀린다).
export class Controls {
  keys = new Set<string>(); yaw = Math.PI; pitch = 0.21; dist = 14; click = false; space = false; held = false; free = { x: 0, y: 0, z: 0 }; enabled = false; onKey = (_: string) => false; sense = 1;
  constructor(private c: HTMLCanvasElement) {
    addEventListener('keydown', e => { if ((e.target as HTMLElement).tagName === 'INPUT') return; if (['Space', 'F10', 'Tab', 'AltLeft'].includes(e.code)) e.preventDefault(); if (e.repeat) return; if (this.onKey(e.code)) { e.preventDefault(); return; } this.keys.add(e.code); if (e.code === 'Space') this.space = true; });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.held = false; });
    c.addEventListener('mousedown', e => { if (!this.enabled) return; if (document.pointerLockElement !== c) { void (c.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); if (!this.drag) { this.drag = true; } } if (e.button === 0) { this.click = true; this.held = true; } });
    addEventListener('mouseup', () => { this.held = false; this.drag = false; }); addEventListener('mousemove', e => { if (!this.enabled || document.pointerLockElement !== c) return; this.yaw -= e.movementX * 0.0024 * this.sense; this.pitch = Math.max(-0.08, Math.min(1.25, this.pitch + e.movementY * 0.0019 * this.sense)); });
    c.addEventListener('wheel', e => { e.preventDefault(); this.dist = Math.max(4, Math.min(26, this.dist * (1 + Math.sign(e.deltaY) * 0.09))); }, { passive: false }); c.addEventListener('contextmenu', e => e.preventDefault());
  } private drag = false;
  get locked() { return document.pointerLockElement === this.c; }
  axis() { const k = this.keys, f = +(k.has('KeyW') || k.has('ArrowUp')) - +(k.has('KeyS') || k.has('ArrowDown')), r = +(k.has('KeyD') || k.has('ArrowRight')) - +(k.has('KeyA') || k.has('ArrowLeft')), l = Math.hypot(f, r) || 1; return { f: f / l, r: r / l }; }
  /** 카메라 기준 이동 방향 → 세상 기준 */
  move() { const { f, r } = this.axis(), s = Math.sin(this.yaw), c = Math.cos(this.yaw); return { mx: f * s - r * c, mz: f * c + r * s }; }
  take() { const o = { attack: this.click, roll: this.space }; this.click = this.space = false; return o; }
}
