import React, { useEffect, useRef } from 'react';
import { subscribeCyberFx, type CyberFxKind } from '../../lib/cyberFx';

interface CyberMatrixStageProps {
  showAmbientGlow: boolean;
  showWatermark: boolean;
}

interface HexColumn {
  side: 'left' | 'right';
  frac: number; // 0..0.14 or 0.86..1.0
  y: number;
  speed: number;
  length: number;
  chars: string[];
  fontSize: number;
}

interface DataEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

const HEX_PAIRS = [
  '7A', 'E9', 'BD', '1C', '55', 'FF', '09', 'A3', 'C8', '4F',
  'D2', '8E', '10', 'B7', '9C', '3D', '6E', 'F0', '2A', '77',
];

function randomHex(): string {
  return HEX_PAIRS[Math.floor(Math.random() * HEX_PAIRS.length)];
}

function createColumns(): HexColumn[] {
  const cols: HexColumn[] = [];
  const perSide = 8;
  for (let sideIdx = 0; sideIdx < 2; sideIdx += 1) {
    const side: 'left' | 'right' = sideIdx === 0 ? 'left' : 'right';
    for (let i = 0; i < perSide; i += 1) {
      const slot = (i + 0.5) / perSide;
      const frac = side === 'left' ? slot * 0.135 : 1 - slot * 0.135;
      const length = 7 + Math.floor(Math.random() * 8);
      cols.push({
        side,
        frac,
        y: Math.random() * 900 - 200,
        speed: 48 + Math.random() * 76,
        length,
        chars: Array.from({ length }, () => randomHex()),
        fontSize: 10 + (i % 3),
      });
    }
  }
  return cols;
}

function createEmbers(count: number): DataEmber[] {
  const palette = ['#00f0ff', '#fcee0a', '#ff2a6d', '#00ff9d'];
  return Array.from({ length: count }, (_, idx) => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.015,
    vy: -(0.014 + Math.random() * 0.028),
    r: 1 + Math.random() * 1.6,
    color: palette[idx % palette.length],
    alpha: 0.2 + Math.random() * 0.45,
  }));
}

export const CyberMatrixStage: React.FC<CyberMatrixStageProps> = ({
  showAmbientGlow,
  showWatermark,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const columns = createColumns();
    const embers = createEmbers(36);
    const rings: ShockRing[] = [];
    const sparks: SparkParticle[] = [];

    let gridOffset = 0;
    let speedBoost = 0;
    let glitchTimer = 0;
    let glowBoost = 0;
    let glowTint: CyberFxKind = 'correct';
    let lastTime = performance.now();
    let rafId = 0;
    let hexFlipAccum = 0;

    const spawnBurst = (kind: CyberFxKind) => {
      const cx = width * 0.5;
      const cy = height * 0.46;
      const maxDim = Math.max(width, height) * 0.62;

      if (kind === 'correct') {
        rings.push({
          x: cx,
          y: cy,
          radius: 18,
          maxRadius: maxDim * 0.72,
          color: '#00ff9d',
          lineWidth: 2.5,
          life: 0,
          maxLife: 0.68,
        });
        rings.push({
          x: cx,
          y: cy,
          radius: 8,
          maxRadius: maxDim * 0.48,
          color: '#00f0ff',
          lineWidth: 1.5,
          life: 0,
          maxLife: 0.56,
        });
        for (let i = 0; i < 20; i += 1) {
          const angle = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.25;
          const speed = 150 + Math.random() * 240;
          sparks.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2 + Math.random() * 2.2,
            color: i % 2 === 0 ? '#00ff9d' : '#00f0ff',
            life: 0,
            maxLife: 0.45 + Math.random() * 0.35,
          });
        }
        speedBoost = Math.max(speedBoost, 1.35);
        glowBoost = Math.max(glowBoost, 0.45);
        glowTint = 'correct';
      } else if (kind === 'overdrive') {
        rings.push({
          x: cx,
          y: cy,
          radius: 16,
          maxRadius: maxDim * 0.95,
          color: '#fcee0a',
          lineWidth: 3.5,
          life: 0,
          maxLife: 0.82,
        });
        rings.push({
          x: cx,
          y: cy,
          radius: 6,
          maxRadius: maxDim * 0.78,
          color: '#ff2a6d',
          lineWidth: 2.8,
          life: 0.05,
          maxLife: 0.74,
        });
        for (let i = 0; i < 34; i += 1) {
          const angle = (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.2;
          const speed = 220 + Math.random() * 380;
          sparks.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2.2 + Math.random() * 2.8,
            color: i % 3 === 0 ? '#fcee0a' : i % 3 === 1 ? '#ff2a6d' : '#00f0ff',
            life: 0,
            maxLife: 0.55 + Math.random() * 0.42,
          });
        }
        speedBoost = 3.1;
        glowBoost = 0.85;
        glowTint = 'overdrive';
      } else if (kind === 'wrong') {
        glitchTimer = 0.36;
        glowBoost = 0.65;
        glowTint = 'wrong';
        rings.push({
          x: cx,
          y: cy,
          radius: 26,
          maxRadius: maxDim * 0.55,
          color: '#ff2a6d',
          lineWidth: 3,
          life: 0,
          maxLife: 0.42,
        });
      } else if (kind === 'complete') {
        const colors = ['#00ff9d', '#fcee0a', '#00f0ff'];
        colors.forEach((color, idx) => {
          rings.push({
            x: cx,
            y: cy,
            radius: 12,
            maxRadius: maxDim * (0.98 - idx * 0.14),
            color,
            lineWidth: 3 - idx * 0.5,
            life: idx * 0.08,
            maxLife: 0.98,
          });
        });
        for (let i = 0; i < 42; i += 1) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 180 + Math.random() * 380;
          sparks.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2 + Math.random() * 3,
            color: colors[i % colors.length],
            life: 0,
            maxLife: 0.65 + Math.random() * 0.5,
          });
        }
        speedBoost = 2.6;
        glowBoost = 0.9;
        glowTint = 'complete';
      }
    };

    const unsub = subscribeCyberFx((ev) => {
      if (!prefersReduced) {
        spawnBurst(ev.kind);
      }
    });

    const drawFrame = (dt: number) => {
      ctx.clearRect(0, 0, width, height);

      // 1. Deep Cyber-Void base
      ctx.fillStyle = '#04060e';
      ctx.fillRect(0, 0, width, height);

      // 2. Dynamic dual-tone nebula ambient glow
      if (showAmbientGlow) {
        const boost = glowBoost;
        const cyanAlpha = 0.11 + (glowTint === 'correct' || glowTint === 'complete' ? boost * 0.12 : 0);
        const magAlpha = 0.11 + (glowTint === 'wrong' || glowTint === 'overdrive' ? boost * 0.18 : 0);
        const yellowAlpha = glowTint === 'overdrive' || glowTint === 'complete' ? 0.045 + boost * 0.14 : 0.04;

        const g1 = ctx.createRadialGradient(
          width * 0.14,
          height * 0.18,
          10,
          width * 0.14,
          height * 0.18,
          Math.max(width, height) * 0.52,
        );
        g1.addColorStop(0, `rgba(0, 240, 255, ${cyanAlpha.toFixed(3)})`);
        g1.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, width, height);

        const g2 = ctx.createRadialGradient(
          width * 0.86,
          height * 0.82,
          10,
          width * 0.86,
          height * 0.82,
          Math.max(width, height) * 0.55,
        );
        g2.addColorStop(0, `rgba(255, 42, 109, ${magAlpha.toFixed(3)})`);
        g2.addColorStop(1, 'rgba(255, 42, 109, 0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, width, height);

        const g3 = ctx.createRadialGradient(
          width * 0.5,
          height * 0.06,
          8,
          width * 0.5,
          height * 0.06,
          width * 0.48,
        );
        g3.addColorStop(0, `rgba(252, 238, 10, ${yellowAlpha.toFixed(3)})`);
        g3.addColorStop(1, 'rgba(252, 238, 10, 0)');
        ctx.fillStyle = g3;
        ctx.fillRect(0, 0, width, height);
      }

      // 3. Subtle upper tactical dot/line grid
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.038)';
      ctx.lineWidth = 1;
      const horizonY = height * 0.6;
      const step = 42;
      ctx.beginPath();
      for (let x = 0; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, horizonY);
      }
      for (let y = 0; y < horizonY; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 4. Scrolling 3D Synthwave Perspective Grid (bottom 40%)
      const cx = width * 0.5;
      const floorH = height - horizonY;

      // Horizon laser glow
      ctx.save();
      ctx.strokeStyle =
        glowTint === 'wrong' && glowBoost > 0.1
          ? 'rgba(255, 42, 109, 0.72)'
          : 'rgba(0, 240, 255, 0.48)';
      ctx.lineWidth = 1.6;
      ctx.shadowColor = glowTint === 'wrong' && glowBoost > 0.1 ? '#ff2a6d' : '#00f0ff';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width, horizonY);
      ctx.stroke();
      ctx.restore();

      // Perspective radiating rays
      const rayCount = 16;
      for (let i = -rayCount / 2; i <= rayCount / 2; i += 1) {
        const isOuter = Math.abs(i) >= 5;
        ctx.strokeStyle = isOuter
          ? `rgba(255, 42, 109, ${(0.18 + speedBoost * 0.06).toFixed(3)})`
          : `rgba(0, 240, 255, ${(0.22 + speedBoost * 0.08).toFixed(3)})`;
        ctx.lineWidth = isOuter ? 1.1 : 1;
        const topX = cx + i * (width / 26);
        const bottomX = cx + i * (width / 5.2);
        ctx.beginPath();
        ctx.moveTo(topX, horizonY);
        ctx.lineTo(bottomX, height);
        ctx.stroke();
      }

      // Scrolling horizontal depth lines (exponential perspective)
      const hLines = 11;
      for (let i = 0; i < hLines; i += 1) {
        const t = ((i / hLines) + gridOffset) % 1;
        const depth = Math.pow(t, 2.25);
        const y = horizonY + depth * floorH;
        const alpha = 0.07 + depth * (0.28 + speedBoost * 0.08);
        ctx.strokeStyle =
          glowTint === 'overdrive' && glowBoost > 0.25 && i % 2 === 0
            ? `rgba(252, 238, 10, ${Math.min(0.55, alpha).toFixed(3)})`
            : `rgba(0, 240, 255, ${Math.min(0.5, alpha).toFixed(3)})`;
        ctx.lineWidth = 0.8 + depth * 1.1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // 5. Peripheral Netrunner Hex Code Rain (left & right margins only)
      hexFlipAccum += dt;
      const shouldFlip = hexFlipAccum > 0.14;
      if (shouldFlip) hexFlipAccum = 0;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const col of columns) {
        if (!prefersReduced) {
          col.y += col.speed * (1 + speedBoost * 0.55) * dt;
          if (col.y - col.length * (col.fontSize + 5) > height) {
            col.y = -40 - Math.random() * 140;
          }
          if (shouldFlip && Math.random() < 0.45) {
            const idx = Math.floor(Math.random() * col.chars.length);
            col.chars[idx] = randomHex();
          }
        }
        const x = col.frac * width;
        ctx.font = `600 ${col.fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        for (let k = 0; k < col.length; k += 1) {
          const cy = col.y - k * (col.fontSize + 5);
          if (cy < -20 || cy > height + 10) continue;
          const fade = 1 - k / col.length;
          if (k === 0) {
            ctx.fillStyle =
              glowTint === 'wrong' && glowBoost > 0.15
                ? 'rgba(255, 42, 109, 0.72)'
                : 'rgba(180, 252, 255, 0.58)';
          } else {
            ctx.fillStyle =
              glowTint === 'wrong' && glowBoost > 0.15
                ? `rgba(255, 42, 109, ${(fade * 0.28).toFixed(3)})`
                : `rgba(0, 240, 255, ${(fade * 0.24).toFixed(3)})`;
          }
          ctx.fillText(col.chars[k], x, cy);
        }
      }

      // 6. Rising Neon Data Embers
      for (const em of embers) {
        if (!prefersReduced) {
          em.x += em.vx * dt;
          em.y += em.vy * (1 + speedBoost * 0.6) * dt;
          if (em.y < -0.02) {
            em.y = 1.02;
            em.x = Math.random();
          }
          if (em.x < 0) em.x = 1;
          if (em.x > 1) em.x = 0;
        }
        ctx.globalAlpha = em.alpha;
        ctx.fillStyle = em.color;
        ctx.beginPath();
        ctx.arc(em.x * width, em.y * height, em.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 7. Shockwave Rings
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.life += dt;
        if (ring.life < 0) continue;
        const p = ring.life / ring.maxLife;
        if (p >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - p, 2.4);
        const r = ring.radius + (ring.maxRadius - ring.radius) * eased;
        const alpha = (1 - p) * 0.72;
        ctx.save();
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(0.6, ring.lineWidth * (1 - p * 0.7));
        ctx.shadowColor = ring.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Radial Sparks
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        const p = sp.life / sp.maxLife;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.965;
        sp.vy *= 0.965;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.95;
        ctx.fillStyle = sp.color;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (1 - p * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 9. Wrong-answer crimson-magenta glitch scan bars
      if (glitchTimer > 0) {
        const intensity = glitchTimer / 0.36;
        ctx.save();
        ctx.fillStyle = `rgba(255, 42, 109, ${(intensity * 0.14).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        for (let b = 0; b < 7; b += 1) {
          const barY = Math.random() * height;
          const barH = 2 + Math.random() * 14;
          const barW = width * (0.28 + Math.random() * 0.72);
          const barX = Math.random() * (width - barW);
          ctx.fillStyle =
            b % 2 === 0
              ? `rgba(255, 42, 109, ${(intensity * 0.32).toFixed(3)})`
              : `rgba(0, 240, 255, ${(intensity * 0.2).toFixed(3)})`;
          ctx.fillRect(barX, barY, barW, barH);
        }
        ctx.restore();
      }

      // Advance timers
      if (!prefersReduced) {
        gridOffset = (gridOffset + dt * (0.19 + speedBoost * 0.42)) % 1;
        speedBoost = Math.max(0, speedBoost - dt * 2.2);
        glowBoost = Math.max(0, glowBoost - dt * 1.45);
        glitchTimer = Math.max(0, glitchTimer - dt);
      }
    };

    const tick = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      drawFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('resize', resize);
    drawFrame(0.016);
    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
      unsub();
    };
  }, [showAmbientGlow]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Subtle CRT scanlines */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0px, transparent 3px, rgba(0, 240, 255, 0.025) 3px, rgba(0, 240, 255, 0.025) 4px)',
        }}
      />

      {/* Corner HUD telemetry reticles */}
      <div
        className="rhine-micro cyber-glitch-text absolute top-[72px] left-5 hidden items-center gap-1.5 text-[9px] md:flex"
        style={{ color: 'rgba(0, 240, 255, 0.72)' }}
      >
        <span
          className="h-1.5 w-1.5 bg-[#00f0ff]"
          style={{ boxShadow: '0 0 8px #00f0ff' }}
        />
        SEC-77 // NETRUNNER HUD
      </div>
      <div
        className="rhine-micro cyber-glitch-text absolute top-[72px] right-5 hidden items-center gap-1.5 text-[9px] md:flex"
        style={{ color: 'rgba(252, 238, 10, 0.72)' }}
      >
        BREACH LINK // 2077.7
        <span
          className="h-1.5 w-1.5 bg-[#fcee0a]"
          style={{ boxShadow: '0 0 8px #fcee0a' }}
        />
      </div>

      {/* Faint glowing watermark */}
      {showWatermark && (
        <div
          className="absolute right-0 bottom-5 left-0 flex justify-center overflow-hidden"
          style={{ opacity: 0.055 }}
        >
          <span
            className="font-mono-code font-bold whitespace-nowrap uppercase"
            style={{
              fontSize: 'clamp(40px, 9.5vw, 136px)',
              letterSpacing: '0.22em',
              color: '#00f0ff',
              textShadow: '0 0 32px rgba(0, 240, 255, 0.4)',
              lineHeight: 0.85,
            }}
          >
            NIGHT DRILL // 2077
          </span>
        </div>
      )}
    </div>
  );
};
