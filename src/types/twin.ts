export type TwinRole = 'Founder' | 'Investor' | 'Operator' | 'Researcher';
export type TwinBias = 'evidence' | 'demand' | 'owner';
export type TwinTone = 'Brief' | 'Warm' | 'Direct';
export type DimKey = 'businessFit' | 'contribution' | 'outcomes' | 'crossVerify' | 'contactability';
export type DiscussionMode = 'unified' | 'legends' | 'builders';

export interface AuthSession {
  userId: string;
  accountId?: string;
  email: string;
  phone?: string;
  phoneVerified?: boolean;
  token?: string;
  accountToken?: string;
  walletAddress?: string;
  privyUserId?: string;
  verified: boolean;
  twinName: string;
  twinNamed: boolean;
  signedInAt: number;
  source: 'api' | 'standalone' | 'local';
}

export type InviteChannelKey = 'email' | 'x' | 'linkedin';

export type EmailDeliveryStatus =
  | 'sent_via_resend'
  | 'sent_via_smtp'
  | 'queued_provider_unconfigured'
  | 'queued_provider_error'
  | 'backend_offline';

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
  status: 'sent' | 'queued' | 'joined' | 'failed';
  delivery_status?: EmailDeliveryStatus | string;
  follow_up_status?: string;
  follow_up_cadence?: string;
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
  deliveryStatus: EmailDeliveryStatus | string;
  deliveryMode?: string;
  source: 'api' | 'error';
  note?: string;
  error?: string;
}

export type ByokProvider =
  | 'auto'
  | 'openai'
  | 'openrouter'
  | 'deepseek'
  | 'huggingface'
  | 'anthropic'
  | 'gemini'
  | 'ollama'
  | 'openai_compatible';

export interface ByokLlmConfig {
  provider: ByokProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface SystemIntegrationsStatus {
  ok: boolean;
  database: {
    ok: boolean;
    engine: string;
    path: string;
    journal_mode: string;
  };
  world_compiler: {
    ok: boolean;
    ontology_version: string;
    backend: string;
  };
  llm: {
    configured: boolean;
    active_provider: string | null;
    available_models: string[];
    providers: {
      openai: { configured: boolean; base_url: string; default_model: string };
      anthropic: { configured: boolean; default_model: string };
      gemini: { configured: boolean; default_model: string };
      ollama: { configured: boolean; reachable: boolean; base_url: string; models: string[] };
    };
  };
  email: {
    configured: boolean;
    provider: string | null;
  };
  tts: {
    configured: boolean;
    providers: string[];
  };
  nostr_relays: string[];
  webrtc_signaling: {
    ok: boolean;
    mode: string;
  };
}

export interface WorldModelSummary {
  scenario_id: string;
  query_id: string;
  task_type: string;
  targets: string[];
  entity_count: number;
  relation_count: number;
  entities: string[];
  omega_version: string;
  state_snapshot_hash: string;
  world_manifest_hash: string;
}

export type CommitmentStatus =
  | 'open'
  | 'fulfilled_on_time'
  | 'fulfilled_late'
  | 'disputed'
  | 'defaulted';

export type VerificationStatus = Exclude<CommitmentStatus, 'open'>;

export interface PassportCommitment {
  commitment_id: string;
  account_id: string;
  counterparty: string;
  amount_usd: number;
  criterion: string;
  due_date: string;
  status: CommitmentStatus;
  predicted_prob: number;
  prev_hash: string;
  digest_sha256: string;
  created_at: string;
  resolved_at: string | null;
}

export interface TrustPassportData {
  account_id: string;
  tier: number;
  credit_limit_usd: number;
  single_tx_cap_usd: number;
  base_credit_limit_usd: number;
  verified_volume_usd: number;
  total_commitments: number;
  open_commitments: number;
  fulfilled_count: number;
  fulfilled_on_time_count: number;
  fulfilled_late_count: number;
  disputed_count: number;
  defaulted_count: number;
  on_time_streak: number;
  unique_counterparties: number;
  brier_score: number | null;
  chain_head_hash: string;
  commitments: PassportCommitment[];
}

export interface TwinPermissionsScopes {
  calendar_readonly: boolean;
  email_readonly: boolean;
  notes_readonly: boolean;
  github_readonly: boolean;
  social_readonly: boolean;
}

export interface TwinPermissionsActions {
  auto_find_peers: boolean;
  auto_send_invites: boolean;
  auto_join_rooms: boolean;
  auto_sign_commitments: boolean;
}

export interface TwinPermissionsData {
  account_id: string;
  scopes: TwinPermissionsScopes;
  actions: TwinPermissionsActions;
  updated_at: string | null;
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
