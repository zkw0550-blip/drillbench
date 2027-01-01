import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Dna, Play } from 'lucide-react';
import {
  computeMobiusArcIntensity,
  MOBIUS_SECTOR_ANGLES,
  type ArchiveSectorNode,
} from '../../lib/rhineArchive';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface RhineMobiusStageProps {
  variant: 'splash' | 'dashboard';
  theme: 'light' | 'dark';
  cyberMode?: boolean;
  sectors?: ArchiveSectorNode[];
  selectedId?: string | null;
  onSelectSector?: (sector: ArchiveSectorNode) => void;
  onStartPrimary?: () => void;
  onToggleMatrix?: () => void;
  onToggleAnalysis?: () => void;
  className?: string;
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function curvePoint(t: number): Vec3 {
  // Architectural figure-eight infinity curve matching Rhine Terminal 2.0
  const x = Math.sin(t) * 1.48;
  const y = Math.sin(t) * Math.cos(t) * 1.18;
  const z = Math.sin(t) * 0.16 + Math.sin(2 * t) * 0.28;
  return { x, y, z };
}

function rotatePoint(p: Vec3, rx: number, ry: number): Vec3 {
  // Y rotation then X rotation
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = p.x * cy + p.z * sy;
  const z1 = -p.x * sy + p.z * cy;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y2 = p.y * cx - z1 * sx;
  const z2 = p.y * sx + z1 * cx;
  return { x: x1, y: y2, z: z2 };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface CalloutSlot {
  side: 'left' | 'right';
  nodeX: string;
  nodeY: string;
  elbowX: string;
  labelX: string;
  labelY: string;
}

const CALLOUT_SLOTS: CalloutSlot[] = [
  { side: 'left', nodeX: '24%', nodeY: '33%', elbowX: '15%', labelX: '4%', labelY: '26%' },
  { side: 'left', nodeX: '18%', nodeY: '50%', elbowX: '12%', labelX: '4%', labelY: '50%' },
  { side: 'left', nodeX: '25%', nodeY: '69%', elbowX: '16%', labelX: '4%', labelY: '74%' },
  { side: 'right', nodeX: '76%', nodeY: '33%', elbowX: '85%', labelX: '96%', labelY: '26%' },
  { side: 'right', nodeX: '82%', nodeY: '50%', elbowX: '88%', labelX: '96%', labelY: '50%' },
  { side: 'right', nodeX: '75%', nodeY: '69%', elbowX: '84%', labelX: '96%', labelY: '74%' },
];

export const RhineMobiusStage: React.FC<RhineMobiusStageProps> = ({
  variant,
  theme,
  cyberMode = false,
  sectors = [],
  selectedId = null,
  onSelectSector,
  onStartPrimary,
  onToggleMatrix,
  onToggleAnalysis,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdFiredRef = useRef(false);
  const [holding, setHolding] = useState(false);
  const [anchors, setAnchors] = useState<Array<{ xPct: number; yPct: number }>>([]);
  const anchorPixelsRef = useRef<Array<{ sector: ArchiveSectorNode; x: number; y: number }>>([]);
  const redrawRef = useRef<((reveal?: number) => void) | null>(null);

  const visibleSectors = useMemo(() => {
    if (sectors.length <= 6) return sectors;
    const fullIdx = selectedId ? sectors.findIndex((s) => s.id === selectedId) : 0;
    const pageStart = fullIdx >= 0 ? Math.floor(fullIdx / 6) * 6 : 0;
    const start = Math.min(pageStart, Math.max(0, sectors.length - 6));
    return sectors.slice(start, start + 6);
  }, [sectors, selectedId]);
  const selectedIdx = useMemo(
    () => (selectedId ? visibleSectors.findIndex((s) => s.id === selectedId) : -1),
    [visibleSectors, selectedId],
  );

  const visibleSectorsRef = useRef(visibleSectors);
  const selectedIdxRef = useRef(selectedIdx);
  visibleSectorsRef.current = visibleSectors;
  selectedIdxRef.current = selectedIdx;

  const cancelHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHolding(false);
  };

  useEffect(() => () => cancelHold(), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const slatCount = variant === 'splash' ? 184 : 164;
    const lightDir = normalize({ x: -0.35, y: -0.65, z: -0.68 });
    const isDark = theme === 'dark';

    let width = 640;
    let height = 380;
    let rafId: number | null = null;
    let disposed = false;
    let hidden = typeof document !== 'undefined' ? document.hidden : false;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const getProjector = (w: number, h: number, rotX: number, rotY: number) => {
      const cx = w / 2;
      const cy = h / 2;
      const scaleBase =
        Math.min(w / 3.9, h / 2.25) * (variant === 'splash' ? 0.96 : 0.88);
      const fov = 5.4;
      const project = (p: Vec3) => {
        const r = rotatePoint(p, rotX, rotY);
        const persp = fov / (fov + r.z + 1.2);
        return {
          x: cx + r.x * scaleBase * persp,
          y: cy + r.y * scaleBase * persp,
          z: r.z,
          persp,
        };
      };
      return { cx, cy, scaleBase, project };
    };

    const syncAnchors = () => {
      if (variant !== 'dashboard') return;
      const { project } = getProjector(width, height, 0.22, 0);
      const nextAnchors = MOBIUS_SECTOR_ANGLES.map((angle) => {
        const pt = project(curvePoint(angle));
        return {
          xPct: (pt.x / Math.max(1, width)) * 100,
          yPct: (pt.y / Math.max(1, height)) * 100,
        };
      });
      setAnchors(nextAnchors);
      anchorPixelsRef.current = visibleSectorsRef.current.map((sector, idx) => {
        const pt = project(curvePoint(MOBIUS_SECTOR_ANGLES[idx]));
        return { sector, x: pt.x, y: pt.y };
      });
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(220, Math.round(rect.width));
      height = Math.max(200, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncAnchors();
    };

    const drawFrame = (timeMs: number, highlightReveal = 1) => {
      ctx.clearRect(0, 0, width, height);

      const tSec = timeMs * 0.001;
      // Stationary geometry on dashboard; smooth rotation only on boot splash
      const rotY = variant === 'splash' ? Math.sin(tSec * 0.28) * 0.22 : 0;
      const rotX = variant === 'splash' ? 0.22 + Math.cos(tSec * 0.21) * 0.09 : 0.22;
      const twistPhase = variant === 'splash' ? tSec * 0.52 : 0;

      const { cx, cy, scaleBase, project } = getProjector(width, height, rotX, rotY);

      if (variant === 'dashboard') {
        anchorPixelsRef.current = visibleSectorsRef.current.map((sector, idx) => {
          const pt = project(curvePoint(MOBIUS_SECTOR_ANGLES[idx]));
          return { sector, x: pt.x, y: pt.y };
        });
      }

      // Subtle architectural backdrop reticle rings
      ctx.save();
      ctx.strokeStyle = cyberMode
        ? 'rgba(0, 240, 255, 0.22)'
        : isDark
          ? 'rgba(239, 235, 226, 0.06)'
          : 'rgba(20, 22, 24, 0.06)';
      ctx.lineWidth = cyberMode ? 1.2 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, scaleBase * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([3, 7]);
      if (cyberMode) {
        ctx.strokeStyle = 'rgba(255, 42, 109, 0.22)';
      }
      ctx.beginPath();
      ctx.arc(cx, cy, scaleBase * 1.48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      interface Slat {
        depth: number;
        corners: Array<{ x: number; y: number }>;
        shade: number;
        highlight: boolean;
        limeGlow: boolean;
        arcIntensity: number;
      }

      const slats: Slat[] = [];
      const halfW = 0.17;
      const halfT = 0.068;
      const activeSelectedIdx = variant === 'dashboard' ? selectedIdxRef.current : -1;
      const hasSelection = activeSelectedIdx >= 0;

      for (let i = 0; i < slatCount; i += 1) {
        const t = (i / slatCount) * Math.PI * 2;
        const p = curvePoint(t);
        const pNext = curvePoint(t + 0.015);
        const pPrev = curvePoint(t - 0.015);
        const tangent = normalize({
          x: pNext.x - pPrev.x,
          y: pNext.y - pPrev.y,
          z: pNext.z - pPrev.z,
        });
        const refUp: Vec3 = Math.abs(tangent.y) > 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
        const normal = normalize(cross(tangent, refUp));
        const binormal = normalize(cross(tangent, normal));

        const phi = t * 1.5 + twistPhase;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        const u: Vec3 = {
          x: normal.x * cosP + binormal.x * sinP,
          y: normal.y * cosP + binormal.y * sinP,
          z: normal.z * cosP + binormal.z * sinP,
        };
        const v: Vec3 = {
          x: -normal.x * sinP + binormal.x * cosP,
          y: -normal.y * sinP + binormal.y * cosP,
          z: -normal.z * sinP + binormal.z * cosP,
        };

        const arcIntensity =
          variant === 'dashboard'
            ? computeMobiusArcIntensity(t, activeSelectedIdx) * highlightReveal
            : 0;
        const slatW = halfW * (1 + arcIntensity * 0.22);
        const slatT = halfT * (1 + arcIntensity * 0.28);

        const c0 = project({
          x: p.x + u.x * slatW + v.x * slatT,
          y: p.y + u.y * slatW + v.y * slatT,
          z: p.z + u.z * slatW + v.z * slatT,
        });
        const c1 = project({
          x: p.x - u.x * slatW + v.x * slatT,
          y: p.y - u.y * slatW + v.y * slatT,
          z: p.z - u.z * slatW + v.z * slatT,
        });
        const c2 = project({
          x: p.x - u.x * slatW - v.x * slatT,
          y: p.y - u.y * slatW - v.y * slatT,
          z: p.z - u.z * slatW - v.z * slatT,
        });
        const c3 = project({
          x: p.x + u.x * slatW - v.x * slatT,
          y: p.y + u.y * slatW - v.y * slatT,
          z: p.z + u.z * slatW - v.z * slatT,
        });

        const rotN = rotatePoint(tangent, rotX, rotY);
        const lit = Math.abs(dot(rotN, lightDir));
        const depth = (c0.z + c1.z + c2.z + c3.z) / 4;
        const depthAO = Math.max(0.58, Math.min(1, 0.85 - depth * 0.22));
        const shade = Math.max(0, Math.min(1, (0.34 + lit * 0.66) * depthAO));

        const limeGlow = i % Math.max(1, Math.floor(slatCount / 6)) === 0;
        const highlightIdx = Math.floor((tSec * 22) % slatCount);
        const highlight =
          variant === 'splash' &&
          (i === highlightIdx || (cyberMode && i === (highlightIdx + 1) % slatCount));

        slats.push({
          depth,
          corners: [c0, c1, c2, c3],
          shade,
          highlight,
          limeGlow,
          arcIntensity,
        });
      }

      slats.sort((a, b) => b.depth - a.depth);

      for (const s of slats) {
        const [c0, c1, c2, c3] = s.corners;
        ctx.beginPath();
        ctx.moveTo(c0.x, c0.y);
        ctx.lineTo(c1.x, c1.y);
        ctx.lineTo(c2.x, c2.y);
        ctx.lineTo(c3.x, c3.y);
        ctx.closePath();

        if (s.arcIntensity > 0.04) {
          const k = s.arcIntensity;
          ctx.save();
          if (cyberMode) {
            // Smooth edge blend from electric cyan -> blazing cyber-yellow at core
            const r = Math.round(lerp(0, 252, k));
            const g = Math.round(lerp(220, 238, k));
            const b = Math.round(lerp(255, 10, k));
            const alpha = 0.48 + k * 0.48;
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
            ctx.strokeStyle = k > 0.55 ? '#ffffff' : '#fcee0a';
            ctx.shadowColor = k > 0.35 ? '#fcee0a' : '#00f0ff';
            ctx.shadowBlur = 14 * k;
            ctx.lineWidth = 0.9 + k * 0.7;
          } else {
            const r = isDark ? 240 : 232;
            const g = isDark ? 116 : 101;
            const b = isDark ? 54 : 36;
            const alpha = 0.34 + k * 0.58;
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
            ctx.strokeStyle = isDark ? '#ffd0b0' : '#b23d0d';
            ctx.shadowColor = `rgb(${r}, ${g}, ${b})`;
            ctx.shadowBlur = 10 * k;
            ctx.lineWidth = 0.9 + k * 0.5;
          }
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          continue;
        }

        if (s.highlight) {
          if (cyberMode) {
            ctx.save();
            ctx.fillStyle = 'rgba(252, 238, 10, 0.9)';
            ctx.strokeStyle = '#fcee0a';
            ctx.shadowColor = '#fcee0a';
            ctx.shadowBlur = 12;
            ctx.fill();
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.restore();
            continue;
          }
          ctx.fillStyle = isDark ? 'rgba(240, 116, 54, 0.68)' : 'rgba(232, 101, 36, 0.55)';
          ctx.strokeStyle = isDark ? 'rgba(240, 116, 54, 0.9)' : 'rgba(202, 78, 22, 0.85)';
        } else if (cyberMode) {
          const dim = hasSelection ? 0.68 : 1;
          const r = Math.round((10 + s.shade * 26) * dim);
          const g = Math.round((18 + s.shade * 44) * dim);
          const b = Math.round((40 + s.shade * 82) * dim);
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.strokeStyle = `rgba(0, 240, 255, ${((0.24 + s.shade * 0.45) * (hasSelection ? 0.56 : 1)).toFixed(2)})`;
        } else if (isDark) {
          const base = Math.round(32 + s.shade * (hasSelection ? 48 : 64));
          ctx.fillStyle = `rgb(${base + 4}, ${base + 6}, ${base + 8})`;
          ctx.strokeStyle = `rgba(239, 235, 226, ${0.12 + s.shade * 0.14})`;
        } else {
          const r = Math.round((hasSelection ? 196 : 186) + s.shade * (hasSelection ? 46 : 62));
          const g = Math.round((hasSelection ? 193 : 183) + s.shade * (hasSelection ? 46 : 62));
          const b = Math.round((hasSelection ? 188 : 176) + s.shade * (hasSelection ? 45 : 61));
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.strokeStyle = `rgba(20, 22, 24, ${0.07 + (1 - s.shade) * 0.14})`;
        }
        ctx.fill();
        ctx.lineWidth = cyberMode ? 0.95 : 0.85;
        ctx.stroke();

        // Subtle node glint near sector anchors when unselected
        if (s.limeGlow && variant === 'dashboard' && !hasSelection) {
          ctx.beginPath();
          ctx.moveTo(c0.x, c0.y);
          ctx.lineTo(c1.x, c1.y);
          if (cyberMode) {
            ctx.strokeStyle =
              Math.floor(s.depth * 100) % 2 === 0
                ? 'rgba(0, 255, 157, 0.78)'
                : 'rgba(255, 42, 109, 0.68)';
            ctx.lineWidth = 2;
          } else {
            ctx.strokeStyle = isDark ? 'rgba(162, 207, 52, 0.46)' : 'rgba(136, 176, 40, 0.42)';
            ctx.lineWidth = 1.6;
          }
          ctx.stroke();
        }
      }

      // Glowing target beacon at exact center of the selected sector arc
      if (variant === 'dashboard' && activeSelectedIdx >= 0) {
        const beaconPt = project(curvePoint(MOBIUS_SECTOR_ANGLES[activeSelectedIdx]));
        const beaconColor = cyberMode ? '#fcee0a' : isDark ? '#f07436' : '#e86524';
        ctx.save();
        ctx.shadowColor = beaconColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(beaconPt.x, beaconPt.y, Math.max(0.5, 13 * highlightReveal + 2), 0, Math.PI * 2);
        ctx.strokeStyle = beaconColor;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(beaconPt.x, beaconPt.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      }
    };

    redrawRef.current = (reveal = 1) => {
      drawFrame(0, reveal);
    };

    const tick = (now: number) => {
      if (disposed || hidden) {
        rafId = null;
        return;
      }
      drawFrame(now, 1);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || hidden) return;
      if (variant === 'dashboard') {
        drawFrame(0, 1);
        return;
      }
      if (reducedMotion) {
        drawFrame(2400, 1);
        return;
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!hidden) {
        startLoop();
      }
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (variant === 'dashboard' || reducedMotion) {
        drawFrame(variant === 'dashboard' ? 0 : 2400, 1);
      }
    });
    ro.observe(container);
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();

    return () => {
      disposed = true;
      redrawRef.current = null;
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  }, [variant, theme, cyberMode]);

  // Smooth one-shot glow fade-in on dashboard when switching sectors (zero ring movement)
  useEffect(() => {
    if (variant !== 'dashboard') return;
    const redraw = redrawRef.current;
    if (!redraw) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || selectedIdx < 0) {
      redraw(1);
      return;
    }

    let animId = 0;
    const duration = 240;
    const start = performance.now();

    const step = (now: number) => {
      const ratio = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - Math.pow(1 - ratio, 3);
      redraw(0.15 + eased * 0.85);
      if (ratio < 1) {
        animId = window.requestAnimationFrame(step);
      }
    };

    animId = window.requestAnimationFrame(step);
    return () => {
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [variant, selectedIdx, visibleSectors]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (variant !== 'dashboard' || !onSelectSector) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best: { sector: ArchiveSectorNode; dist: number } | null = null;
    for (const pt of anchorPixelsRef.current) {
      const dist = Math.hypot(x - pt.x, y - pt.y);
      if (dist <= 56 && (!best || dist < best.dist)) {
        best = { sector: pt.sector, dist };
      }
    }
    if (best) onSelectSector(best.sector);
  };

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className={`block h-full w-full ${variant === 'dashboard' ? 'cursor-pointer' : ''}`}
      />

      {/* Dashboard radial SEC.01 - SEC.06 callout leader overlay */}
      {variant === 'dashboard' && (
        <>
          <svg
            className="pointer-events-none absolute inset-0 hidden h-full w-full sm:block"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {visibleSectors.map((sec, idx) => {
              const slot = CALLOUT_SLOTS[idx];
              if (!slot) return null;
              const anchor = anchors[idx];
              const isSelected = sec.id === selectedId;
              const strokeColor = isSelected
                ? 'var(--accent)'
                : sec.completed
                  ? 'var(--rhine-lime)'
                  : 'var(--text-muted)';
              const x1 = anchor ? anchor.xPct : parseFloat(slot.nodeX);
              const y1 = anchor ? anchor.yPct : parseFloat(slot.nodeY);
              const x2 = parseFloat(slot.elbowX);
              const y2 = parseFloat(slot.labelY);
              const x3 = slot.side === 'left' ? 10 : 90;
              return (
                <g key={`line-${sec.id}`}>
                  <polyline
                    points={`${x1},${y1} ${x2},${y2} ${x3},${y2}`}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 0.42 : 0.22}
                    strokeOpacity={isSelected ? 0.95 : 0.5}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </svg>

          {/* Clickable radial anchor buttons locked to projected curve points */}
          {visibleSectors.map((sec, idx) => {
            const slot = CALLOUT_SLOTS[idx];
            if (!slot) return null;
            const anchor = anchors[idx];
            const nodeLeft = anchor ? `${anchor.xPct}%` : slot.nodeX;
            const nodeTop = anchor ? `${anchor.yPct}%` : slot.nodeY;
            const isSelected = sec.id === selectedId;
            const accentColor = isSelected
              ? 'var(--accent)'
              : sec.completed
                ? 'var(--rhine-lime)'
                : 'var(--border-strong)';
            return (
              <React.Fragment key={`callout-${sec.id}`}>
                {/* Glowing ring anchor on the Möbius band */}
                <button
                  type="button"
                  onClick={() => onSelectSector?.(sec)}
                  className="absolute hidden h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 transition-transform hover:scale-125 sm:flex"
                  style={{
                    left: nodeLeft,
                    top: nodeTop,
                    borderColor: accentColor,
                    background: isSelected ? 'var(--accent-soft)' : 'var(--rhine-lime-soft)',
                    boxShadow: isSelected
                      ? '0 0 14px var(--accent)'
                      : sec.completed
                        ? '0 0 8px var(--rhine-lime-soft)'
                        : 'none',
                  }}
                  title={`${sec.code} ${sec.title}`}
                  aria-label={`选择 ${sec.code} ${sec.title}`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: isSelected ? 'var(--accent)' : 'var(--rhine-lime)' }}
                  />
                </button>

                {/* SEC label button */}
                <button
                  type="button"
                  onClick={() => onSelectSector?.(sec)}
                  className={`absolute hidden -translate-y-1/2 items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono-code text-[10px] font-semibold tracking-wider transition-colors hover:bg-[var(--bg-hover)] sm:flex ${
                    cyberMode && isSelected ? 'cyber-glitch-text' : ''
                  }`}
                  style={{
                    left: slot.side === 'left' ? slot.labelX : undefined,
                    right: slot.side === 'right' ? '4%' : undefined,
                    top: slot.labelY,
                    color: isSelected ? 'var(--accent)' : 'var(--text-secondary)',
                    borderColor: isSelected ? 'var(--accent)' : 'transparent',
                    background: isSelected ? 'var(--accent-soft)' : 'transparent',
                    boxShadow:
                      cyberMode && isSelected ? '0 0 12px rgba(252, 238, 10, 0.28)' : undefined,
                  }}
                >
                  <span>{sec.code}</span>
                  {sec.completed && (
                    <span style={{ color: 'var(--rhine-lime)' }}>✓</span>
                  )}
                </button>
              </React.Fragment>
            );
          })}

          {/* Center Interactive Hub (Tap: Drill / Hold 0.7s: Switch to 02 MATRIX) */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
            <button
              type="button"
              onPointerDown={() => {
                if (!onToggleMatrix) return;
                holdFiredRef.current = false;
                setHolding(true);
                holdTimerRef.current = window.setTimeout(() => {
                  holdFiredRef.current = true;
                  holdTimerRef.current = null;
                  setHolding(false);
                  onToggleMatrix();
                }, 700);
              }}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onClick={() => {
                if (holdFiredRef.current) {
                  holdFiredRef.current = false;
                  return;
                }
                onStartPrimary?.();
              }}
              className="pointer-events-auto relative flex items-center gap-1.5 overflow-hidden rounded-[2px] border px-3.5 py-1.5 font-mono-code text-[11px] font-bold tracking-[0.14em] uppercase shadow-md transition-transform hover:scale-105"
              style={{
                background: 'var(--ink-invert-bg)',
                color: 'var(--ink-invert-fg)',
                borderColor: holding ? 'var(--accent)' : 'var(--border-strong)',
              }}
              title="轻点开始刷题 · 长按 0.7 秒切换至知识矩阵 (DNA)"
            >
              <Play size={11} /> DRILL
              <span
                className="pointer-events-none absolute bottom-0 left-0 h-[2px]"
                style={{
                  width: holding ? '100%' : '0%',
                  background: 'var(--accent)',
                  transition: holding ? 'width 700ms linear' : 'width 120ms ease',
                }}
              />
            </button>
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
              {onToggleMatrix && (
                <button
                  type="button"
                  onClick={onToggleMatrix}
                  className="flex items-center gap-1 rounded-[1px] border px-2 py-0.5 font-mono-code text-[9px] tracking-[0.08em] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  style={{
                    borderColor: 'var(--border)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Dna size={10} /> 02 MATRIX
                </button>
              )}
              {onToggleAnalysis && (
                <button
                  type="button"
                  onClick={onToggleAnalysis}
                  className="flex items-center gap-1 rounded-[1px] border px-2 py-0.5 font-mono-code text-[9px] tracking-[0.08em] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  style={{
                    borderColor: 'var(--border)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <BarChart3 size={10} /> 03 ANALYSIS
                </button>
              )}
            </div>
            <span
              className="rounded-[2px] px-2.5 py-0.5 font-mono-code text-[9px] tracking-[0.08em]"
              style={{
                color: cyberMode ? 'rgba(236, 246, 255, 0.82)' : 'var(--text-muted)',
                background: cyberMode ? 'rgba(5, 8, 17, 0.72)' : 'transparent',
                border: cyberMode ? '1px solid rgba(0, 240, 255, 0.2)' : 'none',
              }}
            >
              点击环上扇区高亮 · 长按环心切至 DNA · 1/2/3 切幕
            </span>
          </div>
        </>
      )}
    </div>
  );
};
