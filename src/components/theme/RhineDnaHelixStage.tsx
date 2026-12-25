import React, { useEffect, useRef } from 'react';
import type { MatrixSlice } from '../../lib/rhineArchive';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface RhineDnaHelixStageProps {
  theme: 'light' | 'dark';
  cyberMode?: boolean;
  nodes: MatrixSlice[];
  selectedId: string | null;
  onSelectNode: (node: MatrixSlice) => void;
  drawerOpen?: boolean;
  dateStamp?: string;
  className?: string;
}

interface HelixHit {
  node: MatrixSlice;
  x: number;
  y: number;
  radius: number;
}

function rotatePoint(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  // Z tilt first for the signature diagonal DNA sweep
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x0 = p.x * cz - p.y * sz;
  const y0 = p.x * sz + p.y * cz;
  const z0 = p.z;

  // Y sway
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = x0 * cy + z0 * sy;
  const z1 = -x0 * sy + z0 * cy;

  // X pitch
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y2 = y0 * cx - z1 * sx;
  const z2 = y0 * sx + z1 * cx;

  return { x: x1, y: y2, z: z2 };
}

export const RhineDnaHelixStage: React.FC<RhineDnaHelixStageProps> = ({
  theme,
  cyberMode = false,
  nodes,
  selectedId,
  onSelectNode,
  drawerOpen = false,
  dateStamp,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const hitsRef = useRef<HelixHit[]>([]);
  const nodesRef = useRef(nodes);
  const selectedIdRef = useRef(selectedId);
  const drawerOpenRef = useRef(drawerOpen);
  const dateStampRef = useRef(dateStamp);

  nodesRef.current = nodes;
  selectedIdRef.current = selectedId;
  drawerOpenRef.current = drawerOpen;
  dateStampRef.current = dateStamp;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = theme === 'dark';
    const pairCount = 36;
    let width = 640;
    let height = 420;
    let rafId: number | null = null;
    let lastDrawMs = 0;
    let disposed = false;
    let hidden = typeof document !== 'undefined' ? document.hidden : false;
    const defaultDateStamp = (() => {
      const d = new Date();
      return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    })();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(260, Math.round(rect.width));
      height = Math.max(260, Math.round(rect.height));
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeMs: number) => {
      const tSec = timeMs * 0.001;
      const curNodes = nodesRef.current;
      const curSelected = selectedIdRef.current;
      const showLeader = drawerOpenRef.current;
      const stamp = dateStampRef.current || defaultDateStamp;

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.46;
      const cy = height * 0.56;
      const span = Math.min(width * 0.88, 680);
      const helixR = Math.min(height * 0.24, 92);
      const fov = 720;
      const rotSpeed = tSec * 0.34;
      const rz = -0.36; // iconic diagonal tilt matching Ledger screenshot
      const rx = 0.14 + pointerRef.current.y * 0.12;
      const ry = Math.sin(tSec * 0.22) * 0.08 + pointerRef.current.x * 0.12;

      const project = (p: Vec3) => {
        const r = rotatePoint(p, rx, ry, rz);
        const persp = fov / (fov + r.z + 180);
        return {
          x: cx + r.x * persp,
          y: cy + r.y * persp,
          z: r.z,
          persp,
        };
      };

      // Subtle technical drafting line behind helix
      ctx.save();
      ctx.strokeStyle = cyberMode
        ? 'rgba(0, 240, 255, 0.22)'
        : isDark
          ? 'rgba(239, 235, 226, 0.06)'
          : 'rgba(20, 22, 24, 0.06)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      const a0 = project({ x: -span * 0.56, y: 0, z: 0 });
      const a1 = project({ x: span * 0.56, y: 0, z: 0 });
      ctx.beginPath();
      ctx.moveTo(a0.x, a0.y);
      ctx.lineTo(a1.x, a1.y);
      ctx.stroke();
      ctx.restore();

      interface DrawItem {
        depth: number;
        draw: () => void;
      }

      const drawList: DrawItem[] = [];
      const hits: HelixHit[] = [];
      let anchorPoint: { x: number; y: number; label: string } | null = null;
      const selectedNodeIndex = curNodes.findIndex((n) => n.id === curSelected);

      for (let i = 0; i < pairCount; i += 1) {
        const u = i / (pairCount - 1) - 0.5;
        const xLocal = u * span;
        const angle = i * 0.36 + rotSpeed;

        const p1 = project({
          x: xLocal,
          y: Math.sin(angle) * helixR,
          z: Math.cos(angle) * helixR,
        });
        const p2 = project({
          x: xLocal,
          y: Math.sin(angle + Math.PI) * helixR,
          z: Math.cos(angle + Math.PI) * helixR,
        });

        const nodeIdx =
          curNodes.length > 0
            ? Math.min(curNodes.length - 1, Math.floor((i / pairCount) * curNodes.length))
            : -1;
        const node = nodeIdx >= 0 ? curNodes[nodeIdx] : undefined;
        const isSelectedSeg = Boolean(node && nodeIdx === selectedNodeIndex);
        const isCenterOfSeg =
          nodeIdx >= 0 &&
          i ===
            Math.min(
              pairCount - 1,
              Math.floor(((nodeIdx + 0.55) / Math.max(1, curNodes.length)) * pairCount),
            );

        if (isSelectedSeg && isCenterOfSeg && node) {
          anchorPoint = {
            x: p1.z <= p2.z ? p1.x : p2.x,
            y: p1.z <= p2.z ? p1.y : p2.y,
            label: node.label,
          };
        }

        if (node && isCenterOfSeg) {
          hits.push({
            node,
            x: (p1.x + p2.x) * 0.5,
            y: (p1.y + p2.y) * 0.5,
            radius: Math.max(24, helixR * 0.48),
          });
        }

        // Base-pair rung connecting strand A and B
        const rungDepth = (p1.z + p2.z) * 0.5;
        drawList.push({
          depth: rungDepth + 4,
          draw: () => {
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineWidth = (isSelectedSeg ? 2.6 : 1.4) * ((p1.persp + p2.persp) * 0.5);
            ctx.strokeStyle = isSelectedSeg
              ? cyberMode
                ? 'rgba(252, 238, 10, 0.92)'
                : isDark
                  ? 'rgba(240, 116, 54, 0.85)'
                  : 'rgba(232, 101, 36, 0.8)'
              : cyberMode
                ? 'rgba(0, 240, 255, 0.28)'
                : isDark
                  ? 'rgba(239, 235, 226, 0.16)'
                  : 'rgba(20, 22, 24, 0.16)';
            ctx.stroke();
          },
        });

        // Two metallic ribbed blocks (strand A and strand B)
        const drawRib = (pt: { x: number; y: number; z: number; persp: number }, strandPhase: number) => {
          const depthNorm = Math.max(0, Math.min(1, 0.55 - pt.z / (helixR * 2.4)));
          const w = (isSelectedSeg ? 13 : 10.5) * pt.persp;
          const h = (isSelectedSeg ? 20 : 16) * pt.persp;

          drawList.push({
            depth: pt.z,
            draw: () => {
              ctx.save();
              ctx.translate(pt.x, pt.y);
              ctx.rotate(rz + Math.cos(angle + strandPhase) * 0.16);
              if (isSelectedSeg) {
                const alpha = 0.68 + depthNorm * 0.3;
                if (cyberMode) {
                  ctx.fillStyle = `rgba(252, 238, 10, ${alpha.toFixed(2)})`;
                  ctx.strokeStyle = '#ffffff';
                } else {
                  ctx.fillStyle = isDark
                    ? `rgba(240, 116, 54, ${alpha.toFixed(2)})`
                    : `rgba(232, 101, 36, ${alpha.toFixed(2)})`;
                  ctx.strokeStyle = isDark ? '#ffd1b3' : '#b23d0d';
                }
              } else if (cyberMode) {
                const alpha = (0.35 + depthNorm * 0.5).toFixed(2);
                if (strandPhase === 0) {
                  ctx.fillStyle = `rgba(0, ${170 + Math.round(depthNorm * 70)}, 255, ${alpha})`;
                  ctx.strokeStyle = '#00f0ff';
                } else {
                  ctx.fillStyle = `rgba(255, ${32 + Math.round(depthNorm * 40)}, ${100 + Math.round(depthNorm * 50)}, ${alpha})`;
                  ctx.strokeStyle = '#ff2a6d';
                }
              } else if (isDark) {
                const lum = Math.round(44 + depthNorm * 102);
                ctx.fillStyle = `rgb(${lum + 2}, ${lum + 3}, ${lum + 6})`;
                ctx.strokeStyle = `rgba(239, 235, 226, ${0.14 + depthNorm * 0.24})`;
              } else {
                const lum = Math.round(115 + depthNorm * 124);
                ctx.fillStyle = `rgb(${lum + 4}, ${lum + 2}, ${lum - 4})`;
                ctx.strokeStyle = `rgba(20, 22, 24, ${0.12 + (1 - depthNorm) * 0.24})`;
              }
              ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.rect(-w / 2, -h / 2, w, h);
              ctx.fill();
              ctx.stroke();

              // Crisp metallic edge highlight
              ctx.fillStyle = isSelectedSeg
                ? 'rgba(255,255,255,0.45)'
                : isDark
                  ? `rgba(255,255,255,${0.08 + depthNorm * 0.14})`
                  : `rgba(255,255,255,${0.25 + depthNorm * 0.45})`;
              ctx.fillRect(-w / 2 + 1, -h / 2 + 1, w - 2, Math.max(1.5, h * 0.22));
              ctx.restore();
            },
          });
        };

        drawRib(p1, 0);
        drawRib(p2, Math.PI);
      }

      drawList.sort((a, b) => b.depth - a.depth);
      for (const item of drawList) {
        item.draw();
      }

      hitsRef.current = hits;

      // Floating date/node stamp & dashed orange leader line when drawer is open
      if (anchorPoint) {
        // Subtle vertical timestamp tag above highlighted segment
        ctx.save();
        const tagY = Math.max(26, anchorPoint.y - 44);
        ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        const shortLabel = anchorPoint.label.length > 10 ? `${anchorPoint.label.slice(0, 10)}…` : anchorPoint.label;
        const text = `${stamp} | ${shortLabel}`;
        ctx.fillStyle = cyberMode
          ? 'rgba(0, 240, 255, 0.88)'
          : isDark
            ? 'rgba(239, 235, 226, 0.72)'
            : 'rgba(20, 22, 24, 0.68)';
        ctx.textAlign = 'center';
        ctx.fillText(text, Math.min(width - 96, Math.max(96, anchorPoint.x)), tagY);
        ctx.restore();

        // Highlight halo ring on active DNA node (double ring instead of shadowBlur)
        ctx.save();
        if (cyberMode) {
          ctx.beginPath();
          ctx.arc(anchorPoint.x, anchorPoint.y, 15, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(252, 238, 10, 0.3)';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(anchorPoint.x, anchorPoint.y, 11, 0, Math.PI * 2);
        ctx.strokeStyle = cyberMode ? '#fcee0a' : isDark ? '#f07436' : '#e86524';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(anchorPoint.x, anchorPoint.y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = cyberMode ? '#fcee0a' : isDark ? '#f07436' : '#e86524';
        ctx.fill();

        // Dashed leader line connecting directly to right slide-over drawer
        if (showLeader) {
          ctx.beginPath();
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = cyberMode
            ? 'rgba(252, 238, 10, 0.92)'
            : isDark
              ? 'rgba(240, 116, 54, 0.92)'
              : 'rgba(232, 101, 36, 0.88)';
          ctx.moveTo(anchorPoint.x + 11, anchorPoint.y);
          ctx.lineTo(width, Math.max(46, Math.min(height - 46, anchorPoint.y - 26)));
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      if (disposed || hidden) {
        rafId = null;
        return;
      }
      if (now - lastDrawMs >= 33) {
        lastDrawMs = now;
        drawFrame(now);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || hidden) return;
      if (reducedMotion) {
        drawFrame(1800);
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

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerRef.current = {
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
        y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
      };
    };

    const onPointerLeave = () => {
      pointerRef.current = { x: 0, y: 0 };
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      drawFrame(performance.now());
    });
    ro.observe(container);
    document.addEventListener('visibilitychange', onVisibility);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);
    startLoop();

    return () => {
      disposed = true;
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  }, [theme, cyberMode]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best: HelixHit | null = null;
    let bestDist = Infinity;
    for (const h of hitsRef.current) {
      const d = Math.hypot(x - h.x, y - h.y);
      if (d <= h.radius * 1.6 && d < bestDist) {
        best = h;
        bestDist = d;
      }
    }
    if (best) {
      onSelectNode(best.node);
    }
  };

  return (
    <div ref={containerRef} className={`relative h-full w-full overflow-hidden select-none ${className}`}>
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className="block h-full w-full cursor-pointer"
        aria-label="三维 DNA 双螺旋知识构成舞台，点击节点展开定向刷题抽屉"
      />
    </div>
  );
};
