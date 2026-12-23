---
description: 当用户在 DrillBench 刷题时询问当前题目（含平板端同步过来的题），直接读取工作区内的实时题目文件并可选回传解析。
---

# DrillBench 当前题目实时同步规则

当用户提到「当前题目」、「这题」、「这道题」、「我平板上正在做的题」或询问刷题解析时：

1. **优先读取** `.drillbench/current-question.md`（若需结构化字段，可同时读取 `.drillbench/current-question.json`）。
2. 根据文件中的「建议讲解重点」（`深度解析` / `错因剖析` / `举一反三` / `考点速记`）以及「用户当前作答」进行讲解。如果文件中标注了用户尚未提交/展开答案，先引导解题思路，不要直接剧透答案，除非用户明确要求看答案。
3. **可选回传到网页端**：完成讲解后，如需让用户在平板/电脑网页弹窗中直接查看并一键保存进「本题笔记」，可将回复写入 `.drillbench/agent-reply.json`，格式如下：

```json
{
  "questionId": "<与 current-question.json 中 question.id 一致>",
  "title": "Antigravity 解析",
  "markdown": "<完整 Markdown / LaTeX 解析>",
  "updatedAt": 1760000000000
}
```
