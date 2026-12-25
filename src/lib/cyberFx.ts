export type CyberFxKind = 'correct' | 'wrong' | 'overdrive' | 'complete';

export type CyberHeatTier = 'idle' | 'linked' | 'overdrive' | 'cyberpsycho';

export interface CyberFxEvent {
  kind: CyberFxKind;
  combo: number;
  label?: string;
  timestamp: number;
}

export const CYBER_FX_EVENT_NAME = 'drillbench:cyber-fx';

export function getCyberHeatTier(combo: number): CyberHeatTier {
  if (combo >= 8) return 'cyberpsycho';
  if (combo >= 3) return 'overdrive';
  if (combo >= 1) return 'linked';
  return 'idle';
}

export function questionHexTag(id: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = ((hash >>> 0) & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `0x${hex}`;
}

export function emitCyberFx(payload: Omit<CyberFxEvent, 'timestamp'>): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  const detail: CyberFxEvent = {
    ...payload,
    timestamp: Date.now(),
  };
  try {
    window.dispatchEvent(new CustomEvent<CyberFxEvent>(CYBER_FX_EVENT_NAME, { detail }));
  } catch {
    // ignore dispatch errors in constrained environments
  }
}

export function subscribeCyberFx(handler: (ev: CyberFxEvent) => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const listener = (event: Event) => {
    const ce = event as CustomEvent<CyberFxEvent>;
    if (ce.detail) handler(ce.detail);
  };
  window.addEventListener(CYBER_FX_EVENT_NAME, listener);
  return () => window.removeEventListener(CYBER_FX_EVENT_NAME, listener);
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume().catch(() => {});
      }
      return sharedAudioCtx;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playCyberSfx(
  kind: 'select' | 'correct' | 'wrong' | 'overdrive' | 'complete',
  combo = 0,
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const safeCombo = Math.max(0, Math.min(12, Math.floor(combo)));

    const playTone = (opts: {
      freqStart: number;
      freqEnd?: number;
      offset: number;
      duration: number;
      type: OscillatorType;
      peak: number;
      filterFreq?: number;
    }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = opts.type;
      osc.frequency.setValueAtTime(opts.freqStart, now + opts.offset);
      if (opts.freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, opts.freqEnd),
          now + opts.offset + opts.duration,
        );
      }

      gain.gain.setValueAtTime(0.0001, now + opts.offset);
      gain.gain.linearRampToValueAtTime(opts.peak, now + opts.offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.offset + opts.duration);

      if (opts.filterFreq) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(opts.filterFreq, now + opts.offset);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }

      gain.connect(ctx.destination);
      osc.start(now + opts.offset);
      osc.stop(now + opts.offset + opts.duration + 0.025);
    };

    if (kind === 'select') {
      playTone({ freqStart: 1180, freqEnd: 1680, offset: 0, duration: 0.035, type: 'triangle', peak: 0.025 });
      return;
    }

    if (kind === 'correct') {
      const base = 520 + safeCombo * 34;
      playTone({ freqStart: base, offset: 0, duration: 0.08, type: 'triangle', peak: 0.042 });
      playTone({ freqStart: base * 1.498, offset: 0.055, duration: 0.14, type: 'sine', peak: 0.045 });
      return;
    }

    if (kind === 'overdrive') {
      const scale = 1 + Math.min(safeCombo - 3, 9) * 0.028;
      playTone({
        freqStart: 660 * scale,
        offset: 0,
        duration: 0.09,
        type: 'sawtooth',
        peak: 0.045,
        filterFreq: 2400,
      });
      playTone({
        freqStart: 880 * scale,
        offset: 0.055,
        duration: 0.1,
        type: 'sawtooth',
        peak: 0.048,
        filterFreq: 3200,
      });
      playTone({
        freqStart: 1320 * scale,
        offset: 0.11,
        duration: 0.22,
        type: 'sine',
        peak: 0.055,
      });
      return;
    }

    if (kind === 'wrong') {
      playTone({
        freqStart: 230,
        freqEnd: 88,
        offset: 0,
        duration: 0.17,
        type: 'sawtooth',
        peak: 0.048,
        filterFreq: 950,
      });
      playTone({
        freqStart: 155,
        freqEnd: 118,
        offset: 0.02,
        duration: 0.15,
        type: 'square',
        peak: 0.022,
        filterFreq: 720,
      });
      return;
    }

    // complete
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      playTone({
        freqStart: freq,
        offset: idx * 0.075,
        duration: idx === notes.length - 1 ? 0.32 : 0.14,
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        peak: 0.045,
      });
    });
  } catch {
    // ignore Web Audio errors (autoplay policy or unsupported env)
  }
}
