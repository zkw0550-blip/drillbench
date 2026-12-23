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
  const { ready, activeView, toasts, dismissToast } = useApp();

  if (!ready) {
    return (
      <div
        className="flex min-h-screen items-center justify-center text-sm"
        style={{ background: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
      >
        正在初始化本地题库工作台...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col" style={{ background: 'var(--bg-canvas)' }}>
      <TopNav />

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-3 py-5 sm:px-5">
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

      {/* Global Modals */}
      <ImportModal />
      <QuestionEditorModal />
      <QuickSearchModal />
      <ShortcutsModal />
      <SettingsModal />
      <GeminiModal />
      <SyncModal />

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
                className="pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs shadow-lg"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: color,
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
