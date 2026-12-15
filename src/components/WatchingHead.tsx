"use client";

import { useEffect, useRef } from "react";

const BASE = "/about/head";
const ROWS = 11; // looking up → level → looking down
const COLS = 35; // looking left → straight → looking right
const FACES = 5; // click reactions
const CENTER = `${BASE}/r5_c17.webp`;

/**
 * Adam's floating head, built from AI-generated video sweeps. It turns to
 * follow the cursor anywhere on the page by showing the nearest of 385
 * pre-rendered frames (never a blend of two, which ghosts). Clicking it swaps
 * in a random expression for about a second. Left alone, it glances around on
 * its own. The plain <img> of the straight-on frame is what renders on the
 * server, without JS, and until the canvas has drawn.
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
    const W = canvas.width;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Rows load interleaved (centre, both extremes, then the gaps between), so the
    // whole up/down range works early instead of filling in from the middle.
    const load = (src: string) => {
      const i = new Image();
      i.decoding = "async";
      i.src = src;
      return i;
    };
    const rows: HTMLImageElement[][] = Array.from({ length: ROWS }, () => new Array(COLS));
    const mid = (ROWS - 1) / 2;
    const order: number[] = [];
    const visit = (lo: number, hi: number) => {
      if (lo > hi) return;
      const m = Math.round((lo + hi) / 2);
      order.push(m);
      visit(lo, m - 1);
      visit(m + 1, hi);
    };
    order.push(Math.round(mid), 0, ROWS - 1);
    visit(1, ROWS - 2);
    [...new Set(order)].forEach((r) => {
        for (let c = 0; c < COLS; c++) rows[r][c] = load(`${BASE}/r${r}_c${c}.webp`);
      });
    const faces = Array.from({ length: FACES }, (_, i) => load(`${BASE}/x${i}.webp`));
    const ok = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;

    let tx = 0, ty = 0, x = 0, y = 0;
    let last = performance.now();
    let face: HTMLImageElement | null = null;
    let faceUntil = 0;
    let ci = -1, ri = -1;
    let drawn = "";
    let idleAt = 0, idleX = 0, idleY = 0;
    let raf = 0;
    let visible = true;

    const aim = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (cx - (r.left + r.width / 2)) / (window.innerWidth * 0.38)));
      ty = Math.max(-1, Math.min(1, (cy - (r.top + r.height / 2)) / (window.innerHeight * 0.42)));
      last = performance.now();
    };
    // Snap to the nearest frame, with a little stickiness so it doesn't flicker on a boundary.
    const near = (v: number, cur: number, n: number, stick: number) => {
      const p = ((v + 1) / 2) * n;
      if (cur >= 0 && Math.abs(p - cur) < stick) return cur;
      return Math.max(0, Math.min(n, Math.round(p)));
    };

    const onMove = (e: PointerEvent) => aim(e.clientX, e.clientY);
    const onDown = (e: PointerEvent) => {
      aim(e.clientX, e.clientY);
      hint.style.opacity = "0";
      let f: HTMLImageElement;
      do f = faces[Math.floor(Math.random() * faces.length)];
      while (faces.length > 1 && f === face);
      face = f;
      faceUntil = performance.now() + 1100;
    };
    const abort = new AbortController();
    window.addEventListener("pointermove", onMove, { signal: abort.signal, passive: true });
    wrap.addEventListener("pointerdown", onDown, { signal: abort.signal });

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(tick);
    });
    io.observe(wrap);

    const tick = (now: number) => {
      raf = 0;
      if (!visible) return;
      // Nobody moving: glance around on his own.
      if (!reduce && now - last > 2600) {
        if (now > idleAt) {
          idleAt = now + 1400 + Math.random() * 2200;
          idleX = (Math.random() * 2 - 1) * 0.7;
          idleY = (Math.random() * 2 - 1) * 0.45;
        }
        tx += (idleX - tx) * 0.04;
        ty += (idleY - ty) * 0.04;
      }
      x += (tx - x) * 0.1;
      y += (ty - y) * 0.1;

      ci = near(x, ci, COLS - 1, 0.6);
      ri = near(y, ri, ROWS - 1, 0.52);
      // nearest row that has loaded
      let r = ri;
      for (let d = 1; !ok(rows[r][ci]) && d < ROWS; d++) {
        if (ri - d >= 0 && ok(rows[ri - d][ci])) { r = ri - d; break; }
        if (ri + d < ROWS && ok(rows[ri + d][ci])) { r = ri + d; break; }
      }
      const img = face && now < faceUntil && ok(face) ? face : rows[r][ci];

      const key = `${img.src}|${ok(img)}`;
      if (key !== drawn && ok(img)) {
        drawn = key;
        g.clearRect(0, 0, W, W);
        g.drawImage(img, 0, 0, W, W);
        still.style.visibility = "hidden";
      }

      if (!reduce) {
        const bob = Math.sin(now / 900) * 6;
        const rx = y - (-1 + (2 * r) / (ROWS - 1));
        const cx = x - (-1 + (2 * ci) / (COLS - 1));
        canvas.style.transform =
          `perspective(1200px) translate(${x * 12}px, ${y * 8 + rx * 40 + bob}px) ` +
          `rotateX(${-rx * 22}deg) rotateY(${cx * 18}deg) rotate(${x * 1.2}deg)`;
        shadow.style.transform = `translateX(${-x * 10}px) scale(${1 - bob * 0.012})`;
      }
      raf = requestAnimationFrame(tick);
    };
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
      <canvas ref={canvasRef} width={640} height={640} className="absolute inset-0 h-full w-full will-change-transform" />
      <p
        ref={hintRef}
        className="absolute inset-x-0 -bottom-2 text-center font-mono text-[11px] uppercase tracking-widest text-fg-muted transition-opacity duration-500"
      >
        Click him
      </p>
    </div>
  );
}
