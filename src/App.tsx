import React, { Suspense, useState } from 'react';
import { AlertCircle, CheckCircle2, CloudDownload, Download, Info, X } from 'lucide-react';
import { useBank, useProgress, useSettings, useUI } from './store/AppContext';
import { TopNav } from './components/layout/TopNav';
import { RhineBackdrop } from './components/theme/RhineBackdrop';
import { RhineBootSplash } from './components/theme/RhineBootSplash';
import { CyberOverdriveOverlay } from './components/practice/CyberOverdriveOverlay';
import { DashboardPage } from './pages/DashboardPage';
import { formatDateTime } from './lib/utils';

const BankPage = React.lazy(() =>
  import('./pages/BankPage').then((m) => ({ default: m.BankPage })),
);
const PracticePage = React.lazy(() =>
  import('./pages/PracticePage').then((m) => ({ default: m.PracticePage })),
);
const ExamPage = React.lazy(() =>
  import('./pages/ExamPage').then((m) => ({ default: m.ExamPage })),
);
const ReviewPage = React.lazy(() =>
  import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })),
);
const RecitePage = React.lazy(() =>
  import('./pages/RecitePage').then((m) => ({ default: m.RecitePage })),
);
const WrongBookPage = React.lazy(() =>
  import('./pages/WrongBookPage').then((m) => ({ default: m.WrongBookPage })),
);
const FavoritesPage = React.lazy(() =>
  import('./pages/FavoritesPage').then((m) => ({ default: m.FavoritesPage })),
);
const HistoryPage = React.lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage })),
);

const ImportModal = React.lazy(() =>
  import('./components/import/ImportModal').then((m) => ({ default: m.ImportModal })),
);
const QuestionEditorModal = React.lazy(() =>
  import('./components/import/QuestionEditorModal').then((m) => ({ default: m.QuestionEditorModal })),
);
const QuickSearchModal = React.lazy(() =>
  import('./components/common/QuickSearchModal').then((m) => ({ default: m.QuickSearchModal })),
);
const ShortcutsModal = React.lazy(() =>
  import('./components/common/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal })),
);
const SettingsModal = React.lazy(() =>
  import('./components/common/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const GeminiModal = React.lazy(() =>
  import('./components/common/GeminiModal').then((m) => ({ default: m.GeminiModal })),
);
const RhineThemeConsole = React.lazy(() =>
  import('./components/theme/RhineThemeConsole').then((m) => ({ default: m.RhineThemeConsole })),
);

const PageFallback: React.FC = () => (
  <div
    className="flex min-h-[42vh] flex-col items-center justify-center gap-2 text-xs"
    style={{ color: 'var(--text-muted)' }}
  >
    <div className="rhine-micro" style={{ color: 'var(--accent)' }}>
      LOADING MODULE
    </div>
    <div>正在按需载入模块...</div>
  </div>
);

const ModalHost: React.FC = () => {
  const {
    importOpen,
    editorOpen,
    searchOpen,
    shortcutsOpen,
    settingsOpen,
    geminiContext,
    themeConsoleOpen,
  } = useUI();

  return (
    <Suspense fallback={null}>
      {importOpen && <ImportModal />}
      {editorOpen && <QuestionEditorModal />}
      {searchOpen && <QuickSearchModal />}
      {shortcutsOpen && <ShortcutsModal />}
      {settingsOpen && <SettingsModal />}
      {geminiContext && <GeminiModal />}
      {themeConsoleOpen && <RhineThemeConsole />}
    </Suspense>
  );
};

const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useUI();
  if (toasts.length === 0) return null;

  return (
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
  );
};

const StatusBanners: React.FC = () => {
  const { settings } = useSettings();
  const { setSettingsOpen, cloudUpdateAvailable, dismissCloudUpdate } = useUI();
  const { backupOverdue, exportFullBackup, pullCloudBackup } = useProgress();
  const [pullingUpdate, setPullingUpdate] = useState(false);

  const [backupBannerDismissed, setBackupBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('drillbench_backup_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  return (
    <>
      {cloudUpdateAvailable && (
        <div
          className="relative z-30 border-b px-3 py-1.5 text-xs sm:px-5"
          style={{
            borderColor: 'var(--info)',
            background: settings.cyberPracticeMode
              ? 'rgba(8, 18, 34, 0.96)'
              : 'var(--info-soft)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudDownload size={14} style={{ color: 'var(--info)', flexShrink: 0 }} />
              <span>
                检测到云端有更新的备份：{cloudUpdateAvailable.description}（
                {formatDateTime(cloudUpdateAvailable.updatedAt)}）
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pullingUpdate}
                onClick={async () => {
                  setPullingUpdate(true);
                  await pullCloudBackup({
                    gistId: cloudUpdateAvailable.gistId,
                    mode: 'merge',
                  });
                  setPullingUpdate(false);
                }}
                className="flex items-center gap-1 rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  borderColor: 'var(--info)',
                  background: 'var(--info)',
                  color: '#050811',
                }}
              >
                <CloudDownload size={11} />
                {pullingUpdate ? '正在合并…' : '一键拉取并合并'}
              </button>
              <button
                type="button"
                onClick={dismissCloudUpdate}
                className="rounded-[2px] border px-2 py-0.5 text-[11px]"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              >
                稍后
              </button>
            </div>
          </div>
        </div>
      )}

      {backupOverdue && !backupBannerDismissed && !cloudUpdateAvailable && (
        <div
          className="relative z-30 border-b px-3 py-1.5 text-xs sm:px-5"
          style={{
            borderColor: 'var(--accent)',
            background: settings.cyberPracticeMode
              ? 'rgba(14, 18, 30, 0.96)'
              : 'var(--accent-soft)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span>
                {settings.lastBackupAt > 0
                  ? `已超过 ${settings.backupReminderDays} 天未备份本地刷题数据，建议及时备份防丢失`
                  : '检测到本地已有刷题数据，建议立即备份一次（支持 JSON 或 GitHub 私有云）'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportFullBackup}
                className="flex items-center gap-1 rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <Download size={11} /> 导出 JSON
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="rounded-[2px] border px-2.5 py-0.5 text-[11px] font-medium"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              >
                云备份设置
              </button>
              <button
                type="button"
                onClick={() => {
                  setBackupBannerDismissed(true);
                  try {
                    sessionStorage.setItem('drillbench_backup_banner_dismissed', '1');
                  } catch {
                    // ignore
                  }
                }}
                className="p-0.5"
                style={{ color: 'var(--text-muted)' }}
                aria-label="本次关闭备份提醒"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const App: React.FC = () => {
  const { settings } = useSettings();
  const { ready, questions } = useBank();
  const { records } = useProgress();
  const { activeView, bootSplashOpen, dismissBootSplash } = useUI();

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

  const cyberActive = Boolean(settings.cyberPracticeMode);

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
        <StatusBanners />

        <main
          className={
            activeView === 'dashboard'
              ? 'flex w-full flex-1 flex-col lg:h-[calc(100vh-57px)] lg:overflow-hidden'
              : 'mx-auto w-full max-w-[1480px] flex-1 px-3 py-5 sm:px-5'
          }
        >
          <Suspense fallback={<PageFallback />}>
            {activeView === 'dashboard' && <DashboardPage />}
            {activeView === 'bank' && <BankPage />}
            {activeView === 'practice' && <PracticePage />}
            {activeView === 'exam' && <ExamPage />}
            {activeView === 'review' && <ReviewPage />}
            {activeView === 'recite' && <RecitePage />}
            {activeView === 'wrong' && <WrongBookPage />}
            {activeView === 'favorites' && <FavoritesPage />}
            {activeView === 'history' && <HistoryPage />}
          </Suspense>
        </main>

        {activeView !== 'dashboard' && (
          <footer
            className="border-t px-4 py-3 text-center"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
          >
            <div className="rhine-micro mx-auto max-w-[1480px]" style={{ color: 'var(--text-muted)' }}>
              {cyberActive
                ? `NETRUNNER TERMINAL // ${settings.operatorId || 'LAB-01'} · NIGHT CITY OVERDRIVE · LOCAL INDEXEDDB`
                : `RHINE LAB RESEARCH TERMINAL // ${settings.operatorId || 'LAB-01'} · DRILLBENCH ENGINE · LOCAL INDEXEDDB`}
            </div>
          </footer>
        )}
      </div>

      <ModalHost />

      <RhineBootSplash
        open={bootSplashOpen}
        onComplete={dismissBootSplash}
        theme={settings.theme}
        cyberMode={cyberActive}
        styleVariant={settings.bootSplashStyle}
        operatorName={settings.operatorName}
        operatorId={settings.operatorId}
        welcomeSubtitle={settings.welcomeSubtitle}
        questionCount={questions.length}
        recordCount={records.length}
        soundEnabled={settings.bootSoundEnabled}
      />

      <ToastStack />
    </div>
  );
};
