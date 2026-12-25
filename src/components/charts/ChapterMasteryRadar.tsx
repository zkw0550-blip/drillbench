import React from 'react';
import { Target, Zap } from 'lucide-react';
import type { ChapterMasteryStat } from '../../lib/scoring';

interface ChapterMasteryRadarProps {
  chapters: ChapterMasteryStat[];
  weakQuestionCount: number;
  onDrillWeakChapters: () => void;
  onDrillChapter: (chapter: ChapterMasteryStat) => void;
}

function shortChapterLabel(name: string): string {
  const clean = name.replace(/^第\s*([0-9零一二两三四五六七八九十]+)\s*章\s*/, 'Ch.$1 ');
  return clean.length > 9 ? `${clean.slice(0, 9)}…` : clean;
}

export const ChapterMasteryRadar: React.FC<ChapterMasteryRadarProps> = ({
  chapters,
  weakQuestionCount,
  onDrillWeakChapters,
  onDrillChapter,
}) => {
  const radarNodes = chapters.slice(0, 8);
  const count = radarNodes.length;
  const cx = 175;
  const cy = 138;
  const maxR = 82;
  const rings = [0.25, 0.5, 0.75, 1];

  const polar = (idx: number, ratio: number) => {
    const angle = -Math.PI / 2 + (idx / Math.max(1, count)) * Math.PI * 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const masteryPolygon =
    count >= 3
      ? radarNodes
          .map((ch, idx) => {
            const val = ch.attemptedQuestions > 0 ? Math.max(0.08, ch.masteryScore / 100) : 0.05;
            const pt = polar(idx, val);
            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  const weakCount = chapters.filter((c) => c.isWeak).length;

  return (
    <div className="db-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Target size={15} style={{ color: 'var(--info)' }} />
            章节掌握度雷达
          </h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            综合正确率与掌握比例识别薄弱章节{weakCount > 0 ? ` · 当前标红 ${weakCount} 个薄弱章节` : ''}
          </p>
        </div>

        <button
          type="button"
          disabled={weakQuestionCount === 0}
          onClick={onDrillWeakChapters}
          className="db-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
        >
          <Zap size={13} /> 只刷薄弱章节 ({weakQuestionCount})
        </button>
      </div>

      {chapters.length === 0 ? (
        <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          暂无章节数据，导入题库并开始刷题后自动生成掌握度雷达。
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[310px_1fr]">
          {/* Radar SVG */}
          <div className="flex justify-center">
            {count >= 3 ? (
              <svg viewBox="0 0 350 276" className="h-[248px] w-[300px] sm:h-[264px] sm:w-[320px]">
                {/* Concentric polygon rings */}
                {rings.map((ratio) => {
                  const pts = radarNodes
                    .map((_, idx) => {
                      const pt = polar(idx, ratio);
                      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <polygon
                      key={ratio}
                      points={pts}
                      fill="none"
                      stroke="var(--border)"
                      strokeWidth={ratio === 1 ? 1.1 : 0.7}
                      strokeDasharray={ratio < 1 ? '3 3' : undefined}
                    />
                  );
                })}

                {/* Axis spokes & labels */}
                {radarNodes.map((ch, idx) => {
                  const edge = polar(idx, 1);
                  const lbl = polar(idx, 1.24);
                  return (
                    <g key={ch.name}>
                      <line
                        x1={cx}
                        y1={cy}
                        x2={edge.x}
                        y2={edge.y}
                        stroke="var(--border-subtle)"
                        strokeWidth={0.9}
                      />
                      <text
                        x={lbl.x}
                        y={lbl.y}
                        fontSize={10}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill={ch.isWeak ? 'var(--hard)' : 'var(--text-secondary)'}
                        fontWeight={ch.isWeak ? 700 : 500}
                      >
                        {shortChapterLabel(ch.name)}
                      </text>
                    </g>
                  );
                })}

                {/* Mastery area */}
                <polygon
                  points={masteryPolygon}
                  fill="var(--info-soft)"
                  stroke="var(--info)"
                  strokeWidth={2}
                />

                {/* Vertex dots */}
                {radarNodes.map((ch, idx) => {
                  const val = ch.attemptedQuestions > 0 ? Math.max(0.08, ch.masteryScore / 100) : 0.05;
                  const pt = polar(idx, val);
                  const dotColor = ch.isWeak
                    ? 'var(--hard)'
                    : ch.attemptedQuestions > 0
                      ? 'var(--rhine-lime)'
                      : 'var(--text-muted)';
                  return (
                    <circle
                      key={`dot-${ch.name}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={ch.isWeak ? 4.5 : 3.5}
                      fill={dotColor}
                      stroke="var(--bg-surface)"
                      strokeWidth={1.5}
                    >
                      <title>
                        {ch.name}：掌握度 {ch.masteryScore}% · 正确率{' '}
                        {ch.accuracy >= 0 ? `${ch.accuracy}%` : '未作答'} · 错题 {ch.wrongBookCount}
                      </title>
                    </circle>
                  );
                })}
              </svg>
            ) : (
              <div className="flex h-[200px] items-center justify-center rounded-[2px] border px-6 text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                至少需要 3 个章节才会绘制雷达图；可在右侧直接查看各章掌握度。
              </div>
            )}
          </div>

          {/* Chapter List */}
          <div className="grid max-h-[264px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {chapters.slice(0, 12).map((ch) => {
              const barColor = ch.isWeak
                ? 'var(--hard)'
                : ch.attemptedQuestions === 0
                  ? 'var(--border)'
                  : ch.masteryScore >= 80
                    ? 'var(--rhine-lime)'
                    : 'var(--info)';
              return (
                <div
                  key={ch.name}
                  className="flex items-center gap-2.5 rounded-[2px] border px-3 py-2"
                  style={{
                    borderColor: ch.isWeak ? 'var(--hard)' : 'var(--border-subtle)',
                    background: ch.isWeak ? 'var(--hard-soft)' : 'var(--bg-elevated)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold">{ch.name}</span>
                      <span
                        className="shrink-0 font-mono-code text-[10px] font-bold"
                        style={{ color: ch.isWeak ? 'var(--hard)' : 'var(--text-secondary)' }}
                      >
                        {ch.attemptedQuestions > 0 ? `${ch.masteryScore}%` : '未刷'}
                      </span>
                    </div>
                    <div className="mt-1 h-[4px] w-full overflow-hidden rounded-[1px]" style={{ background: 'var(--border)' }}>
                      <div
                        className="h-full transition-all"
                        style={{ width: `${ch.masteryScore}%`, background: barColor }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span>
                        {ch.attemptedQuestions}/{ch.totalQuestions} 题
                        {ch.accuracy >= 0 ? ` · 正确 ${ch.accuracy}%` : ''}
                      </span>
                      {ch.wrongBookCount > 0 && (
                        <span style={{ color: 'var(--hard)' }}>错{ch.wrongBookCount}</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDrillChapter(ch)}
                    className="db-btn-ghost shrink-0 px-2 py-1 text-[11px]"
                  >
                    刷本章
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
