import React from 'react';
import { useApp } from '../../store/AppContext';
import { CyberMatrixStage } from './CyberMatrixStage';

const ISO_WAVE_PATHS = Array.from({ length: 16 }, (_, i) => {
  const y0 = 80 + i * 42;
  const amp = 18 + (i % 3) * 5;
  return `M -40 ${y0} Q 260 ${y0 - amp} 560 ${y0 + 8} T 1180 ${y0 - 12} T 1640 ${y0 + 6}`;
});

const HORIZON_RAYS = Array.from({ length: 15 }, (_, i) => {
  const topX = 720 + (i - 7) * 28;
  const bottomX = 720 + (i - 7) * 190;
  return { x1: topX, x2: bottomX };
});

const HORIZON_LATITUDES = [42, 46, 51, 57, 65, 74, 85, 98];

export const RhineBackdrop: React.FC = () => {
  const { settings, activeView } = useApp();
  const { bgPattern, showWatermark, showAmbientGlow } = settings;
  const cyberActive = Boolean(
    settings.cyberPracticeMode &&
      (activeView === 'practice' ||
        activeView === 'exam' ||
        activeView === 'review' ||
        activeView === 'recite'),
  );

  if (cyberActive) {
    return (
      <CyberMatrixStage
        showAmbientGlow={showAmbientGlow}
        showWatermark={showWatermark}
      />
    );
  }

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Pattern Layers */}
      {bgPattern === 'grid' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'linear-gradient(to right, var(--rhine-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--rhine-grid) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
          {/* Subtle upper-left measurement cell matching reference video */}
          <div
            className="absolute top-[84px] left-[28px] hidden h-[120px] w-[120px] border md:block"
            style={{
              borderColor: 'var(--accent)',
              opacity: 0.24,
              background: 'var(--accent-soft)',
            }}
          >
            <span
              className="rhine-micro absolute top-1.5 left-2 text-[9px]"
              style={{ color: 'var(--accent)' }}
            >
              R-01 // SEC
            </span>
            <span
              className="absolute right-0 bottom-0 h-2 w-2 border-r border-b"
              style={{ borderColor: 'var(--accent)' }}
            />
          </div>
          {/* Upper-right subtle orbital reticle */}
          <svg
            className="absolute -top-28 -right-28 h-[520px] w-[520px] opacity-60"
            viewBox="0 0 400 400"
            fill="none"
          >
            <circle cx="200" cy="200" r="175" stroke="var(--rhine-grid-strong)" strokeWidth="1" />
            <circle
              cx="200"
              cy="200"
              r="128"
              stroke="var(--rhine-grid-strong)"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            <line x1="200" y1="0" x2="200" y2="400" stroke="var(--rhine-grid)" strokeWidth="1" />
            <line x1="0" y1="200" x2="400" y2="200" stroke="var(--rhine-grid)" strokeWidth="1" />
          </svg>
        </>
      )}

      {bgPattern === 'diagonal' && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-45deg, var(--rhine-grid) 0px, var(--rhine-grid) 1px, transparent 1px, transparent 22px), repeating-linear-gradient(45deg, var(--rhine-grid) 0px, var(--rhine-grid) 1px, transparent 1px, transparent 44px)',
          }}
        />
      )}

      {bgPattern === 'horizon' && (
        <svg
          className="h-full w-full"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <line x1="0" y1="342" x2="1440" y2="342" stroke="var(--rhine-grid-strong)" strokeWidth="1" />
          <circle cx="720" cy="342" r="160" stroke="var(--rhine-grid)" strokeWidth="1" strokeDasharray="3 7" />
          <circle cx="720" cy="342" r="290" stroke="var(--rhine-grid)" strokeWidth="1" />
          {HORIZON_RAYS.map((ray, idx) => (
            <line
              key={`ray-${idx}`}
              x1={ray.x1}
              y1="342"
              x2={ray.x2}
              y2="900"
              stroke="var(--rhine-grid-strong)"
              strokeWidth="1"
            />
          ))}
          {HORIZON_LATITUDES.map((pct, idx) => {
            const y = (pct / 100) * 900;
            return (
              <line
                key={`lat-${idx}`}
                x1="0"
                y1={y}
                x2="1440"
                y2={y}
                stroke="var(--rhine-grid)"
                strokeWidth="1"
              />
            );
          })}
        </svg>
      )}

      {bgPattern === 'isometric' && (
        <svg
          className="rhine-anim-contour h-full w-full"
          viewBox="0 0 1440 820"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          {ISO_WAVE_PATHS.map((d, idx) => (
            <path
              key={`iso-${idx}`}
              d={d}
              stroke="var(--contour-stroke)"
              strokeWidth={idx % 4 === 0 ? 1.5 : 1}
            />
          ))}
        </svg>
      )}

      {/* Subtle Ambient Radial Glow */}
      {showAmbientGlow && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 42% at 50% 42%, var(--accent-glow) 0%, transparent 72%)',
          }}
        />
      )}

      {/* Giant Architectural Bottom Watermark */}
      {showWatermark && (
        <div
          className="absolute right-0 bottom-5 left-0 flex justify-center overflow-hidden"
          style={{ opacity: 0.04 }}
        >
          <span
            className="font-mono-code font-bold whitespace-nowrap uppercase"
            style={{
              fontSize: 'clamp(44px, 11vw, 152px)',
              letterSpacing: '0.24em',
              color: 'var(--text-primary)',
              lineHeight: 0.85,
            }}
          >
            DRILLBENCH
          </span>
        </div>
      )}
    </div>
  );
};
