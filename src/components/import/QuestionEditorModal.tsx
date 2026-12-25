import React, { useEffect, useState } from 'react';
import { Eye, Plus, Trash2 } from 'lucide-react';
import type { Difficulty, QuestionOption, QuestionType } from '../../types';
import { useBank, useUI } from '../../store/AppContext';
import { Modal } from '../common/Modal';
import { RichContent } from '../common/RichContent';

export const QuestionEditorModal: React.FC = () => {
  const { editorOpen, editingQuestion, closeQuestionEditor, notify } = useUI();
  const { addQuestions, updateQuestion, subjects } = useBank();

  const [type, setType] = useState<QuestionType>('single');
  const [stem, setStem] = useState('');
  const [options, setOptions] = useState<QuestionOption[]>([
    { key: 'A', text: '' },
    { key: 'B', text: '' },
    { key: 'C', text: '' },
    { key: 'D', text: '' },
  ]);
  const [answer, setAnswer] = useState<string[]>(['A']);
  const [explanation, setExplanation] = useState('');
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [textbookRef, setTextbookRef] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [tagsText, setTagsText] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  useEffect(() => {
    if (!editorOpen) return;
    setPreviewMode(false);
    if (editingQuestion) {
      setType(editingQuestion.type);
      setStem(editingQuestion.stem);
      setOptions(editingQuestion.options.map((o) => ({ ...o })));
      setAnswer(editingQuestion.answer.slice());
      setExplanation(editingQuestion.explanation);
      setSubject(editingQuestion.subject);
      setChapter(editingQuestion.chapter);
      setTextbookRef(editingQuestion.textbookRef ?? '');
      setDifficulty(editingQuestion.difficulty);
      setTagsText(editingQuestion.tags.join(', '));
    } else {
      setType('single');
      setStem('');
      setOptions([
        { key: 'A', text: '' },
        { key: 'B', text: '' },
        { key: 'C', text: '' },
        { key: 'D', text: '' },
      ]);
      setAnswer(['A']);
      setExplanation('');
      setSubject(subjects[0] ?? '默认科目');
      setChapter('');
      setTextbookRef('');
      setDifficulty('medium');
      setTagsText('');
    }
  }, [editorOpen, editingQuestion, subjects]);

  const handleTypeChange = (next: QuestionType) => {
    setType(next);
    if (next === 'boolean') {
      setOptions([
        { key: 'A', text: '正确' },
        { key: 'B', text: '错误' },
      ]);
      setAnswer(['A']);
    } else if (type === 'boolean') {
      setOptions([
        { key: 'A', text: '' },
        { key: 'B', text: '' },
        { key: 'C', text: '' },
        { key: 'D', text: '' },
      ]);
      setAnswer(['A']);
    } else if (next === 'single' && answer.length > 1) {
      setAnswer([answer[0]]);
    }
  };

  const toggleAnswer = (key: string) => {
    if (type === 'single' || type === 'boolean') {
      setAnswer([key]);
    } else {
      setAnswer((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort(),
      );
    }
  };

  const handleSave = async () => {
    if (!stem.trim()) {
      notify('请输入题干内容', 'warning');
      return;
    }
    const validOptions =
      type === 'boolean'
        ? [
            { key: 'A', text: options[0]?.text || '正确' },
            { key: 'B', text: options[1]?.text || '错误' },
          ]
        : options.filter((o) => o.text.trim().length > 0);
    if (validOptions.length < 2) {
      notify('至少需要 2 个有效选项', 'warning');
      return;
    }
    const validKeys = new Set(validOptions.map((o) => o.key));
    const finalAnswer = answer.filter((a) => validKeys.has(a)).sort();
    if (finalAnswer.length === 0) {
      notify('请选择至少一个正确答案', 'warning');
      return;
    }
    const tags = Array.from(
      new Set(
        tagsText
          .split(/[,，、;；]/)
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    );

    if (editingQuestion) {
      await updateQuestion({
        ...editingQuestion,
        type,
        stem: stem.trim(),
        options: validOptions,
        answer: finalAnswer,
        explanation: explanation.trim(),
        subject: subject.trim() || '未分类',
        chapter: chapter.trim(),
        textbookRef: textbookRef.trim() || undefined,
        difficulty,
        tags,
      });
      notify('题目已更新', 'success');
    } else {
      await addQuestions(
        [
          {
            type,
            stem: stem.trim(),
            options: validOptions,
            answer: finalAnswer,
            explanation: explanation.trim(),
            subject: subject.trim() || '未分类',
            chapter: chapter.trim(),
            textbookRef: textbookRef.trim() || undefined,
            difficulty,
            tags,
            source: 'manual',
          },
        ],
        false,
      );
      notify('已新增题目', 'success');
    }
    closeQuestionEditor();
  };

  return (
    <Modal
      open={editorOpen}
      onClose={closeQuestionEditor}
      title={editingQuestion ? '编辑题目' : '新建题目'}
      subtitle="支持 Markdown、LaTeX 公式（$...$ / $$...$$）以及代码块（```lang）"
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            className="db-btn-ghost mr-auto flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Eye size={13} />
            {previewMode ? '返回编辑' : '预览渲染效果'}
          </button>
          <button
            type="button"
            onClick={closeQuestionEditor}
            className="db-btn-ghost px-3 py-1.5 text-xs"
          >
            取消
          </button>
          <button type="button" onClick={handleSave} className="db-btn-primary px-4 py-1.5 text-xs">
            保存题目
          </button>
        </>
      }
    >
      {previewMode ? (
        <div className="space-y-4">
          <div className="rounded-lg border p-4" style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}>
            <div className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              题干预览
            </div>
            <RichContent content={stem || '（题干为空）'} />
          </div>
          <div className="space-y-2">
            {options.map((opt) => (
              <div
                key={opt.key}
                className="flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm"
                style={{
                  borderColor: answer.includes(opt.key) ? 'var(--success)' : 'var(--border)',
                  background: answer.includes(opt.key) ? 'var(--success-soft)' : 'var(--bg-elevated)',
                }}
              >
                <span className="font-mono-code font-bold">{opt.key}.</span>
                <RichContent content={opt.text || '（空选项）'} />
              </div>
            ))}
          </div>
          <div className="rounded-lg border p-4" style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}>
            <div className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              解析预览
            </div>
            <RichContent content={explanation || '（暂无解析）'} />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                题型
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                className="db-input w-full px-2.5 py-2 text-xs"
              >
                <option value="single">单选题</option>
                <option value="multiple">多选题</option>
                <option value="boolean">判断题</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                难度
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="db-input w-full px-2.5 py-2 text-xs"
              >
                <option value="easy">简单</option>
                <option value="medium">中等</option>
                <option value="hard">困难</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                科目
              </label>
              <input
                list="db-subjects-list"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="db-input w-full px-2.5 py-2 text-xs"
                placeholder="输入或选择科目"
              />
              <datalist id="db-subjects-list">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                章节
              </label>
              <input
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="db-input w-full px-2.5 py-2 text-xs"
                placeholder="可选"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
              题干
            </label>
            <textarea
              value={stem}
              onChange={(e) => setStem(e.target.value)}
              rows={4}
              className="db-input font-mono-code w-full p-2.5 text-xs leading-relaxed"
              placeholder="支持 LaTeX 公式和 ```python 代码块..."
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                选项与正确答案（点击字母按钮设为正确答案）
              </label>
              {type !== 'boolean' && options.length < 6 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextKey = String.fromCharCode(65 + options.length);
                    setOptions([...options, { key: nextKey, text: '' }]);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  <Plus size={13} /> 添加选项
                </button>
              )}
            </div>
            <div className="space-y-2">
              {options.map((opt, idx) => {
                const isAns = answer.includes(opt.key);
                return (
                  <div key={opt.key} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleAnswer(opt.key)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono-code text-xs font-bold transition-colors"
                      style={{
                        background: isAns ? 'var(--success)' : 'var(--bg-elevated)',
                        color: isAns ? '#0b140d' : 'var(--text-secondary)',
                        border: `1px solid ${isAns ? 'var(--success)' : 'var(--border)'}`,
                      }}
                    >
                      {opt.key}
                    </button>
                    <input
                      value={opt.text}
                      disabled={type === 'boolean'}
                      onChange={(e) =>
                        setOptions((prev) =>
                          prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o)),
                        )
                      }
                      className="db-input flex-1 px-2.5 py-1.5 text-xs"
                      placeholder={`选项 ${opt.key} 内容`}
                    />
                    {type !== 'boolean' && options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          const removedKey = opt.key;
                          setOptions((prev) => prev.filter((_, i) => i !== idx));
                          setAnswer((prev) => prev.filter((k) => k !== removedKey));
                        }}
                        className="rounded p-1.5 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                标签（逗号分隔）
              </label>
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="db-input w-full px-2.5 py-2 text-xs"
                placeholder="如：二分查找, 高频考点"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                教材页码（可选，如 P.35 或 P.52-53）
              </label>
              <input
                value={textbookRef}
                onChange={(e) => setTextbookRef(e.target.value)}
                className="db-input font-mono-code w-full px-2.5 py-2 text-xs"
                placeholder="留空则自动从解析【教材Pxx】提取"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
              详细解析（可选）
            </label>
            <textarea
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              rows={3}
              className="db-input font-mono-code w-full p-2.5 text-xs leading-relaxed"
              placeholder="支持 Markdown / LaTeX / 代码块..."
            />
          </div>
        </div>
      )}
    </Modal>
  );
};
