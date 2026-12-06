// HorizontalInputLayer port: keyboard, gamepad and the original on-screen D-pad + jump button.
import { Node, Sprite, WIN_W, BASE_WIN_W, rectContains, safeArea } from './engine.js';

const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW', 'KeyZ', 'KeyX', 'KeyK']);
// Web-only forgiveness: a quick tap on the touch jump button counts as held this long (game time),
// so taps give a medium jump instead of the tiny capped hop. Holding longer still jumps higher.
const TOUCH_JUMP_MIN_HOLD = 0.25;

export const keys = new Set();
let lastHorizontal = 0;
const listeners = new Set();
export function onKeyDown(fn) { listeners.add(fn); return () => listeners.delete(fn); }

window.addEventListener('keydown', e => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (!e.repeat) for (const fn of [...listeners]) fn(e.code);
  if (LEFT_KEYS.has(e.code)) lastHorizontal = -1;
  else if (RIGHT_KEYS.has(e.code)) lastHorizontal = 1;
  keys.add(e.code);
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

export let touchMode = matchMedia('(pointer: coarse)').matches;
export function setTouchMode(v) { touchMode = v; }

function gamepadState() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let x = 0, jump = false;
  for (const p of pads) {
    if (!p) continue;
    const ax = p.axes[0] || 0;
    if (ax < -0.4 || p.buttons[14]?.pressed) x = -1;
    if (ax > 0.4 || p.buttons[15]?.pressed) x = 1;
    if (p.buttons[0]?.pressed || p.buttons[1]?.pressed || p.buttons[12]?.pressed) jump = true;
  }
  return { x, jump };
}

export class InputLayer extends Node {
  constructor() {
    super();
    this.pointers = new Map();   // pointerId -> {role, x, y, held}
    this.jumpLinger = 0;         // seconds a released touch jump keeps counting as held
    this.jumpGap = false;        // forces one released frame so a re-tap registers as a new press
    this.overrideUserInput = false;
    this.overrideX = 0;

    // D-pad and jump button (positions from the original HorizontalInputLayer)
    this.leftUp = this.addChild(new Sprite('dpad-left.png'));
    this.leftDown = this.addChild(new Sprite('dpad-left-active.png'));
    this.rightUp = this.addChild(new Sprite('dpad-right.png'));
    this.rightDown = this.addChild(new Sprite('dpad-right-active.png'));
    for (const s of [this.leftUp, this.leftDown, this.rightUp, this.rightDown]) { s.anchorX = 0; s.anchorY = 0; }
    this.leftUp.y = this.leftDown.y = 27;
    this.rightUp.y = this.rightDown.y = 27;
    this.jumpBtn = this.addChild(new Sprite('jump.png'));
    this.jumpActive = this.addChild(new Sprite('jump-active.png'));
    this.jumpBtn.y = this.jumpActive.y = 50;
    this.layout();
  }

  // The D-pad hugs the left edge and the jump button the right edge, clear of the screen insets
  layout() {
    const l = safeArea.left;
    this.leftUp.x = this.leftDown.x = 36 + l;
    this.rightUp.x = this.rightDown.x = 119 + l;
    const pad = 50;
    this.leftPadRect = { x: 0, y: 0, w: 36 + l + this.leftUp.width, h: 27 + this.leftUp.height + pad };
    this.rightPadRect = { x: 119 + l, y: 0, w: this.rightUp.width + pad, h: 27 + this.rightUp.height + pad };
    this.jumpBtn.x = this.jumpActive.x = WIN_W - (BASE_WIN_W - 420) - safeArea.right;
    this.jumpDividerX = WIN_W * 0.5;
  }

  // Pointer events in game coordinates (y-up). Returns true if consumed.
  pointerDown(id, x, y) {
    if (!touchMode) return false;
    const role = x > this.jumpDividerX ? 'jump' : 'move';
    if (role === 'jump' && this.jumpLinger > 0) { this.jumpLinger = 0; this.jumpGap = true; }
    this.pointers.set(id, { role, x, y, held: 0 });
    return true;
  }
  pointerMove(id, x, y) {
    const p = this.pointers.get(id);
    if (p) { p.x = x; p.y = y; }
  }
  pointerUp(id) {
    const p = this.pointers.get(id);
    if (p && p.role === 'jump') this.jumpLinger = Math.max(this.jumpLinger, TOUCH_JUMP_MIN_HOLD - p.held);
    this.pointers.delete(id);
  }
  reset() { this.pointers.clear(); this.jumpLinger = 0; this.jumpGap = false; }

  // Advanced once per simulation step, after the characters have read the input
  tick(dt) {
    for (const p of this.pointers.values()) if (p.role === 'jump') p.held += dt;
    if (this.jumpLinger > 0) this.jumpLinger -= dt;
    this.jumpGap = false;
  }

  touchState() {
    let x = 0, jump = this.jumpLinger > 0;
    for (const p of this.pointers.values()) {
      if (p.role === 'jump') jump = !this.jumpGap;
      else if (rectContains(this.leftPadRect, p.x, p.y) || p.x < this.rightPadRect.x) x = -1;
      else x = 1;
    }
    return { x, jump };
  }

  get xInput() {
    if (this.overrideUserInput) return this.overrideX;
    // When both directions are held, the most recently pressed one wins (like a thumb stick)
    const left = [...LEFT_KEYS].some(k => keys.has(k));
    const right = [...RIGHT_KEYS].some(k => keys.has(k));
    let x = 0;
    if (left && right) x = lastHorizontal;
    else if (left) x = -1;
    else if (right) x = 1;
    if (x === 0) x = this.touchState().x;
    if (x === 0) x = gamepadState().x;
    return x;
  }

  // Simulated jump press used by scripted sequences (boss defeats)
  overrideJump() {
    this.overriddenJump = true;
    clearTimeout(this.jumpTimer);
    this.jumpTimer = setTimeout(() => { this.overriddenJump = false; }, 500);
  }

  get isJumpPressed() {
    if (this.overriddenJump) return true;
    return [...JUMP_KEYS].some(k => keys.has(k)) || this.touchState().jump || gamepadState().jump;
  }

  draw() {
    const show = touchMode;
    const t = show ? this.touchState() : { x: 0, jump: false };
    this.leftUp.visible = show && t.x >= 0;
    this.leftDown.visible = show && t.x < 0;
    this.rightUp.visible = show && t.x <= 0;
    this.rightDown.visible = show && t.x > 0;
    this.jumpBtn.visible = show && !t.jump;
    this.jumpActive.visible = show && t.jump;
  }
}
