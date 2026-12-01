// NEON SWARM — keyboard + mouse state. One place reads the DOM events; the game
// only ever asks this object, so scripted shot-mode input can replace it cleanly.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: canvas.width / 2, y: canvas.height / 2, down: false, right: false };
    this.dashQueued = false;
    this.pauseQueued = false;
    this.muteQueued = false;
    this.anyKeyQueued = false;
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.anyKeyQueued = true;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dashQueued = true;
        if (e.code === 'KeyP' || e.code === 'Escape') this.pauseQueued = true;
        if (e.code === 'KeyM') this.muteQueued = true;
      }
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onMouseMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
      this.mouse.y = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
    };
    this._onMouseDown = (e) => {
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) {
        this.mouse.right = true;
        this.dashQueued = true;
      }
    };
    this._onMouseUp = (e) => {
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.mouse.right = false;
    };
    this._onContext = (e) => e.preventDefault();
    this._onBlur = () => {
      this.keys.clear();
      this.mouse.down = false;
      this.mouse.right = false;
    };
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    this.canvas.addEventListener('contextmenu', this._onContext);
    window.addEventListener('blur', this._onBlur);
  }

  down(code) {
    return this.keys.has(code);
  }

  // Movement axis from WASD or arrows, normalized to length 1.
  axis() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  get firing() {
    return this.mouse.down || this.down('Space');
  }

  // Edge-triggered dash request (Shift or right-click), consumed once.
  consumeDash() {
    const d = this.dashQueued;
    this.dashQueued = false;
    return d;
  }

  // Edge-triggered pause request (P / Escape), consumed once. Queued on the
  // keydown event itself, so a quick tap is never lost between frames.
  consumePause() {
    const p = this.pauseQueued;
    this.pauseQueued = false;
    return p;
  }

  // Edge-triggered mute request (M), consumed once.
  consumeMute() {
    const m = this.muteQueued;
    this.muteQueued = false;
    return m;
  }

  // Any fresh key press since the last check (used to leave menus).
  consumeAnyKey() {
    const k = this.anyKeyQueued;
    this.anyKeyQueued = false;
    return k;
  }
}

