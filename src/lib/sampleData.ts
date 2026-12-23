import type { Question } from '../types';

export function buildSampleQuestions(): Question[] {
  const baseTime = 1760000000000;
  const rows: Array<Omit<Question, 'createdAt' | 'updatedAt' | 'source'>> = [
    // ==================== 计算机与算法 (8) ====================
    {
      id: 'demo_cs_01',
      type: 'single',
      subject: '计算机与算法',
      chapter: '时间复杂度与排序',
      tags: ['算法复杂度', '二分查找', 'Python'],
      difficulty: 'easy',
      stem:
        '阅读下面 Python 二分查找代码，在有序数组长度为 $n$ 时，其最坏时间复杂度和额外空间复杂度分别是：\n```python\ndef binary_search(nums: list[int], target: int) -> int:\n    left, right = 0, len(nums) - 1\n    while left <= right:\n        mid = left + (right - left) // 2\n        if nums[mid] == target:\n            return mid\n        elif nums[mid] < target:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1\n```',
      options: [
        { key: 'A', text: '$O(n)$，$O(1)$' },
        { key: 'B', text: '$O(\\log n)$，$O(1)$' },
        { key: 'C', text: '$O(\\log n)$，$O(\\log n)$' },
        { key: 'D', text: '$O(n \\log n)$，$O(1)$' },
      ],
      answer: ['B'],
      explanation:
        '迭代版二分查找每轮将搜索区间缩小一半，最多执行 $\\lfloor \\log_2 n \\rfloor + 1$ 次循环，时间复杂度为 $O(\\log n)$；仅使用 `left`、`right`、`mid` 三个指针变量，额外空间复杂度为 $O(1)$。',
    },
    {
      id: 'demo_cs_02',
      type: 'multiple',
      subject: '计算机与算法',
      chapter: '操作系统与并发',
      tags: ['死锁', '操作系统'],
      difficulty: 'medium',
      stem: '根据 Coffman 条件，以下哪些属于操作系统中产生死锁（Deadlock）的必要条件？',
      options: [
        { key: 'A', text: '互斥条件（Mutual Exclusion）' },
        { key: 'B', text: '请求与保持条件（Hold and Wait）' },
        { key: 'C', text: '可剥夺条件（Preemption）' },
        { key: 'D', text: '循环等待条件（Circular Wait）' },
      ],
      answer: ['A', 'B', 'D'],
      explanation:
        '死锁的四个必要条件为：**互斥**、**请求与保持**、**不可剥夺（No Preemption）** 和 **循环等待**。选项 C 说的是“可剥夺”，恰好相反。',
    },
    {
      id: 'demo_cs_03',
      type: 'single',
      subject: '计算机与算法',
      chapter: '数据库与 SQL',
      tags: ['SQL', '索引', '数据库'],
      difficulty: 'medium',
      stem:
        '在 MySQL InnoDB 中，对表 `orders(user_id, created_at, status)` 建立了联合索引 `idx_ucs(user_id, created_at, status)`。以下哪条 SQL 无法有效命中该联合索引的最左前缀？\n```sql\n-- 选项 A\nSELECT * FROM orders WHERE user_id = 42 AND status = \'paid\';\n-- 选项 B\nSELECT * FROM orders WHERE created_at > \'2026-01-01\' AND status = \'paid\';\n```',
      options: [
        { key: 'A', text: '仅条件包含 `user_id = 42 AND status = \'paid\'`' },
        { key: 'B', text: '仅条件包含 `created_at > \'2026-01-01\' AND status = \'paid\'`' },
        { key: 'C', text: '仅条件包含 `user_id = 42 ORDER BY created_at DESC`' },
        { key: 'D', text: '仅条件包含 `user_id = 42 AND created_at = \'2026-01-01\'`' },
      ],
      answer: ['B'],
      explanation:
        'InnoDB 联合索引遵循**最左前缀原则**。跳过第一列 `user_id` 直接按 `created_at` 和 `status` 过滤时，无法通过 B+ 树快速定位起点（除非触发低效的索引扫描）。选项 A 仍能用 `user_id` 定位（并结合 ICP 过滤 `status`）。',
    },
    {
      id: 'demo_cs_04',
      type: 'boolean',
      subject: '计算机与算法',
      chapter: '计算机网络',
      tags: ['TCP/IP', '计算机网络'],
      difficulty: 'easy',
      stem: 'TCP 协议在关闭连接时采用四次挥手，主动关闭方在发送最后一个 ACK 报文后会进入 `TIME_WAIT` 状态并等待 `2MSL`，其主要目的之一是确保对方收到最后的 ACK 并让旧连接的滞留报文在网络中消失。',
      options: [
        { key: 'A', text: '正确' },
        { key: 'B', text: '错误' },
      ],
      answer: ['A'],
      explanation:
        '完全正确。等待 `2MSL`（两倍报文最大生存时间）有两个核心作用：1）若最后的 ACK 丢失，被动关闭方会重传 FIN，主动方可重发 ACK；2）确保本连接产生的所有旧报文段都已从网络中消逝，避免干扰后续复用相同四元组的新连接。',
    },
    {
      id: 'demo_cs_05',
      type: 'single',
      subject: '计算机与算法',
      chapter: '数据结构',
      tags: ['C++', '哈希表', '时间复杂度'],
      difficulty: 'hard',
      stem:
        '观察下面使用 C++ `std::unordered_map` 统计频次并查找两数之和的代码，下列说法正确的是：\n```cpp\nvector<int> twoSum(const vector<int>& nums, int target) {\n    unordered_map<int, int> seen;\n    for (int i = 0; i < (int)nums.size(); ++i) {\n        int need = target - nums[i];\n        if (seen.count(need)) return {seen[need], i};\n        seen[nums[i]] = i;\n    }\n    return {};\n}\n```',
      options: [
        { key: 'A', text: '若输入包含重复元素（如 `[3,3]`, target=6），会错误地漏掉答案' },
        { key: 'B', text: '平均时间复杂度 $O(n)$，在哈希冲突极端严重时最坏可退化为 $O(n^2)$' },
        { key: 'C', text: '必须先对 `nums` 排序，算法结果才正确' },
        { key: 'D', text: '`seen[nums[i]] = i` 必须在 `if (seen.count(need))` 之前执行' },
      ],
      answer: ['B'],
      explanation:
        '`unordered_map` 基于哈希表实现，平均单次查找/插入 $O(1)$，总体平均 $O(n)$；但在大量哈希冲突退化为长链表时，单次操作最坏为 $O(n)$，总体可退化为 $O(n^2)$。先查后插恰恰正确处理了 `[3, 3], target=6` 的情况。',
    },
    {
      id: 'demo_cs_06',
      type: 'multiple',
      subject: '计算机与算法',
      chapter: 'HTTP 与 Web 安全',
      tags: ['HTTP', 'Web安全'],
      difficulty: 'medium',
      stem: '关于 HTTPS 与 HTTP/2，以下说法中正确的有哪些？',
      options: [
        { key: 'A', text: 'HTTPS 在 TLS 握手阶段常使用非对称加密协商会话密钥，数据传输阶段使用对称加密' },
        { key: 'B', text: 'HTTP/2 通过多路复用（Multiplexing）消除了 HTTP 层面的队头阻塞' },
        { key: 'C', text: 'HTTP/2 彻底解决了 TCP 丢包重传引起的传输层队头阻塞' },
        { key: 'D', text: 'HTTP/2 引入了 HPACK 算法对请求头进行压缩' },
      ],
      answer: ['A', 'B', 'D'],
      explanation:
        'HTTP/2 解决了**应用层**的队头阻塞，但仍跑在单条 TCP 连接上，丢包重传依然会导致**传输层**队头阻塞；彻底解决 TCP 队头阻塞需要基于 UDP/QUIC 的 **HTTP/3**。',
    },
    {
      id: 'demo_cs_07',
      type: 'single',
      subject: '计算机与算法',
      chapter: '数据结构',
      tags: ['二叉树', '算法复杂度'],
      difficulty: 'easy',
      stem: '一棵包含 $n$ 个节点的完全二叉树（从 1 开始按层序编号），节点 $i$（$i > 1$）的父节点编号是：',
      options: [
        { key: 'A', text: '$\\lfloor i / 2 \\rfloor$' },
        { key: 'B', text: '$\\lceil i / 2 \\rceil$' },
        { key: 'C', text: '$2i$' },
        { key: 'D', text: '$i - 1$' },
      ],
      answer: ['A'],
      explanation:
        '完全二叉树采用 1-based 数组存储时，节点 $i$ 的左孩子为 $2i$，右孩子为 $2i+1$，因此其父节点编号为 $\\lfloor i/2 \\rfloor$（整数除法直接向下取整）。',
    },
    {
      id: 'demo_cs_08',
      type: 'boolean',
      subject: '计算机与算法',
      chapter: '时间复杂度与排序',
      tags: ['排序', '算法复杂度'],
      difficulty: 'easy',
      stem: '快速排序（Quick Sort）是一种稳定的排序算法，在任意输入下的最坏时间复杂度均为 $O(n \\log n)$。',
      options: [
        { key: 'A', text: '正确' },
        { key: 'B', text: '错误' },
      ],
      answer: ['B'],
      explanation:
        '快速排序是**不稳定**排序算法，且当每次基准（pivot）都选到最值时（例如已排序数组且固定取首元素），时间复杂度会退化到 $O(n^2)$。归并排序才是稳定且最坏 $O(n \\log n)$ 的排序算法。',
    },

    // ==================== 高等数学与线性代数 (6) ====================
    {
      id: 'demo_math_01',
      type: 'single',
      subject: '高等数学与线性代数',
      chapter: '微积分与极限',
      tags: ['极限', '微积分'],
      difficulty: 'easy',
      stem: '计算极限：$$\\lim_{x \\to 0} \\frac{\\sin(3x)}{x}$$ 的值为：',
      options: [
        { key: 'A', text: '$0$' },
        { key: 'B', text: '$1$' },
        { key: 'C', text: '$3$' },
        { key: 'D', text: '$\\frac{1}{3}$' },
      ],
      answer: ['C'],
      explanation:
        '利用重要极限 $\\lim_{u \\to 0} \\frac{\\sin u}{u} = 1$：$$\\lim_{x \\to 0} \\frac{\\sin(3x)}{x} = 3 \\lim_{x \\to 0} \\frac{\\sin(3x)}{3x} = 3。$$',
    },
    {
      id: 'demo_math_02',
      type: 'multiple',
      subject: '高等数学与线性代数',
      chapter: '矩阵与特征值',
      tags: ['线性代数', '矩阵'],
      difficulty: 'medium',
      stem: '设 $A$ 为 $n$ 阶实方阵，以下哪些命题与“$A$ 可逆”等价？',
      options: [
        { key: 'A', text: '$\\det(A) \\neq 0$' },
        { key: 'B', text: '$\\operatorname{rank}(A) = n$' },
        { key: 'C', text: '$0$ 是 $A$ 的特征值' },
        { key: 'D', text: '齐次线性方程组 $Ax = 0$ 只有零解' },
      ],
      answer: ['A', 'B', 'D'],
      explanation:
        '可逆矩阵的行列式 $\\det(A) = \\prod \\lambda_i \\neq 0$，因此 **$0$ 不是** $A$ 的特征值；选项 C 与可逆恰恰互斥。',
    },
    {
      id: 'demo_math_03',
      type: 'single',
      subject: '高等数学与线性代数',
      chapter: '微积分与极限',
      tags: ['定积分', '微积分'],
      difficulty: 'medium',
      stem: '定积分 $$\\int_{0}^{1} x e^{x}\\,dx$$ 的结果为：',
      options: [
        { key: 'A', text: '$1$' },
        { key: 'B', text: '$e - 1$' },
        { key: 'C', text: '$e - 2$' },
        { key: 'D', text: '$e$' },
      ],
      answer: ['A'],
      explanation:
        '使用分部积分法，令 $u = x,\\, dv = e^x dx$：$$\\int_0^1 x e^x\\,dx = \\left. x e^x \\right|_0^1 - \\int_0^1 e^x\\,dx = e - (e - 1) = 1。$$',
    },
    {
      id: 'demo_math_04',
      type: 'boolean',
      subject: '高等数学与线性代数',
      chapter: '概率论基础',
      tags: ['概率论', '方差'],
      difficulty: 'medium',
      stem: '若随机变量 $X$ 与 $Y$ 满足 $\\operatorname{Cov}(X, Y) = 0$（不相关），则 $X$ 与 $Y$ 一定相互独立。',
      options: [
        { key: 'A', text: '正确' },
        { key: 'B', text: '错误' },
      ],
      answer: ['B'],
      explanation:
        '独立一定不相关，但**不相关不一定独立**（仅衡量线性相关性）。反例：令 $X \\sim \\mathcal{N}(0,1),\\, Y = X^2$，则 $\\operatorname{Cov}(X, Y) = E[X^3] = 0$，但 $Y$ 完全由 $X$ 决定。',
    },
    {
      id: 'demo_math_05',
      type: 'single',
      subject: '高等数学与线性代数',
      chapter: '矩阵与特征值',
      tags: ['线性代数', '特征值'],
      difficulty: 'hard',
      stem: '已知 $2$ 阶实对称矩阵 $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$，则其两个特征值为：',
      options: [
        { key: 'A', text: '$1$ 和 $3$' },
        { key: 'B', text: '$2$ 和 $2$' },
        { key: 'C', text: '$-1$ 和 $3$' },
        { key: 'D', text: '$0$ 和 $4$' },
      ],
      answer: ['A'],
      explanation:
        '特征方程为 $\\det(A - \\lambda I) = (2-\\lambda)^2 - 1 = 0$，解得 $\\lambda_1 = 1,\\, \\lambda_2 = 3$。快速验证：迹 $\\operatorname{tr}(A) = 2+2 = 1+3$，行列式 $\\det(A) = 4-1 = 1\\times 3$。',
    },
    {
      id: 'demo_math_06',
      type: 'single',
      subject: '高等数学与线性代数',
      chapter: '概率论基础',
      tags: ['概率论', '贝叶斯'],
      difficulty: 'hard',
      stem: '某种疾病在人群中的患病率为 $1\\%$，检测灵敏度（真阳性率）为 $99\\%$，假阳性率也为 $1\\%$。若某人检测结果为阳性，则他实际患病的后验概率约为：',
      options: [
        { key: 'A', text: '$99\\%$' },
        { key: 'B', text: '$50\\%$' },
        { key: 'C', text: '$10\\%$' },
        { key: 'D', text: '$1\\%$' },
      ],
      answer: ['B'],
      explanation:
        '由贝叶斯公式：$$P(D|+) = \\frac{0.01 \\times 0.99}{0.01 \\times 0.99 + 0.99 \\times 0.01} = 0.5 = 50\\%。$$ 这就是经典的**基础概率谬误（Base Rate Fallacy）**。',
    },

    // ==================== 英语与逻辑通识 (5) ====================
    {
      id: 'demo_eng_01',
      type: 'single',
      subject: '英语与逻辑通识',
      chapter: '高频词汇与语法',
      tags: ['英语词汇', '阅读'],
      difficulty: 'easy',
      stem: 'In the sentence *"The engineer proposed a pragmatic solution that could be shipped within a week,"* the word **pragmatic** is closest in meaning to:',
      options: [
        { key: 'A', text: 'idealistic（理想主义的）' },
        { key: 'B', text: 'practical（务实的、切实可行的）' },
        { key: 'C', text: 'ambiguous（模棱两可的）' },
        { key: 'D', text: 'redundant（冗余的）' },
      ],
      answer: ['B'],
      explanation:
        '`pragmatic` 意为“务实的、注重实效的”，与 `practical` 近义；上下文 `shipped within a week` 也印证了该方案切实可行。',
    },
    {
      id: 'demo_eng_02',
      type: 'single',
      subject: '英语与逻辑通识',
      chapter: '逻辑推理',
      tags: ['逻辑推理', '命题逻辑'],
      difficulty: 'medium',
      stem: '已知命题“如果今天下雨（P），那么比赛取消（Q）”为真。以下哪一项在逻辑上一定为真？',
      options: [
        { key: 'A', text: '如果比赛取消（Q），那么今天一定下雨（P）' },
        { key: 'B', text: '如果今天没下雨（¬P），那么比赛一定没取消（¬Q）' },
        { key: 'C', text: '如果比赛没取消（¬Q），那么今天一定没下雨（¬P）' },
        { key: 'D', text: '今天要么下雨，要么比赛取消' },
      ],
      answer: ['C'],
      explanation:
        '原命题 $P \\rightarrow Q$ 与其**逆否命题** $\\neg Q \\rightarrow \\neg P$ 逻辑等价；逆命题（A）和否命题（B）都不一定成立。',
    },
    {
      id: 'demo_eng_03',
      type: 'multiple',
      subject: '英语与逻辑通识',
      chapter: '高频词汇与语法',
      tags: ['英语语法'],
      difficulty: 'medium',
      stem: '下列哪些句子在学术或技术英文写作中语法正确且表达自然？',
      options: [
        { key: 'A', text: 'Hardly had the deployment started when the alert fired.' },
        { key: 'B', text: 'The report consists of three sections, each covering a key metric.' },
        { key: 'C', text: 'Despite of the latency spike, the SLA was met.' },
        { key: 'D', text: 'Not only does caching reduce load, but it also cuts tail latency.' },
      ],
      answer: ['A', 'B', 'D'],
      explanation:
        '选项 C 中 `despite` 是介词，后面**不能**接 `of`（应为 `Despite the latency spike` 或 `In spite of the latency spike`）。A/D 倒装结构与 B 独立主格结构均地道正确。',
    },
    {
      id: 'demo_eng_04',
      type: 'boolean',
      subject: '英语与逻辑通识',
      chapter: '逻辑推理',
      tags: ['逻辑谬误', '逻辑推理'],
      difficulty: 'easy',
      stem: '“因为甲公司在发布新 Logo 后股价上涨了 20%，所以一定是新 Logo 导致了股价上涨。”这句话犯了“相关即因果（Post Hoc / 虚假因果）”谬误。',
      options: [
        { key: 'A', text: '正确' },
        { key: 'B', text: '错误' },
      ],
      answer: ['A'],
      explanation:
        '仅凭事件 A 发生在事件 B 之前（先后顺序）就断言 A 是 B 的原因，是典型的 **Post hoc ergo propter hoc（此在彼后，故因此而彼）** 逻辑谬误。',
    },
    {
      id: 'demo_eng_05',
      type: 'single',
      subject: '英语与逻辑通识',
      chapter: '逻辑推理',
      tags: ['概率论', '逻辑推理'],
      difficulty: 'medium',
      stem: '有 3 个人在会议室里讨论生日问题。若一年按 365 天均匀分布，房间里**至少有两个人同一天生日**的概率最接近以下哪项？',
      options: [
        { key: 'A', text: '约 $0.8\\%$' },
        { key: 'B', text: '约 $5.0\\%$' },
        { key: 'C', text: '约 $12.5\\%$ ' },
        { key: 'D', text: '约 $25.0\\%$' },
      ],
      answer: ['A'],
      explanation:
        '反向计算所有人生日均不同的概率：$$P(\\text{至少两人同日}) = 1 - \\frac{365}{365} \\cdot \\frac{364}{365} \\cdot \\frac{363}{365} \\approx 1 - 0.9918 = 0.82\\%。$$',
    },

    // ==================== 项目管理与综合知识 (5) ====================
    {
      id: 'demo_pm_01',
      type: 'single',
      subject: '项目管理与综合知识',
      chapter: '敏捷与交付',
      tags: ['Scrum', '项目管理'],
      difficulty: 'easy',
      stem: '在 Scrum 敏捷框架中，负责维护产品待办列表（Product Backlog）并决定需求优先级的角色是：',
      options: [
        { key: 'A', text: 'Scrum Master' },
        { key: 'B', text: 'Product Owner（产品负责人）' },
        { key: 'C', text: '开发团队技术负责人' },
        { key: 'D', text: '质量保障（QA）负责人' },
      ],
      answer: ['B'],
      explanation:
        '**Product Owner (PO)** 对产品价值最大化负责，负责管理与排序 Product Backlog；**Scrum Master** 则负责保障 Scrum 流程落地与移除障碍。',
    },
    {
      id: 'demo_pm_02',
      type: 'multiple',
      subject: '项目管理与综合知识',
      chapter: '质量与学习方法',
      tags: ['间隔重复', '认知科学'],
      difficulty: 'easy',
      stem: '根据认知科学实证研究，以下哪些学习策略能显著提升长期记忆留存率？',
      options: [
        { key: 'A', text: '间隔重复（Spaced Repetition）' },
        { key: 'B', text: '主动提取练习（Active Recall / 刷题自测）' },
        { key: 'C', text: '考前连续通宵高亮重读教材' },
        { key: 'D', text: '交错练习不同主题或题型（Interleaving）' },
      ],
      answer: ['A', 'B', 'D'],
      explanation:
        '被动重复阅读与划线（C）会制造“流畅性错觉”，长期留存率远低于**主动提取**、**间隔重复**和**交错练习**。本工作台的「复习」模式正基于 SM-2 间隔重复算法实现。',
    },
    {
      id: 'demo_pm_03',
      type: 'single',
      subject: '项目管理与综合知识',
      chapter: '敏捷与交付',
      tags: ['关键路径', '项目管理'],
      difficulty: 'medium',
      stem: '某项目的关键路径（Critical Path）总工期为 20 天。若某条**非关键路径**上的任务延误了 2 天，但未超过其总浮动时间（Total Float = 3 天），则项目总工期会：',
      options: [
        { key: 'A', text: '增加 2 天' },
        { key: 'B', text: '增加 1 天' },
        { key: 'C', text: '保持不变（仍为 20 天）' },
        { key: 'D', text: '减少 1 天' },
      ],
      answer: ['C'],
      explanation:
        '总浮动时间（Total Float）表示活动可以延误而不影响项目总工期的最大时间。延误 2 天 ≤ 浮动时间 3 天，因此项目总工期仍为 20 天（剩余浮动时间减为 1 天）。',
    },
    {
      id: 'demo_pm_04',
      type: 'boolean',
      subject: '项目管理与综合知识',
      chapter: '质量与学习方法',
      tags: ['SRE', '指标'],
      difficulty: 'medium',
      stem: '在服务可靠性工程（SRE）中，P99 延迟低于 200ms 表示 99% 的请求响应时间不超过 200ms，这比“平均延迟低于 200ms”更能反映长尾用户的真实体验。',
      options: [
        { key: 'A', text: '正确' },
        { key: 'B', text: '错误' },
      ],
      answer: ['A'],
      explanation:
        '平均值容易被大量快速请求“拉低”而掩盖少数极慢请求；P95/P99 等分位指标能直观反映长尾延迟（Tail Latency），对高并发系统尤为关键。',
    },
    {
      id: 'demo_pm_05',
      type: 'single',
      subject: '项目管理与综合知识',
      chapter: '敏捷与交付',
      tags: ['Kanban', '项目管理'],
      difficulty: 'easy',
      stem: '看板（Kanban）方法中引入 **WIP 限制（Work In Progress Limit）** 的最直接目的是：',
      options: [
        { key: 'A', text: '限制团队每日代码提交次数' },
        { key: 'B', text: '减少多任务切换、缩短交付前置时间并快速暴露流程瓶颈' },
        { key: 'C', text: '完全取消每日站会' },
        { key: 'D', text: '强制每名成员同时并行承担至少 5 项任务' },
      ],
      answer: ['B'],
      explanation:
        '根据利特尔法则（Little\'s Law）：`平均前置时间 = 在制品数量 / 吞吐率`。控制 WIP 能有效降低上下文切换成本、暴露阻塞点并加快流动效率。',
    },
  ];

  return rows.map((row, idx) => ({
    ...row,
    source: 'demo',
    createdAt: baseTime + idx * 1000,
    updatedAt: baseTime + idx * 1000,
  }));
}
