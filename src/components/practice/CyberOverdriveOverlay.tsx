import React, { useEffect, useState } from 'react';
import { useSettings } from '../../store/AppContext';
import { subscribeCyberFx, type CyberFxEvent } from '../../lib/cyberFx';

export const CyberOverdriveOverlay: React.FC = () => {
  const { settings } = useSettings();
  const [activeEvent, setActiveEvent] = useState<CyberFxEvent | null>(null);

  useEffect(() => {
    if (settings.cyberIntensity === 'calm') {
      setActiveEvent(null);
      return;
    }
    let timerId: number | null = null;

    const unsub = subscribeCyberFx((ev) => {
      if (timerId !== null) window.clearTimeout(timerId);
      setActiveEvent(ev);
      const duration = ev.kind === 'complete' ? 1150 : 740;
      timerId = window.setTimeout(() => {
        setActiveEvent(null);
        timerId = null;
      }, duration);
    });

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      unsub();
    };
  }, [settings.cyberIntensity]);

  if (!activeEvent || settings.cyberIntensity === 'calm') return null;

  const isCyberpsycho = activeEvent.kind === 'overdrive' && activeEvent.combo >= 8;

  let text = '⚡ NEURAL SYNC';
  let sub = activeEvent.combo >= 2 ? `COMBO ×${activeEvent.combo}` : '';
  let color = '#00ff9d';
  let borderColor = '#00ff9d';
  let vignetteClass = 'cyber-vignette-correct';
  let bg = 'rgba(4, 18, 16, 0.88)';

  if (activeEvent.kind === 'overdrive') {
    if (isCyberpsycho) {
      text = `👑 CYBERPSYCHO ×${activeEvent.combo}`;
      sub = 'GODLIKE NEURAL OVERLOAD';
      color = '#fcee0a';
      borderColor = '#ff2a6d';
      bg = 'linear-gradient(90deg, rgba(25, 6, 20, 0.92), rgba(32, 24, 4, 0.92))';
    } else {
      text = `🔥 OVERDRIVE ×${activeEvent.combo}`;
      sub = 'MAX SYNC ACHIEVED';
      color = '#fcee0a';
      borderColor = '#fcee0a';
      bg = 'linear-gradient(90deg, rgba(24, 18, 4, 0.9), rgba(28, 6, 18, 0.9))';
    }
    vignetteClass = 'cyber-vignette-overdrive';
  } else if (activeEvent.kind === 'wrong') {
    text = '⚠ BREACH DETECTED';
    sub = '错题已锁定';
    color = '#ff2a6d';
    borderColor = '#ff2a6d';
    vignetteClass = 'cyber-vignette-wrong';
    bg = 'rgba(26, 6, 14, 0.92)';
  } else if (activeEvent.kind === 'complete') {
    text = '✦ MISSION COMPLETE';
    sub = '全部同步完成';
    color = '#00f0ff';
    borderColor = '#fcee0a';
    vignetteClass = 'cyber-vignette-overdrive';
    bg = 'linear-gradient(90deg, rgba(4, 18, 28, 0.92), rgba(6, 22, 16, 0.92))';
  }

  return (
    <div
      key={activeEvent.timestamp}
      className={`pointer-events-none fixed inset-0 z-50 overflow-hidden ${
        settings.cyberIntensity === 'max' ? vignetteClass : ''
      }`}
      aria-hidden="true"
    >
      <div className="flex justify-center pt-[64px]">
        <div
          className="cyber-overlay-banner inline-flex flex-col items-center px-6 py-2 text-center"
          style={{
            background: bg,
            border: `1.5px solid ${borderColor}`,
            boxShadow: `0 0 28px ${borderColor}66, inset 0 0 18px ${borderColor}24`,
          }}
        >
          <span
            className="cyber-glitch-text font-mono-code text-sm font-black tracking-[0.18em] sm:text-base"
            style={{ color }}
          >
            {text}
          </span>
          {sub && (
            <span
              className="mt-0.5 font-mono-code text-[10px] font-bold tracking-[0.22em]"
              style={{ color: '#ecf6ff', opacity: 0.9 }}
            >
              {sub}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
