import React from 'react';
import { useApp } from '../../store/AppContext';
import { Modal } from './Modal';

const GROUPS = [
  {
    title: '全局导航',
    items: [
      { keys: ['Ctrl', 'K'], desc: '打开全库快速搜索' },
      { keys: ['?'], desc: '显示/关闭快捷键说明' },
      { keys: ['Esc'], desc: '关闭当前弹窗' },
    ],
  },
  {
    title: '刷题 / 模拟考 / 复习',
    items: [
      { keys: ['1-6', 'A-F'], desc: '快速选择或取消对应选项' },
      { keys: ['Enter'], desc: '提交答案；提交后跳至下一题' },
      { keys: ['←', 'K'], desc: '上一题' },
      { keys: ['→', 'J'], desc: '下一题' },
      { keys: ['F'], desc: '收藏 / 取消收藏当前题' },
      { keys: ['M'], desc: '模拟考中标记待查' },
      { keys: ['N'], desc: '展开 / 收起个人笔记' },
      { keys: ['G'], desc: '将当前题目发给 Gemini 解析' },
    ],
  },
  {
    title: '背题与间隔重复复习',
    items: [
      { keys: ['Space'], desc: '显示 / 隐藏答案与解析' },
      { keys: ['W'], desc: '加入 / 移出错题本' },
      { keys: ['1', '2', '3', '4'], desc: '显示答案后评分：忘记 / 困难 / 良好 / 简单' },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const { shortcutsOpen, setShortcutsOpen } = useApp();

  return (
    <Modal
      open={shortcutsOpen}
      onClose={() => setShortcutsOpen(false)}
      title="键盘快捷键速查"
      subtitle="在输入文字或搜索框中时自动禁用，避免误触"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        {GROUPS.map((group) => (
          <div key={group.title}>
            <div
              className="mb-2 text-xs font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              {group.title}
            </div>
            <div
              className="divide-y rounded-lg border"
              style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
            >
              {group.items.map((item) => (
                <div
                  key={item.desc}
                  className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span style={{ color: 'var(--text-primary)' }}>{item.desc}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    {item.keys.map((k, idx) => (
                      <React.Fragment key={k}>
                        {idx > 0 && (
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            /
                          </span>
                        )}
                        <kbd>{k}</kbd>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};
