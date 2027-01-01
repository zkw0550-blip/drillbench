import React, { useMemo, useRef, useState } from 'react';
import { CloudDownload, CloudUpload, Download, RefreshCw, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { estimateStorageStats } from '../../lib/db';
import type { ReaderFontScale, ReaderLineHeight } from '../../types';
import { CLOUD_SYNC_VERSION, type CloudGistSummary } from '../../lib/cloudBackup';
import { GEMINI_MODEL_OPTIONS } from '../../lib/gemini';
import { formatBytes, formatDateTime } from '../../lib/utils';
import { Modal } from './Modal';

type SettingsTab = 'prefs' | 'ai' | 'demo' | 'data';

const SETTINGS_TABS: Array<{ id: SettingsTab; num: string; label: string }> = [
  { id: 'prefs', num: '01', label: '刷题偏好' },
  { id: 'ai', num: '02', label: 'AI 助教' },
  { id: 'demo', num: '03', label: '示例题库' },
  { id: 'data', num: '04', label: '数据管理' },
];

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    settings,
    updateSettings,
    questions,
    progressMap,
    records,
    dailyLogs,
    demoCount,
    clearDemoQuestions,
    restoreDemoQuestions,
    exportFullBackup,
    importFullBackup,
    listCloudBackups,
    pushCloudBackup,
    pullCloudBackup,
    cloudStatus,
    clearPracticeHistory,
    resetAllData,
    notify,
  } = useApp();

  const restoreFileRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('prefs');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [cloudBusy, setCloudBusy] = useState<'push' | 'pull' | 'list' | null>(null);
  const [confirmCloudPull, setConfirmCloudPull] = useState(false);
  const [cloudGists, setCloudGists] = useState<CloudGistSummary[] | null>(null);

  const storageStats = useMemo(
    () =>
      estimateStorageStats({
        questions,
        progress: Object.values(progressMap),
        records,
        dailyLogs: Object.values(dailyLogs),
      }),
    [questions, progressMap, records, dailyLogs],
  );

  const handleBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importFullBackup(text);
    } catch (err) {
      notify(err instanceof Error ? err.message : '恢复备份失败', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <Modal
      open={settingsOpen}
      onClose={() => {
        setSettingsOpen(false);
        setConfirmClearHistory(false);
        setConfirmReset(false);
      }}
      title="终端设置"
      subtitle="RHINE LAB SYSTEM CONFIGURATION · 所有数据本地存储于浏览器 IndexedDB"
      maxWidthClass="max-w-2xl"
      bodyClassName="p-0"
      footer={
        <button
          type="button"
          onClick={exportFullBackup}
          className="flex items-center gap-1.5 rounded-[1px] px-5 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
          style={{ background: 'var(--ink-invert-bg)', color: 'var(--ink-invert-fg)' }}
        >
          <Download size={13} /> 备份个人档案 (JSON)
        </button>
      }
    >
      <div>
        {/* 4-Tab Horizontal Bar (Rhine Terminal 2.0 Settings Style) */}
        <div
          className="grid grid-cols-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          {SETTINGS_TABS.map((tab, idx) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors"
                style={{
                  borderLeft: idx > 0 ? '1px solid var(--border)' : undefined,
                  background: active ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                  color: active ? 'var(--ink-invert-fg)' : 'var(--text-secondary)',
                }}
              >
                <span className="font-mono-code text-[10px] opacity-70">{tab.num}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-5 p-5">
          {/* 01 刷题偏好 */}
          {activeTab === 'prefs' && (
            <div className="space-y-4">
              <div className="rhine-micro flex items-center gap-2 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                <span>01 目标与错题规则</span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">每日刷题目标</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      用于顶部 6 段进度条与仪表盘归档矩阵达标判定
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={settings.dailyGoal}
                      onChange={(e) =>
                        updateSettings({ dailyGoal: Math.max(1, Math.min(500, Number(e.target.value) || 20)) })
                      }
                      className="db-input font-mono-code w-20 px-2.5 py-1.5 text-center text-sm"
                    />
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      题/天
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">错题自动移出规则</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      错题连续答对指定次数后自动移出错题本
                    </div>
                  </div>
                  <select
                    value={settings.autoRemoveWrongAfter}
                    onChange={(e) => updateSettings({ autoRemoveWrongAfter: Number(e.target.value) })}
                    className="db-input px-2.5 py-1.5 text-xs"
                  >
                    <option value={0}>仅手动移出</option>
                    <option value={1}>连对 1 次后移出</option>
                    <option value={2}>连对 2 次后移出</option>
                    <option value={3}>连对 3 次后移出</option>
                  </select>
                </div>
              </div>

              <div className="rhine-micro flex items-center gap-2 pt-1 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                <span>02 交互与历史策略</span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>

              <div className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">背题模式默认遮罩答案</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      开启后进入背题模式需按 Space 或点击才显示答案
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.reciteMaskByDefault}
                    onChange={(e) => updateSettings({ reciteMaskByDefault: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">开启快刷模式</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      单选/判断题按下答案即刻判分，无需点击确认按钮
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.fastPracticeMode}
                    onChange={(e) => updateSettings({ fastPracticeMode: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">快刷答对自动跳下一题</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      答对后短暂展示反馈并自动切题，答错则停留查看解析
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.fastAutoNextOnCorrect}
                    onChange={(e) => updateSettings({ fastAutoNextOnCorrect: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">保留既往作答记录</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      进入刷题时自动显示上次作答与解析，除非手动删除历史记录
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.preservePracticeHistory}
                    onChange={(e) => updateSettings({ preservePracticeHistory: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">启用刷题键盘快捷键</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      支持 A-F / 1-6 选答案、Enter 提交、J/K 切题等
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.shortcutsEnabled}
                    onChange={(e) => updateSettings({ shortcutsEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">平板 / 触屏左右滑动切题</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      刷题与复习页支持横向轻滑切换上一题 / 下一题，选项点击区已自动加大
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.swipeNavEnabled}
                    onChange={(e) => updateSettings({ swipeNavEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-medium">题目阅读字号</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      同时调节题干、选项与解析字号（刷题卡右上角 Aa 也可快速调节）
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'sm', label: '小' },
                        { id: 'md', label: '标准' },
                        { id: 'lg', label: '大' },
                        { id: 'xl', label: '特大' },
                      ] as Array<{ id: ReaderFontScale; label: string }>
                    ).map((opt) => {
                      const active = settings.readerFontScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettings({ readerFontScale: opt.id })}
                          className="rounded-[2px] border px-2.5 py-1 text-xs font-semibold transition-colors"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium">题目阅读行距</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      长时间刷题推荐选择「舒适」或「宽松」
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'compact', label: '紧凑' },
                        { id: 'normal', label: '舒适' },
                        { id: 'relaxed', label: '宽松' },
                      ] as Array<{ id: ReaderLineHeight; label: string }>
                    ).map((opt) => {
                      const active = settings.readerLineHeight === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettings({ readerLineHeight: opt.id })}
                          className="rounded-[2px] border px-2.5 py-1 text-xs font-semibold transition-colors"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 02 AI 助教 */}
          {activeTab === 'ai' && (
            <div className="space-y-4">
              <div className="rhine-micro flex items-center gap-2 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                <Sparkles size={12} style={{ color: 'var(--info)' }} />
                <span>01 Antigravity Good Learning / AI 解析配置</span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>

              <div className="flex items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="text-sm font-medium">点击「复制 Good Learning 提示词」按钮行为</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    默认一键复制适配 Antigravity 平板 good-learning skill 的分析提示词
                  </div>
                </div>
                <select
                  value={settings.geminiMode}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateSettings({
                      geminiMode:
                        v === 'web' ? 'web' : v === 'preview' ? 'preview' : 'good-learning',
                    });
                  }}
                  className="db-input px-2.5 py-1.5 text-xs"
                >
                  <option value="good-learning">一键复制 Antigravity Good Learning 提示词（推荐）</option>
                  <option value="preview">打开提示词预览 / Gemini API 面板</option>
                  <option value="web">一键复制并跳转 Gemini 网页版</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Gemini API Key（可选，仅存本机）
                  </label>
                  <input
                    type="password"
                    value={settings.geminiApiKey}
                    onChange={(e) => updateSettings({ geminiApiKey: e.target.value })}
                    placeholder="AIza..."
                    className="db-input font-mono-code w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                    模型名称
                  </label>
                  <input
                    list="settings-gemini-models"
                    value={settings.geminiModel}
                    onChange={(e) => updateSettings({ geminiModel: e.target.value })}
                    placeholder="gemini-2.5-flash"
                    className="db-input font-mono-code w-full px-2.5 py-1.5 text-xs"
                  />
                  <datalist id="settings-gemini-models">
                    {GEMINI_MODEL_OPTIONS.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                  自定义 API 地址（可选代理，留空用官方地址）
                </label>
                <input
                  value={settings.geminiBaseUrl}
                  onChange={(e) => updateSettings({ geminiBaseUrl: e.target.value })}
                  placeholder="https://generativelanguage.googleapis.com"
                  className="db-input font-mono-code w-full px-2.5 py-1.5 text-xs"
                />
                <div className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  导出全量备份 JSON 时会自动清空 API Key，避免密钥意外随备份外泄。
                </div>
              </div>
            </div>
          )}

          {/* 03 示例题库 */}
          {activeTab === 'demo' && (
            <div className="space-y-4">
              <div className="rhine-micro flex items-center gap-2 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                <span>01 内置示例档案</span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="text-sm font-medium">当前保留 {demoCount} 道示例题</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    不会影响你通过 PDF 或模板导入的自定义题库
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const n = await restoreDemoQuestions();
                      notify(n > 0 ? `已恢复 ${n} 道示例题` : '示例题已全部存在', n > 0 ? 'success' : 'info');
                    }}
                    className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  >
                    <RotateCcw size={13} /> 恢复示例
                  </button>
                  <button
                    type="button"
                    disabled={demoCount === 0}
                    onClick={clearDemoQuestions}
                    className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
                    style={{ color: demoCount > 0 ? 'var(--hard)' : undefined }}
                  >
                    <Trash2 size={13} /> 清空示例
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 04 数据管理 (matching screenshot 04 数据管理 layout) */}
          {activeTab === 'data' && (
            <div className="space-y-4">
              <div className="rhine-micro flex items-center gap-2 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                <span>01 存储位置与占用</span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>
              <div className="flex items-center justify-between gap-3 border-b pb-3 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                    浏览器本地 IndexedDB
                  </div>
                  <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    题目 {storageStats.questionCount} 道 · 答卷记录 {storageStats.recordCount} 份
                  </div>
                </div>
                <span className="font-mono-code font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  约 {formatBytes(storageStats.approxBytes)}
                </span>
              </div>

              <div className="rhine-micro flex items-center gap-2 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                <span>02 完整存档备份</span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <div>包含题库、作答进度、错题本、错因标签、对照卡、笔记和历史答卷。</div>
                  <div className="mt-1 font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    上次备份：{settings.lastBackupAt > 0 ? formatDateTime(settings.lastBackupAt) : '尚未备份'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={settings.backupReminderDays}
                    onChange={(e) => updateSettings({ backupReminderDays: Number(e.target.value) })}
                    className="db-input px-2 py-1.5 text-xs"
                    title="定期备份提醒周期"
                  >
                    <option value={0}>关闭提醒</option>
                    <option value={3}>每 3 天提醒</option>
                    <option value={7}>每 7 天提醒</option>
                    <option value={14}>每 14 天提醒</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => restoreFileRef.current?.click()}
                    className="db-btn-ghost flex items-center gap-1 px-3 py-1.5 text-xs"
                  >
                    <Upload size={13} /> 导入
                  </button>
                  <button
                    type="button"
                    onClick={exportFullBackup}
                    className="db-btn-ghost flex items-center gap-1 px-3 py-1.5 text-xs"
                  >
                    <Download size={13} /> 导出
                  </button>
                  <input
                    ref={restoreFileRef}
                    type="file"
                    accept=".json"
                    onChange={handleBackupFile}
                    className="hidden"
                  />
                </div>
              </div>

              {/* 03 Online Cloud Backup via GitHub Private Gist */}
              <div className="rhine-micro flex items-center gap-2 text-[10px]" style={{ color: 'var(--info)' }}>
                <span>03 联网私有云同步（GitHub Private Gist）</span>
                <span
                  className="font-mono-code rounded-[2px] border px-1.5 py-0.5 text-[9px] font-semibold leading-none"
                  style={{ borderColor: 'var(--info)', background: 'var(--info-soft)', color: 'var(--info)' }}
                >
                  SYNC {CLOUD_SYNC_VERSION}
                </span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>
              <div
                className="space-y-3 rounded-[2px] border p-3.5 text-xs"
                style={{ borderColor: 'var(--info)', background: 'var(--bg-elevated)' }}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      GitHub Token（需勾选 gist 权限，仅存本机）
                    </label>
                    <input
                      type="password"
                      value={settings.githubGistToken}
                      onChange={(e) => updateSettings({ githubGistToken: e.target.value })}
                      placeholder="ghp_... / github_pat_..."
                      className="db-input font-mono-code w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      私有 Gist ID（首次上传留空自动创建）
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        value={settings.githubGistId}
                        onChange={(e) => updateSettings({ githubGistId: e.target.value })}
                        placeholder="填入或点右侧查找"
                        className="db-input font-mono-code min-w-0 flex-1 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={cloudBusy !== null || !settings.githubGistToken.trim()}
                        onClick={async () => {
                          setCloudBusy('list');
                          const res = await listCloudBackups();
                          setCloudBusy(null);
                          if (!res.ok) {
                            notify(res.error || '查询云端存档失败', 'error');
                            return;
                          }
                          setCloudGists(res.gists);
                          if (res.gists.length === 0) {
                            notify('当前 Token 下未找到 DrillBench 云端存档', 'info');
                          } else {
                            notify(`找到 ${res.gists.length} 份云端存档，点击即可切换绑定`, 'success');
                          }
                        }}
                        className="db-btn-ghost flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-[11px] whitespace-nowrap"
                        title="列出当前 GitHub Token 下的所有 DrillBench 云端备份（区分电脑与平板）"
                      >
                        <RefreshCw size={12} className={cloudBusy === 'list' ? 'animate-spin' : ''} />
                        查找云端存档
                      </button>
                    </div>
                  </div>
                </div>

                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  提示：电脑和平板需绑定同一个 Gist ID；若另一台设备已上传，点「查找云端存档」即可直接选中并合并拉取。
                </div>

                {cloudGists && cloudGists.length > 0 && (
                  <div
                    className="space-y-1.5 rounded-[2px] border p-2"
                    style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
                  >
                    <div className="flex items-center justify-between px-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span>已找到 {cloudGists.length} 份云端存档（按最新时间排序）：</span>
                      <button
                        type="button"
                        onClick={() => setCloudGists(null)}
                        className="underline"
                      >
                        收起
                      </button>
                    </div>
                    <div className="max-h-36 space-y-1 overflow-y-auto">
                      {cloudGists.map((g) => {
                        const isBound = g.id === settings.githubGistId.trim();
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              updateSettings({ githubGistId: g.id });
                              notify(`已切换绑定至：${g.description}`, 'info');
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-[2px] border px-2.5 py-1.5 text-left text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
                            style={{
                              borderColor: isBound ? 'var(--info)' : 'var(--border-subtle)',
                              background: isBound ? 'var(--info-soft)' : 'transparent',
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {g.description}
                              </div>
                              <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                ID: {g.id.slice(0, 12)}… · {formatBytes(g.sizeBytes)} · {formatDateTime(g.updatedAt)}
                              </div>
                            </div>
                            {isBound && (
                              <span
                                className="shrink-0 rounded-[2px] px-1.5 py-0.5 text-[9px] font-bold"
                                style={{ background: 'var(--info)', color: '#050811' }}
                              >
                                当前绑定
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    每次完成一整轮刷题后自动静默上传至私有云
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.autoCloudBackup}
                    onChange={(e) => updateSettings({ autoCloudBackup: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                </label>

                {cloudStatus && (
                  <div
                    role="status"
                    className="rounded-[2px] border px-2.5 py-2 text-[11px] leading-relaxed"
                    style={{
                      borderColor:
                        cloudStatus.tone === 'error'
                          ? 'var(--hard)'
                          : cloudStatus.tone === 'success'
                            ? 'var(--success)'
                            : 'var(--info)',
                      background:
                        cloudStatus.tone === 'error'
                          ? 'var(--hard-soft)'
                          : cloudStatus.tone === 'success'
                            ? 'var(--success-soft)'
                            : 'var(--info-soft)',
                      color:
                        cloudStatus.tone === 'error'
                          ? 'var(--hard)'
                          : cloudStatus.tone === 'success'
                            ? 'var(--success)'
                            : 'var(--info)',
                    }}
                  >
                    {cloudStatus.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {settings.lastCloudSyncAt > 0
                      ? `上次云同步：${formatDateTime(settings.lastCloudSyncAt)}`
                      : '尚未进行云端同步（备份自动剔除密钥）'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        cloudBusy !== null ||
                        (!settings.githubGistId.trim() && !settings.githubGistToken.trim())
                      }
                      onClick={async () => {
                        setCloudBusy('pull');
                        await pullCloudBackup({ mode: 'merge' });
                        setCloudBusy(null);
                      }}
                      className="db-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold"
                      style={{ borderColor: 'var(--info)', color: 'var(--info)' }}
                      title="合并云端与本机两端记录，不丢失任意一边刷题历史"
                    >
                      <CloudDownload size={13} />
                      {cloudBusy === 'pull' ? '拉取中…' : '拉取并合并'}
                    </button>
                    {!confirmCloudPull ? (
                      <button
                        type="button"
                        disabled={
                          cloudBusy !== null ||
                          (!settings.githubGistId.trim() && !settings.githubGistToken.trim())
                        }
                        onClick={() => setConfirmCloudPull(true)}
                        className="db-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs"
                        title="用云端存档完全覆盖本机数据"
                      >
                        拉取并覆盖
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmCloudPull(false)}
                          className="db-btn-ghost px-2 py-1.5 text-xs"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={cloudBusy !== null}
                          onClick={async () => {
                            setCloudBusy('pull');
                            await pullCloudBackup({ mode: 'replace' });
                            setCloudBusy(null);
                            setConfirmCloudPull(false);
                          }}
                          className="rounded-[2px] px-2.5 py-1.5 text-xs font-semibold"
                          style={{ background: 'var(--info)', color: '#050811' }}
                        >
                          {cloudBusy === 'pull' ? '拉取中…' : '确认覆盖本地'}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={cloudBusy !== null || !settings.githubGistToken.trim()}
                      onClick={async () => {
                        setCloudBusy('push');
                        await pushCloudBackup(false);
                        setCloudBusy(null);
                      }}
                      className="db-btn-primary flex items-center gap-1 px-3 py-1.5 text-xs"
                    >
                      <CloudUpload size={13} />
                      {cloudBusy === 'push' ? '上传中…' : '上传至私有云'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rhine-micro flex items-center gap-2 text-[10px]" style={{ color: 'var(--accent)' }}>
                <span>04 历史清理与重置 · 操作不可逆</span>
                <span className="h-[1px] flex-1" style={{ background: 'var(--border-subtle)' }} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    清除刷题历史（保留题库）
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    清空答卷记录、各题作答痕迹与打卡统计，保留全部题库、错题本、复习计划、收藏与笔记
                  </div>
                </div>
                {!confirmClearHistory ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="db-btn-ghost px-3 py-1.5 text-xs font-medium"
                    style={{ borderColor: 'var(--hard)', color: 'var(--hard)' }}
                  >
                    清除历史
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="db-btn-ghost px-2.5 py-1.5 text-xs"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await clearPracticeHistory({ alsoClearWrongBookAndSRS: false });
                        setConfirmClearHistory(false);
                      }}
                      className="rounded-[1px] px-3 py-1.5 text-xs font-semibold text-white"
                      style={{ background: 'var(--hard)' }}
                    >
                      确认清除历史
                    </button>
                  </div>
                )}
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border p-3.5"
                style={{ borderColor: 'var(--hard)', background: 'var(--hard-soft)' }}
              >
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--hard)' }}>
                    清空全部本地数据
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    删除所有题目、错题、笔记、复习计划和历史答卷（建议先备份）
                  </div>
                </div>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="rounded-[1px] px-3 py-1.5 text-xs font-semibold text-white"
                    style={{ background: 'var(--hard)' }}
                  >
                    清空全部
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="db-btn-ghost px-2.5 py-1.5 text-xs"
                      style={{ background: 'var(--bg-surface)' }}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await resetAllData();
                        setConfirmReset(false);
                        setSettingsOpen(false);
                      }}
                      className="rounded-[1px] px-3 py-1.5 text-xs font-semibold text-white"
                      style={{ background: 'var(--hard)' }}
                    >
                      确认彻底清空
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
