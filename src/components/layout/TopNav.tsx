import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  Cpu,
  Database,
  FileUp,
  History,
  Keyboard,
  LayoutDashboard,
  Menu,
  Moon,
  PenLine,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Star,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type { AppView } from '../../types';
import { useApp } from '../../store/AppContext';
import { cn } from '../../lib/utils';

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  badge?: number;
  badgeColor?: string;
}

export const TopNav: React.FC = () => {
  const {
    activeView,
    setActiveView,
    dueQuestionIds,
    wrongCount,
    todayActivity,
    settings,
    updateSettings,
    notify,
    toggleTheme,
    setImportOpen,
    setSearchOpen,
    setShortcutsOpen,
    setSettingsOpen,
    themeConsoleOpen,
    setThemeConsoleOpen,
    setSyncModalOpen,
    syncConnected,
    backupOverdue,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [clock, setClock] = useState(() => {
    const now = new Date();
    return {
      hm: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      ss: String(now.getSeconds()).padStart(2, '0'),
    };
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setClock({
        hm: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        ss: String(now.getSeconds()).padStart(2, '0'),
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const navItems: NavItem[] = [
    { id: 'dashboard', label: '仪表盘', icon: LayoutDashboard },
    { id: 'bank', label: '题库', icon: Database },
    { id: 'practice', label: '刷题', icon: PenLine },
    { id: 'exam', label: '模拟考', icon: Timer },
    {
      id: 'review',
      label: '复习',
      icon: BrainCircuit,
      badge: dueQuestionIds.length,
      badgeColor: 'var(--accent)',
    },
    { id: 'recite', label: '背题', icon: BookOpen },
    {
      id: 'wrong',
      label: '错题本',
      icon: AlertTriangle,
      badge: wrongCount,
      badgeColor: 'var(--hard)',
    },
    { id: 'favorites', label: '收藏', icon: Star },
    { id: 'history', label: '历史', icon: History },
  ];

  const handleNav = (id: AppView) => {
    setActiveView(id);
    setMobileMenuOpen(false);
  };

  const goalPct = Math.min(100, Math.round((todayActivity.attempts / Math.max(1, settings.dailyGoal)) * 100));
  const goalSegments = 6;
  const litGoalSegments = Math.min(
    goalSegments,
    Math.ceil((todayActivity.attempts / Math.max(1, settings.dailyGoal)) * goalSegments),
  );

  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="rhine-stripe" />
      <div className="mx-auto flex h-[54px] max-w-[1480px] items-center justify-between gap-2 px-3 sm:px-5">
        {/* Left: Brand + Desktop Nav */}
        <div className="flex min-w-0 items-center gap-1 lg:gap-2">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="mr-2 flex shrink-0 items-center gap-2 rounded-[3px] px-1 py-1 transition-opacity hover:opacity-85"
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-[2px]"
              style={{
                background: settings.cyberPracticeMode ? '#070d1c' : '#171a1f',
                border: '1px solid var(--border-strong)',
                boxShadow: settings.cyberPracticeMode
                  ? '0 0 12px rgba(0, 240, 255, 0.35)'
                  : undefined,
              }}
            >
              <svg width="20" height="20" viewBox="0 0 128 128" fill="none" aria-hidden="true">
                <circle cx="64" cy="64" r="46" stroke="#faf9f5" strokeWidth="4" strokeOpacity="0.34" />
                <circle cx="64" cy="64" r="38" stroke="#faf9f5" strokeWidth="5" strokeOpacity="0.86" />
                <line x1="64" y1="8" x2="64" y2="24" stroke="#faf9f5" strokeWidth="4" strokeOpacity="0.7" />
                <line x1="64" y1="104" x2="64" y2="120" stroke="#faf9f5" strokeWidth="4" strokeOpacity="0.7" />
                <line x1="8" y1="64" x2="24" y2="64" stroke="#faf9f5" strokeWidth="4" strokeOpacity="0.7" />
                <line x1="104" y1="64" x2="120" y2="64" stroke="#faf9f5" strokeWidth="4" strokeOpacity="0.7" />
                <polyline points="52,44 40,64 52,84 76,84 88,64 76,44" stroke="#faf9f5" strokeWidth="6" strokeLinejoin="miter" />
                <rect x="55" y="55" width="18" height="18" fill="var(--accent)" />
              </svg>
            </span>
            <span className="flex flex-col items-start leading-none">
              <span className="flex items-center gap-1.5">
                <span className="rhine-badge-dark px-1.5 py-[1px] text-[8px]">
                  {settings.cyberPracticeMode ? 'CYBER' : 'RHINE'}
                </span>
                <span className="font-mono-code text-sm font-bold tracking-tight">
                  Drill<span className="rhine-dot-period">Bench</span>
                </span>
              </span>
              <span className="rhine-micro mt-0.5 hidden text-[8px] sm:block" style={{ color: 'var(--text-muted)' }}>
                {settings.cyberPracticeMode ? 'NIGHT CITY // CYBER OS' : 'PERSONAL TERMINAL / 01'}
              </span>
            </span>
          </button>

          <nav className="hidden items-center gap-0.5 2xl:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={cn(
                    'relative flex items-center gap-1.5 rounded-[1px] px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap',
                  )}
                  style={{
                    color: isActive ? 'var(--ink-invert-fg)' : 'var(--text-secondary)',
                    background: isActive ? 'var(--ink-invert-bg)' : 'transparent',
                  }}
                >
                  <Icon size={13} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className="rounded-[1px] px-1 py-[1px] text-[10px] font-bold leading-tight"
                      style={{
                        background: item.badgeColor,
                        color: item.badgeColor === 'var(--hard)' ? '#fff' : 'var(--accent-fg)',
                      }}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                  {isActive && (
                    <span
                      className="absolute right-0 -bottom-[9px] left-0 h-[2px]"
                      style={{ background: 'var(--accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Daily Goal 6-Dash Segmented Pill */}
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            title={`今日刷题目标 ${todayActivity.attempts}/${settings.dailyGoal} (${goalPct}%)`}
            className="hidden items-center gap-2 rounded-[1px] border px-2.5 py-1 text-xs lg:flex"
            style={{
              borderColor: 'var(--border)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="font-mono-code text-[11px] font-bold" style={{ color: goalPct >= 100 ? 'var(--rhine-lime)' : 'var(--text-primary)' }}>
              {todayActivity.attempts}/{settings.dailyGoal}
            </span>
            <span className="flex items-center gap-[3px]">
              {Array.from({ length: goalSegments }, (_, idx) => (
                <span
                  key={idx}
                  className="h-[4px] w-[7px]"
                  style={{
                    background: idx < litGoalSegments ? 'var(--rhine-lime)' : 'var(--border)',
                  }}
                />
              ))}
            </span>
          </button>

          {/* Live Digital Telemetry Clock + ON indicator */}
          <div
            className="hidden items-center gap-2 border-l pl-2.5 xl:flex"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span className="flex items-baseline gap-0.5 font-mono-code leading-none" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {clock.hm}
              </span>
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {clock.ss}
              </span>
            </span>
            <span className="flex items-center gap-1 rounded-[1px] border px-1 py-0.5 font-mono-code text-[9px] font-bold" style={{ borderColor: 'var(--rhine-lime)', background: 'var(--rhine-lime-soft)', color: 'var(--rhine-lime)' }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--rhine-lime)' }} />
              ON
            </span>
          </div>

          {/* Tablet / AGY Sync Button (only when connected to local sync server) */}
          {syncConnected && (
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border px-2 text-xs transition-colors hover:bg-[var(--bg-hover)] sm:px-2.5"
              style={{
                borderColor: 'var(--easy)',
                color: 'var(--text-secondary)',
              }}
              title="平板局域网访问与 Antigravity 实时同步"
            >
              <Smartphone size={14} />
              <span className="hidden lg:inline">平板 / AGY</span>
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: 'var(--success)' }}
              />
            </button>
          )}

          {/* Search button */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border px-2 text-xs transition-colors hover:bg-[var(--bg-hover)] sm:px-2.5"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            title="全局搜索题目 (Ctrl+K)"
          >
            <Search size={14} />
            <span className="hidden md:inline">搜索</span>
            <kbd className="hidden lg:inline-flex" style={{ height: '1.1rem', fontSize: '0.62rem' }}>
              ⌘K
            </kbd>
          </button>

          {/* Primary Import CTA */}
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="db-btn-primary flex h-8 items-center gap-1.5 px-2.5 text-xs sm:px-3"
          >
            <FileUp size={14} />
            <span className="hidden sm:inline">导入 PDF / 题库</span>
            <span className="sm:hidden">导入</span>
          </button>

          {/* Shortcuts */}
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="hidden h-8 w-8 items-center justify-center rounded-[3px] border transition-colors hover:bg-[var(--bg-hover)] md:flex"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            title="快捷键说明 (?)"
          >
            <Keyboard size={15} />
          </button>

          {/* Global 1-Click Cyber Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !settings.cyberPracticeMode;
              updateSettings({ cyberPracticeMode: next });
              notify(
                next ? '全站已切换至赛博朋克 OVERDRIVE 模式' : '全站已切换回莱茵实验室风格',
                'info',
              );
            }}
            className={cn(
              'flex h-8 items-center gap-1 rounded-[3px] border px-2 font-mono-code text-[11px] font-semibold transition-colors hover:bg-[var(--bg-hover)]',
              settings.cyberPracticeMode && 'cyber-hud-toggle-on',
            )}
            style={
              !settings.cyberPracticeMode
                ? { borderColor: 'var(--border)', color: 'var(--text-secondary)' }
                : undefined
            }
            title="一键切换全站赛博朋克 OVERDRIVE / 莱茵实验室风格"
          >
            <Cpu size={13} />
            <span className="hidden md:inline">CYBER</span>
          </button>

          {/* Rhine Theme & Boot Console */}
          <button
            type="button"
            onClick={() => setThemeConsoleOpen(!themeConsoleOpen)}
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: themeConsoleOpen ? 'var(--accent)' : 'var(--border)',
              background: themeConsoleOpen ? 'var(--accent-soft)' : 'transparent',
              color: themeConsoleOpen ? 'var(--accent)' : 'var(--text-secondary)',
            }}
            title="莱茵主题与启动动画控制台"
            aria-label="莱茵主题与启动动画控制台"
          >
            <SlidersHorizontal size={15} />
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            title={settings.theme === 'dark' ? '切换莱茵洁净白主题' : '切换孤星暗室主题'}
          >
            {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="relative flex h-8 w-8 items-center justify-center rounded-[3px] border transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: backupOverdue ? 'var(--accent)' : 'var(--border)', color: 'var(--text-secondary)' }}
            title={backupOverdue ? '设置与数据备份（建议及时备份！）' : '设置与数据备份'}
          >
            <Settings size={15} />
            {backupOverdue && (
              <span
                className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full"
                style={{ background: 'var(--accent)', boxShadow: '0 0 6px var(--accent)' }}
              />
            )}
          </button>

          {/* Mobile/Tablet menu button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border 2xl:hidden"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            aria-label="展开导航菜单"
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {/* Responsive Quick Nav Strip (visible below 2xl to prevent overlap on 1280px/tablets) */}
      <div
        className="border-t 2xl:hidden"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
      >
        <div className="flex items-center gap-1 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={`strip-${item.id}`}
                type="button"
                onClick={() => handleNav(item.id)}
                className="flex shrink-0 items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
                style={{
                  background: isActive ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  border: `1px solid ${isActive ? 'var(--accent)' : 'transparent'}`,
                }}
              >
                <Icon size={13} />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className="rounded-[2px] px-1 text-[10px] font-bold leading-tight"
                    style={{
                      background: item.badgeColor,
                      color: item.badgeColor === 'var(--hard)' ? '#fff' : 'var(--accent-fg)',
                    }}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tablet / Mobile Navigation Grid */}
      {mobileMenuOpen && (
        <div
          className="border-t px-3 py-3 2xl:hidden"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
        >
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className="flex items-center justify-center gap-1.5 rounded-[2px] border px-2 py-2 text-xs font-medium"
                  style={{
                    borderColor: isActive ? 'var(--accent)' : 'var(--border-subtle)',
                    background: isActive ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className="rounded-[2px] px-1 text-[10px] font-bold"
                      style={{
                        background: item.badgeColor,
                        color: item.badgeColor === 'var(--hard)' ? '#fff' : 'var(--accent-fg)',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
