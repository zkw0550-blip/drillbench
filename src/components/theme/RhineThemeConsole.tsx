import React, { useEffect } from 'react';
import { Moon, Play, RotateCcw, Sun, Volume2, VolumeX, X } from 'lucide-react';
import type { BootSplashMode, BootSplashStyle, RhineBgPattern } from '../../types';
import { useSettings, useUI } from '../../store/AppContext';
import {
  BOOT_SPLASH_MODES,
  BOOT_SPLASH_STYLES,
  CYBER_INTENSITY_MODES,
  resetAppearancePatch,
  RHINE_ACCENT_PRESETS,
  RHINE_BG_PATTERNS,
} from '../../lib/rhineTheme';

export const RhineThemeConsole: React.FC = () => {
  const { settings, updateSettings } = useSettings();
  const { themeConsoleOpen, setThemeConsoleOpen, replayBootSplash, notify } = useUI();

  useEffect(() => {
    if (!themeConsoleOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setThemeConsoleOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [themeConsoleOpen, setThemeConsoleOpen]);

  if (!themeConsoleOpen) return null;

  return (
    <>
      {/* Transparent outside-click scrim */}
      <div
        className="fixed inset-0 z-40"
        onClick={() => setThemeConsoleOpen(false)}
        aria-hidden="true"
      />

      {/* Floating Right-Side Theme & Boot Console */}
      <aside
        role="dialog"
        aria-label="莱茵生命主题与启动动画控制台"
        className="db-card rhine-anim-slide-up fixed top-[62px] right-3 z-50 max-h-[calc(100vh-80px)] w-[min(360px,calc(100vw-24px))] overflow-y-auto shadow-[var(--shadow-lg)] sm:right-5"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div className="rhine-stripe" />

        {/* Header */}
        <div
          className="flex items-start justify-between gap-2 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <div>
            <div className="font-mono-code text-xs font-bold tracking-[0.12em]">
              RHINE LAB - DRILLBENCH
            </div>
            <div className="rhine-micro mt-0.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
              PERSONAL THEME &amp; BOOT CONSOLE
            </div>
          </div>
          <button
            type="button"
            onClick={() => setThemeConsoleOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-[2px] border transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            aria-label="关闭控制台"
          >
            <X size={14} />
          </button>
        </div>

        <div className="space-y-4 p-4 text-xs">
          {/* APPEARANCE Section */}
          <section className="space-y-3">
            <div className="rhine-micro flex items-center gap-2" style={{ color: 'var(--accent)' }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
              APPEARANCE // 外观主题
            </div>

            {/* 5 Accent Color Swatches */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <span>主题主色</span>
                <span className="font-mono-code text-[10px]" style={{ color: 'var(--accent)' }}>
                  {RHINE_ACCENT_PRESETS.find((p) => p.id === settings.accentColor)?.label}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {RHINE_ACCENT_PRESETS.map((preset) => {
                  const swatch = settings.theme === 'dark' ? preset.swatchDark : preset.swatchLight;
                  const active = settings.accentColor === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateSettings({ accentColor: preset.id })}
                      className="flex flex-col items-center gap-1 rounded-[2px] border p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
                      style={{
                        borderColor: active ? swatch : 'var(--border)',
                        background: active ? 'var(--bg-elevated)' : 'transparent',
                      }}
                      title={`${preset.label} (${preset.enLabel})`}
                    >
                      <span
                        className="h-4 w-full rounded-[1px]"
                        style={{ background: swatch }}
                      />
                      <span className="text-[9px]" style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                        {preset.label.slice(0, 2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Light / Dark Mode Switch */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'light' })}
                className="flex items-center justify-center gap-1.5 rounded-[2px] border py-1.5 text-xs font-medium transition-colors"
                style={{
                  borderColor: settings.theme === 'light' ? 'var(--accent)' : 'var(--border)',
                  background: settings.theme === 'light' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  color: settings.theme === 'light' ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Sun size={13} /> 实验室白
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'dark' })}
                className="flex items-center justify-center gap-1.5 rounded-[2px] border py-1.5 text-xs font-medium transition-colors"
                style={{
                  borderColor: settings.theme === 'dark' ? 'var(--accent)' : 'var(--border)',
                  background: settings.theme === 'dark' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  color: settings.theme === 'dark' ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Moon size={13} /> 孤星暗室
              </button>
            </div>

            {/* Background Pattern Selector */}
            <div>
              <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                背景测绘样式
              </label>
              <select
                value={settings.bgPattern}
                onChange={(e) => updateSettings({ bgPattern: e.target.value as RhineBgPattern })}
                className="db-input w-full px-2.5 py-1.5 text-xs"
              >
                {RHINE_BG_PATTERNS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} · {p.description}
                  </option>
                ))}
              </select>
            </div>

            {/* Watermark & Glow toggles */}
            <div className="space-y-2 rounded-[2px] border p-2.5" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}>
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>底部建筑水印 (DRILLBENCH)</span>
                <input
                  type="checkbox"
                  checked={settings.showWatermark}
                  onChange={(e) => updateSettings({ showWatermark: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>主题环境光晕</span>
                <input
                  type="checkbox"
                  checked={settings.showAmbientGlow}
                  onChange={(e) => updateSettings({ showAmbientGlow: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>全站赛博朋克 OVERDRIVE 风格（所有页面统一）</span>
                <input
                  type="checkbox"
                  checked={settings.cyberPracticeMode}
                  onChange={(e) => updateSettings({ cyberPracticeMode: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>赛博朋克合成音效（连击升调 / 过载 / 报错）</span>
                <input
                  type="checkbox"
                  checked={settings.cyberSoundEnabled}
                  onChange={(e) => updateSettings({ cyberSoundEnabled: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
              </label>
              {settings.cyberPracticeMode && (
                <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>特效强度（省电/性能）</span>
                    <span className="font-mono-code text-[10px]" style={{ color: 'var(--info)' }}>
                      {CYBER_INTENSITY_MODES.find((m) => m.id === settings.cyberIntensity)?.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CYBER_INTENSITY_MODES.map((m) => {
                      const active = settings.cyberIntensity === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateSettings({ cyberIntensity: m.id })}
                          className="rounded-[2px] border py-1 text-[11px] font-semibold transition-colors"
                          style={{
                            borderColor: active ? 'var(--info)' : 'var(--border)',
                            background: active ? 'var(--info-soft)' : 'var(--bg-surface)',
                            color: active ? 'var(--info)' : 'var(--text-secondary)',
                          }}
                          title={m.description}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* STARTUP SPLASH Section */}
          <section className="space-y-3 border-t pt-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="rhine-micro flex items-center gap-2" style={{ color: 'var(--accent)' }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
              STARTUP SPLASH // 启动动画
            </div>

            <div>
              <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                启动动画风格
              </label>
              <select
                value={settings.bootSplashStyle}
                onChange={(e) => updateSettings({ bootSplashStyle: e.target.value as BootSplashStyle })}
                className="db-input w-full px-2.5 py-1.5 text-xs"
              >
                {BOOT_SPLASH_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} · {s.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                启动动画播放策略
              </label>
              <select
                value={settings.bootSplashMode}
                onChange={(e) => updateSettings({ bootSplashMode: e.target.value as BootSplashMode })}
                className="db-input w-full px-2.5 py-1.5 text-xs"
              >
                {BOOT_SPLASH_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {m.description}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  操作员代号
                </label>
                <input
                  value={settings.operatorName}
                  maxLength={32}
                  onChange={(e) => updateSettings({ operatorName: e.target.value })}
                  placeholder="RESEARCHER"
                  className="db-input font-mono-code w-full px-2 py-1 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  实验室编号
                </label>
                <input
                  value={settings.operatorId}
                  maxLength={16}
                  onChange={(e) => updateSettings({ operatorId: e.target.value })}
                  placeholder="LAB-01"
                  className="db-input font-mono-code w-full px-2 py-1 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                欢迎副标题
              </label>
              <input
                value={settings.welcomeSubtitle}
                maxLength={48}
                onChange={(e) => updateSettings({ welcomeSubtitle: e.target.value })}
                placeholder="INTERNAL TERMINAL"
                className="db-input font-mono-code w-full px-2 py-1 text-xs"
              />
            </div>

            <label
              className="flex cursor-pointer items-center justify-between gap-2 rounded-[2px] border px-2.5 py-2"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                {settings.bootSoundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                启动合成音效（轻柔脉冲）
              </span>
              <input
                type="checkbox"
                checked={settings.bootSoundEnabled}
                onChange={(e) => updateSettings({ bootSoundEnabled: e.target.checked })}
                className="h-3.5 w-3.5 accent-[var(--accent)]"
              />
            </label>
          </section>

          {/* Footer Buttons */}
          <div
            className="flex items-center gap-2 border-t pt-3.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => {
                setThemeConsoleOpen(false);
                replayBootSplash();
              }}
              className="db-btn-primary flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs"
            >
              <Play size={13} /> 预览启动动画
            </button>
            <button
              type="button"
              onClick={() => {
                updateSettings(resetAppearancePatch());
                notify('已重置为莱茵生命默认外观', 'info');
              }}
              className="db-btn-ghost flex items-center gap-1 px-2.5 py-2 text-xs"
              title="仅重置外观与启动动画配置，不影响题库与历史"
            >
              <RotateCcw size={13} /> 重置默认
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
