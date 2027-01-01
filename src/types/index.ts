export type QuestionType = 'single' | 'multiple' | 'boolean';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface QuestionOption {
  key: string;
  text: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  stem: string;
  options: QuestionOption[];
  answer: string[];
  explanation: string;
  subject: string;
  chapter: string;
  tags: string[];
  difficulty: Difficulty;
  textbookRef?: string;
  source?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SRSState {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
  lastReviewedAt?: number;
}

export type SRSRating = 1 | 2 | 3 | 4;

export type MistakeReason = 'concept' | 'memory' | 'careless' | 'trap';

export type CyberIntensity = 'max' | 'standard' | 'calm';

export interface ConfusionPair {
  id: string;
  termA: string;
  termB: string;
  diffSummary: string;
  questionIds: string[];
  createdAt: number;
}

export interface AttemptEvent {
  id: string;
  questionId: string;
  isCorrect: boolean;
  at: number;
  date: string; // YYYY-MM-DD
  studySeconds?: number;
  device?: string;
}

export type ReaderFontScale = 'sm' | 'md' | 'lg' | 'xl';
export type ReaderLineHeight = 'compact' | 'normal' | 'relaxed';

export interface SketchStroke {
  tool: 'pen' | 'highlighter';
  color: string;
  width: number;
  points: Array<[number, number]>;
}

export interface QuestionProgress {
  questionId: string;
  attempts: number;
  correctCount: number;
  wrongCount: number;
  consecutiveCorrect: number;
  lastResult?: 'correct' | 'wrong';
  lastUserAnswer?: string[];
  lastAttemptAt?: number;
  inWrongBook: boolean;
  mistakeReason?: MistakeReason;
  bookmarked: boolean;
  note: string;
  sketch?: SketchStroke[];
  srs?: SRSState;
}

export type ExamScoringRule = 'strict' | 'partial';

export interface SessionItemResult {
  questionId: string;
  userAnswer: string[];
  isCorrect: boolean;
  isPartial?: boolean;
  pointsEarned?: number;
  maxPoints?: number;
  flagged?: boolean;
}

export interface SessionRecord {
  id: string;
  mode: 'practice' | 'exam' | 'review' | 'wrong';
  title: string;
  startedAt: number;
  finishedAt: number;
  durationSec: number;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  score?: number;
  maxScore?: number;
  scoringRule?: ExamScoringRule;
  items: SessionItemResult[];
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD
  attempts: number;
  correct: number;
  studySeconds: number;
}

export type AppTheme = 'light' | 'dark' | 'sepia' | 'night-warm';

export type GeminiMode = 'good-learning' | 'preview' | 'web';

export type RhineAccentId = 'orange' | 'amber' | 'teal' | 'blue' | 'emerald';
export type RhineBgPattern = 'grid' | 'diagonal' | 'horizon' | 'isometric' | 'minimal';
export type BootSplashMode = 'session' | 'always' | 'off';
export type BootSplashStyle = 'mobius' | 'rhine-os';

export interface AppSettings {
  theme: AppTheme;
  accentColor: RhineAccentId;
  bgPattern: RhineBgPattern;
  showWatermark: boolean;
  showAmbientGlow: boolean;
  cyberPracticeMode: boolean;
  cyberSoundEnabled: boolean;
  cyberIntensity: CyberIntensity;
  bootSplashMode: BootSplashMode;
  bootSplashStyle: BootSplashStyle;
  bootSoundEnabled: boolean;
  operatorName: string;
  operatorId: string;
  welcomeSubtitle: string;
  dailyGoal: number;
  autoRemoveWrongAfter: number; // 0 = manual only
  shortcutsEnabled: boolean;
  reciteMaskByDefault: boolean;
  fastPracticeMode: boolean;
  fastAutoNextOnCorrect: boolean;
  preservePracticeHistory: boolean;
  swipeNavEnabled: boolean;
  readerFontScale: ReaderFontScale;
  readerLineHeight: ReaderLineHeight;
  lastBackupAt: number;
  backupReminderDays: number;
  githubGistToken: string;
  githubGistId: string;
  lastCloudSyncAt: number;
  autoCloudBackup: boolean;
  geminiMode: GeminiMode;
  geminiApiKey: string;
  geminiModel: string;
  geminiBaseUrl: string;
}

export interface ParsedQuestionDraft {
  tempId: string;
  type: QuestionType;
  stem: string;
  options: QuestionOption[];
  answer: string[];
  explanation: string;
  subject: string;
  chapter: string;
  tags: string[];
  difficulty: Difficulty;
  textbookRef?: string;
  warnings: string[];
  rawSnippet?: string;
}

export type AppView =
  | 'dashboard'
  | 'bank'
  | 'practice'
  | 'exam'
  | 'review'
  | 'recite'
  | 'wrong'
  | 'favorites'
  | 'history';

export interface BackupPayload {
  version: number;
  exportedAt: number;
  app: 'drillbench';
  questions: Question[];
  progress: QuestionProgress[];
  records: SessionRecord[];
  dailyLogs: DailyActivity[];
  attemptEvents?: AttemptEvent[];
  confusionPairs?: ConfusionPair[];
  settings?: AppSettings;
}

export interface PracticeLaunchIntent {
  id: number;
  target: 'practice' | 'recite' | 'exam';
  questionIds?: string[];
  subject?: string;
  chapter?: string;
  tag?: string;
  onlyWrong?: boolean;
  onlyBookmarked?: boolean;
  order?: 'sequential' | 'random' | 'unattempted';
  autoStart?: boolean;
  fastMode?: boolean;
  label?: string;
}
