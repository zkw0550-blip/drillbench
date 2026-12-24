import React, { useMemo, useRef, useState } from 'react';
import { Download, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { estimateStorageStats } from '../../lib/db';
import { GEMINI_MODEL_OPTIONS } from '../../lib/gemini';
import { formatBytes } from '../../lib/utils';
import { Modal } from './Modal';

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
    clearPracticeHistory,
    resetAllData,
    notify,
  } = useApp();

  const restoreFileRef = useRef<HTMLInputElement>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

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
      title="工作台设置与数据管理"
      subtitle="所有题库、进度、错题与笔记均存储在当前浏览器 IndexedDB 中"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* Preferences */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            刷题偏好
          </h3>
          <div
            className="space-y-4 rounded-lg border p-4"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">每日刷题目标</div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  用于顶部进度条与仪表盘打卡激励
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
                  className="db-input w-20 px-2.5 py-1.5 text-center text-sm font-mono-code"
                />
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  题/天
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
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

            <div className="flex items-center justify-between gap-4 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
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
            </div>

            <div className="flex items-center justify-between gap-4 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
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
            </div>

            <div className="flex items-center justify-between gap-4 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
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
            </div>

            <div className="flex items-center justify-between gap-4 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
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
            </div>

            <div className="flex items-center justify-between gap-4 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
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
            </div>
          </div>
        </section>

        {/* Gemini AI Tutor */}
        <section className="space-y-3">
          <h3
            className="flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            <Sparkles size={13} style={{ color: 'var(--info)' }} />
            Gemini AI 助教配置
          </h3>
          <div
            className="space-y-3.5 rounded-lg border p-4"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">点击「问 Gemini」按钮行为</div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  可选择站内弹窗（支持预览/直连 API）或一键复制直跳网页版
                </div>
              </div>
              <select
                value={settings.geminiMode}
                onChange={(e) =>
                  updateSettings({ geminiMode: e.target.value === 'web' ? 'web' : 'panel' })
                }
                className="db-input px-2.5 py-1.5 text-xs"
              >
                <option value="panel">打开助教面板 / 站内直连</option>
                <option value="web">直接复制并跳转网页版</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2" style={{ borderColor: 'var(--border-subtle)' }}>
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
              <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                导出全量备份 JSON 时会自动清空 API Key，避免密钥意外随备份外泄。
              </div>
            </div>
          </div>
        </section>

        {/* Demo bank */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            内置示例题库
          </h3>
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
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
                <RotateCcw size={13} />
                恢复示例
              </button>
              <button
                type="button"
                disabled={demoCount === 0}
                onClick={clearDemoQuestions}
                className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={{ color: demoCount > 0 ? 'var(--hard)' : undefined }}
              >
                <Trash2 size={13} />
                清空示例
              </button>
            </div>
          </div>
        </section>

        {/* Storage & Backup */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            本地存储与全量备份
          </h3>
          <div
            className="space-y-3 rounded-lg border p-4"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span>
                题目 {storageStats.questionCount} 道 · 答卷记录 {storageStats.recordCount} 份
              </span>
              <span className="font-mono-code">约 {formatBytes(storageStats.approxBytes)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportFullBackup}
                className="db-btn-primary flex items-center gap-1.5 px-3 py-2 text-xs"
              >
                <Download size={14} />
                导出全量备份 JSON
              </button>
              <button
                type="button"
                onClick={() => restoreFileRef.current?.click()}
                className="db-btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs"
              >
                <Upload size={14} />
                从备份 JSON 恢复
              </button>
              <input
                ref={restoreFileRef}
                type="file"
                accept=".json"
                onChange={handleBackupFile}
                className="hidden"
              />
            </div>
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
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
                    className="rounded-md px-3 py-1.5 text-xs font-semibold text-white"
                    style={{ background: 'var(--hard)' }}
                  >
                    确认清除历史
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Danger Zone */}
        <section className="space-y-2">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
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
                className="rounded-md px-3 py-1.5 text-xs font-semibold text-white"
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
                  className="rounded-md px-3 py-1.5 text-xs font-semibold text-white"
                  style={{ background: 'var(--hard)' }}
                >
                  确认彻底清空
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </Modal>
  );
};
