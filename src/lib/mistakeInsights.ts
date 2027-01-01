import type { ConfusionPair, MistakeReason, Question } from '../types';
import { generateId } from './utils';

export const CONFUSION_PAIRS_STORAGE_KEY = 'drillbench_confusion_pairs_v1';

export interface MistakeReasonMeta {
  id: MistakeReason;
  label: string;
  short: string;
  color: string;
  bg: string;
}

export const MISTAKE_REASON_LIST: MistakeReasonMeta[] = [
  { id: 'concept', label: '概念混淆', short: '概念', color: 'var(--info)', bg: 'var(--info-soft)' },
  { id: 'memory', label: '记忆不牢', short: '记忆', color: 'var(--medium)', bg: 'var(--medium-soft)' },
  { id: 'careless', label: '审题失误', short: '审题', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  { id: 'trap', label: '干扰陷阱', short: '陷阱', color: 'var(--hard)', bg: 'var(--hard-soft)' },
];

export const MISTAKE_REASON_MAP: Record<MistakeReason, MistakeReasonMeta> = {
  concept: MISTAKE_REASON_LIST[0],
  memory: MISTAKE_REASON_LIST[1],
  careless: MISTAKE_REASON_LIST[2],
  trap: MISTAKE_REASON_LIST[3],
};

export interface BuiltinConfusionPair {
  id: string;
  termA: string;
  termB: string;
  keywords: string[];
  diffSummary: string;
}

export const BUILTIN_CONFUSION_PAIRS: BuiltinConfusionPair[] = [
  {
    id: 'builtin_personality_trait',
    termA: '人格（Personality）',
    termB: '人格特征（Traits）',
    keywords: ['人格', '人格特征', '人格特质', '性格特征'],
    diffSummary:
      '人格是个体稳定的心理特征总和（整体结构，含人格倾向性、人格心理特征和自我意识）；人格特征是构成人格的单个维度或特质（如外向性、神经质），属“整体 vs 成分”。',
  },
  {
    id: 'builtin_sensation_perception',
    termA: '感觉（Sensation）',
    termB: '知觉（Perception）',
    keywords: ['感觉', '知觉', '个别属性', '整体属性', '感受性'],
    diffSummary:
      '感觉反映事物个别属性（如颜色、温度），是认知初级阶段；知觉反映事物整体属性并受经验影响，具有选择性、整体性、理解性、恒常性。',
  },
  {
    id: 'builtin_emotion_feeling',
    termA: '情绪（Emotion）',
    termB: '情感（Feeling）',
    keywords: ['情绪', '情感', '心境', '激情', '道德感', '理智感'],
    diffSummary:
      '情绪多与生理需要相关、情景性强、短暂且冲动外显（如愤怒、恐惧）；情感多与社会需要相关、稳定深刻且内隐（如道德感、美感、理智感）。',
  },
  {
    id: 'builtin_stress_stressor',
    termA: '应激（Stress）',
    termB: '应激源（Stressor）',
    keywords: ['应激', '应激源', '心理应激', '生活事件'],
    diffSummary:
      '应激是个体面对内外环境刺激时产生的身心适应反应过程；应激源是引起应激反应的刺激因素（包括躯体性、心理性、社会性、文化性四类）。',
  },
  {
    id: 'builtin_therapy_counseling',
    termA: '心理治疗',
    termB: '心理咨询',
    keywords: ['心理治疗', '心理咨询', '来访者', '患者'],
    diffSummary:
      '心理咨询多面向正常人群的发展/适应困扰，周期较短、强调支持与指导；心理治疗多面向心理障碍或心身疾病患者，强调人格/行为改变且由具备资质的专业人员实施。',
  },
  {
    id: 'builtin_reliability_validity',
    termA: '信度（Reliability）',
    termB: '效度（Validity）',
    keywords: ['信度', '效度', '稳定性', '一致性', '准确性', '心理测验'],
    diffSummary:
      '信度指测验结果的稳定性与一致性（可重复性）；效度指测验能否测到所要测量的心理特质（准确性）。高信度是高效度的必要条件而非充分条件。',
  },
  {
    id: 'builtin_temperament_character',
    termA: '气质（Temperament）',
    termB: '性格（Character）',
    keywords: ['气质', '性格', '胆汁质', '多血质', '黏液质', '抑郁质'],
    diffSummary:
      '气质主要受先天神经类型影响，体现动力特征，无好坏之分、较难改变；性格主要在后天环境与教育中形成，体现对现实的态度和行为方式，有好坏之分、可塑性强。',
  },
  {
    id: 'builtin_psychosomatic_disorder',
    termA: '心身疾病',
    termB: '心理障碍',
    keywords: ['心身疾病', '心理障碍', '器质性病变', '躯体疾病', '高血压', '冠心病'],
    diffSummary:
      '心身疾病是以心理社会因素为重要诱因、但存在明确躯体病理生理或器质性病变（如原发性高血压、消化性溃疡）；心理障碍主要表现为认知、情绪或行为功能异常。',
  },
  {
    id: 'builtin_transference_counter',
    termA: '移情（Transference）',
    termB: '反移情（Countertransference）',
    keywords: ['移情', '反移情', '精神分析', '治疗师'],
    diffSummary:
      '移情是患者把早年对重要他人（如父母）的情感态度投射到治疗师身上；反移情是治疗师对患者产生的无意识情感反应（需通过自我觉察和督导处理）。',
  },
  {
    id: 'builtin_assimilation_accommodation',
    termA: '同化（Assimilation）',
    termB: '顺应（Accommodation）',
    keywords: ['同化', '顺应', '皮亚杰', '图式'],
    diffSummary:
      '同化是把新经验纳入原有认知图式（量变）；顺应是通过调整或重构原有图式以适应新经验（质变）。二者共同推动认知平衡与发展。',
  },
  {
    id: 'builtin_reinforcement_punishment',
    termA: '正强化 / 负强化',
    termB: '惩罚（Punishment）',
    keywords: ['正强化', '负强化', '惩罚', '消退', '操作性条件反射'],
    diffSummary:
      '强化（无论正强化给予愉快刺激，还是负强化撤除厌恶刺激）都是为了“增加”目标行为频率；惩罚（给予厌恶刺激或撤除愉快刺激）则是为了“减少”行为频率。',
  },
  {
    id: 'builtin_type_a_c',
    termA: 'A型行为模式',
    termB: 'C型行为模式',
    keywords: ['A型行为', 'C型行为', '冠心病', '癌症', '恶性肿瘤'],
    diffSummary:
      'A型行为特征为时间紧迫感、竞争好强、易敌意，与冠心病等心血管疾病密切相关；C型行为特征为压抑愤怒、顺从克制、易无助感，常称为“癌症易感行为”。',
  },
  {
    id: 'builtin_role_absent_enhance',
    termA: '角色行为缺如',
    termB: '角色行为强化',
    keywords: ['角色行为', '角色行为缺如', '角色行为强化', '病人角色', '角色行为冲突'],
    diffSummary:
      '角色行为缺如指否认自己生病、未进入病人角色；角色行为强化指安于病人角色、过度依赖他人、不愿康复回归社会角色。',
  },
  {
    id: 'builtin_doctor_patient_models',
    termA: '主动-被动型',
    termB: '指导-合作型 / 共同参与型',
    keywords: ['主动-被动', '指导-合作', '共同参与', '医患关系模式', '萨斯-荷伦德'],
    diffSummary:
      '主动-被动型适用于昏迷、麻醉、危重急诊等无自主能力患者；指导-合作型适用于急性感染等多数临床场景；共同参与型适用于慢性病患者与康复期长期管理。',
  },
];

export interface MatchedConfusionCard {
  pair: ConfusionPair;
  isUserSaved: boolean;
}

function stripCoreTerm(term: string): string {
  return term.replace(/[（(].*?[）)]/g, '').trim().toLowerCase();
}

export function extractSearchTerms(term: string): string[] {
  const cleaned = stripCoreTerm(term);
  if (!cleaned) return [];
  return Array.from(
    new Set(
      cleaned
        .split(/[/、,，|;；]|\bvs\.?\b/i)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2),
    ),
  );
}

function normalizePairKey(termA: string, termB: string): string {
  return `${termA.trim().toLowerCase()}||${termB.trim().toLowerCase()}`;
}

function buildQuestionHaystack(
  q: Pick<Question, 'stem' | 'options' | 'explanation' | 'tags'>,
): string {
  return [
    q.stem,
    ...q.options.map((o) => o.text),
    q.explanation,
    ...q.tags,
  ]
    .join(' ')
    .toLowerCase();
}

export function findQuestionsForConfusionPair(
  pair: Pick<ConfusionPair, 'id' | 'termA' | 'termB' | 'questionIds'>,
  questions: Question[],
): Question[] {
  const explicitSet = new Set(pair.questionIds ?? []);
  const terms = [
    ...extractSearchTerms(pair.termA),
    ...extractSearchTerms(pair.termB),
  ];
  const pairKey = normalizePairKey(pair.termA, pair.termB);
  const builtin = BUILTIN_CONFUSION_PAIRS.find(
    (bp) => bp.id === pair.id || normalizePairKey(bp.termA, bp.termB) === pairKey,
  );

  const explicitMatches: Question[] = [];
  const keywordMatches: Question[] = [];

  for (const q of questions) {
    if (explicitSet.has(q.id)) {
      explicitMatches.push(q);
      continue;
    }
    const haystack = buildQuestionHaystack(q);
    let matched = false;
    for (const t of terms) {
      if (haystack.includes(t)) {
        matched = true;
        break;
      }
    }
    if (!matched && builtin) {
      let hitCount = 0;
      let hasStrongHit = false;
      for (const kw of builtin.keywords) {
        const k = kw.toLowerCase();
        if (haystack.includes(k)) {
          hitCount += 1;
          if (k.length >= 4) hasStrongHit = true;
        }
      }
      if (hitCount >= 2 || hasStrongHit) matched = true;
    }
    if (matched) keywordMatches.push(q);
  }

  return [...explicitMatches, ...keywordMatches];
}

export function findQuestionsForConfusionPairs(
  pairs: Array<Pick<ConfusionPair, 'id' | 'termA' | 'termB' | 'questionIds'>>,
  questions: Question[],
): { questionIds: string[]; perPairCount: Record<string, number> } {
  const union = new Set<string>();
  const perPairCount: Record<string, number> = {};
  for (const pair of pairs) {
    const matched = findQuestionsForConfusionPair(pair, questions);
    perPairCount[pair.id] = matched.length;
    for (const q of matched) {
      union.add(q.id);
    }
  }
  return {
    questionIds: Array.from(union),
    perPairCount,
  };
}

export function matchConfusionPairsForQuestion(
  question: Pick<Question, 'id' | 'stem' | 'options' | 'explanation' | 'tags'>,
  userPairs: ConfusionPair[],
  maxResults = 2,
): MatchedConfusionCard[] {
  if (maxResults <= 0) return [];
  const haystack = buildQuestionHaystack(question);

  const results: MatchedConfusionCard[] = [];
  const seenKeys = new Set<string>();
  const savedKeys = new Set(userPairs.map((p) => normalizePairKey(p.termA, p.termB)));

  // 1. User-saved pairs take priority
  for (const pair of userPairs) {
    if (results.length >= maxResults) break;
    const key = normalizePairKey(pair.termA, pair.termB);
    if (seenKeys.has(key)) continue;
    const coreA = stripCoreTerm(pair.termA);
    const coreB = stripCoreTerm(pair.termB);
    const explicitLink = pair.questionIds.includes(question.id);
    const termHit =
      (coreA.length >= 2 && haystack.includes(coreA)) ||
      (coreB.length >= 2 && haystack.includes(coreB));
    if (explicitLink || termHit) {
      seenKeys.add(key);
      results.push({ pair, isUserSaved: true });
    }
  }

  // 2. Built-in high-frequency Medical Psychology pairs
  for (const bp of BUILTIN_CONFUSION_PAIRS) {
    if (results.length >= maxResults) break;
    const key = normalizePairKey(bp.termA, bp.termB);
    if (seenKeys.has(key) || savedKeys.has(key)) continue;

    let hitCount = 0;
    let hasStrongHit = false;
    for (const kw of bp.keywords) {
      const k = kw.toLowerCase();
      if (haystack.includes(k)) {
        hitCount += 1;
        if (k.length >= 4) hasStrongHit = true;
      }
    }
    if (hitCount >= 2 || hasStrongHit) {
      seenKeys.add(key);
      results.push({
        pair: {
          id: bp.id,
          termA: bp.termA,
          termB: bp.termB,
          diffSummary: bp.diffSummary,
          questionIds: [question.id],
          createdAt: 0,
        },
        isUserSaved: false,
      });
    }
  }

  return results;
}

export function createSampleConfusionPair(): ConfusionPair {
  return {
    id: generateId('cmp'),
    termA: '人格（Personality）',
    termB: '人格特征（Traits）',
    diffSummary:
      '人格是个体稳定的心理特征总和（整体结构）；人格特征是构成人格的单个维度或特质（如外向性、神经质等），偏向“整体 vs 成分”的关系。',
    questionIds: [],
    createdAt: Date.now(),
  };
}

export function sanitizeConfusionPairs(raw: unknown): ConfusionPair[] {
  if (!Array.isArray(raw)) return [];
  const out: ConfusionPair[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<ConfusionPair>;
    const termA = typeof obj.termA === 'string' ? obj.termA.trim() : '';
    const termB = typeof obj.termB === 'string' ? obj.termB.trim() : '';
    const diffSummary = typeof obj.diffSummary === 'string' ? obj.diffSummary.trim() : '';
    if (!termA || !termB) continue;
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : generateId('cmp'),
      termA: termA.slice(0, 60),
      termB: termB.slice(0, 60),
      diffSummary: diffSummary.slice(0, 500),
      questionIds: Array.isArray(obj.questionIds)
        ? Array.from(new Set(obj.questionIds.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)))
        : [],
      createdAt: typeof obj.createdAt === 'number' && obj.createdAt > 0 ? obj.createdAt : Date.now(),
    });
  }
  return out;
}

export function loadConfusionPairs(): ConfusionPair[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CONFUSION_PAIRS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeConfusionPairs(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveConfusionPairs(pairs: ConfusionPair[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CONFUSION_PAIRS_STORAGE_KEY, JSON.stringify(pairs));
  } catch {
    // ignore storage quota errors
  }
}
