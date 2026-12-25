import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from './store/AppContext';
import { TopNav } from './components/layout/TopNav';
import { ImportModal } from './components/import/ImportModal';
import { QuestionEditorModal } from './components/import/QuestionEditorModal';
import { QuickSearchModal } from './components/common/QuickSearchModal';
import { ShortcutsModal } from './components/common/ShortcutsModal';
import { SettingsModal } from './components/common/SettingsModal';
import { GeminiModal } from './components/common/GeminiModal';
import { SyncModal } from './components/common/SyncModal';
import { RhineBackdrop } from './components/theme/RhineBackdrop';
import { RhineBootSplash } from './components/theme/RhineBootSplash';
import { RhineThemeConsole } from './components/theme/RhineThemeConsole';
import { CyberOverdriveOverlay } from './components/practice/CyberOverdriveOverlay';
import { DashboardPage } from './pages/DashboardPage';
import { BankPage } from './pages/BankPage';
import { PracticePage } from './pages/PracticePage';
import { ExamPage } from './pages/ExamPage';
import { ReviewPage } from './pages/ReviewPage';
import { RecitePage } from './pages/RecitePage';
import { WrongBookPage } from './pages/WrongBookPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HistoryPage } from './pages/HistoryPage';

export const App: React.FC = () => {
  const {
    ready,
    activeView,
    toasts,
    dismissToast,
    settings,
    questions,
    records,
    bootSplashOpen,
    dismissBootSplash,
  } = useApp();

  if (!ready) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-2 text-xs"
        style={{ background: 'transparent', color: 'var(--text-secondary)' }}
      >
        <div className="rhine-micro" style={{ color: 'var(--accent)' }}>
          RHINE LAB // INITIALIZING
        </div>
        <div>正在初始化本地研习终端...</div>
      </div>
    );
  }

  const isDrillView =
    activeView === 'practice' ||
    activeView === 'exam' ||
    activeView === 'review' ||
    activeView === 'recite';
  const cyberActive = Boolean(settings.cyberPracticeMode && isDrillView);

  return (
    <div
      data-cyber={cyberActive ? 'on' : 'off'}
      className="relative flex min-h-screen flex-col"
      style={{
        background: cyberActive ? 'var(--bg-canvas)' : 'transparent',
        color: 'var(--text-primary)',
      }}
    >
      <RhineBackdrop />
      {cyberActive && <CyberOverdriveOverlay />}

      <div className="relative z-10 flex min-h-screen flex-col">
        <TopNav />

        <main
          className={
            activeView === 'dashboard'
              ? 'flex w-full flex-1 flex-col lg:h-[calc(100vh-57px)] lg:overflow-hidden'
              : 'mx-auto w-full max-w-[1480px] flex-1 px-3 py-5 sm:px-5'
          }
        >
          {activeView === 'dashboard' && <DashboardPage />}
          {activeView === 'bank' && <BankPage />}
          {activeView === 'practice' && <PracticePage />}
          {activeView === 'exam' && <ExamPage />}
          {activeView === 'review' && <ReviewPage />}
          {activeView === 'recite' && <RecitePage />}
          {activeView === 'wrong' && <WrongBookPage />}
          {activeView === 'favorites' && <FavoritesPage />}
          {activeView === 'history' && <HistoryPage />}
        </main>

        {activeView !== 'dashboard' && (
          <footer
            className="border-t px-4 py-3 text-center"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
          >
            <div className="rhine-micro mx-auto max-w-[1480px]" style={{ color: 'var(--text-muted)' }}>
              {cyberActive
                ? `NETRUNNER DRILL TERMINAL // ${settings.operatorId || 'LAB-01'} · NEURAL SYNC ACTIVE · LOCAL INDEXEDDB`
                : `RHINE LAB RESEARCH TERMINAL // ${settings.operatorId || 'LAB-01'} · DRILLBENCH ENGINE · LOCAL INDEXEDDB`}
            </div>
          </footer>
        )}
      </div>

      {/* Global Modals & Theme Console */}
      <ImportModal />
      <QuestionEditorModal />
      <QuickSearchModal />
      <ShortcutsModal />
      <SettingsModal />
      <GeminiModal />
      <SyncModal />
      <RhineThemeConsole />

      {/* Rhine OS Boot Splash Overlay */}
      <RhineBootSplash
        open={bootSplashOpen}
        onComplete={dismissBootSplash}
        theme={settings.theme}
        styleVariant={settings.bootSplashStyle}
        operatorName={settings.operatorName}
        operatorId={settings.operatorId}
        welcomeSubtitle={settings.welcomeSubtitle}
        questionCount={questions.length}
        recordCount={records.length}
        soundEnabled={settings.bootSoundEnabled}
      />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex max-w-sm flex-col gap-2">
          {toasts.map((t) => {
            const color =
              t.tone === 'success'
                ? 'var(--success)'
                : t.tone === 'error'
                  ? 'var(--hard)'
                  : t.tone === 'warning'
                    ? 'var(--medium)'
                    : 'var(--info)';
            const Icon =
              t.tone === 'success'
                ? CheckCircle2
                : t.tone === 'error' || t.tone === 'warning'
                  ? AlertCircle
                  : Info;
            return (
              <div
                key={t.id}
                className="pointer-events-auto flex items-center gap-2.5 rounded-[3px] border border-l-[3px] px-3.5 py-2.5 text-xs shadow-lg"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border)',
                  borderLeftColor: color,
                  color: 'var(--text-primary)',
                }}
              >
                <Icon size={15} style={{ color, flexShrink: 0 }} />
                <span className="flex-1">{t.text}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
