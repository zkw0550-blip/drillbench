import { describe, expect, it } from 'vitest';
import type { AppSettings } from '../src/types';
import {
  BOOT_SPLASH_MODES,
  BOOT_SPLASH_SESSION_KEY,
  BOOT_SPLASH_STYLES,
  DEFAULT_RHINE_APPEARANCE,
  getThemeColorMeta,
  isValidAppTheme,
  markBootSplashPlayed,
  normalizeThemeSettings,
  resetAppearancePatch,
  RHINE_ACCENT_PRESETS,
  RHINE_BG_PATTERNS,
  RHINE_THEME_MODES,
  shouldPlayBootSplash,
} from '../src/lib/rhineTheme';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('rhineTheme', () => {
  it('exposes complete accent presets, background patterns, boot modes, and boot styles', () => {
    expect(RHINE_ACCENT_PRESETS.map((p) => p.id)).toEqual([
      'orange',
      'amber',
      'teal',
      'blue',
      'emerald',
    ]);
    expect(RHINE_BG_PATTERNS.map((p) => p.id)).toEqual([
      'grid',
      'diagonal',
      'horizon',
      'isometric',
      'minimal',
    ]);
    expect(BOOT_SPLASH_MODES.map((m) => m.id)).toEqual(['session', 'always', 'off']);
    expect(BOOT_SPLASH_STYLES.map((s) => s.id)).toEqual(['mobius', 'rhine-os']);
    expect(RHINE_THEME_MODES.map((m) => m.id)).toEqual(['light', 'sepia', 'night-warm', 'dark']);
    expect(isValidAppTheme('sepia')).toBe(true);
    expect(isValidAppTheme('night-warm')).toBe(true);
    expect(isValidAppTheme('neon')).toBe(false);
    expect(getThemeColorMeta('sepia')).toBe('#f3ecdc');
    expect(getThemeColorMeta('night-warm')).toBe('#171512');
  });

  it('normalizes valid theme settings and falls back safely for invalid values', () => {
    const valid = normalizeThemeSettings({
      accentColor: 'teal',
      bgPattern: 'isometric',
      showWatermark: false,
      showAmbientGlow: false,
      cyberPracticeMode: false,
      cyberSoundEnabled: false,
      cyberIntensity: 'calm',
      bootSplashMode: 'always',
      bootSplashStyle: 'rhine-os',
      bootSoundEnabled: true,
      operatorName: '  Kirsten  ',
      operatorId: '  RH-01  ',
      welcomeSubtitle: '  LONE TRAIL ARCHIVE  ',
    });
    expect(valid).toEqual({
      accentColor: 'teal',
      bgPattern: 'isometric',
      showWatermark: false,
      showAmbientGlow: false,
      cyberPracticeMode: false,
      cyberSoundEnabled: false,
      cyberIntensity: 'calm',
      bootSplashMode: 'always',
      bootSplashStyle: 'rhine-os',
      bootSoundEnabled: true,
      operatorName: 'Kirsten',
      operatorId: 'RH-01',
      welcomeSubtitle: 'LONE TRAIL ARCHIVE',
    });

    const fallback = normalizeThemeSettings({
      accentColor: 'neon-pink' as AppSettings['accentColor'],
      bgPattern: 'hexagons' as AppSettings['bgPattern'],
      cyberPracticeMode: 'yes' as unknown as boolean,
      cyberSoundEnabled: 1 as unknown as boolean,
      cyberIntensity: 'ultra' as unknown as AppSettings['cyberIntensity'],
      bootSplashMode: 'never' as AppSettings['bootSplashMode'],
      bootSplashStyle: 'retro' as AppSettings['bootSplashStyle'],
      operatorName: '   ',
      operatorId: '',
      welcomeSubtitle: '   ',
    });
    expect(fallback).toEqual({
      accentColor: DEFAULT_RHINE_APPEARANCE.accentColor,
      bgPattern: DEFAULT_RHINE_APPEARANCE.bgPattern,
      showWatermark: DEFAULT_RHINE_APPEARANCE.showWatermark,
      showAmbientGlow: DEFAULT_RHINE_APPEARANCE.showAmbientGlow,
      cyberPracticeMode: DEFAULT_RHINE_APPEARANCE.cyberPracticeMode,
      cyberSoundEnabled: DEFAULT_RHINE_APPEARANCE.cyberSoundEnabled,
      cyberIntensity: DEFAULT_RHINE_APPEARANCE.cyberIntensity,
      bootSplashMode: DEFAULT_RHINE_APPEARANCE.bootSplashMode,
      bootSplashStyle: DEFAULT_RHINE_APPEARANCE.bootSplashStyle,
      bootSoundEnabled: DEFAULT_RHINE_APPEARANCE.bootSoundEnabled,
      operatorName: DEFAULT_RHINE_APPEARANCE.operatorName,
      operatorId: DEFAULT_RHINE_APPEARANCE.operatorId,
      welcomeSubtitle: DEFAULT_RHINE_APPEARANCE.welcomeSubtitle,
    });
  });

  it('controls boot splash playback according to mode and session storage', () => {
    const storage = createMemoryStorage();

    expect(shouldPlayBootSplash('off', storage)).toBe(false);
    expect(shouldPlayBootSplash('always', storage)).toBe(true);
    expect(shouldPlayBootSplash('session', storage)).toBe(true);

    markBootSplashPlayed(storage);
    expect(storage.getItem(BOOT_SPLASH_SESSION_KEY)).toBe('1');
    expect(shouldPlayBootSplash('session', storage)).toBe(false);
    expect(shouldPlayBootSplash('always', storage)).toBe(true);
    expect(shouldPlayBootSplash('off', storage)).toBe(false);
  });

  it('resets only appearance and boot splash fields without touching study or API settings', () => {
    const patch = resetAppearancePatch();
    expect(patch).toEqual({
      theme: DEFAULT_RHINE_APPEARANCE.theme,
      accentColor: DEFAULT_RHINE_APPEARANCE.accentColor,
      bgPattern: DEFAULT_RHINE_APPEARANCE.bgPattern,
      showWatermark: DEFAULT_RHINE_APPEARANCE.showWatermark,
      showAmbientGlow: DEFAULT_RHINE_APPEARANCE.showAmbientGlow,
      cyberPracticeMode: DEFAULT_RHINE_APPEARANCE.cyberPracticeMode,
      cyberSoundEnabled: DEFAULT_RHINE_APPEARANCE.cyberSoundEnabled,
      cyberIntensity: DEFAULT_RHINE_APPEARANCE.cyberIntensity,
      bootSplashMode: DEFAULT_RHINE_APPEARANCE.bootSplashMode,
      bootSplashStyle: DEFAULT_RHINE_APPEARANCE.bootSplashStyle,
      bootSoundEnabled: DEFAULT_RHINE_APPEARANCE.bootSoundEnabled,
      operatorName: DEFAULT_RHINE_APPEARANCE.operatorName,
      operatorId: DEFAULT_RHINE_APPEARANCE.operatorId,
      welcomeSubtitle: DEFAULT_RHINE_APPEARANCE.welcomeSubtitle,
    });
    expect('dailyGoal' in patch).toBe(false);
    expect('preservePracticeHistory' in patch).toBe(false);
    expect('geminiApiKey' in patch).toBe(false);
  });
});
