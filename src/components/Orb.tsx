"use client";

import { useEffect, useRef } from "react";

export type OrbMode = "idle" | "listening" | "thinking" | "speaking";

/**
 * The receptionist, as a shape. A soft sphere whose edge moves with sound:
 * the visitor's voice while listening, a synthetic envelope while speaking,
 * a slow rotation while thinking, a breath at rest.
 */
export default function Orb({
  mode,
  level,
  pulse,
  size = 260,
  onClick,
  label,
}: {
  mode: OrbMode;
  /** 0..1 loudness ref, read every frame without re-rendering. */
  level: React.MutableRefObject<number>;
  /** Bumped by the caller on each spoken word boundary. */
  pulse: React.MutableRefObject<number>;
  size?: number;
  onClick?: () => void;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr;
    c.height = size * dpr;
    ctx.scale(dpr, dpr);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let t = 0;
    let smooth = 0;
    let env = 0;
    let lastPulse = pulse.current;

    const draw = () => {
      t += reduce ? 0.004 : 0.016;
      const m = modeRef.current;

      // Amplitude source depends on who is talking.
      let target = 0;
      if (m === "listening") target = level.current;
      else if (m === "speaking") {
        if (pulse.current !== lastPulse) {
          lastPulse = pulse.current;
          env = 1;
        }
        env *= 0.9;
        target = 0.25 + env * 0.6 + Math.abs(Math.sin(t * 7)) * 0.15;
      } else if (m === "thinking") target = 0.15;
      else target = 0.06 + Math.sin(t * 1.2) * 0.04;
      smooth += (target - smooth) * 0.18;

      const cx = size / 2;
      const cy = size / 2;
      const base = size * 0.3;
      ctx.clearRect(0, 0, size, size);

      // Halo.
      const halo = ctx.createRadialGradient(cx, cy, base * 0.6, cx, cy, base * (1.55 + smooth * 0.5));
      halo.addColorStop(0, "rgba(124,58,237,0.35)");
      halo.addColorStop(1, "rgba(124,58,237,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      // Two blobs, out of phase, so the edge feels alive rather than jittery.
      const spin = m === "thinking" ? t * 2.2 : t * 0.6;
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        const points = 96;
        for (let i = 0; i <= points; i++) {
          const a = (i / points) * Math.PI * 2;
          const wobble =
            Math.sin(a * 3 + spin + layer) * 0.5 +
            Math.sin(a * 5 - spin * 1.3 + layer * 2) * 0.3 +
            Math.sin(a * 8 + spin * 0.7) * 0.2;
          const r = base * (1 + wobble * (0.04 + smooth * 0.22)) * (layer === 1 ? 0.88 : 1);
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        const g = ctx.createRadialGradient(cx - base * 0.3, cy - base * 0.35, base * 0.1, cx, cy, base * 1.1);
        if (layer === 0) {
          g.addColorStop(0, "rgba(196,181,253,0.95)");
          g.addColorStop(0.5, "rgba(124,58,237,0.9)");
          g.addColorStop(1, "rgba(76,29,149,0.85)");
        } else {
          g.addColorStop(0, "rgba(255,255,255,0.35)");
          g.addColorStop(0.6, "rgba(167,139,250,0.15)");
          g.addColorStop(1, "rgba(124,58,237,0)");
        }
        ctx.fillStyle = g;
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [size, level, pulse]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="rounded-full transition-transform active:scale-[0.98]"
      style={{ width: size, height: size }}
    >
      <canvas ref={canvas} style={{ width: size, height: size }} aria-hidden />
    </button>
  );
}
