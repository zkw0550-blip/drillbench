import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { Difficulty, ParsedQuestionDraft, QuestionType } from '../../types';
import { useBank, useUI } from '../../store/AppContext';
import { getChaptersForScope } from '../../lib/rhineArchive';
import { parseQuestionFile, parseQuestionsFromText } from '../../lib/parsers';
import {
  planQuestionImport,
  type ImportDuplicateStrategy,
} from '../../lib/questionImportMerge';
import { Modal } from '../common/Modal';
import { TypeBadge } from '../common/Badges';

const SAMPLE_PASTE_PLACEHOLDER = `一、单项选择题
1. TCP 三次握手建立连接时，客户端第二次发送的报文包含什么标志？（ B ）
A. SYN    B. ACK    C. FIN    D. RST
解析：第三次握手客户端发送 ACK 确认服务端 SYN。

2. 以下关于时间复杂度的说法正确的是？
A. 二分查找为 O(log n)
B. 冒泡排序平均为 O(n)
C. 哈希表平均查找为 O(1)
D. 归并排序最坏为 O(n log n)
答案：ACD

三、判断题
3. 栈遵循先进先出（FIFO）原则。（ × ）
解析：栈是后进先出（LIFO），队列才是 FIFO。`;

function recomputeWarnings(draft: ParsedQuestionDraft): string[] {
  const warnings: string[] = [];
  if (!draft.stem.trim()) warnings.push('题干为空');
  if (draft.options.length < 2) warnings.push('选项数量少于 2 个');
  if (draft.answer.length === 0) {
    warnings.push('未识别到答案');
  } else {
    const keys = new Set(draft.options.map((o) => o.key));
    const missing = draft.answer.filter((a) => !keys.has(a));
    if (missing.length > 0) warnings.push(`答案 ${missing.join(',')} 不在选项列表中`);
  }
  return warnings;
}

export const ImportModal: React.FC = () => {
  const { importOpen, setImportOpen, notify } = useUI();
  const { questions, subjects, addQuestions } = useBank();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [fileMeta, setFileMeta] = useState<{
    name: string;
    extension: string;
    pageCount?: number;
    isLikelyScanned?: boolean;
    supportsRawReparse: boolean;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<'preview' | 'raw'>('preview');
  const [rawText, setRawText] = useState('');
  const [drafts, setDrafts] = useState<ParsedQuestionDraft[]>([]);
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const [duplicateStrategy, setDuplicateStrategy] = useState<ImportDuplicateStrategy>('update');
  const [pruneMissing, setPruneMissing] = useState(false);
  const [pruneExcludedIds, setPruneExcludedIds] = useState<Set<string>>(new Set());
  const [prunePreviewOpen, setPrunePreviewOpen] = useState(false);

  // Batch defaults
  const [defaultSubject, setDefaultSubject] = useState('');
  const [subjectExplicitlySet, setSubjectExplicitlySet] = useState(false);
  const [defaultChapter, setDefaultChapter] = useState('');
  const [chapterExplicitlySet, setChapterExplicitlySet] = useState(false);
  const [defaultDifficulty, setDefaultDifficulty] = useState<Difficulty>('medium');
  const [defaultTagsText, setDefaultTagsText] = useState('');

  const existingChaptersForTarget = useMemo(() => {
    const target = defaultSubject.trim();
    if (!target || !subjects.includes(target)) return [];
    return getChaptersForScope(questions, {}, target).map((c) => c.chapter);
  }, [questions, subjects, defaultSubject]);

  // Parser toggles
  const [extractInlineStemAnswer, setExtractInlineStemAnswer] = useState(true);
  const [stripHeadersFooters, setStripHeadersFooters] = useState(true);
  const [forcedType, setForcedType] = useState<QuestionType | 'auto'>('auto');

  const [importing, setImporting] = useState(false);

  const parsedDefaultTags = useMemo(
    () =>
      defaultTagsText
        .split(/[,，、;；\s]+/)
        .map((t) => t.trim())
        .filter(Boolean),
    [defaultTagsText],
  );

  const resetModal = () => {
    setFileMeta(null);
    setRawText('');
    setDrafts([]);
    setOnlyWarnings(false);
    setActiveTab('preview');
    setProgress(null);
    setLoading(false);
    setSubjectExplicitlySet(false);
    setChapterExplicitlySet(false);
    setPruneMissing(false);
    setPruneExcludedIds(new Set());
    setPrunePreviewOpen(false);
  };

  const handleClose = () => {
    setImportOpen(false);
    resetModal();
  };

  const handleFile = async (file: File) => {
    setLoading(true);
    setProgress(null);
    try {
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const subjectToUse = subjectExplicitlySet && defaultSubject.trim()
        ? defaultSubject.trim()
        : (defaultSubject.trim() || baseName);
      if (!defaultSubject.trim() && !subjectExplicitlySet) setDefaultSubject(baseName);

      const res = await parseQuestionFile(
        file,
        {
          defaultSubject: subjectToUse,
          defaultChapter: defaultChapter.trim(),
          defaultDifficulty,
          defaultTags: parsedDefaultTags,
          extractInlineStemAnswer,
          stripHeadersFooters,
          forcedType,
        },
        (current, total) => setProgress({ current, total }),
      );

      setFileMeta({
        name: res.fileName,
        extension: res.extension,
        pageCount: res.pageCount,
        isLikelyScanned: res.isLikelyScanned,
        supportsRawReparse: res.supportsRawReparse,
      });
      setRawText(res.rawText ?? '');
      setDrafts(res.drafts);
      setActiveTab(res.drafts.length === 0 && res.supportsRawReparse ? 'raw' : 'preview');

      if (res.isLikelyScanned) {
        notify('检测到该 PDF 文字极少，可能是纯图片扫描件', 'warning');
      } else if (res.drafts.length > 0) {
        notify(`已解析出 ${res.drafts.length} 道题目，请确认后导入`, 'success');
      } else {
        notify('暂未自动识别出题目，可切换到「原文调试」手动调整后重新解析', 'warning');
      }
    } catch (err) {
      console.error(err);
      notify(err instanceof Error ? `解析失败：${err.message}` : '文件解析失败', 'error');
    } finally {
      setLoading(false);
      setProgress(null);
    }
  };

  const handleReparseRaw = () => {
    if (!rawText.trim()) {
      notify('请先粘贴题目文本或上传 PDF', 'warning');
      return;
    }
    const nextDrafts = parseQuestionsFromText(rawText, {
      defaultSubject: defaultSubject.trim() || '未分类题库',
      defaultChapter: defaultChapter.trim(),
      defaultDifficulty,
      defaultTags: parsedDefaultTags,
      extractInlineStemAnswer,
      stripHeadersFooters,
      forcedType,
    });
    setDrafts(nextDrafts);
    setActiveTab('preview');
    notify(
      nextDrafts.length > 0
        ? `重新解析完成：识别到 ${nextDrafts.length} 道题目`
        : '未能识别题目，请检查题号与选项格式',
      nextDrafts.length > 0 ? 'success' : 'warning',
    );
  };

  const applyBatchDefaultsToDrafts = () => {
    setDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        subject: defaultSubject.trim() || d.subject,
        chapter: defaultChapter.trim() || d.chapter,
        difficulty: defaultDifficulty,
        tags: parsedDefaultTags.length > 0 ? Array.from(new Set([...d.tags, ...parsedDefaultTags])) : d.tags,
      })),
    );
    notify('已将批量默认属性应用到当前预览列表', 'info');
  };

  const updateDraft = (tempId: string, updater: (d: ParsedQuestionDraft) => ParsedQuestionDraft) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.tempId !== tempId) return d;
        const next = updater(d);
        return { ...next, warnings: recomputeWarnings(next) };
      }),
    );
  };

  const toggleDraftAnswer = (draft: ParsedQuestionDraft, key: string) => {
    updateDraft(draft.tempId, (d) => {
      if (d.type === 'single' || d.type === 'boolean') {
        return { ...d, answer: [key] };
      }
      const exists = d.answer.includes(key);
      const nextAns = exists ? d.answer.filter((k) => k !== key) : [...d.answer, key].sort();
      return { ...d, answer: nextAns };
    });
  };

  const changeDraftType = (draft: ParsedQuestionDraft, nextType: QuestionType) => {
    updateDraft(draft.tempId, (d) => {
      let options = d.options;
      let answer = d.answer;
      if (nextType === 'boolean') {
        options = [
          { key: 'A', text: '正确' },
          { key: 'B', text: '错误' },
        ];
        answer = answer.length > 0 ? [answer[0] === 'B' ? 'B' : 'A'] : [];
      } else if (nextType === 'single' && answer.length > 1) {
        answer = [answer[0]];
      }
      return { ...d, type: nextType, options, answer };
    });
  };

  const importPayload = useMemo(
    () =>
      drafts
        .filter((d) => d.stem.trim().length > 0)
        .map((d) => ({
          type: d.type,
          stem: d.stem.trim(),
          options: d.options.filter((o) => o.text.trim().length > 0 || d.type === 'boolean'),
          answer: d.answer.slice().sort(),
          explanation: d.explanation.trim(),
          subject:
            subjectExplicitlySet && defaultSubject.trim()
              ? defaultSubject.trim()
              : d.subject.trim() || defaultSubject.trim() || '未分类题库',
          chapter:
            chapterExplicitlySet && defaultChapter.trim()
              ? d.chapter.trim() || defaultChapter.trim()
              : d.chapter.trim() || defaultChapter.trim(),
          tags: d.tags,
          difficulty: d.difficulty,
          source: fileMeta?.name || 'manual-paste',
        })),
    [drafts, defaultSubject, defaultChapter, subjectExplicitlySet, chapterExplicitlySet, fileMeta],
  );

  const importPlan = useMemo(
    () =>
      planQuestionImport(questions, importPayload, duplicateStrategy, {
        pruneMissingInSameSubject: pruneMissing && duplicateStrategy !== 'append',
      }),
    [questions, importPayload, duplicateStrategy, pruneMissing],
  );

  const activePruneQuestions = useMemo(() => {
    if (!pruneMissing || duplicateStrategy === 'append') return [];
    return importPlan.missingInSameSubject.filter((q) => !pruneExcludedIds.has(q.id));
  }, [pruneMissing, duplicateStrategy, importPlan.missingInSameSubject, pruneExcludedIds]);

  const activePruneIds = useMemo(
    () => activePruneQuestions.map((q) => q.id),
    [activePruneQuestions],
  );

  const handleConfirmImport = async () => {
    if (importPayload.length === 0) return;
    setImporting(true);
    try {
      const shouldPrune = pruneMissing && duplicateStrategy !== 'append';
      const { added, updated, skipped, deleted } = await addQuestions(
        importPayload,
        duplicateStrategy,
        {
          pruneMissingInSameSubject: shouldPrune,
          deleteQuestionIds: shouldPrune ? activePruneIds : [],
        },
      );
      const parts: string[] = [];
      if (added > 0) parts.push(`新增 ${added} 题`);
      if (updated > 0) parts.push(`原地更新 ${updated} 题（已保留错题/收藏/进度）`);
      if (skipped > 0) parts.push(`跳过 ${skipped} 道重复题`);
      if (deleted > 0) parts.push(`删减同科目多余旧题 ${deleted} 题`);
      notify(parts.length > 0 ? `导入完成：${parts.join('，')}` : '未发生题库变更', 'success');
      handleClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : '写入题库失败', 'error');
    } finally {
      setImporting(false);
    }
  };

  const stats = useMemo(() => {
    let single = 0;
    let multiple = 0;
    let boolean = 0;
    let warn = 0;
    for (const d of drafts) {
      if (d.type === 'single') single++;
      else if (d.type === 'multiple') multiple++;
      else boolean++;
      if (d.warnings.length > 0) warn++;
    }
    return { total: drafts.length, single, multiple, boolean, warn };
  }, [drafts]);

  const visibleDrafts = useMemo(
    () => (onlyWarnings ? drafts.filter((d) => d.warnings.length > 0) : drafts),
    [drafts, onlyWarnings],
  );

  return (
    <Modal
      open={importOpen}
      onClose={handleClose}
      title="智能导入 PDF / 多格式题库"
      subtitle="纯前端离线解析 PDF（含中文 CMap）、Excel、CSV、JSON 与 Markdown，支持导入前在线校对与原文调试"
      maxWidthClass="max-w-5xl"
      footer={
        drafts.length > 0 || fileMeta ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <label className="flex items-center gap-1.5">
                <span style={{ color: 'var(--text-muted)' }}>重复题处理：</span>
                <select
                  value={duplicateStrategy}
                  onChange={(e) => setDuplicateStrategy(e.target.value as ImportDuplicateStrategy)}
                  className="db-input px-2 py-1 text-xs"
                >
                  <option value="update">更新已有题（保留错题/收藏/进度）</option>
                  <option value="skip">跳过已有重复题</option>
                  <option value="append">全部作为新题导入</option>
                </select>
              </label>
              <span>
                共 <strong style={{ color: 'var(--text-primary)' }}>{stats.total}</strong> 题
                {importPlan.updated > 0 && (
                  <span style={{ color: 'var(--accent)' }}>
                    {' '}
                    · 将原地更新 {importPlan.updated} 题（保留错题/收藏/进度）
                  </span>
                )}
                {importPlan.added > 0 && (
                  <span style={{ color: 'var(--easy)' }}> · 新增 {importPlan.added} 题</span>
                )}
                {importPlan.skipped > 0 && (
                  <span style={{ color: 'var(--text-muted)' }}> · 跳过 {importPlan.skipped} 题</span>
                )}
                {activePruneIds.length > 0 && (
                  <span style={{ color: 'var(--hard)' }}>
                    {' '}
                    · 将删减同科目多余旧题 {activePruneIds.length} 题
                  </span>
                )}
                {stats.warn > 0 && (
                  <span style={{ color: 'var(--medium)' }}> · {stats.warn} 题存在待确认提示</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={resetModal} className="db-btn-ghost px-3 py-1.5 text-xs">
                重新选择文件
              </button>
              <button
                type="button"
                disabled={(importPlan.added === 0 && importPlan.updated === 0 && activePruneIds.length === 0) || importing}
                onClick={handleConfirmImport}
                className="db-btn-primary flex items-center gap-1.5 px-4 py-1.5 text-xs"
              >
                <Check size={14} />
                {importing
                  ? '导入中...'
                  : (() => {
                      const bits: string[] = [];
                      if (importPlan.added > 0) bits.push(`新增 ${importPlan.added}`);
                      if (importPlan.updated > 0) bits.push(`更新 ${importPlan.updated}`);
                      if (activePruneIds.length > 0) bits.push(`删减 ${activePruneIds.length}`);
                      if (bits.length === 0) return '确认导入 0 题';
                      if (bits.length === 1 && importPlan.updated > 0) {
                        return `确认更新 ${importPlan.updated} 题（保留进度）`;
                      }
                      if (bits.length === 1 && importPlan.added > 0) {
                        return `确认导入 ${importPlan.added} 题`;
                      }
                      return `确认导入（${bits.join(' / ')}）`;
                    })()}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={handleClose} className="db-btn-ghost px-4 py-1.5 text-xs">
            关闭
          </button>
        )
      }
    >
      <div className="space-y-4">
        {/* Dropzone when no file loaded yet (compact header when loaded) */}
        {!fileMeta && drafts.length === 0 && activeTab !== 'raw' && (
          <>
            {subjects.length > 0 && (
              <div
                className="space-y-2 rounded-lg border p-3 text-xs"
                style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      归属题库 / 追加新单元到已有题库
                    </label>
                    <select
                      value={subjectExplicitlySet && subjects.includes(defaultSubject) ? defaultSubject : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          setDefaultSubject('');
                          setSubjectExplicitlySet(false);
                        } else {
                          setDefaultSubject(val);
                          setSubjectExplicitlySet(true);
                        }
                      }}
                      className="db-input w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="">自动识别（保留文件内科目 / 按文件名新建）</option>
                      {subjects.map((s) => (
                        <option key={s} value={s}>
                          追加到已有题库：{s}（{questions.filter((q) => q.subject === s).length} 题）
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      目标单元 / 章节（可选）
                    </label>
                    <input
                      list="drillbench-import-chapters"
                      value={defaultChapter}
                      onChange={(e) => {
                        setDefaultChapter(e.target.value);
                        setChapterExplicitlySet(e.target.value.trim().length > 0);
                      }}
                      placeholder="留空则按文件内章节，或输入新单元名"
                      className="db-input w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                {subjectExplicitlySet && subjects.includes(defaultSubject) && (
                  <div
                    className="rounded px-2.5 py-1 text-[11px]"
                    style={{ background: 'var(--info-soft)', color: 'var(--info)' }}
                  >
                    将追加/合并到已有题库「{defaultSubject}」（原单元与刷题记录自动保留）
                  </div>
                )}
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors"
              style={{
                borderColor: dragging ? 'var(--accent)' : 'var(--border)',
                background: dragging ? 'var(--accent-soft)' : 'var(--bg-elevated)',
              }}
            >
              <div
                className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <FileUp size={24} />
              </div>
              <div className="text-sm font-semibold">拖拽题库文件到此处，或点击选择文件</div>
              <div className="mt-1.5 flex flex-wrap justify-center gap-2 text-xs">
                <span
                  className="rounded px-2 py-0.5 font-mono-code font-semibold"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  .PDF（优先适配）
                </span>
                <span className="rounded px-2 py-0.5 font-mono-code" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  .XLSX / .XLS
                </span>
                <span className="rounded px-2 py-0.5 font-mono-code" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  .CSV
                </span>
                <span className="rounded px-2 py-0.5 font-mono-code" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  .JSON
                </span>
                <span className="rounded px-2 py-0.5 font-mono-code" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  .MD / .TXT
                </span>
              </div>
              <p className="mt-3 max-w-xl text-xs" style={{ color: 'var(--text-muted)' }}>
                支持常见试卷排版：一/二/三题型分区、同行多列选项（A... B... C... D...）、题干括号内答案（B / √ / ×）、文末「参考答案」自动回填与【解析】提取。
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.xlsx,.xls,.csv,.json,.md,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3" style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}>
              <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <Download size={14} />
                <span>下载标准导入模板：</span>
                <button type="button" onClick={() => { void import('../../lib/parsers/structuredParser').then((m) => m.downloadTemplate('xlsx')); }} className="db-btn-ghost flex items-center gap-1 px-2 py-1 text-xs">
                  <FileSpreadsheet size={12} /> Excel
                </button>
                <button type="button" onClick={() => { void import('../../lib/parsers/structuredParser').then((m) => m.downloadTemplate('csv')); }} className="db-btn-ghost flex items-center gap-1 px-2 py-1 text-xs">
                  <FileText size={12} /> CSV
                </button>
                <button type="button" onClick={() => { void import('../../lib/parsers/structuredParser').then((m) => m.downloadTemplate('json')); }} className="db-btn-ghost flex items-center gap-1 px-2 py-1 text-xs">
                  <FileCode2 size={12} /> JSON
                </button>
                <button type="button" onClick={() => { void import('../../lib/parsers/structuredParser').then((m) => m.downloadTemplate('md')); }} className="db-btn-ghost flex items-center gap-1 px-2 py-1 text-xs">
                  <FileText size={12} /> Markdown
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFileMeta({
                    name: '手动粘贴文本',
                    extension: 'txt',
                    supportsRawReparse: true,
                  });
                  setActiveTab('raw');
                }}
                className="db-btn-ghost px-3 py-1.5 text-xs"
              >
                直接粘贴文本解析 →
              </button>
            </div>
          </>
        )}

        {/* Loading indicator */}
        {loading && (
          <div
            className="rounded-lg border p-6 text-center"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <div className="text-sm font-medium">
              {progress
                ? `正在解析 PDF 第 ${progress.current} / ${progress.total} 页...`
                : '正在读取并解析文件...'}
            </div>
            {progress && (
              <div className="mx-auto mt-3 h-2 max-w-sm overflow-hidden rounded-full" style={{ background: 'var(--border)' }}>
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                    background: 'var(--accent)',
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* Scanned PDF warning */}
        {fileMeta?.isLikelyScanned && (
          <div
            className="flex items-start gap-3 rounded-lg border px-4 py-3 text-xs"
            style={{ borderColor: 'var(--hard)', background: 'var(--hard-soft)', color: 'var(--text-primary)' }}
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--hard)' }} />
            <div>
              <div className="font-semibold" style={{ color: 'var(--hard)' }}>
                检测到该 PDF 可能是纯图片扫描件（平均每页可提取字符不足 15 个）
              </div>
              <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                纯前端浏览器解析无法直接读取扫描图片中的文字。建议先使用 OCR 工具（如 Adobe Acrobat / WPS OCR / PaddleOCR）转为可选中文本的 PDF 或 TXT，再粘贴到下方「原文调试」标签页解析。
              </div>
            </div>
          </div>
        )}

        {/* Workbench once file or paste mode is active */}
        {(fileMeta || drafts.length > 0 || activeTab === 'raw') && !loading && (
          <>
            {/* Batch Defaults */}
            <div
              className="grid grid-cols-1 gap-2.5 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-5"
              style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
            >
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  默认科目（可选已有题库）
                </label>
                <input
                  list="drillbench-import-subjects"
                  value={defaultSubject}
                  onChange={(e) => {
                    setDefaultSubject(e.target.value);
                    setSubjectExplicitlySet(e.target.value.trim().length > 0);
                  }}
                  placeholder="如：外科学 / 高数"
                  className="db-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  默认单元 / 章节
                </label>
                <input
                  list="drillbench-import-chapters"
                  value={defaultChapter}
                  onChange={(e) => {
                    setDefaultChapter(e.target.value);
                    setChapterExplicitlySet(e.target.value.trim().length > 0);
                  }}
                  placeholder="可选，输入或选已有单元"
                  className="db-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  默认难度
                </label>
                <select
                  value={defaultDifficulty}
                  onChange={(e) => setDefaultDifficulty(e.target.value as Difficulty)}
                  className="db-input w-full px-2.5 py-1.5 text-xs"
                >
                  <option value="easy">简单</option>
                  <option value="medium">中等</option>
                  <option value="hard">困难</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  统一标签（逗号分隔）
                </label>
                <input
                  value={defaultTagsText}
                  onChange={(e) => setDefaultTagsText(e.target.value)}
                  placeholder="真题,2026"
                  className="db-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={applyBatchDefaultsToDrafts}
                  disabled={drafts.length === 0}
                  className="db-btn-ghost w-full px-2.5 py-1.5 text-xs"
                >
                  批量应用到预览
                </button>
              </div>
            </div>

            {/* Same-Subject Extra Old Questions Prune Banner */}
            {duplicateStrategy !== 'append' && importPlan.missingInSameSubject.length > 0 && (
              <div
                className="space-y-2.5 rounded-lg border p-3 text-xs"
                style={{
                  borderColor: pruneMissing ? 'var(--hard)' : 'var(--border)',
                  background: pruneMissing ? 'var(--hard-soft)' : 'var(--bg-elevated)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label className="flex flex-1 cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={pruneMissing}
                      onChange={(e) => {
                        setPruneMissing(e.target.checked);
                        if (e.target.checked) setPruneExcludedIds(new Set());
                      }}
                      className="mt-0.5 accent-[var(--hard)]"
                    />
                    <div>
                      <div className="font-semibold" style={{ color: pruneMissing ? 'var(--hard)' : 'var(--text-primary)' }}>
                        导入时删除同科目「{importPlan.affectedSubjects.join('、')}」中不在此新题库的多余旧题（
                        {importPlan.missingInSameSubject.length} 题）
                      </div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        仅针对本次导入涉及的同科目清理多余旧题，其他学科题库不受影响；匹配到的题目保留全部错题本/收藏/进度。
                      </div>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => setPrunePreviewOpen((v) => !v)}
                    className="db-btn-ghost shrink-0 px-2.5 py-1 text-[11px]"
                    style={{
                      background: 'var(--bg-surface)',
                      borderColor: pruneMissing ? 'var(--hard)' : 'var(--border)',
                      color: pruneMissing ? 'var(--hard)' : 'var(--text-secondary)',
                    }}
                  >
                    {prunePreviewOpen ? '收起' : '查看 / 勾选待删旧题'} ({activePruneIds.length}/
                    {importPlan.missingInSameSubject.length})
                  </button>
                </div>

                {prunePreviewOpen && (
                  <div
                    className="space-y-2 rounded-md border p-2.5"
                    style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
                  >
                    <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span>
                        已勾选待删 <strong style={{ color: 'var(--hard)' }}>{activePruneIds.length}</strong> /{' '}
                        {importPlan.missingInSameSubject.length} 题（取消勾选可保留该旧题）
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPruneMissing(true);
                            setPruneExcludedIds(new Set());
                          }}
                          className="underline"
                          style={{ color: 'var(--hard)' }}
                        >
                          全选
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPruneExcludedIds(new Set(importPlan.missingInSameSubject.map((q) => q.id)));
                            setPruneMissing(false);
                          }}
                          className="underline"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          全不选
                        </button>
                      </div>
                    </div>
                    <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                      {importPlan.missingInSameSubject.map((q) => {
                        const checked = pruneMissing && !pruneExcludedIds.has(q.id);
                        return (
                          <label
                            key={q.id}
                            className="flex cursor-pointer items-start gap-2 rounded border px-2.5 py-1.5 text-[11px] hover:bg-[var(--bg-hover)]"
                            style={{
                              borderColor: checked ? 'var(--hard)' : 'var(--border-subtle)',
                              background: checked ? 'var(--hard-soft)' : 'transparent',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                if (!pruneMissing) {
                                  const nextEx = new Set(
                                    importPlan.missingInSameSubject
                                      .filter((item) => item.id !== q.id)
                                      .map((item) => item.id),
                                  );
                                  setPruneExcludedIds(nextEx);
                                  setPruneMissing(true);
                                  return;
                                }
                                setPruneExcludedIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(q.id)) next.delete(q.id);
                                  else next.add(q.id);
                                  if (next.size >= importPlan.missingInSameSubject.length) {
                                    setPruneMissing(false);
                                  }
                                  return next;
                                });
                              }}
                              className="mt-0.5 accent-[var(--hard)]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {q.subject}
                                {q.chapter ? ` · ${q.chapter}` : ''}
                              </div>
                              <div className="truncate" style={{ color: 'var(--text-primary)' }}>
                                {q.stem}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tabs & Stats Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    background: activeTab === 'preview' ? 'var(--accent-soft)' : 'transparent',
                    color: activeTab === 'preview' ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  解析预览 ({stats.total})
                </button>
                {(fileMeta?.supportsRawReparse ?? true) && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('raw')}
                    className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                    style={{
                      background: activeTab === 'raw' ? 'var(--accent-soft)' : 'transparent',
                      color: activeTab === 'raw' ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    PDF / 文本原文调试
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {fileMeta && (
                  <span style={{ color: 'var(--text-muted)' }}>
                    {fileMeta.name}
                    {fileMeta.pageCount ? ` · ${fileMeta.pageCount} 页` : ''}
                  </span>
                )}
                {activeTab === 'preview' && drafts.length > 0 && (
                  <>
                    <span className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                      单选 {stats.single} · 多选 {stats.multiple} · 判断 {stats.boolean}
                    </span>
                    {stats.warn > 0 && (
                      <button
                        type="button"
                        onClick={() => setOnlyWarnings((v) => !v)}
                        className="flex items-center gap-1 rounded px-2 py-0.5 font-medium"
                        style={{
                          background: onlyWarnings ? 'var(--medium)' : 'var(--medium-soft)',
                          color: onlyWarnings ? 'var(--accent-fg)' : 'var(--medium)',
                        }}
                      >
                        <AlertTriangle size={12} />
                        {onlyWarnings ? '显示全部' : `仅看异常 (${stats.warn})`}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Tab 1: Editable Preview */}
            {activeTab === 'preview' && (
              <div className="max-h-[46vh] space-y-3 overflow-y-auto pr-1">
                {visibleDrafts.length === 0 ? (
                  <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    {drafts.length === 0
                      ? '暂无解析结果。请切换到「PDF / 文本原文调试」调整格式或粘贴文本后点击「重新解析」。'
                      : '当前筛选下没有异常题目。'}
                  </div>
                ) : (
                  visibleDrafts.map((d) => {
                    const realIdx = drafts.findIndex((x) => x.tempId === d.tempId) + 1;
                    return (
                      <div
                        key={d.tempId}
                        className="rounded-lg border p-3.5"
                        style={{
                          borderColor: d.warnings.length > 0 ? 'var(--medium)' : 'var(--border)',
                          background: 'var(--bg-elevated)',
                        }}
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-code text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                              #{realIdx}
                            </span>
                            <TypeBadge type={d.type} compact />
                            <select
                              value={d.type}
                              onChange={(e) => changeDraftType(d, e.target.value as QuestionType)}
                              className="db-input px-1.5 py-0.5 text-[11px]"
                            >
                              <option value="single">改为单选</option>
                              <option value="multiple">改为多选</option>
                              <option value="boolean">改为判断</option>
                            </select>
                            {d.warnings.map((w) => (
                              <span
                                key={w}
                                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
                                style={{ background: 'var(--medium-soft)', color: 'var(--medium)' }}
                              >
                                <AlertTriangle size={11} />
                                {w}
                              </span>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setDrafts((prev) => prev.filter((x) => x.tempId !== d.tempId))}
                            className="rounded p-1 hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-muted)' }}
                            title="移除此题"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        <textarea
                          value={d.stem}
                          onChange={(e) =>
                            updateDraft(d.tempId, (prev) => ({ ...prev, stem: e.target.value }))
                          }
                          rows={2}
                          className="db-input mb-2.5 w-full px-2.5 py-1.5 text-xs leading-relaxed"
                          placeholder="题干内容"
                        />

                        {/* Options with one-click answer toggle */}
                        <div className="mb-2 space-y-1.5">
                          {d.options.map((opt) => {
                            const isAns = d.answer.includes(opt.key);
                            return (
                              <div key={opt.key} className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleDraftAnswer(d, opt.key)}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono-code text-xs font-bold transition-colors"
                                  style={{
                                    background: isAns ? 'var(--success)' : 'var(--bg-surface)',
                                    color: isAns ? '#0b140d' : 'var(--text-secondary)',
                                    border: `1px solid ${isAns ? 'var(--success)' : 'var(--border)'}`,
                                  }}
                                  title="点击设为/取消正确答案"
                                >
                                  {opt.key}
                                </button>
                                <input
                                  value={opt.text}
                                  onChange={(e) =>
                                    updateDraft(d.tempId, (prev) => ({
                                      ...prev,
                                      options: prev.options.map((o) =>
                                        o.key === opt.key ? { ...o, text: e.target.value } : o,
                                      ),
                                    }))
                                  }
                                  className="db-input flex-1 px-2 py-1 text-xs"
                                />
                              </div>
                            );
                          })}
                          {d.type !== 'boolean' && d.options.length < 6 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(d.tempId, (prev) => {
                                  const nextKey = String.fromCharCode(65 + prev.options.length);
                                  return {
                                    ...prev,
                                    options: [...prev.options, { key: nextKey, text: '' }],
                                  };
                                })
                              }
                              className="mt-1 inline-flex items-center gap-1 text-[11px] hover:underline"
                              style={{ color: 'var(--accent)' }}
                            >
                              <Plus size={12} /> 添加选项
                            </button>
                          )}
                        </div>

                        <input
                          value={d.explanation}
                          onChange={(e) =>
                            updateDraft(d.tempId, (prev) => ({ ...prev, explanation: e.target.value }))
                          }
                          className="db-input w-full px-2.5 py-1 text-xs"
                          placeholder="解析（可选）"
                        />
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 2: Raw Text Debugger */}
            {activeTab === 'raw' && (
              <div className="space-y-3">
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs"
                  style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
                >
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={extractInlineStemAnswer}
                        onChange={(e) => setExtractInlineStemAnswer(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      从题干括号提取答案
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={stripHeadersFooters}
                        onChange={(e) => setStripHeadersFooters(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      过滤页眉页脚与页码
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span style={{ color: 'var(--text-muted)' }}>强制题型：</span>
                      <select
                        value={forcedType}
                        onChange={(e) => setForcedType(e.target.value as QuestionType | 'auto')}
                        className="db-input px-2 py-1 text-xs"
                      >
                        <option value="auto">自动识别</option>
                        <option value="single">全部单选</option>
                        <option value="multiple">全部多选</option>
                        <option value="boolean">全部判断</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleReparseRaw}
                    className="db-btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  >
                    <RefreshCw size={13} />
                    重新解析文本
                  </button>
                </div>

                <textarea
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  rows={14}
                  placeholder={SAMPLE_PASTE_PLACEHOLDER}
                  className="db-input font-mono-code w-full p-3 text-xs leading-relaxed"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>
                    提示：如果 PDF 排版异常导致粘连，可直接在此手动补换行（如在 `A.` `1.` 前换行），再点击「重新解析文本」。
                  </span>
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_PASTE_PLACEHOLDER)}
                    className="underline hover:text-[var(--text-primary)]"
                  >
                    填入示例文本测试
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        <datalist id="drillbench-import-subjects">
          {subjects.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <datalist id="drillbench-import-chapters">
          {existingChaptersForTarget.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
    </Modal>
  );
};
