export type TwinRole = 'Founder' | 'Investor' | 'Operator' | 'Researcher';
export type TwinBias = 'evidence' | 'demand' | 'owner';
export type TwinTone = 'Brief' | 'Warm' | 'Direct';
export type DimKey = 'businessFit' | 'contribution' | 'outcomes' | 'crossVerify' | 'contactability';
export type DiscussionMode = 'unified' | 'legends' | 'builders';

export interface AuthSession {
  userId: string;
  email: string;
  token?: string;
  verified: boolean;
  twinName: string;
  twinNamed: boolean;
  signedInAt: number;
  source: 'api' | 'local';
}

export type InviteChannelKey = 'email' | 'x' | 'linkedin';

export interface InviteChannelScore {
  channel: InviteChannelKey;
  label: string;
  reach_rate_pct: number;
  available: boolean;
  target: string;
  handle: string;
  rationale: string;
}

export interface EmailInviteRecipient {
  invite_id?: string;
  name: string;
  email: string;
  role: string;
  organization: string;
  status: 'sent' | 'queued_local' | 'joined';
  best_channel?: InviteChannelKey;
  dual_send_email_fallback?: boolean;
  channels?: InviteChannelScore[];
  subject?: string;
  body_preview?: string;
  x_dm?: string;
  x_url?: string;
  linkedin_dm?: string;
  linkedin_url?: string;
  mailto_url?: string;
}

export type EmailInviteRecord = EmailInviteRecipient;

export interface EmailInviteReceipt {
  id: string;
  roomId: string;
  topic: string;
  recipients: EmailInviteRecipient[];
  sentAt: number;
  inviteUrl: string;
  source: 'api' | 'local';
  note?: string;
}

export interface TwinTrainingRecord {
  id: string;
  roomId: string;
  topic: string;
  mode: DiscussionMode;
  participants: string[];
  yourConclusion: string;
  twinConclusion: string;
  twinName: string;
  createdAt: number;
  syncedToBackend: boolean;
}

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
