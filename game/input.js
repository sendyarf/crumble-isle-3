// Keyboard, mouse and pointer-lock plumbing. No game rules live here: it only reports what the
// player is pressing and calls the handlers main.js wires in.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.locked = false;
    this.testMode = new URLSearchParams(location.search).get('test') === '1';
    this.leftDown = false;
    this.rightQueued = false;
    this.onLook = null;
    this.onMineStart = null;
    this.onMineStop = null;
    this.onPlace = null;
    this.onSelect = null;
    this.onMute = null;
    this.onLockChange = null;
    this.onHotbarWheel = null;
    this.lastSpaceAt = 0;

    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) {
        if (event.code === 'Space') event.preventDefault();
        return;
      }
      this.keys.add(event.code);
      if (event.code.startsWith('Digit')) {
        const index = Number(event.code.slice(5)) - 1;
        if (index >= 0 && index < 5) this.onSelect?.(index);
      }
      if (event.code === 'KeyM') this.onMute?.();
      if (event.code === 'Space') event.preventDefault();
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    document.addEventListener('mousemove', (event) => {
      if (!this.locked && !this.testMode) return;
      if (this.onLook && (event.movementX || event.movementY)) {
        this.onLook(event.movementX || 0, event.movementY || 0);
      }
    });

    this.canvas.addEventListener('mousedown', (event) => {
      if (!this.locked && !this.testMode) return;
      if (event.button === 0) {
        this.leftDown = true;
        this.onMineStart?.();
      } else if (event.button === 2) {
        this.onPlace?.();
      }
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) {
        this.leftDown = false;
        this.onMineStop?.();
      }
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    this.canvas.addEventListener('wheel', (event) => {
      if (!this.locked && !this.testMode) return;
      event.preventDefault();
      this.onHotbarWheel?.(Math.sign(event.deltaY));
    }, { passive: false });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.leftDown = false;
        this.onMineStop?.();
      }
      this.onLockChange?.(this.locked);
    });
    document.addEventListener('pointerlockerror', () => {
      this.locked = false;
      this.onLockChange?.(false);
    });
  }

  isDown(code) {
    return this.keys.has(code);
  }

  moveVector() {
    let x = 0;
    let z = 0;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) z -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) z += 1;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    return { x, z };
  }

  requestLock() {
    if (this.testMode) {
      this.locked = true;
      this.onLockChange?.(true);
      return;
    }
    const result = this.canvas.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }
}
