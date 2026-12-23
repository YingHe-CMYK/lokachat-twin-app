export type TwinRole = 'Founder' | 'Investor' | 'Operator' | 'Researcher';
export type TwinBias = 'evidence' | 'demand' | 'owner';
export type TwinTone = 'Brief' | 'Warm' | 'Direct';
export type DimKey = 'businessFit' | 'contribution' | 'outcomes' | 'crossVerify' | 'contactability';

export interface SourceLink {
  label: string;
  url: string;
  domain: string;
  kind: 'interview' | 'press' | 'official';
}

export interface CounterpartyInfo {
  name: string;
  role: string;
  org: string;
  why: string;
  ask: string;
  proofUrl?: string;
}

export interface ContactStep {
  label: string;
  detail: string;
  status: 'verified' | 'unverified' | 'fallback';
}

export interface PersonRecord {
  key: string;
  name: string;
  role: string;
  organization: string;
  topicLabel: string;
  bio: string;
  askFirst: string;
  roleCategory: 'founder' | 'investor' | 'operator';
  tags: string[];
  directContribution: boolean;
  hasQuantifiedOutcome: boolean;
  sources: SourceLink[];
  counterparty?: CounterpartyInfo;
  contactWaterfall: {
    verificationTier: 'verified-direct' | 'pattern-checked' | 'social-verified' | 'team-route' | 'fallback';
    selectedChannel: string;
    summaryLine: string;
    steps: ContactStep[];
  };
}

export interface DimensionScore {
  key: DimKey;
  label: string;
  shortLabel: string;
  score: number;
  summary: string;
}

export interface TenCheckItem {
  id: string;
  dimKey: DimKey;
  dimLabel: string;
  question: string;
  passed: boolean;
  newlyPassed?: boolean;
  evidence: string;
}

export interface ScoredCandidate {
  key: string;
  person: PersonRecord;
  rank: number;
  tier: 'verified' | 'related';
  matchPct: number;
  passedCount: number;
  iteratedDelta: number;
  dimensions: DimensionScore[];
  tenChecks: TenCheckItem[];
  failedChecks: TenCheckItem[];
}

export interface SearchScoreResult {
  query: string;
  iterationRound: number;
  topMatchPct: number;
  lowBatchAvgPct: number;
  candidates: ScoredCandidate[];
}

export interface CognitivePair {
  id: string;
  observedLabel: string;
  observed: string;
  inferredLabel: string;
  inferred: string;
  actionLabel: string;
  actionQuery: string;
  status: 'active' | 'confirmed' | 'revised';
  feedbackNote: string;
}

export interface LiveNudge {
  id: string;
  text: string;
  actionLabel: string;
  dimKey: DimKey;
}

export interface MessageItem {
  id: string;
  sender: 'you' | 'them';
  text: string;
  provenance: 'user_sent' | 'demo_simulated';
  createdAt: number;
}

export interface MessageThread {
  candidateKey: string;
  person: PersonRecord;
  status: 'ready' | 'sent' | 'replied';
  updatedAt: number;
  messages: MessageItem[];
}

export interface LlmConfig {
  mode: 'local_demo' | 'custom_llm';
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface SourceCatalogItem {
  id: string;
  title: string;
  boost: number;
  placeholder: string;
  desc: string;
}

export interface TrainingTaskItem {
  id: string;
  title: string;
  boost: number;
  desc: string;
}

export interface ConnectedSourceRecord {
  connected: boolean;
  value: string;
  connectedAt: number;
}

export interface TwinMindState {
  version: number;
  onboarded: boolean;
  twinName: string;
  role: TwinRole;
  currentGoal: string;
  bias: TwinBias;
  tone: TwinTone;
  focusDimension: DimKey | '';
  similarityPct: number;
  lastSimilarityGain: string;
  connectedSources: Record<string, ConnectedSourceRecord>;
  completedTasks: Record<string, boolean>;
  attention: {
    weeks: number;
    traces: number;
    silences: number;
    lastFlash: string;
  };
  hesitationInspections: string[];
  liveNudge: LiveNudge | null;
  hypothesis: string;
  cognitivePair: CognitivePair;
  remembered: string[];
  llmConfig: LlmConfig;
}
