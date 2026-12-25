import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BootSplashStyle } from '../../types';
import { playRhineBootTone } from '../../lib/rhineTheme';
import { RhineMobiusStage } from './RhineMobiusStage';

export interface RhineBootSplashProps {
  open: boolean;
  onComplete: () => void;
  theme: 'light' | 'dark';
  cyberMode?: boolean;
  styleVariant?: BootSplashStyle;
  operatorName: string;
  operatorId: string;
  welcomeSubtitle: string;
  questionCount: number;
  recordCount: number;
  soundEnabled: boolean;
}

type BootPhase = 1 | 2 | 3 | 4;

const STEP_RAIL = [
  { num: '01', label: 'ACCESS', threshold: 0 },
  { num: '02', label: 'IDENTITY', threshold: 22 },
  { num: '03', label: 'ARCHIVE', threshold: 45 },
  { num: '04', label: 'MEMORY', threshold: 70 },
  { num: '05', label: 'TERMINAL', threshold: 92 },
];

const BARCODE_WIDTHS = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 1, 2, 2, 1, 3, 1, 1, 2, 1, 4, 1, 2];

export const RhineBootSplash: React.FC<RhineBootSplashProps> = ({
  open,
  onComplete,
  theme,
  cyberMode = false,
  styleVariant = 'mobius',
  operatorName,
  operatorId,
  welcomeSubtitle,
  questionCount,
  recordCount,
  soundEnabled,
}) => {
  const [phase, setPhase] = useState<BootPhase>(1);
  const [progress, setProgress] = useState(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);

  const contourPaths = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const yBase = 40 + i * 38;
        const shift = (i % 5) * 6;
        return `M 160 ${yBase + shift} C 420 ${yBase - 46}, 640 ${yBase + 68}, 920 ${yBase - 24} S 1260 ${yBase + 50}, 1520 ${yBase - 18}`;
      }),
    [],
  );

  const cleanupTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    cleanupTimers();
    onComplete();
  }, [cleanupTimers, onComplete]);

  useEffect(() => {
    if (!open) {
      cleanupTimers();
      return;
    }

    finishedRef.current = false;
    setPhase(1);
    setProgress(0);

    if (soundEnabled) playRhineBootTone('init');

    if (styleVariant === 'mobius') {
      const t2 = window.setTimeout(() => {
        setPhase(2);
        if (soundEnabled) playRhineBootTone('step');
        const start = performance.now();
        const duration = 1000;
        const tick = (now: number) => {
          const ratio = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - ratio, 2);
          setProgress(Math.round(eased * 100));
          if (ratio < 1) {
            rafRef.current = window.requestAnimationFrame(tick);
          }
        };
        rafRef.current = window.requestAnimationFrame(tick);
      }, 1600);

      const t3 = window.setTimeout(() => {
        setPhase(4);
        setProgress(100);
        if (soundEnabled) playRhineBootTone('ready');
      }, 2750);

      const tEnd = window.setTimeout(() => {
        finish();
      }, 3180);

      timersRef.current = [t2, t3, tEnd];
    } else {
      const t2 = window.setTimeout(() => {
        setPhase(2);
        if (soundEnabled) playRhineBootTone('step');
      }, 950);

      const t3 = window.setTimeout(() => {
        setPhase(3);
        if (soundEnabled) playRhineBootTone('confirm');

        const start = performance.now();
        const duration = 1480;
        const tick = (now: number) => {
          const ratio = Math.min(1, (now - start) / duration);
          // Smooth ease-out curve matching aerospace telemetry counters
          const eased = 1 - Math.pow(1 - ratio, 2.2);
          setProgress(Math.round(eased * 100));
          if (ratio < 1) {
            rafRef.current = window.requestAnimationFrame(tick);
          }
        };
        rafRef.current = window.requestAnimationFrame(tick);
      }, 1850);

      const t4 = window.setTimeout(() => {
        setPhase(4);
        setProgress(100);
        if (soundEnabled) playRhineBootTone('ready');
      }, 3450);

      const tEnd = window.setTimeout(() => {
        finish();
      }, 3850);

      timersRef.current = [t2, t3, t4, tEnd];
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cleanupTimers();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, styleVariant, soundEnabled, cleanupTimers, finish]);

  if (!open) return null;

  const isLight = !cyberMode && theme === 'light';
  const paddedProgress = String(progress).padStart(3, '0');
  const displayOperator = operatorName.trim() || 'RESEARCHER';
  const displayId = operatorId.trim() || 'LAB-01';
  const displaySubtitle = welcomeSubtitle.trim() || 'INTERNAL TERMINAL';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="莱茵生命终端启动动画"
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden select-none"
      style={{
        background: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
        opacity: phase === 4 ? 0 : 1,
        filter: phase === 4 ? 'brightness(1.08)' : 'brightness(1)',
        transition: 'opacity 380ms cubic-bezier(0.4, 0, 0.2, 1), filter 380ms ease',
      }}
    >
      {/* Top 4-segment Rhine registration strip */}
      <div className="rhine-stripe shrink-0" />

      {/* Subtle vertical scanline */}
      <div
        className="rhine-anim-scan pointer-events-none fixed inset-x-0 top-0 h-[1px]"
        style={{ background: 'var(--accent)', opacity: 0.4 }}
      />

      {/* Skip button (always accessible) */}
      <button
        type="button"
        onClick={finish}
        className="fixed top-4 right-4 z-[110] flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 font-mono-code text-[11px] font-semibold tracking-wider uppercase transition-colors hover:opacity-90"
        style={{
          borderColor: 'var(--border)',
          background: 'var(--bg-surface)',
          color: 'var(--text-secondary)',
        }}
      >
        <span>跳过动画</span>
        <span style={{ color: 'var(--accent)' }}>[ESC]</span>
      </button>

      {/* MOBIUS 2.0 BOOT SPLASH */}
      {styleVariant === 'mobius' && (
        <div className="rhine-anim-fade relative flex h-full w-full flex-col justify-between p-6 sm:p-10">
          {/* Top metadata header matching Rhine Terminal 2.0 */}
          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="rhine-badge-dark">
                {cyberMode ? 'NIGHT CITY // RHINE' : 'RHINE LAB'}
              </span>
              <span className="rhine-micro" style={{ color: 'var(--text-muted)' }}>
                PERSONAL TERMINAL / 01
              </span>
            </div>
            <div className="rhine-micro mr-24 hidden sm:block" style={{ color: 'var(--text-muted)' }}>
              ARCHIVE OS 02.00
            </div>
          </div>

          {/* Center 3D Möbius stage (Phase 1) or Archive Quick-Check Card (Phase 2/4) */}
          <div className="relative flex flex-1 items-center justify-center">
            {phase === 1 ? (
              <div className="h-[min(56vh,440px)] w-full max-w-[780px]">
                <RhineMobiusStage variant="splash" theme={theme} cyberMode={cyberMode} />
              </div>
            ) : (
              <div className="rhine-anim-slide-up w-full max-w-md space-y-5 text-center">
                <div>
                  <div className="rhine-micro" style={{ color: 'var(--accent)' }}>
                    SESSION LINK ESTABLISHED
                  </div>
                  <h2 className={`mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl ${cyberMode ? 'cyber-glitch-text' : ''}`}>
                    Study Archive<span className="rhine-dot-period">.</span>
                  </h2>
                  <p className="rhine-micro mt-1" style={{ color: 'var(--text-muted)' }}>
                    {displaySubtitle}
                  </p>
                </div>

                <div
                  className="grid grid-cols-2 gap-3 rounded-[2px] border p-4 text-left font-mono-code text-xs"
                  style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
                >
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                      OPERATOR
                    </div>
                    <div className="mt-1 truncate font-semibold">{displayOperator}</div>
                  </div>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                      UNIT ID
                    </div>
                    <div className="mt-1 font-semibold" style={{ color: 'var(--accent)' }}>
                      {displayId}
                    </div>
                  </div>
                  <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                      SPECIMENS
                    </div>
                    <div className="mt-1 font-semibold">{questionCount} Q</div>
                  </div>
                  <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                      HISTORY LOGS
                    </div>
                    <div className="mt-1 font-semibold">{recordCount} R</div>
                  </div>
                </div>

                {/* 10-dash bio-lime segmented progress bar */}
                <div className="space-y-2">
                  <div className="grid grid-cols-10 gap-1.5">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const lit = progress >= (idx + 1) * 10;
                      return (
                        <span
                          key={idx}
                          className="h-1.5 transition-colors duration-150"
                          style={{
                            background: lit ? 'var(--rhine-lime)' : 'var(--border)',
                          }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    <span>LOCAL INDEXEDDB SYNC</span>
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {paddedProgress}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom strip matching Rhine Terminal 2.0 */}
          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 font-mono-code text-[10px] font-semibold tracking-[0.14em]" style={{ color: 'var(--text-secondary)' }}>
              <span className="inline-block h-[2px] w-4" style={{ background: 'var(--accent)' }} />
              <span>03 / MOBIUS · 240</span>
            </div>
            <button
              type="button"
              onClick={finish}
              className="rhine-micro transition-colors hover:text-[var(--accent)]"
              style={{ color: 'var(--text-muted)' }}
            >
              ESC / 跳过
            </button>
          </div>
        </div>
      )}

      {/* CLASSIC RHINE OS PHASE 1: Link Establishment & Wireframe Columns */}
      {styleVariant === 'rhine-os' && phase === 1 && (
        <div className="rhine-anim-fade relative flex h-full w-full items-center justify-center p-6 sm:p-10">
          {/* Tall 1px architectural wireframe columns */}
          <div
            className="pointer-events-none absolute top-12 bottom-12 left-[6%] hidden w-[7%] border md:block"
            style={{ borderColor: 'var(--border)' }}
          />
          <div
            className="pointer-events-none absolute top-12 bottom-12 right-[14%] hidden w-[9%] border md:block"
            style={{ borderColor: 'var(--border)' }}
          />
          <div
            className="pointer-events-none absolute top-12 bottom-12 right-[4%] hidden w-[7.5%] border md:block"
            style={{ borderColor: 'var(--border)' }}
          />
          {/* Small upper-right target square */}
          <div
            className="pointer-events-none absolute top-14 right-[16%] hidden h-5 w-5 border sm:block"
            style={{ borderColor: 'var(--accent)', opacity: 0.55 }}
          />

          {/* Top-left stacked identity */}
          <div className="absolute top-8 left-6 sm:left-10">
            <div className="font-mono-code text-lg font-bold tracking-[0.14em] sm:text-xl">
              DRILLBENCH
            </div>
            <div className="rhine-micro mt-0.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
              SYNTHESIZE KNOWLEDGE
            </div>
            <div
              className="mt-0.5 font-mono-code text-sm font-semibold tracking-[0.18em]"
              style={{ color: 'var(--text-secondary)' }}
            >
              RHINE OS
            </div>
            <div
              className="mt-2 font-mono-code text-[10px] tracking-[0.1em]"
              style={{ color: 'var(--accent)' }}
            >
              VER 2.5 // INTERNAL TERMINAL // LOCAL-DB
            </div>
          </div>

          {/* Center motif */}
          <div className="rhine-anim-slide-up flex flex-col items-center gap-4 text-center">
            <svg width="72" height="72" viewBox="0 0 80 80" fill="none" aria-hidden="true">
              <circle cx="40" cy="40" r="34" stroke="var(--border)" strokeWidth="1" />
              <circle
                cx="40"
                cy="40"
                r="26"
                stroke="var(--text-primary)"
                strokeWidth="1.5"
                strokeOpacity="0.8"
                strokeDasharray="6 4"
                className="rhine-anim-orbit"
                style={{ transformOrigin: '40px 40px' }}
              />
              <polyline
                points="32,26 24,40 32,54 48,54 56,40 48,26"
                stroke="var(--text-primary)"
                strokeWidth="2.4"
              />
              <rect
                x="35"
                y="35"
                width="10"
                height="10"
                fill="var(--accent)"
                className="rhine-anim-pulse-core"
              />
            </svg>
            <div
              className="h-[1px] w-44 border-t border-dashed"
              style={{ borderColor: 'var(--border-strong)', opacity: 0.45 }}
            />
            <div className="space-y-1">
              <div className="text-sm font-semibold tracking-[0.22em]">开始读取权限</div>
              <div className="rhine-micro" style={{ color: 'var(--text-muted)' }}>
                PERMISSION READ STARTED
              </div>
              <div className="pt-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                正在访问请求，建立本地传输链路...
              </div>
            </div>
          </div>

          <div className="rhine-micro absolute right-6 bottom-6" style={{ color: 'var(--text-muted)' }}>
            STEP 01 // LINK INIT
          </div>
        </div>
      )}

      {/* CLASSIC RHINE OS PHASE 2: Identity Verification Dossier */}
      {styleVariant === 'rhine-os' && phase === 2 && (
        <div className="rhine-anim-fade relative flex h-full w-full items-center justify-center p-6 sm:p-10">
          {/* Hairline vertical columns */}
          <div className="pointer-events-none absolute inset-y-0 left-[22%] hidden w-[1px] md:block" style={{ background: 'var(--border-subtle)' }} />
          <div className="pointer-events-none absolute inset-y-0 left-[50%] hidden w-[1px] md:block" style={{ background: 'var(--border-subtle)' }} />
          <div className="pointer-events-none absolute inset-y-0 right-[22%] hidden w-[1px] md:block" style={{ background: 'var(--border-subtle)' }} />

          <div className="absolute top-8 left-6 sm:left-10">
            <div className="font-mono-code text-base font-bold tracking-[0.14em]">
              DRILLBENCH
            </div>
            <div className="rhine-micro mt-0.5 text-[9px]" style={{ color: 'var(--accent)' }}>
              RHINE OS // STEP 02
            </div>
          </div>

          <div className="rhine-anim-slide-up w-full max-w-lg space-y-6 text-center">
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-[0.28em] sm:text-3xl">身份资料确认</h2>
              <div className="rhine-micro tracking-[0.28em]" style={{ color: 'var(--text-muted)' }}>
                IDENTITY VERIFICATION
              </div>
            </div>

            <div
              className="mx-auto grid max-w-md grid-cols-2 gap-3 rounded-[2px] border p-4 text-left font-mono-code text-xs"
              style={{
                borderColor: 'var(--border)',
                background: 'var(--bg-surface)',
              }}
            >
              <div>
                <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  OPERATOR
                </div>
                <div className="mt-1 truncate font-semibold">{displayOperator}</div>
              </div>
              <div>
                <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  UNIT ID
                </div>
                <div className="mt-1 font-semibold" style={{ color: 'var(--accent)' }}>
                  {displayId}
                </div>
              </div>
              <div className="border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  ARCHIVE
                </div>
                <div className="mt-1 font-semibold">{questionCount} SPECIMENS</div>
              </div>
              <div className="border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  RECORDS
                </div>
                <div className="mt-1 font-semibold">{recordCount} LOGS</div>
              </div>
            </div>
          </div>

          <div className="absolute right-6 bottom-6 flex flex-col items-end gap-1 sm:right-10">
            <div className="rhine-micro" style={{ color: 'var(--accent)' }}>
              &gt;&gt; ID CONFIRMED &gt;&gt; DONE
            </div>
            <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
              POWERED BY DRILLBENCH // LOCAL INDEXEDDB
            </div>
          </div>
        </div>
      )}

      {/* CLASSIC RHINE OS PHASE 3 & 4: Full Tactical Rhine OS HUD Climax */}
      {styleVariant === 'rhine-os' && (phase === 3 || phase === 4) && (
        <div className="rhine-anim-fade relative flex h-full w-full flex-col justify-between p-5 sm:p-8 lg:p-10">
          {/* Undulating 3D wavy isometric contour mesh spanning right half */}
          <svg
            className="rhine-anim-contour pointer-events-none fixed inset-0 h-full w-full"
            viewBox="0 0 1440 820"
            preserveAspectRatio="xMidYMid slice"
            fill="none"
            aria-hidden="true"
          >
            {contourPaths.map((d, idx) => (
              <path
                key={`c-${idx}`}
                d={d}
                stroke={isLight ? 'rgba(26, 29, 34, 0.085)' : 'rgba(239, 235, 226, 0.075)'}
                strokeWidth={idx % 3 === 0 ? 1.8 : 1}
              />
            ))}
          </svg>

          {/* Large concentric orbital reticle circles */}
          <svg
            className="pointer-events-none fixed top-1/2 left-1/2 h-[min(92vw,760px)] w-[min(92vw,760px)] -translate-x-1/2 -translate-y-1/2"
            viewBox="0 0 600 600"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="300" cy="300" r="285" stroke="var(--rhine-grid-strong)" strokeWidth="1" />
            <circle
              cx="300"
              cy="300"
              r="210"
              stroke="var(--rhine-grid-strong)"
              strokeWidth="1"
              strokeDasharray="6 8"
              className="rhine-anim-orbit"
              style={{ transformOrigin: '300px 300px' }}
            />
            <line x1="0" y1="300" x2="600" y2="300" stroke="var(--rhine-grid)" strokeWidth="1" />
            <line x1="300" y1="0" x2="300" y2="600" stroke="var(--rhine-grid)" strokeWidth="1" />
          </svg>

          {/* Top Bar */}
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
                <span className="rhine-micro" style={{ color: 'var(--accent)' }}>
                  ACCESS GRANTED
                </span>
              </div>
              <div className="font-mono-code text-sm font-bold tracking-[0.12em]">
                DRILLBENCH // RHINE OS
              </div>
              <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                BIO-PSYCHOLOGY RESEARCH ARCHIVE
              </div>
            </div>

            {/* Top-right Operator Module */}
            <div className="mr-24 hidden items-center gap-3 sm:flex">
              <div className="text-right">
                <div className="font-mono-code text-xs font-bold tracking-wider">
                  {displayId}+
                </div>
                <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  {displayOperator}
                </div>
              </div>
              <div
                className="flex h-11 w-11 items-center justify-center rounded-full border"
                style={{
                  borderColor: 'var(--border-strong)',
                  background: 'var(--bg-surface)',
                }}
              >
                <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                  <circle cx="16" cy="16" r="12" stroke="var(--text-secondary)" strokeWidth="1" strokeDasharray="3 3" />
                  <circle cx="16" cy="12" r="4" fill="var(--text-primary)" fillOpacity="0.75" />
                  <path d="M8 24 C9 19, 23 19, 24 24" stroke="var(--text-primary)" strokeWidth="1.8" strokeOpacity="0.75" />
                </svg>
              </div>
            </div>
          </div>

          {/* Center Layout: Step Rail + Reticle Emblem + Welcome Banner Card */}
          <div className="relative z-10 flex flex-1 items-center justify-center gap-6 md:gap-12">
            {/* Left Vertical 5-Step Rail */}
            <div className="absolute left-0 hidden flex-col gap-5 lg:flex">
              <div
                className="absolute top-2 bottom-2 left-[5px] w-[1px]"
                style={{ background: 'var(--border)' }}
              />
              {STEP_RAIL.map((step) => {
                const active = progress >= step.threshold;
                return (
                  <div key={step.num} className="relative flex items-center gap-3">
                    <span
                      className="z-10 h-[11px] w-[11px] rounded-full border transition-colors duration-200"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border-strong)',
                        background: active ? 'var(--accent)' : 'var(--bg-canvas)',
                      }}
                    />
                    <span
                      className="font-mono-code text-[10px] font-semibold tracking-[0.14em]"
                      style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
                    >
                      {step.num}. {step.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Center Emblem + Welcome Card */}
            <div className="flex flex-col items-center gap-6 md:flex-row md:gap-10">
              {/* Double-ring reticle with open hexagon and glowing accent core */}
              <div className="relative flex h-32 w-32 shrink-0 items-center justify-center sm:h-40 sm:w-40">
                <svg viewBox="0 0 160 160" className="h-full w-full" fill="none" aria-hidden="true">
                  <circle cx="80" cy="80" r="74" stroke="var(--border-strong)" strokeWidth="1" strokeOpacity="0.28" />
                  <circle cx="80" cy="80" r="60" stroke="var(--text-primary)" strokeWidth="1.6" strokeOpacity="0.82" />
                  <line x1="80" y1="2" x2="80" y2="20" stroke="var(--text-primary)" strokeWidth="1.5" strokeOpacity="0.65" />
                  <line x1="80" y1="140" x2="80" y2="158" stroke="var(--text-primary)" strokeWidth="1.5" strokeOpacity="0.65" />
                  <line x1="2" y1="80" x2="20" y2="80" stroke="var(--text-primary)" strokeWidth="1.5" strokeOpacity="0.65" />
                  <line x1="140" y1="80" x2="158" y2="80" stroke="var(--text-primary)" strokeWidth="1.5" strokeOpacity="0.65" />
                  {/* Open Hexagon */}
                  <polyline
                    points="64,48 45,80 64,112 96,112 115,80 96,48"
                    stroke="var(--text-primary)"
                    strokeWidth="4.5"
                    strokeLinejoin="miter"
                  />
                  {/* Accent Core Square */}
                  <rect
                    x="70"
                    y="70"
                    width="20"
                    height="20"
                    fill="var(--accent)"
                    className="rhine-anim-pulse-core"
                  />
                </svg>
              </div>

              {/* Welcome Modal Card */}
              <div
                className="rhine-anim-slide-up relative w-full max-w-[360px] rounded-[2px] border p-5 sm:p-6"
                style={{
                  borderColor: 'var(--border-strong)',
                  background: isLight ? 'rgba(250, 249, 245, 0.9)' : 'rgba(26, 30, 35, 0.9)',
                  backdropFilter: 'blur(6px)',
                }}
              >
                <div className="mb-3 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
                  <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-secondary)' }}>
                    ACCESS LEVEL: 03 INTERNAL
                  </span>
                </div>

                <div className="text-lg font-bold tracking-[0.14em] sm:text-xl">WELCOME TO</div>
                <div
                  className="rhine-anim-glitch mt-1.5 inline-block px-3 py-1 font-mono-code text-2xl font-bold tracking-[0.12em] sm:text-3xl"
                  style={{
                    background: 'var(--ink-invert-bg)',
                    color: 'var(--ink-invert-fg)',
                  }}
                >
                  DRILLBENCH
                </div>
                <div
                  className="mt-2 font-mono-code text-xs font-semibold tracking-[0.2em] uppercase"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {displaySubtitle}
                </div>

                {/* Tiny Module Chips */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                  {['MED', 'DB', 'SRS'].map((chip) => (
                    <span
                      key={chip}
                      className="rounded-[2px] border px-2 py-0.5 font-mono-code text-[10px] font-bold tracking-wider"
                      style={{
                        borderColor: chip === 'MED' ? 'var(--accent)' : 'var(--border)',
                        background: chip === 'MED' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                        color: chip === 'MED' ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {chip}
                    </span>
                  ))}
                  <span className="ml-auto font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {questionCount}Q / {recordCount}R
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Telemetry Bar: Barcode + Caution Progress Readout */}
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
            {/* Bottom-left Industrial Barcode */}
            <div className="space-y-1">
              <svg width="150" height="24" viewBox="0 0 150 24" aria-hidden="true">
                {BARCODE_WIDTHS.reduce<{ x: number; nodes: React.ReactNode[] }>(
                  (acc, w, idx) => {
                    if (idx % 2 === 0) {
                      acc.nodes.push(
                        <rect
                          key={`b-${idx}`}
                          x={acc.x}
                          y={0}
                          width={w * 2.2}
                          height={24}
                          fill="var(--text-primary)"
                          fillOpacity="0.82"
                        />,
                      );
                    }
                    acc.x += w * 2.4;
                    return acc;
                  },
                  { x: 0, nodes: [] },
                ).nodes}
              </svg>
              <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                RHINE-LAB // BIO-PSY // LOCAL-INDEXEDDB
              </div>
            </div>

            {/* Bottom-right Caution Tag, Progress Bar & Tabular Percentage */}
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="rounded-[2px] px-2 py-0.5 font-mono-code text-[9px] font-bold tracking-[0.12em] uppercase"
                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  CAUTION
                </span>
                <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-secondary)' }}>
                  AUTHORIZATION PERSONNEL ONLY
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="h-[3px] w-36 overflow-hidden sm:w-52" style={{ background: 'var(--border)' }}>
                  <div
                    className="h-full"
                    style={{
                      width: `${progress}%`,
                      background: 'var(--accent)',
                    }}
                  />
                </div>
                <div className="font-mono-code text-2xl font-bold tracking-wider sm:text-3xl" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  <span style={{ color: 'var(--text-muted)' }}>[</span>
                  <span style={{ color: progress >= 100 ? 'var(--accent)' : 'var(--text-primary)' }}>
                    {paddedProgress}%
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>]</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
