"use client";

import { useEffect, useRef } from "react";

const BASE = "/about/head";
const ROWS = 11; // looking up → level → looking down
const COLS = 35; // looking left → straight → looking right
const FACES = 5; // click reactions
const SIZE = 640; // canvas size, matches the frames
const CENTER = `${BASE}/r5_c17.webp`;

/**
 * Adam's floating head, built from AI-generated video sweeps. It turns to
 * follow the cursor anywhere on the page by showing the nearest of 385
 * pre-rendered frames (never a blend of two, which ghosts). Clicking it swaps
 * in a random expression for about a second. Left alone, it glances around on
 * its own. The plain <img> of the straight-on frame is what renders on the
 * server, without JS, and until the canvas has drawn.
 *
 * Smoothness notes:
 * - Every frame is decoded in the background (img.decode) as it arrives and
 *   only decoded frames are drawn, so a frame swap never stalls on a decode.
 *   (createImageBitmap from an <img> blocked the main thread in Chrome.)
 * - The cursor is measured against the untransformed wrapper, not the moving
 *   canvas, so the head's own tilt never feeds back into where it looks.
 */
export default function WatchingHead() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const still = imgRef.current;
    const shadow = shadowRef.current;
    const hint = hintRef.current;
    if (!wrap || !canvas || !still || !shadow || !hint) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---- network: rows load interleaved (centre, both extremes, then the gaps)
    const load = (src: string) => {
      const i = new Image();
      i.src = src;
      return i;
    };
    const mid = Math.round((ROWS - 1) / 2);
    const order: number[] = [mid, 0, ROWS - 1];
    const visit = (lo: number, hi: number) => {
      if (lo > hi) return;
      const m = Math.round((lo + hi) / 2);
      order.push(m);
      visit(lo, m - 1);
      visit(m + 1, hi);
    };
    visit(1, ROWS - 2);
    const rows: HTMLImageElement[][] = Array.from({ length: ROWS }, () => new Array(COLS));
    [...new Set(order)].forEach((r) => {
      for (let c = 0; c < COLS; c++) rows[r][c] = load(`${BASE}/r${r}_c${c}.webp`);
    });
    const faceImgs = Array.from({ length: FACES }, (_, i) => load(`${BASE}/x${i}.webp`));

    // Ask the browser to decode each frame in the background as it arrives, so
    // drawing a frame never stalls on a synchronous decode.
    const ready = new Set<HTMLImageElement>();
    for (const im of [...rows.flat(), ...faceImgs]) im.decode().then(() => ready.add(im)).catch(() => {});

    // ---- input, measured against the wrapper (which never moves)
    let anchorX = 0, anchorY = 0;
    const measure = () => {
      const r = wrap.getBoundingClientRect();
      anchorX = r.left + r.width / 2;
      anchorY = r.top + r.height / 2;
    };
    measure();
    let tx = 0, ty = 0, x = 0, y = 0;
    let lastMove = performance.now();
    let face = -1;
    let faceUntil = 0;
    const aim = (cx: number, cy: number) => {
      tx = Math.max(-1, Math.min(1, (cx - anchorX) / (window.innerWidth * 0.38)));
      ty = Math.max(-1, Math.min(1, (cy - anchorY) / (window.innerHeight * 0.42)));
      lastMove = performance.now();
    };
    const abort = new AbortController();
    const opts = { signal: abort.signal, passive: true } as const;
    window.addEventListener("pointermove", (e) => aim(e.clientX, e.clientY), opts);
    window.addEventListener("scroll", measure, opts);
    window.addEventListener("resize", measure, opts);
    wrap.addEventListener(
      "pointerdown",
      (e) => {
        measure();
        aim(e.clientX, e.clientY);
        hint.style.opacity = "0";
        let f: number;
        do f = Math.floor(Math.random() * FACES);
        while (FACES > 1 && f === face);
        face = f;
        faceUntil = performance.now() + 1100;
      },
      { signal: abort.signal },
    );

    // Snap to the nearest frame, with a little stickiness so it doesn't flicker on a boundary.
    const near = (v: number, cur: number, n: number, stick: number) => {
      const p = ((v + 1) / 2) * n;
      if (cur >= 0 && Math.abs(p - cur) < stick) return cur;
      return Math.max(0, Math.min(n, Math.round(p)));
    };

    let ci = -1, ri = -1;
    let shown: HTMLImageElement | null = null;
    let idleAt = 0, idleX = 0, idleY = 0;
    let prev = performance.now();
    let raf = 0;
    let visible = true;

    const tick = (now: number) => {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(64, now - prev);
      prev = now;

      // Nobody moving: glance around on his own.
      if (!reduce && now - lastMove > 2600) {
        if (now > idleAt) {
          idleAt = now + 1400 + Math.random() * 2200;
          idleX = (Math.random() * 2 - 1) * 0.7;
          idleY = (Math.random() * 2 - 1) * 0.45;
        }
        tx += (idleX - tx) * 0.04;
        ty += (idleY - ty) * 0.04;
      }
      // Frame-rate independent follow; ~0.25 per 60fps frame (snappy, not floaty).
      const k = 1 - Math.exp(-dt / 55);
      x += (tx - x) * k;
      y += (ty - y) * k;

      ci = near(x, ci, COLS - 1, 0.55);
      ri = near(y, ri, ROWS - 1, 0.5);

      // Draw the target if it's decoded, else the nearest frame that is.
      let pick: HTMLImageElement | null = ready.has(rows[ri][ci]) ? rows[ri][ci] : null;
      let pr = ri, pc = ci;
      for (let d = 1; !pick && d < Math.max(ROWS, COLS); d++) {
        for (let dr = -d; dr <= d && !pick; dr++)
          for (const dc of [-d + Math.abs(dr), d - Math.abs(dr)]) {
            const r = ri + dr, c = ci + dc;
            if (r >= 0 && r < ROWS && c >= 0 && c < COLS && ready.has(rows[r][c])) {
              pick = rows[r][c];
              pr = r;
              pc = c;
              break;
            }
          }
      }
      const fi = face >= 0 && now < faceUntil ? faceImgs[face] : null;
      const out = fi && ready.has(fi) ? fi : pick;
      if (out && out !== shown) {
        shown = out;
        g.clearRect(0, 0, SIZE, SIZE);
        g.drawImage(out, 0, 0, SIZE, SIZE);
        still.style.visibility = "hidden";
      }

      if (!reduce) {
        const bob = Math.sin(now / 900) * 6;
        // The gap between the cursor and the shown frame becomes a small slide and
        // 3D tilt, so frame swaps happen mid-motion rather than as jumps.
        const rx = y - (-1 + (2 * pr) / (ROWS - 1));
        const cx = x - (-1 + (2 * pc) / (COLS - 1));
        canvas.style.transform =
          `perspective(1200px) translate3d(${x * 12}px, ${y * 8 + rx * 40 + bob}px, 0) ` +
          `rotateX(${-rx * 22}deg) rotateY(${cx * 18}deg) rotate(${x * 1.2}deg)`;
        shadow.style.transform = `translateX(${-x * 10}px) scale(${1 - bob * 0.012})`;
      }
      raf = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        measure();
        prev = performance.now();
        if (!raf) raf = requestAnimationFrame(tick);
      }
    });
    io.observe(wrap);
    raf = requestAnimationFrame(tick);

    return () => {
      abort.abort();
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto aspect-square w-full max-w-[560px] select-none [-webkit-tap-highlight-color:transparent]"
      role="img"
      aria-label="Adam's head, which turns to follow your cursor. Click it for a reaction."
    >
      <div
        ref={shadowRef}
        aria-hidden
        className="absolute left-[24%] right-[24%] bottom-[6%] h-[7%] rounded-full opacity-80 blur-md"
        style={{ background: "radial-gradient(closest-side, rgba(0,0,0,.7), transparent)" }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- static frame, replaced by the canvas */}
      <img
        ref={imgRef}
        src={CENTER}
        alt=""
        aria-hidden
        draggable={false}
        className="absolute inset-0 h-full w-full"
      />
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        className="absolute inset-0 h-full w-full will-change-transform"
      />
      <p
        ref={hintRef}
        className="absolute inset-x-0 -bottom-2 text-center font-mono text-[11px] uppercase tracking-widest text-fg-muted transition-opacity duration-500"
      >
        Click him
      </p>
    </div>
  );
}
