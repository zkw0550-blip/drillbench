import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Copy,
  ExternalLink,
  NotebookPen,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Square,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import {
  buildGeminiPrompt,
  callGeminiApi,
  copyAndOpenGeminiWeb,
  copyTextToClipboard,
  GEMINI_MODEL_OPTIONS,
  GEMINI_PRESETS,
  type GeminiChatMessage,
  type GeminiPromptPreset,
} from '../../lib/gemini';
import {
  buildAntigravityQuickCommand,
  copyAndOpenAntigravityWeb,
  fetchAgentReply,
  type AgentReplyPayload,
} from '../../lib/antigravitySync';
import { DifficultyBadge, TypeBadge } from './Badges';
import { Modal } from './Modal';
import { RichContent } from './RichContent';

const QUICK_FOLLOW_UPS = [
  '用通俗例子再讲一遍',
  '逐项分析干扰项为什么错',
  '再出一道同类变式题',
];

export const GeminiModal: React.FC = () => {
  const {
    geminiContext,
    closeGemini,
    settings,
    updateSettings,
    progressMap,
    updateNote,
    reportActiveQuestion,
    syncConnected,
    notify,
  } = useApp();

  const [preset, setPreset] = useState<GeminiPromptPreset>('explain');
  const [includeAnswer, setIncludeAnswer] = useState(true);
  const [promptDraft, setPromptDraft] = useState('');
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);
  const [agentReply, setAgentReply] = useState<AgentReplyPayload | null>(null);
  const [checkingReply, setCheckingReply] = useState(false);

  // Inline API config draft
  const [keyDraft, setKeyDraft] = useState('');
  const [modelDraft, setModelDraft] = useState(settings.geminiModel);
  const [baseUrlDraft, setBaseUrlDraft] = useState(settings.geminiBaseUrl);

  // Chat state (when API key is configured)
  const [messages, setMessages] = useState<GeminiChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [followUp, setFollowUp] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const hasApiKey = Boolean(settings.geminiApiKey.trim());

  const cancelInFlight = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  }, []);

  const runApiConversation = useCallback(
    async (
      nextMessages: GeminiChatMessage[],
      overrideKey?: string,
      overrideModel?: string,
      overrideBaseUrl?: string,
    ) => {
      const apiKey = (overrideKey ?? settings.geminiApiKey).trim();
      if (!apiKey) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setMessages(nextMessages);
      setErrorMsg('');
      setLoading(true);

      try {
        const reply = await callGeminiApi({
          apiKey,
          model: overrideModel ?? settings.geminiModel,
          baseUrl: overrideBaseUrl ?? settings.geminiBaseUrl,
          messages: nextMessages,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setMessages((prev) => [...prev, { role: 'model', text: reply }]);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : '调用 Gemini 失败');
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setLoading(false);
        }
      }
    },
    [settings.geminiApiKey, settings.geminiModel, settings.geminiBaseUrl],
  );

  // Reset modal state on open/change of question
  useEffect(() => {
    if (!geminiContext) {
      cancelInFlight();
      return;
    }
    const initPreset = geminiContext.defaultPreset ?? 'explain';
    const initInclude = geminiContext.includeAnswer ?? true;
    const initialPrompt = buildGeminiPrompt(
      { ...geminiContext, includeAnswer: initInclude },
      initPreset,
    );

    setPreset(initPreset);
    setIncludeAnswer(initInclude);
    setPromptDraft(initialPrompt);
    setApiSettingsOpen(false);
    setKeyDraft(settings.geminiApiKey);
    setModelDraft(settings.geminiModel);
    setBaseUrlDraft(settings.geminiBaseUrl);
    setFollowUp('');
    setErrorMsg('');
    setAgentReply(null);

    // Fetch any existing Antigravity reply for this question
    void fetchAgentReply(geminiContext.question.id).then((res) => {
      if (res.matchesCurrent && res.reply) {
        setAgentReply(res.reply);
      }
    });

    if (settings.geminiApiKey.trim()) {
      void runApiConversation([{ role: 'user', text: initialPrompt }]);
    } else {
      setMessages([]);
      setLoading(false);
    }

    return () => {
      cancelInFlight();
    };
    // Intentionally re-run only when a new question context is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geminiContext]);

  // Auto-scroll chat bottom when new messages arrive
  useEffect(() => {
    if (hasApiKey && messages.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [hasApiKey, messages, loading]);

  if (!geminiContext) return null;

  const { question } = geminiContext;

  const handleSelectPreset = (nextPreset: GeminiPromptPreset) => {
    setPreset(nextPreset);
    const nextPrompt = buildGeminiPrompt({ ...geminiContext, includeAnswer }, nextPreset);
    setPromptDraft(nextPrompt);
    if (hasApiKey) {
      void runApiConversation([{ role: 'user', text: nextPrompt }]);
    }
  };

  const handleToggleIncludeAnswer = (checked: boolean) => {
    setIncludeAnswer(checked);
    const nextPrompt = buildGeminiPrompt({ ...geminiContext, includeAnswer: checked }, preset);
    setPromptDraft(nextPrompt);
    if (hasApiKey) {
      void runApiConversation([{ role: 'user', text: nextPrompt }]);
    }
  };

  const handleOpenWeb = async () => {
    const textToSend = hasApiKey
      ? messages[0]?.text || promptDraft
      : promptDraft;
    const { copied } = await copyAndOpenGeminiWeb(textToSend);
    notify(
      copied
        ? '已复制提示词并打开 Gemini 网页版，粘贴 (Ctrl+V) 即可发送'
        : '已打开 Gemini 网页版，请手动复制提示词发送',
      copied ? 'success' : 'warning',
    );
  };

  const handleSyncToAntigravity = async () => {
    const ok = await reportActiveQuestion({
      ...geminiContext,
      includeAnswer,
      defaultPreset: preset,
      mode: 'manual-sync',
      immediate: true,
    });
    const cmd = buildAntigravityQuickCommand(question, preset);
    const copied = await copyTextToClipboard(cmd);
    if (ok) {
      notify(
        copied
          ? '已同步本题到 .drillbench/current-question.md，并复制了 Antigravity 指令'
          : '已同步本题到 .drillbench/current-question.md',
        'success',
      );
    } else {
      notify('未连接到本机同步服务，已仅复制提示指令', 'warning');
    }
  };

  const handleOpenAntigravityWeb = async () => {
    const textToSend = hasApiKey ? messages[0]?.text || promptDraft : promptDraft;
    const { copied } = await copyAndOpenAntigravityWeb(textToSend);
    notify(
      copied
        ? '已复制题目并打开 Antigravity 网页版，粘贴即可提问'
        : '已打开 Antigravity 网页版，请手动复制题目',
      copied ? 'success' : 'warning',
    );
  };

  const handleRefreshAgentReply = async () => {
    setCheckingReply(true);
    try {
      const res = await fetchAgentReply(question.id);
      if (res.matchesCurrent && res.reply) {
        setAgentReply(res.reply);
        notify('已获取最新 Antigravity 回传解析', 'success');
      } else {
        setAgentReply(null);
        notify('暂未检测到针对本题的新回传解析', 'info');
      }
    } finally {
      setCheckingReply(false);
    }
  };

  const handleCopyPrompt = async () => {
    const textToCopy = hasApiKey ? messages[0]?.text || promptDraft : promptDraft;
    const ok = await copyTextToClipboard(textToCopy);
    notify(ok ? '已复制题目提示词' : '复制失败，请手动选中文本复制', ok ? 'success' : 'warning');
  };

  const handleAppendNote = (replyText: string) => {
    const existing = progressMap[question.id]?.note?.trim() ?? '';
    const snippet = `### Gemini 解析（${GEMINI_PRESETS.find((p) => p.id === preset)?.label ?? '答疑'}）\n${replyText.trim()}`;
    const merged = existing ? `${existing}\n\n${snippet}` : snippet;
    updateNote(question.id, merged);
    notify('已追加到本题个人笔记', 'success');
  };

  const handleSaveApiConfig = (sendNow: boolean) => {
    const cleanKey = keyDraft.trim();
    const cleanModel = modelDraft.trim() || 'gemini-2.5-flash';
    const cleanBaseUrl = baseUrlDraft.trim();
    updateSettings({
      geminiApiKey: cleanKey,
      geminiModel: cleanModel,
      geminiBaseUrl: cleanBaseUrl,
    });
    setApiSettingsOpen(false);
    notify(cleanKey ? '已保存 Gemini API 配置（仅存于当前浏览器）' : '已清除 API Key', 'success');
    if (sendNow && cleanKey) {
      void runApiConversation(
        [{ role: 'user', text: promptDraft }],
        cleanKey,
        cleanModel,
        cleanBaseUrl,
      );
    }
  };

  const handleSendFollowUp = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setFollowUp('');
    const next = [...messages, { role: 'user' as const, text: trimmed }];
    void runApiConversation(next);
  };

  return (
    <Modal
      open={Boolean(geminiContext)}
      onClose={() => {
        cancelInFlight();
        closeGemini();
      }}
      title={
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles size={17} style={{ color: '#818cf8' }} />
          <span>AI 助教 · Antigravity / Gemini</span>
          <TypeBadge type={question.type} compact />
          <DifficultyBadge difficulty={question.difficulty} compact />
          {question.subject && (
            <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
              {question.subject}
            </span>
          )}
        </div>
      }
      subtitle={
        hasApiKey
          ? syncConnected
            ? `站内 Gemini 直连（${settings.geminiModel}）· 支持一键同步当前题给 Antigravity`
            : `站内 Gemini 直连（${settings.geminiModel}）· 支持一键复制发往网页版`
          : syncConnected
            ? '可一键同步给 Antigravity 读取、跳转网页版，或填入 Gemini API Key 站内对话'
            : '可一键复制发往 Antigravity / Gemini 网页版，或填入 Gemini API Key 站内对话'
      }
      maxWidthClass="max-w-3xl"
      bodyClassName="space-y-4"
    >
      {/* Presets & Options Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {GEMINI_PRESETS.map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p.id)}
                className="rounded-md border px-2.5 py-1 text-xs font-medium transition-colors"
                style={{
                  borderColor: active ? '#818cf8' : 'var(--border)',
                  background: active ? 'rgba(99, 102, 241, 0.16)' : 'var(--bg-elevated)',
                  color: active ? '#a5b4fc' : 'var(--text-secondary)',
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <label
          className="flex cursor-pointer items-center gap-1.5 text-xs"
          style={{ color: 'var(--text-secondary)' }}
        >
          <input
            type="checkbox"
            checked={includeAnswer}
            onChange={(e) => handleToggleIncludeAnswer(e.target.checked)}
            className="accent-[#6366f1]"
          />
          附带参考答案
        </label>
      </div>

      {/* Antigravity Live Sync Bar (only when local sync server is connected) */}
      {syncConnected && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs"
          style={{
            borderColor: 'rgba(44, 187, 93, 0.45)',
            background: 'var(--success-soft)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncToAntigravity()}
              className="db-btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Sparkles size={12} />
              同步本题给 Antigravity + 复制指令
            </button>
            <button
              type="button"
              onClick={() => void handleRefreshAgentReply()}
              disabled={checkingReply}
              className="db-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs"
              style={{ background: 'var(--bg-surface)' }}
            >
              <RefreshCw size={12} className={checkingReply ? 'animate-spin' : undefined} />
              刷新 AGY 回复
            </button>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            已连接本机同步文件
          </span>
        </div>
      )}

      {/* Antigravity Returned Reply Card */}
      {agentReply && (
        <div
          className="space-y-2 rounded-lg border p-3.5"
          style={{ borderColor: 'var(--success)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold" style={{ color: 'var(--success)' }}>
              {agentReply.title || 'Antigravity 回传解析'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(agentReply.markdown);
                  notify(ok ? '已复制 Antigravity 解析' : '复制失败', ok ? 'success' : 'warning');
                }}
                className="flex items-center gap-1 text-[11px] hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Copy size={11} /> 复制
              </button>
              <button
                type="button"
                onClick={() => handleAppendNote(agentReply.markdown)}
                className="flex items-center gap-1 text-[11px] font-medium hover:underline"
                style={{ color: 'var(--info)' }}
              >
                <NotebookPen size={11} /> 追加到本题笔记
              </button>
            </div>
          </div>
          <div className="text-[13px]">
            <RichContent content={agentReply.markdown} />
          </div>
        </div>
      )}

      {/* Utility Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleOpenAntigravityWeb()}
            className="db-btn-ghost flex items-center gap-1.5 px-2.5 py-1 text-xs"
            style={{ borderColor: 'rgba(255, 161, 22, 0.5)', color: 'var(--accent)' }}
          >
            <ExternalLink size={12} /> 复制并打开 Antigravity 网页版
          </button>
          <button
            type="button"
            onClick={handleOpenWeb}
            className="db-btn-ghost flex items-center gap-1.5 px-2.5 py-1 text-xs"
            style={{ borderColor: 'rgba(129, 140, 248, 0.5)', color: '#a5b4fc' }}
          >
            <ExternalLink size={12} /> Gemini 网页版
          </button>
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="db-btn-ghost flex items-center gap-1.5 px-2.5 py-1 text-xs"
          >
            <Copy size={12} /> 仅复制提示词
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setKeyDraft(settings.geminiApiKey);
            setModelDraft(settings.geminiModel);
            setBaseUrlDraft(settings.geminiBaseUrl);
            setApiSettingsOpen((v) => !v);
          }}
          className="db-btn-ghost flex items-center gap-1.5 px-2.5 py-1 text-xs"
          style={
            apiSettingsOpen
              ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
              : undefined
          }
        >
          <Settings2 size={12} /> API 设置
        </button>
      </div>

      {/* Collapsible Inline API Settings */}
      {apiSettingsOpen && (
        <div
          className="space-y-3 rounded-lg border p-3.5 text-xs"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                点击「问 Gemini」默认行为
              </label>
              <select
                value={settings.geminiMode}
                onChange={(e) =>
                  updateSettings({ geminiMode: e.target.value === 'web' ? 'web' : 'panel' })
                }
                className="db-input w-full px-2.5 py-1.5 text-xs"
              >
                <option value="panel">打开站内助教弹窗（推荐）</option>
                <option value="web">一键复制并直接跳转网页版</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                模型名称
              </label>
              <input
                list="db-gemini-models"
                value={modelDraft}
                onChange={(e) => setModelDraft(e.target.value)}
                placeholder="gemini-2.5-flash"
                className="db-input font-mono-code w-full px-2.5 py-1.5 text-xs"
              />
              <datalist id="db-gemini-models">
                {GEMINI_MODEL_OPTIONS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                Gemini API Key（仅存本机，不写入备份）
              </label>
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="AIza..."
                className="db-input font-mono-code w-full px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                自定义 API 地址（可选代理）
              </label>
              <input
                value={baseUrlDraft}
                onChange={(e) => setBaseUrlDraft(e.target.value)}
                placeholder="默认官方 generativelanguage.googleapis.com"
                className="db-input font-mono-code w-full px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setApiSettingsOpen(false)}
              className="db-btn-ghost px-3 py-1.5 text-xs"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => handleSaveApiConfig(Boolean(keyDraft.trim()))}
              className="db-btn-primary px-3.5 py-1.5 text-xs"
            >
              {keyDraft.trim() ? '保存并立即提问' : '保存设置'}
            </button>
          </div>
        </div>
      )}

      {/* Mode A: Zero-Config Prompt Preview + Web Launch */}
      {!hasApiKey ? (
        <div className="space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
              <span>即将发送给 Gemini 的内容（可自由编辑）：</span>
              <span className="font-mono-code">{promptDraft.length} 字符</span>
            </div>
            <textarea
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              rows={10}
              className="db-input font-mono-code w-full p-3 text-xs leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={settings.geminiMode === 'web'}
                onChange={(e) =>
                  updateSettings({ geminiMode: e.target.checked ? 'web' : 'panel' })
                }
                className="accent-[#6366f1]"
              />
              下次点击「问 Gemini」直接复制并跳转网页版（可在设置改回）
            </label>

            <button
              type="button"
              onClick={handleOpenWeb}
              className="flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' }}
            >
              <Sparkles size={14} />
              一键复制并打开 Gemini 网页版
              <ExternalLink size={13} />
            </button>
          </div>

          <div
            className="rounded-lg border p-3.5 text-xs"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="mb-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
              想在当前页面直接收到 Gemini 回复？
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="粘贴你的 Gemini API Key（AIza...）"
                className="db-input font-mono-code min-w-[220px] flex-1 px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!keyDraft.trim()}
                onClick={() => handleSaveApiConfig(true)}
                className="db-btn-primary px-3.5 py-1.5 text-xs"
              >
                保存并立即站内提问
              </button>
            </div>
            <div className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              API Key 仅保存在当前浏览器 localStorage 中，导出备份 JSON 时会自动剔除，不会泄露。
            </div>
          </div>
        </div>
      ) : (
        /* Mode B: In-App Direct Gemini API Chat */
        <div className="space-y-3">
          <div
            className="max-h-[46vh] space-y-3 overflow-y-auto rounded-lg border p-3.5"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-canvas)' }}
          >
            {messages.map((msg, idx) => (
              <div
                key={`${msg.role}-${idx}`}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className="max-w-[95%] rounded-xl border px-3.5 py-2.5 text-xs"
                  style={
                    msg.role === 'user'
                      ? {
                          background: 'rgba(99, 102, 241, 0.14)',
                          borderColor: 'rgba(129, 140, 248, 0.4)',
                          color: 'var(--text-primary)',
                        }
                      : {
                          background: 'var(--bg-surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-primary)',
                          width: '100%',
                        }
                  }
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    <span className="font-semibold">
                      {msg.role === 'user' ? '我' : 'Gemini'}
                    </span>
                    {msg.role === 'model' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(msg.text);
                            notify(ok ? '已复制 Gemini 回复' : '复制失败', ok ? 'success' : 'warning');
                          }}
                          className="flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          <Copy size={11} /> 复制
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAppendNote(msg.text)}
                          className="flex items-center gap-1 font-medium hover:underline"
                          style={{ color: 'var(--info)' }}
                        >
                          <NotebookPen size={11} /> 追加到本题笔记
                        </button>
                      </div>
                    )}
                  </div>
                  {msg.role === 'user' ? (
                    <pre className="m-0 whitespace-pre-wrap font-sans text-xs leading-relaxed">
                      {msg.text}
                    </pre>
                  ) : (
                    <div className="text-[13px]">
                      <RichContent content={msg.text} />
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div
                className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3 text-xs"
                style={{ borderColor: 'rgba(129, 140, 248, 0.4)', background: 'rgba(99, 102, 241, 0.08)' }}
              >
                <div className="flex items-center gap-2" style={{ color: '#a5b4fc' }}>
                  <Sparkles size={14} className="animate-pulse" />
                  <span>Gemini 正在思考解析...</span>
                </div>
                <button
                  type="button"
                  onClick={cancelInFlight}
                  className="db-btn-ghost flex items-center gap-1 px-2 py-1 text-[11px]"
                >
                  <Square size={10} /> 停止
                </button>
              </div>
            )}

            {errorMsg && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-3 text-xs"
                style={{ borderColor: 'var(--hard)', background: 'var(--hard-soft)', color: 'var(--text-primary)' }}
              >
                <div className="flex items-start gap-2">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--hard)' }} />
                  <span>{errorMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void runApiConversation(messages)}
                  className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
                >
                  <RefreshCw size={12} /> 重试
                </button>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Quick Follow-ups */}
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_FOLLOW_UPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading}
                onClick={() => handleSendFollowUp(chip)}
                className="db-btn-ghost px-2.5 py-1 text-[11px]"
              >
                {chip}
              </button>
            ))}
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void runApiConversation([{ role: 'user', text: promptDraft }])
              }
              className="db-btn-ghost ml-auto flex items-center gap-1 px-2.5 py-1 text-[11px]"
            >
              <RefreshCw size={11} /> 重新提问
            </button>
          </div>

          {/* Follow-up Input */}
          <div className="flex gap-2">
            <input
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendFollowUp(followUp);
                }
              }}
              placeholder="继续向 Gemini 追问细节...（Enter 发送）"
              className="db-input flex-1 px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={!followUp.trim() || loading}
              onClick={() => handleSendFollowUp(followUp)}
              className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
              style={{ background: '#6366f1' }}
            >
              <Send size={13} /> 发送
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};
