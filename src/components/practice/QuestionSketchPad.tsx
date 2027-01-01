import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Eraser, Highlighter, PenTool, Trash2, Undo2 } from 'lucide-react';
import type { SketchStroke } from '../../types';

interface QuestionSketchPadProps {
  strokes: SketchStroke[];
  editing: boolean;
  visible: boolean;
  onChange: (next: SketchStroke[]) => void;
  onCloseEditing: () => void;
}

type ToolMode = 'pen' | 'highlighter' | 'eraser';

const PEN_COLORS = [
  { color: '#ef4444', label: '红笔' },
  { color: '#00f0ff', label: '青笔' },
  { color: '#141618', label: '墨黑' },
];

const HIGHLIGHT_COLORS = [
  { color: '#fcee0a', label: '荧光黄' },
  { color: '#34d399', label: '荧光绿' },
];

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: SketchStroke,
  w: number,
  h: number,
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.globalAlpha = stroke.tool === 'highlighter' ? 0.34 : 0.92;

  if (pts.length === 1) {
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(pts[0][0] * w, pts[0][1] * h, Math.max(1.5, stroke.width * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const midX = ((pts[i][0] + pts[i + 1][0]) * 0.5) * w;
    const midY = ((pts[i][1] + pts[i + 1][1]) * 0.5) * h;
    ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0] * w, last[1] * h);
  ctx.stroke();
  ctx.restore();
}

export const QuestionSketchPad: React.FC<QuestionSketchPadProps> = ({
  strokes,
  editing,
  visible,
  onChange,
  onCloseEditing,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<SketchStroke | null>(null);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  const [tool, setTool] = useState<ToolMode>('pen');
  const [penColor, setPenColor] = useState('#ef4444');
  const [hlColor, setHlColor] = useState('#fcee0a');

  const renderAll = useCallback((extra?: SketchStroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, w, h);
    if (!visible && !editing) return;

    for (const s of strokesRef.current) {
      drawStroke(ctx, s, w, h);
    }
    if (extra) {
      drawStroke(ctx, extra, w, h);
    }
  }, [visible, editing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderAll(activeStrokeRef.current);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [renderAll]);

  useEffect(() => {
    renderAll(activeStrokeRef.current);
  }, [strokes, visible, editing, renderAll]);

  const eraseAt = (nx: number, ny: number) => {
    const hitRadius = 0.032;
    const next = strokesRef.current.filter(
      (s) => !s.points.some(([px, py]) => Math.hypot(px - nx, py - ny) <= hitRadius),
    );
    if (next.length !== strokesRef.current.length) {
      onChange(next);
    }
  };

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return [
      Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!editing) return;
    const pt = toNorm(e);
    if (!pt) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'eraser') {
      eraseAt(pt[0], pt[1]);
      return;
    }

    const pressure = e.pressure > 0 ? Math.max(0.65, Math.min(1.6, e.pressure * 1.4)) : 1;
    const stroke: SketchStroke = {
      tool,
      color: tool === 'highlighter' ? hlColor : penColor,
      width: tool === 'highlighter' ? 16 : Number((2.6 * pressure).toFixed(1)),
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    renderAll(stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!editing) return;
    const pt = toNorm(e);
    if (!pt) return;

    if (tool === 'eraser') {
      if (e.buttons > 0 || e.pointerType === 'pen') eraseAt(pt[0], pt[1]);
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;
    const prev = active.points[active.points.length - 1];
    if (prev && Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 0.003) return;
    active.points.push(pt);
    renderAll(active);
  };

  const handlePointerEnd = () => {
    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    if (active.points.length > 0) {
      onChange([...strokesRef.current, active]);
    }
  };

  if (!visible && !editing) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        data-no-swipe="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`absolute inset-0 z-10 h-full w-full ${
          editing ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
        }`}
        style={editing ? { touchAction: 'none' } : undefined}
        aria-label="手写批注层"
      />

      {editing && (
        <div
          data-no-swipe="true"
          className="sticky top-[62px] z-20 mx-auto mb-2 flex w-fit flex-wrap items-center gap-1.5 rounded-full border px-3 py-1.5 shadow-lg"
          style={{
            borderColor: 'var(--accent)',
            background: 'var(--bg-surface)',
          }}
        >
          <button
            type="button"
            onClick={() => setTool('pen')}
            className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold"
            style={{
              background: tool === 'pen' ? 'var(--accent-soft)' : 'transparent',
              color: tool === 'pen' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <PenTool size={12} /> 钢笔
          </button>
          {tool === 'pen' && (
            <div className="flex items-center gap-1 pr-1">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.color}
                  type="button"
                  onClick={() => setPenColor(c.color)}
                  className="h-4 w-4 rounded-full border"
                  style={{
                    background: c.color,
                    borderColor: penColor === c.color ? 'var(--accent)' : 'var(--border)',
                    transform: penColor === c.color ? 'scale(1.18)' : undefined,
                  }}
                  title={c.label}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setTool('highlighter')}
            className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold"
            style={{
              background: tool === 'highlighter' ? 'var(--accent-soft)' : 'transparent',
              color: tool === 'highlighter' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Highlighter size={12} /> 荧光
          </button>
          {tool === 'highlighter' && (
            <div className="flex items-center gap-1 pr-1">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.color}
                  type="button"
                  onClick={() => setHlColor(c.color)}
                  className="h-4 w-4 rounded-full border"
                  style={{
                    background: c.color,
                    borderColor: hlColor === c.color ? 'var(--accent)' : 'var(--border)',
                    transform: hlColor === c.color ? 'scale(1.18)' : undefined,
                  }}
                  title={c.label}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setTool('eraser')}
            className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold"
            style={{
              background: tool === 'eraser' ? 'var(--hard-soft)' : 'transparent',
              color: tool === 'eraser' ? 'var(--hard)' : 'var(--text-secondary)',
            }}
          >
            <Eraser size={12} /> 擦除
          </button>

          <span className="h-4 w-[1px]" style={{ background: 'var(--border)' }} />

          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => onChange(strokes.slice(0, -1))}
            className="rounded-full p-1 text-[11px] disabled:opacity-35"
            style={{ color: 'var(--text-secondary)' }}
            title="撤销上一笔"
          >
            <Undo2 size={13} />
          </button>
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => onChange([])}
            className="rounded-full p-1 text-[11px] disabled:opacity-35"
            style={{ color: 'var(--hard)' }}
            title="清空本题批注"
          >
            <Trash2 size={13} />
          </button>

          <button
            type="button"
            onClick={onCloseEditing}
            className="ml-0.5 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Check size={12} /> 完成
          </button>
        </div>
      )}
    </>
  );
};
