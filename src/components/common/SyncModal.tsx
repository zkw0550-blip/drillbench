import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { buildAntigravityQuickCommand } from '../../lib/antigravitySync';
import { copyTextToClipboard } from '../../lib/gemini';
import { formatDateTime, formatRelativeTime } from '../../lib/utils';
import { Modal } from './Modal';

export const SyncModal: React.FC = () => {
  const {
    syncModalOpen,
    setSyncModalOpen,
    syncInfo,
    syncConnected,
    lastSyncedAt,
    questions,
    refreshSyncInfo,
    pushBankToServer,
    pullBankFromServer,
    notify,
  } = useApp();

  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<'push' | 'pull' | null>(null);
  const [confirmPull, setConfirmPull] = useState(false);

  useEffect(() => {
    if (syncModalOpen) {
      setConfirmPull(false);
      void refreshSyncInfo();
    }
  }, [syncModalOpen, refreshSyncInfo]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshSyncInfo();
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopy = async (text: string, msg: string) => {
    const ok = await copyTextToClipboard(text);
    notify(ok ? msg : '复制失败，请手动选中复制', ok ? 'success' : 'warning');
  };

  const handlePush = async () => {
    setBusyAction('push');
    try {
      await pushBankToServer();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePull = async () => {
    setBusyAction('pull');
    try {
      const ok = await pullBankFromServer();
      if (ok) setConfirmPull(false);
    } finally {
      setBusyAction(null);
    }
  };

  const quickCmd = buildAntigravityQuickCommand();

  return (
    <Modal
      open={syncModalOpen}
      onClose={() => {
        setSyncModalOpen(false);
        setConfirmPull(false);
      }}
      title={
        <div className="flex items-center gap-2">
          <Smartphone size={17} style={{ color: 'var(--accent)' }} />
          <span>平板局域网访问 & Antigravity 同步中心</span>
        </div>
      }
      subtitle="与电脑保持同一 Wi-Fi，即可在平板上刷题并让 Antigravity 直接读取当前题目"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        {/* Connection Status Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs"
          style={{
            borderColor: syncConnected ? 'var(--success)' : 'var(--medium)',
            background: syncConnected ? 'var(--success-soft)' : 'var(--medium-soft)',
          }}
        >
          <div className="flex items-center gap-2">
            {syncConnected ? (
              <Wifi size={15} style={{ color: 'var(--success)' }} />
            ) : (
              <WifiOff size={15} style={{ color: 'var(--medium)' }} />
            )}
            <span className="font-semibold" style={{ color: syncConnected ? 'var(--success)' : 'var(--medium)' }}>
              {syncConnected ? '已连接本机 DrillBench 同步服务' : '未检测到本机同步服务（静态/离线模式）'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px]"
            style={{ background: 'var(--bg-surface)' }}
          >
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : undefined} />
            刷新状态
          </button>
        </div>

        {/* Section 1: Tablet LAN URLs */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            1. 平板浏览器访问地址
          </h3>
          <div
            className="space-y-2.5 rounded-lg border p-4 text-xs"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            {syncInfo?.lanUrls && syncInfo.lanUrls.length > 0 ? (
              syncInfo.lanUrls.map((url) => (
                <div
                  key={url}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
                  style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
                >
                  <span className="font-mono-code text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                    {url}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(url, '已复制平板局域网访问地址')}
                    className="db-btn-primary flex items-center gap-1 px-3 py-1 text-xs"
                  >
                    <Copy size={12} /> 复制地址
                  </button>
                </div>
              ))
            ) : (
              <div style={{ color: 'var(--text-secondary)' }}>
                暂未获取到局域网 IP（请确认电脑已启动带 `--host 0.0.0.0` 的 DrillBench 服务并连接 Wi-Fi）。
              </div>
            )}
            <div className="space-y-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <div>• 平板与电脑需连接同一个局域网 Wi-Fi，用 Safari / Chrome 直接打开上述地址。</div>
              <div>• 若平板打不开，请在 Windows 防火墙允许 Node.js（或 TCP 端口 `5173`）通过**专用网络**。</div>
            </div>
          </div>
        </section>

        {/* Section 2: Current Question Sync for Antigravity */}
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            <Sparkles size={13} style={{ color: '#818cf8' }} />
            2. 当前题目实时同步给 Antigravity
          </h3>
          <div
            className="space-y-3 rounded-lg border p-4 text-xs"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span style={{ color: 'var(--text-secondary)' }}>
                同步文件路径：<code className="font-mono-code" style={{ color: 'var(--accent)' }}>.drillbench/current-question.md</code>
              </span>
              {lastSyncedAt && (
                <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--success)' }}>
                  <CheckCircle2 size={12} />
                  最近同步：{formatRelativeTime(lastSyncedAt)}
                </span>
              )}
            </div>

            {syncInfo?.currentQuestionSummary ? (
              <div
                className="rounded-md border px-3 py-2.5"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{syncInfo.currentQuestionSummary.subject}</span>
                  {syncInfo.currentQuestionSummary.clientLabel && (
                    <span className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-elevated)' }}>
                      来自 {syncInfo.currentQuestionSummary.clientLabel}
                    </span>
                  )}
                  <span>{formatDateTime(syncInfo.currentQuestionSummary.updatedAt)}</span>
                </div>
                <div className="truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  {syncInfo.currentQuestionSummary.stemPreview}
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)' }}>
                尚未同步题目。进入「刷题 / 背题 / 复习」打开任意一道题，或展开错题卡片，都会自动同步到此文件。
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                在 Antigravity 对话中发送以下指令即可直接读取当前题并回传解析：
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(quickCmd, '已复制给 Antigravity 的读取指令')}
                className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={{ borderColor: 'rgba(129, 140, 248, 0.5)', color: '#a5b4fc' }}
              >
                <Copy size={12} /> 复制读取指令
              </button>
            </div>
          </div>
        </section>

        {/* Section 3: PC <-> Tablet Bank Snapshot Sync */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            3. 电脑 ↔ 平板题库与进度同步
          </h3>
          <div
            className="space-y-3 rounded-lg border p-4 text-xs"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div
                className="rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>当前设备浏览器本地题库</div>
                <div className="mt-1 font-mono-code text-base font-bold">{questions.length} 题</div>
              </div>
              <div
                className="rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>电脑端已共享快照</div>
                <div className="mt-1 font-mono-code text-base font-bold" style={{ color: syncInfo?.snapshotMeta ? 'var(--success)' : 'var(--text-muted)' }}>
                  {syncInfo?.snapshotMeta ? `${syncInfo.snapshotMeta.questionCount} 题` : '暂无'}
                </div>
                {syncInfo?.snapshotMeta && (
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    更新于 {formatDateTime(syncInfo.snapshotMeta.updatedAt)}
                  </div>
                )}
              </div>
            </div>

            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              因浏览器 IndexedDB 按访问地址隔离，在电脑导入 PDF 题库后点击「上传」，再在平板点击「拉取」即可无缝共享全部题目、错题本、笔记与复习进度（自动剔除 API Key）。
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!syncConnected || busyAction !== null}
                onClick={() => void handlePush()}
                className="db-btn-primary flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <CloudUpload size={14} />
                {busyAction === 'push' ? '上传中...' : '上传本设备题库到电脑'}
              </button>

              {!confirmPull ? (
                <button
                  type="button"
                  disabled={!syncConnected || !syncInfo?.snapshotMeta || busyAction !== null}
                  onClick={() => setConfirmPull(true)}
                  className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs"
                >
                  <CloudDownload size={14} />
                  从电脑拉取覆盖本设备
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmPull(false)}
                    className="db-btn-ghost px-2.5 py-1.5 text-xs"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handlePull()}
                    className="rounded-md px-3 py-1.5 text-xs font-semibold text-white"
                    style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {busyAction === 'pull' ? '拉取中...' : '确认拉取并覆盖'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </Modal>
  );
};
