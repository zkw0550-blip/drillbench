import type {
  AppSettings,
  AppTheme,
  BootSplashMode,
  BootSplashStyle,
  CyberIntensity,
  RhineAccentId,
  RhineBgPattern,
} from '../types';

export const BOOT_SPLASH_SESSION_KEY = 'drillbench_boot_played_v1';

export interface RhineThemeModeMeta {
  id: AppTheme;
  label: string;
  short: string;
  description: string;
  isDark: boolean;
  eyeCare: boolean;
  themeColor: string;
}

export const RHINE_THEME_MODES: RhineThemeModeMeta[] = [
  {
    id: 'light',
    label: '实验室白',
    short: '白',
    description: '高清晰明亮实验室白底',
    isDark: false,
    eyeCare: false,
    themeColor: '#f4f4f0',
  },
  {
    id: 'sepia',
    label: '护眼暖纸',
    short: '暖纸',
    description: '低对比度羊皮纸色，长时间刷题护眼',
    isDark: false,
    eyeCare: true,
    themeColor: '#f3ecdc',
  },
  {
    id: 'night-warm',
    label: '暖夜护眼',
    short: '暖夜',
    description: '低蓝光暖炭黑夜读，睡前柔和不刺眼',
    isDark: true,
    eyeCare: true,
    themeColor: '#171512',
  },
  {
    id: 'dark',
    label: '孤星暗室',
    short: '暗室',
    description: '经典深空高对比暗色终端',
    isDark: true,
    eyeCare: false,
    themeColor: '#0d0f12',
  },
];

const VALID_THEMES = new Set<AppTheme>(['light', 'dark', 'sepia', 'night-warm']);

export function isValidAppTheme(val: unknown): val is AppTheme {
  return typeof val === 'string' && VALID_THEMES.has(val as AppTheme);
}

export function getThemeColorMeta(theme: AppTheme): string {
  return RHINE_THEME_MODES.find((m) => m.id === theme)?.themeColor ?? '#f4f4f0';
}

export function isEyeCareTheme(theme: AppTheme): boolean {
  return theme === 'sepia' || theme === 'night-warm';
}

export interface RhineAccentPreset {
  id: RhineAccentId;
  label: string;
  enLabel: string;
  swatchLight: string;
  swatchDark: string;
}

export const RHINE_ACCENT_PRESETS: RhineAccentPreset[] = [
  { id: 'orange', label: '莱茵橙', enLabel: 'VERMILION', swatchLight: '#e86524', swatchDark: '#f07436' },
  { id: 'amber', label: '孤星琥珀', enLabel: 'AMBER', swatchLight: '#c28820', swatchDark: '#e0a93d' },
  { id: 'teal', label: '档案青绿', enLabel: 'ARCHIVE TEAL', swatchLight: '#248078', swatchDark: '#38b2a6' },
  { id: 'blue', label: '星轨蓝', enLabel: 'ORBIT BLUE', swatchLight: '#2c6db2', swatchDark: '#4f95de' },
  { id: 'emerald', label: '生命翠绿', enLabel: 'BIOS GREEN', swatchLight: '#268256', swatchDark: '#3eb87c' },
];

export interface RhineBgPatternMeta {
  id: RhineBgPattern;
  label: string;
  description: string;
}

export const RHINE_BG_PATTERNS: RhineBgPatternMeta[] = [
  { id: 'grid', label: '正交工程网格', description: '精密坐标方格与 R-01 高亮测量框' },
  { id: 'diagonal', label: '对角线网格', description: '45° 精密斜向制图纹理' },
  { id: 'horizon', label: '地平线测绘', description: '顶部地平线与渐近透视测绘线' },
  { id: 'isometric', label: '等距波浪网格', description: '呼应启动动画的等距波纹等高线' },
  { id: 'minimal', label: '极简纯净', description: '纯色实验室纸面 / 孤星暗室' },
];

export interface BootSplashModeMeta {
  id: BootSplashMode;
  label: string;
  description: string;
}

export const BOOT_SPLASH_MODES: BootSplashModeMeta[] = [
  { id: 'session', label: '每次会话首次播放', description: '打开新标签页时播放一次' },
  { id: 'always', label: '每次打开播放', description: '每次刷新页面都完整播放' },
  { id: 'off', label: '关闭启动动画', description: '直入工作台（仍可手动预览）' },
];

export interface BootSplashStyleMeta {
  id: BootSplashStyle;
  label: string;
  description: string;
}

export const BOOT_SPLASH_STYLES: BootSplashStyleMeta[] = [
  { id: 'mobius', label: '莱茵终端 2.0 · 3D 莫比乌斯环', description: '实时参数化金属无穷环与档案快检' },
  { id: 'rhine-os', label: '经典莱茵 OS · 战术 HUD', description: '四阶段线框授权与等高线读数' },
];

export interface CyberIntensityMeta {
  id: CyberIntensity;
  label: string;
  short: string;
  description: string;
}

export const CYBER_INTENSITY_MODES: CyberIntensityMeta[] = [
  { id: 'max', label: '炸裂', short: 'MAX', description: '60fps 流动网格 + 代码雨 + 冲击波 + 故障横幅' },
  { id: 'standard', label: '标准', short: 'STD', description: '轻量 30fps 网格 + 柔光冲击环（省电均衡）' },
  { id: 'calm', label: '克制', short: 'CALM', description: '静态暗夜背景 + 零动画闪屏（平板长时间护眼省电）' },
];

export const DEFAULT_RHINE_APPEARANCE = {
  theme: 'light' as const,
  accentColor: 'orange' as RhineAccentId,
  bgPattern: 'grid' as RhineBgPattern,
  showWatermark: true,
  showAmbientGlow: true,
  cyberPracticeMode: true,
  cyberSoundEnabled: true,
  cyberIntensity: 'max' as CyberIntensity,
  bootSplashMode: 'off' as BootSplashMode,
  bootSplashStyle: 'mobius' as BootSplashStyle,
  bootSoundEnabled: false,
  operatorName: 'RESEARCHER',
  operatorId: 'LAB-01',
  welcomeSubtitle: 'INTERNAL TERMINAL',
};

const VALID_ACCENTS = new Set<RhineAccentId>(['orange', 'amber', 'teal', 'blue', 'emerald']);
const VALID_PATTERNS = new Set<RhineBgPattern>(['grid', 'diagonal', 'horizon', 'isometric', 'minimal']);
const VALID_BOOT_MODES = new Set<BootSplashMode>(['session', 'always', 'off']);
const VALID_BOOT_STYLES = new Set<BootSplashStyle>(['mobius', 'rhine-os']);
const VALID_CYBER_INTENSITIES = new Set<CyberIntensity>(['max', 'standard', 'calm']);

export function isValidCyberIntensity(val: unknown): val is CyberIntensity {
  return typeof val === 'string' && VALID_CYBER_INTENSITIES.has(val as CyberIntensity);
}

export function isValidRhineAccent(val: unknown): val is RhineAccentId {
  return typeof val === 'string' && VALID_ACCENTS.has(val as RhineAccentId);
}

export function isValidRhineBgPattern(val: unknown): val is RhineBgPattern {
  return typeof val === 'string' && VALID_PATTERNS.has(val as RhineBgPattern);
}

export function isValidBootSplashMode(val: unknown): val is BootSplashMode {
  return typeof val === 'string' && VALID_BOOT_MODES.has(val as BootSplashMode);
}

export function isValidBootSplashStyle(val: unknown): val is BootSplashStyle {
  return typeof val === 'string' && VALID_BOOT_STYLES.has(val as BootSplashStyle);
}

export function normalizeThemeSettings(
  parsed: Partial<AppSettings>,
): Pick<
  AppSettings,
  | 'accentColor'
  | 'bgPattern'
  | 'showWatermark'
  | 'showAmbientGlow'
  | 'cyberPracticeMode'
  | 'cyberSoundEnabled'
  | 'cyberIntensity'
  | 'bootSplashMode'
  | 'bootSplashStyle'
  | 'bootSoundEnabled'
  | 'operatorName'
  | 'operatorId'
  | 'welcomeSubtitle'
> {
  return {
    accentColor: isValidRhineAccent(parsed.accentColor)
      ? parsed.accentColor
      : DEFAULT_RHINE_APPEARANCE.accentColor,
    bgPattern: isValidRhineBgPattern(parsed.bgPattern)
      ? parsed.bgPattern
      : DEFAULT_RHINE_APPEARANCE.bgPattern,
    showWatermark:
      typeof parsed.showWatermark === 'boolean'
        ? parsed.showWatermark
        : DEFAULT_RHINE_APPEARANCE.showWatermark,
    showAmbientGlow:
      typeof parsed.showAmbientGlow === 'boolean'
        ? parsed.showAmbientGlow
        : DEFAULT_RHINE_APPEARANCE.showAmbientGlow,
    cyberPracticeMode:
      typeof parsed.cyberPracticeMode === 'boolean'
        ? parsed.cyberPracticeMode
        : DEFAULT_RHINE_APPEARANCE.cyberPracticeMode,
    cyberSoundEnabled:
      typeof parsed.cyberSoundEnabled === 'boolean'
        ? parsed.cyberSoundEnabled
        : DEFAULT_RHINE_APPEARANCE.cyberSoundEnabled,
    cyberIntensity: isValidCyberIntensity(parsed.cyberIntensity)
      ? parsed.cyberIntensity
      : DEFAULT_RHINE_APPEARANCE.cyberIntensity,
    bootSplashMode: isValidBootSplashMode(parsed.bootSplashMode)
      ? parsed.bootSplashMode
      : DEFAULT_RHINE_APPEARANCE.bootSplashMode,
    bootSplashStyle: isValidBootSplashStyle(parsed.bootSplashStyle)
      ? parsed.bootSplashStyle
      : DEFAULT_RHINE_APPEARANCE.bootSplashStyle,
    bootSoundEnabled:
      typeof parsed.bootSoundEnabled === 'boolean'
        ? parsed.bootSoundEnabled
        : DEFAULT_RHINE_APPEARANCE.bootSoundEnabled,
    operatorName:
      typeof parsed.operatorName === 'string' && parsed.operatorName.trim()
        ? parsed.operatorName.trim().slice(0, 32)
        : DEFAULT_RHINE_APPEARANCE.operatorName,
    operatorId:
      typeof parsed.operatorId === 'string' && parsed.operatorId.trim()
        ? parsed.operatorId.trim().slice(0, 16)
        : DEFAULT_RHINE_APPEARANCE.operatorId,
    welcomeSubtitle:
      typeof parsed.welcomeSubtitle === 'string' && parsed.welcomeSubtitle.trim()
        ? parsed.welcomeSubtitle.trim().slice(0, 48)
        : DEFAULT_RHINE_APPEARANCE.welcomeSubtitle,
  };
}

function getDefaultSessionStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

export function shouldPlayBootSplash(
  mode: BootSplashMode,
  storage: Pick<Storage, 'getItem'> | null = getDefaultSessionStorage(),
): boolean {
  if (mode === 'off') return false;
  if (mode === 'always') return true;
  if (!storage) return false;
  try {
    return storage.getItem(BOOT_SPLASH_SESSION_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markBootSplashPlayed(
  storage: Pick<Storage, 'setItem'> | null = getDefaultSessionStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(BOOT_SPLASH_SESSION_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function resetAppearancePatch(): Partial<AppSettings> {
  return {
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
  };
}

export function playRhineBootTone(kind: 'init' | 'step' | 'confirm' | 'ready'): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playPulse = (
      freq: number,
      offset: number,
      duration: number,
      type: OscillatorType,
      peak: number,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(peak, now + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.02);
    };

    if (kind === 'init') {
      playPulse(520, 0, 0.08, 'sine', 0.035);
      playPulse(780, 0.07, 0.09, 'triangle', 0.025);
    } else if (kind === 'step') {
      playPulse(880, 0, 0.055, 'sine', 0.022);
    } else if (kind === 'confirm') {
      playPulse(660, 0, 0.07, 'triangle', 0.03);
      playPulse(990, 0.065, 0.11, 'sine', 0.03);
    } else if (kind === 'ready') {
      playPulse(523.25, 0, 0.09, 'sine', 0.028);
      playPulse(659.25, 0.06, 0.1, 'sine', 0.028);
      playPulse(1046.5, 0.13, 0.18, 'triangle', 0.024);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // ignore audio autoplay or context errors
  }
}
