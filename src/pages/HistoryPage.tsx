import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, RotateCcw, Sparkles, Trash2, XCircle } from 'lucide-react';
import type { SessionRecord } from '../types';
import { useApp } from '../store/AppContext';
import { formatDateTime, formatDurationHuman } from '../lib/utils';
import { Modal } from '../components/common/Modal';
import { formatAnswerDisplay, TypeBadge } from '../components/common/Badges';
import { RichContent } from '../components/common/RichContent';

const MODE_LABELS: Record<SessionRecord['mode'], { text: string; color: string; bg: string }> = {
  exam: { text: '模拟考', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  practice: { text: '刷题', color: 'var(--info)', bg: 'var(--info-soft)' },
  wrong: { text: '错题重刷', color: 'var(--hard)', bg: 'var(--hard-soft)' },
  review: { text: '间隔复习', color: 'var(--easy)', bg: 'var(--easy-soft)' },
};

export const HistoryPage: React.FC = () => {
  const {
    records,
    questions,
    progressMap,
    dailyLogs,
    deleteSessionRecord,
    clearSessionRecords,
    clearPracticeHistory,
    launchSession,
    askGemini,
    notify,
  } = useApp();
  const [viewing, setViewing] = useState<SessionRecord | null>(null);
  const [replayFilter, setReplayFilter] = useState<'all' | 'wrong'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [alsoClearWrongAndSRS, setAlsoClearWrongAndSRS] = useState(false);

  const questionMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const hasAnswerTraces = useMemo(
    () =>
      Object.values(progressMap).some((p) => p.attempts > 0) ||
      Object.keys(dailyLogs).length > 0,
    [progressMap, dailyLogs],
  );
  const hasAnyHistory = records.length > 0 || hasAnswerTraces;

  const viewingWrongQuestionIds = useMemo(() => {
    if (!viewing) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const item of viewing.items) {
      if (!item.isCorrect && questionMap.has(item.questionId) && !seen.has(item.questionId)) {
        seen.add(item.questionId);
        ids.push(item.questionId);
      }
    }
    return ids;
  }, [viewing, questionMap]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">历史答卷与练习记录</h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            每次刷题、间隔复习与模拟考均自动永久保存，除非你手动删除历史记录（共 {records.length} 份）
          </p>
        </div>
        <button
          type="button"
          disabled={!hasAnyHistory}
          onClick={() => {
            setAlsoClearWrongAndSRS(false);
            setClearModalOpen(true);
          }}
          className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium disabled:opacity-40"
          style={{
            borderColor: hasAnyHistory ? 'var(--hard)' : 'var(--border)',
            color: hasAnyHistory ? 'var(--hard)' : 'var(--text-muted)',
          }}
        >
          <Trash2 size={13} /> 删除历史记录
        </button>
      </div>

      {records.length === 0 ? (
        <div className="db-card py-14 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          暂无历史记录。完成一次「刷题」「间隔复习」或「模拟考试」后将自动永久保存在这里。
        </div>
      ) : (
        <div className="db-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    borderColor: 'var(--border)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <th className="px-4 py-2.5">类型</th>
                  <th className="px-3 py-2.5">标题</th>
                  <th className="px-3 py-2.5">成绩 / 正确率</th>
                  <th className="px-3 py-2.5">作答题数</th>
                  <th className="px-3 py-2.5">用时</th>
                  <th className="px-3 py-2.5">完成时间</th>
                  <th className="px-4 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => {
                  const meta = MODE_LABELS[rec.mode];
                  const acc =
                    rec.answeredCount > 0
                      ? Math.round((rec.correctCount / rec.answeredCount) * 100)
                      : 0;
                  return (
                    <tr
                      key={rec.id}
                      className="border-b transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="px-4 py-3">
                        <span
                          className="rounded px-2 py-0.5 text-[11px] font-semibold"
                          style={{ color: meta.color, background: meta.bg }}
                        >
                          {meta.text}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[13px] font-medium">{rec.title}</td>
                      <td className="px-3 py-3 font-mono-code font-bold">
                        {rec.mode === 'exam' && rec.maxScore !== undefined ? (
                          <span style={{ color: 'var(--accent)' }}>
                            {rec.score} / {rec.maxScore} 分
                          </span>
                        ) : (
                          <span style={{ color: acc >= 70 ? 'var(--success)' : 'var(--hard)' }}>
                            {acc}%
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                        对 {rec.correctCount} / 答 {rec.answeredCount} / 共 {rec.totalQuestions}
                      </td>
                      <td className="px-3 py-3" style={{ color: 'var(--text-secondary)' }}>
                        {formatDurationHuman(rec.durationSec)}
                      </td>
                      <td className="px-3 py-3 font-mono-code" style={{ color: 'var(--text-muted)' }}>
                        {formatDateTime(rec.finishedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReplayFilter('all');
                              setViewing(rec);
                            }}
                            className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
                          >
                            <Eye size={13} /> 回看答卷
                          </button>
                          {confirmDeleteId === rec.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteSessionRecord(rec.id);
                                  setConfirmDeleteId(null);
                                  notify('已删除该条记录', 'info');
                                }}
                                className="rounded px-2 py-1 text-[11px] font-semibold text-white"
                                style={{ background: 'var(--hard)' }}
                              >
                                确认删除
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="db-btn-ghost px-2 py-1 text-[11px]"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.id)}
                              className="rounded p-1.5 hover:bg-[var(--bg-elevated)]"
                              style={{ color: 'var(--text-muted)' }}
                              title="删除记录"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Replay Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.title}
        subtitle={
          viewing
            ? `${formatDateTime(viewing.finishedAt)} · 用时 ${formatDurationHuman(viewing.durationSec)} · 答对 ${viewing.correctCount} / 已答 ${viewing.answeredCount} / 共 ${viewing.totalQuestions}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReplayFilter('all')}
                  className="rounded-md border px-3 py-1 text-xs font-medium"
                  style={{
                    borderColor: replayFilter === 'all' ? 'var(--accent)' : 'var(--border)',
                    background: replayFilter === 'all' ? 'var(--accent-soft)' : 'transparent',
                    color: replayFilter === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  全部 ({viewing.items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReplayFilter('wrong')}
                  className="rounded-md border px-3 py-1 text-xs font-medium"
                  style={{
                    borderColor: replayFilter === 'wrong' ? 'var(--hard)' : 'var(--border)',
                    background: replayFilter === 'wrong' ? 'var(--hard-soft)' : 'transparent',
                    color: replayFilter === 'wrong' ? 'var(--hard)' : 'var(--text-secondary)',
                  }}
                >
                  仅错题/未答 ({viewing.items.filter((i) => !i.isCorrect).length})
                </button>
              </div>
              {viewingWrongQuestionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const label = `重刷错题：${viewing.title}`;
                    setViewing(null);
                    launchSession({
                      target: 'practice',
                      questionIds: viewingWrongQuestionIds,
                      onlyWrong: true,
                      autoStart: true,
                      label,
                    });
                  }}
                  className="db-btn-primary flex items-center gap-1.5 px-3 py-1 text-xs"
                >
                  <RotateCcw size={12} /> 重刷本卷错题 ({viewingWrongQuestionIds.length})
                </button>
              )}
            </div>

            <div className="space-y-3">
              {viewing.items
                .filter((i) => (replayFilter === 'wrong' ? !i.isCorrect : true))
                .map((item, idx) => {
                  const q = questionMap.get(item.questionId);
                  if (!q) {
                    return (
                      <div
                        key={`${item.questionId}-${idx}`}
                        className="rounded-lg border p-3 text-xs"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                      >
                        原题目已被删除（ID: {item.questionId}）
                      </div>
                    );
                  }
                  return (
                    <div
                      key={`${item.questionId}-${idx}`}
                      className="space-y-2.5 rounded-lg border p-4"
                      style={{
                        borderColor: 'var(--border)',
                        borderLeftWidth: 3,
                        borderLeftColor: item.isCorrect ? 'var(--success)' : 'var(--hard)',
                        background: 'var(--bg-elevated)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          {item.isCorrect ? (
                            <CheckCircle2 size={15} style={{ color: 'var(--success)' }} />
                          ) : (
                            <XCircle size={15} style={{ color: 'var(--hard)' }} />
                          )}
                          <TypeBadge type={q.type} compact />
                          {item.maxPoints !== undefined && (
                            <span className="font-mono-code">
                              {item.pointsEarned ?? 0}/{item.maxPoints}分
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 font-mono-code">
                          <span>
                            你的作答：
                            <strong style={{ color: item.isCorrect ? 'var(--success)' : 'var(--hard)' }}>
                              {item.userAnswer.length ? formatAnswerDisplay(q.type, item.userAnswer) : '未答'}
                            </strong>
                          </span>
                          <span>
                            参考答案：
                            <strong style={{ color: 'var(--success)' }}>
                              {formatAnswerDisplay(q.type, q.answer)}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              askGemini({
                                question: q,
                                userAnswer: item.userAnswer,
                                includeAnswer: true,
                                defaultPreset: item.isCorrect ? 'explain' : 'mistake',
                              })
                            }
                            className="flex items-center gap-1 rounded-[3px] border px-2 py-0.5 font-sans text-[11px] font-medium transition-colors hover:opacity-90"
                            style={{
                              borderColor: 'var(--info)',
                              background: 'var(--info-soft)',
                              color: 'var(--info)',
                            }}
                          >
                            <Sparkles size={11} /> 问 Gemini
                          </button>
                        </div>
                      </div>
                      <div className="text-sm">
                        <RichContent content={q.stem} />
                      </div>
                      {q.explanation && (
                        <div
                          className="rounded border p-2.5 text-xs"
                          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                        >
                          <RichContent content={q.explanation} />
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </Modal>

      {/* Clear History Confirmation Modal */}
      <Modal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        title="删除历史记录"
        subtitle="所有历史记录默认永久保存；请选择你希望清除的范围（均不会删除题库）"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3 text-xs">
          <div
            className="space-y-2.5 rounded-lg border p-4"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              方案 A：仅清空历史答卷列表
            </div>
            <p style={{ color: 'var(--text-secondary)' }}>
              删除当前保存的 <strong>{records.length}</strong> 份答卷记录。保留全部题库、各题已刷痕迹、错题本、复习计划、收藏夹与个人笔记。
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={records.length === 0}
                onClick={async () => {
                  await clearSessionRecords();
                  setClearModalOpen(false);
                }}
                className="db-btn-ghost px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                style={{ borderColor: 'var(--hard)', color: 'var(--hard)' }}
              >
                仅清空答卷列表
              </button>
            </div>
          </div>

          <div
            className="space-y-2.5 rounded-lg border p-4"
            style={{ borderColor: 'var(--hard)', background: 'var(--hard-soft)' }}
          >
            <div className="text-sm font-semibold" style={{ color: 'var(--hard)' }}>
              方案 B：清空全部刷题历史与作答痕迹
            </div>
            <p style={{ color: 'var(--text-secondary)' }}>
              删除全部答卷记录、各题作答状态/正确率、每日打卡统计与未完成暂存进度；
              <strong>完整保留全部题库、收藏夹与个人笔记</strong>。
            </p>
            <label className="flex cursor-pointer items-center gap-2 pt-1" style={{ color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={alsoClearWrongAndSRS}
                onChange={(e) => setAlsoClearWrongAndSRS(e.target.checked)}
                className="accent-[var(--hard)]"
              />
              同时清空错题本与间隔复习计划
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                className="db-btn-ghost px-3 py-1.5 text-xs"
                style={{ background: 'var(--bg-surface)' }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  await clearPracticeHistory({ alsoClearWrongBookAndSRS: alsoClearWrongAndSRS });
                  setClearModalOpen(false);
                }}
                className="rounded-md px-3 py-1.5 text-xs font-semibold text-white"
                style={{ background: 'var(--hard)' }}
              >
                确认清空历史
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
