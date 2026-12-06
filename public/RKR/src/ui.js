// Tiny UIKit-style helpers: every menu is laid out in the original 480x320 point space,
// using the frames from the game's Interface Builder files, then scaled to the window.

export const M = name => `assets/menu/${name}`;

export function el(tag, parent, cls = '', css = {}) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  Object.assign(e.style, css);
  if (parent) parent.appendChild(e);
  return e;
}

const pos = (x, y, w, h) => ({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });

export function box(parent, x, y, w, h, cls = '') {
  return el('div', parent, `abs ${cls}`, pos(x, y, w, h));
}

// A full-screen background that carries on past the 3:2 menu into a wider view, so the art continues
// without a seam at the edges. 'mirror' puts mirrored copies either side (good for textures and
// paintings); 'stretch' smears the outer edge of the art outward (for art with words near the edge).
// For 'stretch', edges lists where to smear, in points: { x, y, h, right } extends the art to the right
// of column x (or to the left of it) for rows y..y+h. By default: the image's left and right edges.
const EDGE = 120;   // more than the widest extra room on either side
export function wideImg(parent, name, x, y, w, h, cls = '', mode = 'mirror', edges = null) {
  const wrap = box(parent, x, y, w, h, cls);
  if (mode === 'mirror') {
    for (const dx of [-w, 0, w]) img(wrap, name, dx, 0, w, h, dx ? 'mirror' : '');
    return wrap;
  }
  // 'stretch': smooth colour smear plus the image's own film grain (backgrounds)
  // 'reflect': ping-pong mirror of a strip at the edge (silhouettes like the tree)
  edges = edges || [{ x: 0, y: 0, h, right: false }, { x: w, y: 0, h, right: true }];
  // Each extension overlaps the image by 1 point (and samples from inside that) to hide its outermost column
  const canvases = edges.map(e => el('canvas', wrap, 'abs', pos(e.right ? e.x - 1 : e.x - EDGE + 1, e.y, EDGE, e.h)));
  const i = img(wrap, name, 0, 0, w, h);
  i.after(...canvases);
  const paint = () => {
    const k = i.naturalWidth / w;
    edges.forEach((e, n) => paintEdge(canvases[n], i, Math.round((e.right ? e.x - 1 : e.x + 1) * k), Math.round(e.y * k),
      Math.round(e.h * k), Math.round(EDGE * k), e.right, k, mode));
  };
  if (i.complete && i.naturalWidth) paint(); else i.addEventListener('load', paint, { once: true });
  return wrap;
}
// Strip x-coordinate for output column d (0 = next to the seam), bouncing inside a strip of width W
function bounce(d, W) { const m = d % (2 * W); return m < W ? m : 2 * W - 1 - m; }
function paintEdge(c, image, x0, sy, H, OW, right, k, mode) {
  const W = Math.round((mode === 'reflect' ? EDGE : 24) * k);
  const sx = right ? x0 - W : x0;
  const t = el('canvas', null);
  t.width = W; t.height = H;
  const tc = t.getContext('2d', { willReadFrequently: true });
  tc.drawImage(image, sx, sy, W, H, 0, 0, W, H);
  const d = tc.getImageData(0, 0, W, H).data;
  c.width = OW; c.height = H;
  const out = new ImageData(OW, H), o = out.data;
  // strip column (0 = at the seam) for each output column
  const col = new Int32Array(OW);
  for (let x = 0; x < OW; x++) {
    const dist = right ? x : OW - 1 - x;
    const b = bounce(dist, W);
    col[x] = right ? W - 1 - b : b;
  }
  if (mode === 'reflect') {
    for (let y = 0; y < H; y++) for (let x = 0; x < OW; x++) {
      const si = (y * W + col[x]) * 4, oi = (y * OW + x) * 4;
      for (let q = 0; q < 4; q++) o[oi + q] = d[si + q];
    }
  } else {
    // low-frequency colour: strip row average, blurred vertically
    const R = Math.round(4 * k);
    const rows = new Float32Array(H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      for (let q = 0; q < 4; q++) rows[y * 4 + q] += d[(y * W + x) * 4 + q] / W;
    const base = new Float32Array(H * 4);
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - R), y1 = Math.min(H - 1, y + R);
      for (let q = 0; q < 4; q++) {
        let sum = 0;
        for (let yy = y0; yy <= y1; yy++) sum += rows[yy * 4 + q];
        base[y * 4 + q] = sum / (y1 - y0 + 1);
      }
    }
    // high-frequency grain: each strip pixel minus its 5x5 neighbourhood average (luma only, so no colour noise)
    const L = new Float32Array(W * H);
    for (let p = 0; p < W * H; p++) L[p] = 0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2];
    const g = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let sum = 0, n = 0;
      for (let yy = Math.max(0, y - 2); yy <= Math.min(H - 1, y + 2); yy++)
        for (let xx = Math.max(0, x - 2); xx <= Math.min(W - 1, x + 2); xx++) { sum += L[yy * W + xx]; n++; }
      g[y * W + x] = Math.max(-40, Math.min(40, L[y * W + x] - sum / n));
    }
    // Next to the seam it is an exact mirror of the art, fading into the smear + grain over F
    const F = 16 * k;
    for (let y = 0; y < H; y++) for (let x = 0; x < OW; x++) {
      const oi = (y * OW + x) * 4, si = (y * W + col[x]) * 4, gv = g[y * W + col[x]];
      const dist = right ? x : OW - 1 - x, a = Math.min(1, dist / F), m = a * a * (3 - 2 * a);
      for (let q = 0; q < 3; q++) o[oi + q] = (1 - m) * d[si + q] + m * (base[y * 4 + q] + gv);
      o[oi + 3] = (1 - m) * d[si + 3] + m * base[y * 4 + 3];
    }
  }
  c.getContext('2d').putImageData(out, 0, 0);
}

export function img(parent, name, x, y, w, h, cls = '') {
  const i = el('img', parent, `abs ${cls}`, pos(x, y, w, h));
  i.src = M(name);
  i.alt = '';
  i.draggable = false;
  return i;
}

// UILabel: single line, vertically centred in its frame
export function label(parent, text, x, y, w, h, { font = 'interstate-bold', size = 13, align = 'left', color = '#fff', cls = '' } = {}) {
  const l = el('div', parent, `abs label ${font} ${cls}`, pos(x, y, w, h));
  l.style.fontSize = `${size}px`;
  l.style.justifyContent = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
  l.style.color = color;
  l.textContent = text;
  return l;
}

// UIButton with up/down background images (or foreground images for icon buttons)
export function button(parent, { x, y, w, h, up, down, title = '', size = 13, onClick, aria, cls = '' }) {
  const b = el('button', parent, `abs btn ${cls}`, pos(x, y, w, h));
  if (up) b.style.setProperty('--up', `url("${M(up)}")`);
  b.style.setProperty('--down', `url("${M(down || up)}")`);
  b.style.fontSize = `${size}px`;
  if (title) { const t = el('span', b); t.textContent = title; }
  b.setAttribute('aria-label', aria || title);
  b.type = 'button';
  if (onClick) b.addEventListener('click', e => { if (!b.disabled) onClick(e); });
  return b;
}

export function backButton(parent, onClick, x = 415, y = 255) {
  return button(parent, { x, y, w: 45, h: 45, up: 'btn-BACK-up.png', down: 'btn-BACK-down.png', onClick, aria: 'Back', cls: 'icon' });
}

export function title(parent, text, x = 25, y = 23, w = 300) {
  return label(parent, text, x, y, w, 21, { font: 'futura', size: 21 });
}

// UIImageView animationImages: cycles through frames; returns a stop function
export function frameAnim(imgEl, names, duration) {
  let i = 0;
  const per = (duration * 1000) / names.length;
  names.forEach(n => { const p = new Image(); p.src = M(n); });   // preload
  const t = setInterval(() => { i = (i + 1) % names.length; imgEl.src = M(names[i]); }, per);
  return () => clearInterval(t);
}

export const range = (prefix, a, b, suffix = '.png') => {
  const out = [];
  for (let i = a; i <= b; i++) out.push(`${prefix}${i}${suffix}`);
  return out;
};

export function fade(node, to, ms) {
  node.style.transition = `opacity ${ms}ms`;
  requestAnimationFrame(() => { node.style.opacity = String(to); });
  return new Promise(r => setTimeout(r, ms));
}
