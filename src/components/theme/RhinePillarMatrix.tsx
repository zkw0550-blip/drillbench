import React, { useEffect, useRef } from 'react';
import type { ArchiveSectorNode } from '../../lib/rhineArchive';

interface RhinePillarMatrixProps {
  sectors: ArchiveSectorNode[];
  selectedId: string | null;
  cyberMode?: boolean;
  onSelectSector?: (sector: ArchiveSectorNode) => void;
  className?: string;
}

interface HitRegion {
  sector: ArchiveSectorNode;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export const RhinePillarMatrix: React.FC<RhinePillarMatrixProps> = ({
  sectors,
  selectedId,
  cyberMode = false,
  onSelectSector,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<HitRegion[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cols = 10;
    const rows = 8;
    let width = 640;
    let height = 340;
    let rafId: number | null = null;
    let disposed = false;
    let hidden = typeof document !== 'undefined' ? document.hidden : false;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(260, Math.round(rect.width));
      height = Math.max(220, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeMs: number) => {
      const t = timeMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      // Matte obsidian or Cyberpunk neon ambient fade
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.54,
        12,
        width * 0.5,
        height * 0.54,
        Math.max(width, height) * 0.62,
      );
      if (cyberMode) {
        bgGrad.addColorStop(0, 'rgba(0, 240, 255, 0.16)');
        bgGrad.addColorStop(1, 'rgba(4, 6, 14, 0)');
      } else {
        bgGrad.addColorStop(0, 'rgba(38, 43, 52, 0.35)');
        bgGrad.addColorStop(1, 'rgba(13, 15, 18, 0)');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const tileW = Math.min(width / (cols + rows) * 1.45, 36);
      const tileH = tileW * 0.48;
      const originX = width * 0.5 + ((rows - cols) * tileW) * 0.24;
      const originY = height * 0.33;

      const maxAttempts = Math.max(1, ...sectors.map((s) => s.totalAttempts));
      const hits: HitRegion[] = [];

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const sx = originX + (c - r) * (tileW * 0.56);
          const sy = originY + (c + r) * (tileH * 0.88);

          const sectorIdx = sectors.length > 0 ? Math.min(sectors.length - 1, Math.floor((c / cols) * sectors.length)) : -1;
          const sector = sectorIdx >= 0 ? sectors[sectorIdx] : undefined;
          const isSelectedCol = Boolean(sector && sector.id === selectedId);
          const isPrimaryBar = isSelectedCol && r >= 2 && r <= 5;

          const baseWave = 14 + Math.sin(c * 0.72 + r * 0.48 + t * 0.9) * 5;
          const dataLift = sector
            ? (sector.coveragePct / 100) * 34 + (sector.totalAttempts / maxAttempts) * 28
            : 12;
          const rowEnvelope = 0.62 + 0.38 * Math.sin(((r + 0.5) / rows) * Math.PI);
          const barH = Math.max(10, (baseWave + dataLift * rowEnvelope) * (tileW / 28));

          const topX = sx;
          const topY = sy - barH;
          const hw = tileW * 0.46;
          const hh = tileH * 0.46;

          // Left shaded face
          ctx.beginPath();
          ctx.moveTo(topX - hw, topY);
          ctx.lineTo(topX, topY + hh);
          ctx.lineTo(topX, topY + hh + barH);
          ctx.lineTo(topX - hw, topY + barH);
          ctx.closePath();
          ctx.fillStyle = cyberMode
            ? isPrimaryBar
              ? '#4a0f2c'
              : '#0c1a36'
            : isPrimaryBar
              ? '#4e2715'
              : '#181c22';
          ctx.fill();

          // Right shaded face
          ctx.beginPath();
          ctx.moveTo(topX + hw, topY);
          ctx.lineTo(topX, topY + hh);
          ctx.lineTo(topX, topY + hh + barH);
          ctx.lineTo(topX + hw, topY + barH);
          ctx.closePath();
          ctx.fillStyle = cyberMode
            ? isPrimaryBar
              ? '#2a0819'
              : '#071022'
            : isPrimaryBar
              ? '#2d180f'
              : '#101317';
          ctx.fill();

          // Top face
          ctx.beginPath();
          ctx.moveTo(topX, topY - hh);
          ctx.lineTo(topX + hw, topY);
          ctx.lineTo(topX, topY + hh);
          ctx.lineTo(topX - hw, topY);
          ctx.closePath();
          if (isPrimaryBar) {
            const pulse = 0.78 + Math.sin(t * 2.6 + c) * 0.16;
            if (cyberMode) {
              ctx.save();
              ctx.fillStyle = `rgba(252, 238, 10, ${pulse.toFixed(2)})`;
              ctx.strokeStyle = '#ff2a6d';
              ctx.shadowColor = '#fcee0a';
              ctx.shadowBlur = 10;
              ctx.fill();
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.restore();
            } else {
              ctx.fillStyle = `rgba(240, 116, 54, ${pulse.toFixed(2)})`;
              ctx.strokeStyle = 'rgba(255, 178, 128, 0.75)';
              ctx.fill();
              ctx.lineWidth = 0.75;
              ctx.stroke();
            }
          } else if (isSelectedCol) {
            ctx.fillStyle = cyberMode ? '#172c54' : '#38302c';
            ctx.strokeStyle = cyberMode ? 'rgba(252, 238, 10, 0.55)' : 'rgba(240, 116, 54, 0.35)';
            ctx.fill();
            ctx.lineWidth = 0.75;
            ctx.stroke();
          } else {
            const tone = Math.round(cyberMode ? 10 + Math.min(28, barH * 0.38) : 34 + Math.min(28, barH * 0.38));
            ctx.fillStyle = cyberMode
              ? `rgb(${12 + tone}, ${24 + tone}, ${Math.round(56 + tone * 1.4)})`
              : `rgb(${tone}, ${tone + 4}, ${tone + 9})`;
            ctx.strokeStyle = cyberMode ? 'rgba(0, 240, 255, 0.42)' : 'rgba(239, 235, 226, 0.08)';
            ctx.fill();
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }

          if (sector && r === Math.floor(rows / 2)) {
            hits.push({
              sector,
              xMin: topX - hw,
              xMax: topX + hw,
              yMin: topY - hh,
              yMax: topY + hh + barH,
            });
          }
        }
      }

      hitsRef.current = hits;

      // Subtle corner telemetry labels matching Time Analysis view
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = cyberMode ? 'rgba(0, 240, 255, 0.75)' : 'rgba(159, 166, 176, 0.62)';
      ctx.fillText('A / COL 01-03', 14, 22);
      ctx.textAlign = 'right';
      ctx.fillText('B / COL 04-06', width - 14, height - 14);
      ctx.textAlign = 'left';
    };

    const tick = (now: number) => {
      if (disposed || hidden) {
        rafId = null;
        return;
      }
      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || hidden) return;
      if (reducedMotion) {
        drawFrame(1200);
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
      if (reducedMotion) drawFrame(1200);
    });
    ro.observe(container);
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();

    return () => {
      disposed = true;
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  }, [sectors, selectedId, cyberMode]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelectSector) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Check closest matching hit region
    const hit = hitsRef.current.find(
      (h) => x >= h.xMin - 8 && x <= h.xMax + 8 && y >= h.yMin - 12 && y <= h.yMax + 12,
    );
    if (hit) onSelectSector(hit.sector);
  };

  return (
    <div ref={containerRef} className={`relative h-full w-full overflow-hidden ${className}`}>
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className="block h-full w-full cursor-pointer"
        aria-label="三维等距研习时长与扇区分布柱阵"
      />
    </div>
  );
};
