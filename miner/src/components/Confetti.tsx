"use client";

import { useEffect, useRef } from "react";

/** A one-shot confetti storm on a full-screen canvas (no dependencies). */
export default function Confetti({ colors = ["#10B981", "#22D3EE", "#F59E0B", "#F472B6", "#A78BFA", "#ffffff"] }: { colors?: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      cv.width = window.innerWidth * dpr;
      cv.height = window.innerHeight * dpr;
    };
    size();
    window.addEventListener("resize", size);
    const W = () => cv.width, H = () => cv.height;
    type P = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string };
    const ps: P[] = [];
    const spawn = (n: number, fromTop: boolean) => {
      for (let i = 0; i < n; i++)
        ps.push({
          x: fromTop ? Math.random() * W() : W() / 2 + (Math.random() - 0.5) * 80 * dpr,
          y: fromTop ? -20 * dpr : H() * 0.55,
          vx: (Math.random() - 0.5) * (fromTop ? 3 : 22) * dpr,
          vy: fromTop ? (2 + Math.random() * 3) * dpr : -(10 + Math.random() * 14) * dpr,
          r: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 0.3,
          w: (6 + Math.random() * 6) * dpr,
          h: (3 + Math.random() * 4) * dpr,
          c: colors[(Math.random() * colors.length) | 0],
        });
    };
    spawn(220, false);
    let t = 0, raf = 0;
    const tick = () => {
      t++;
      if (t < 240 && t % 6 === 0) spawn(14, true);
      g.clearRect(0, 0, W(), H());
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.vy += 0.35 * dpr;
        p.vx *= 0.99;
        p.vy = Math.min(p.vy, 7 * dpr);
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        if (p.y > H() + 40) {
          ps.splice(i, 1);
          continue;
        }
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.r);
        g.scale(1, Math.cos(p.r * 2));
        g.fillStyle = p.c;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
      if (ps.length || t < 240) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
    };
  }, [colors]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[60] h-full w-full" aria-hidden="true" />;
}
