import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BrainCircuit,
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
  Smartphone,
  Star,
  Sun,
  Terminal,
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
    toggleTheme,
    setImportOpen,
    setSearchOpen,
    setShortcutsOpen,
    setSettingsOpen,
    setSyncModalOpen,
    syncConnected,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto flex h-[54px] max-w-[1480px] items-center justify-between gap-2 px-3 sm:px-5">
        {/* Left: Brand + Desktop Nav */}
        <div className="flex min-w-0 items-center gap-1 lg:gap-2">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="mr-2 flex shrink-0 items-center gap-2 rounded-md px-1 py-1 transition-opacity hover:opacity-85"
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md font-bold"
              style={{ background: 'var(--accent)', color: '#111317' }}
            >
              <Terminal size={16} />
            </span>
            <span className="font-mono-code text-sm font-bold tracking-tight">
              Drill<span style={{ color: 'var(--accent)' }}>Bench</span>
            </span>
          </button>

          <nav className="hidden items-center gap-0.5 xl:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={cn(
                    'relative flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap',
                  )}
                  style={{
                    color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                    background: isActive ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className="rounded-full px-1.5 py-[1px] text-[10px] font-bold leading-tight text-[#111317]"
                      style={{
                        background: item.badgeColor,
                        color: item.badgeColor === 'var(--hard)' ? '#fff' : '#111317',
                      }}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                  {isActive && (
                    <span
                      className="absolute right-2 -bottom-[9px] left-2 h-[2px] rounded-full"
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
          {/* Daily Goal Pill */}
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            title="今日刷题目标"
            className="hidden items-center gap-2 rounded-full border px-2.5 py-1 text-xs lg:flex"
            style={{
              borderColor: 'var(--border)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="font-mono-code font-semibold" style={{ color: goalPct >= 100 ? 'var(--success)' : 'var(--text-primary)' }}>
              {todayActivity.attempts}/{settings.dailyGoal}
            </span>
            <span
              className="h-1.5 w-10 overflow-hidden rounded-full"
              style={{ background: 'var(--border)' }}
            >
              <span
                className="block h-full rounded-full transition-all duration-300"
                style={{
                  width: `${goalPct}%`,
                  background: goalPct >= 100 ? 'var(--success)' : 'var(--accent)',
                }}
              />
            </span>
          </button>

          {/* Tablet / AGY Sync Button (only when connected to local sync server) */}
          {syncConnected && (
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors hover:bg-[var(--bg-hover)] sm:px-2.5"
              style={{
                borderColor: 'rgba(44, 187, 93, 0.45)',
                color: 'var(--text-secondary)',
              }}
              title="平板局域网访问与 Antigravity 实时同步"
            >
              <Smartphone size={14} />
              <span className="hidden md:inline">平板 / AGY</span>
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
            className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            title="全局搜索题目 (Ctrl+K)"
          >
            <Search size={14} />
            <span className="hidden sm:inline">搜索</span>
            <kbd className="hidden md:inline-flex" style={{ height: '1.1rem', fontSize: '0.62rem' }}>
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
            className="hidden h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)] sm:flex"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            title="快捷键说明 (?)"
          >
            <Keyboard size={15} />
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            title={settings.theme === 'dark' ? '切换浅色主题' : '切换极客深色主题'}
          >
            {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            title="设置与数据备份"
          >
            <Settings size={15} />
          </button>

          {/* Mobile/Tablet menu button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-md border xl:hidden"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            aria-label="展开导航菜单"
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {/* Tablet / Split-screen Quick Nav Strip (visible below xl) */}
      <div
        className="border-t xl:hidden"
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
                className="flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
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
                    className="rounded-full px-1 text-[10px] font-bold leading-tight"
                    style={{
                      background: item.badgeColor,
                      color: item.badgeColor === 'var(--hard)' ? '#fff' : '#111317',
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
          className="border-t px-3 py-3 xl:hidden"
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
                  className="flex items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-xs font-medium"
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
                      className="rounded-full px-1 text-[10px] font-bold"
                      style={{
                        background: item.badgeColor,
                        color: item.badgeColor === 'var(--hard)' ? '#fff' : '#111317',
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
