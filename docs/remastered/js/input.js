// Keyboard, touch and gamepad folded into one per-step snapshot.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
  KeyZ: 'punch', KeyJ: 'punch', KeyX: 'heavy', KeyK: 'heavy', KeyC: 'shoot', KeyL: 'shoot', ShiftLeft: 'dash', ShiftRight: 'dash', KeyV: 'special', KeyI: 'special',
};
const PAD = { 0: 'jump', 1: 'heavy', 2: 'punch', 3: 'special', 4: 'dash', 5: 'dash', 6: 'shoot', 7: 'shoot', 13: 'down', 14: 'left', 15: 'right' };

export class Input {
  constructor() {
    this.keys = {}; this.touch = {}; this.pad = {}; this.axis = 0; this.edges = new Set(); this.enabled = false;
    this.onPause = () => {}; this.onTouch = () => {}; this.onTune = () => {};
    addEventListener('keydown', (e) => {
      const a = KEYS[e.code];
      if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) { this.onPause(); return; }
      if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.onTune(); return; }
      if (!a || !this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); if (!e.repeat) { this.keys[e.code] = a; this.edges.add(a); }
    });
    addEventListener('keyup', (e) => { delete this.keys[e.code]; });
    addEventListener('blur', () => this.clear());
  }

  clear() { this.keys = {}; this.touch = {}; this.axis = 0; this.stickDown = false; this.edges.clear(); }

  bindTouch(root) {
    const stick = root.querySelector('.stick'), nub = root.querySelector('.nub');
    let id = null, ox = 0, oy = 0;
    const move = (e) => {
      const dx = e.clientX - ox, dy = e.clientY - oy, m = Math.min(46, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
      nub.style.transform = `translate(${Math.cos(a) * m}px, ${Math.sin(a) * m}px)`;
      this.axis = Math.abs(dx) > 12 ? Math.sign(dx) : 0; this.stickDown = dy > 26 && dy > Math.abs(dx) * 0.8;
      if (this.stickDown && Math.abs(dx) < dy * 0.6) this.axis = 0;
    };
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.axis = 0; this.stickDown = false; nub.style.transform = ''; };
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault(); this.onTouch(); id = e.pointerId; try { stick.setPointerCapture(id); } catch { /* synthetic pointer */ }
      const b = stick.querySelector('.ring').getBoundingClientRect(); ox = b.left + b.width / 2; oy = b.top + b.height / 2; move(e);
    });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act, up = () => { this.touch[a] = false; b.classList.remove('on'); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.onTouch(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } this.touch[a] = true; this.edges.add(a); b.classList.add('on'); });
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    }
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pollPad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [], gp = [...list].find((g) => g && g.connected);
    const now = {}; this.padEdges = [];
    if (gp) {
      gp.buttons.forEach((b, i) => { if (b.pressed) { if (PAD[i]) now[PAD[i]] = true; now['b' + i] = true; } });
      if (gp.axes[0] < -0.35) now.left = true; if (gp.axes[0] > 0.35) now.right = true; if (gp.axes[1] > 0.55) now.down = true; if (gp.axes[1] < -0.55) now.up = true;
      for (const k in now) if (!this.pad[k]) { this.padEdges.push(k); if (this.enabled) this.edges.add(k); }
      if (this.padEdges.includes('b9')) this.onPause(); if (this.padEdges.includes('b8')) this.onTune();
    }
    this.pad = now;
  }

  read() {
    const on = { ...this.touch, ...this.pad }; for (const k in this.keys) on[this.keys[k]] = true;
    const x = Math.max(-1, Math.min(1, (on.right ? 1 : 0) - (on.left ? 1 : 0) + this.axis));
    const pressed = this.edges; this.edges = new Set();
    return { x, down: !!(on.down || this.stickDown), held: on, pressed };
  }
}
