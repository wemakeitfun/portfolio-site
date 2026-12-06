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
  if (mode !== 'stretch') {
    for (const dx of [-w, 0, w]) img(wrap, name, dx, 0, w, h, dx ? 'mirror' : '');
    return wrap;
  }
  edges = edges || [{ x: 0, y: 0, h, right: false }, { x: w, y: 0, h, right: true }];
  const canvases = edges.map(e => el('canvas', wrap, 'abs', pos(e.right ? e.x : e.x - EDGE, e.y, EDGE, e.h)));
  const i = img(wrap, name, 0, 0, w, h);
  i.after(...canvases);
  const paint = () => {
    const k = i.naturalWidth / w;
    edges.forEach((e, n) => {
      const x0 = Math.round(e.x * k), S = Math.round(24 * k);
      paintEdge(canvases[n], i, e.right ? x0 - S : x0, Math.round(e.y * k), S, Math.round(e.h * k));
    });
  };
  if (i.complete && i.naturalWidth) paint(); else i.addEventListener('load', paint, { once: true });
  return wrap;
}

// Averages a strip of the image across each row, softened vertically, into a 1-pixel-wide canvas
// (so film grain doesn't turn into stripes when it's stretched wide)
function paintEdge(c, image, sx, sy, S, H, R = 4) {
  const t = el('canvas', null);
  t.width = S; t.height = H;
  const tc = t.getContext('2d', { willReadFrequently: true });
  tc.drawImage(image, sx, sy, S, H, 0, 0, S, H);
  const d = tc.getImageData(0, 0, S, H).data;
  const rows = new Float32Array(H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < S; x++) for (let k = 0; k < 4; k++) rows[y * 4 + k] += d[(y * S + x) * 4 + k] / S;
  }
  c.width = 1; c.height = H;
  const out = new ImageData(1, H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(H - 1, y + R);
    for (let k = 0; k < 4; k++) {
      let sum = 0;
      for (let yy = y0; yy <= y1; yy++) sum += rows[yy * 4 + k];
      out.data[y * 4 + k] = sum / (y1 - y0 + 1);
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
