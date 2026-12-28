import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AuthSession,
  ByokLlmConfig,
  CognitivePair,
  ConnectedSourceRecord,
  DimKey,
  DiscussionMode,
  EmailInviteReceipt,
  EmailInviteRecipient,
  LlmConfig,
  MessageThread,
  PersonRecord,
  SourceCatalogItem,
  SystemIntegrationsStatus,
  TrainingTaskItem,
  TwinBias,
  TwinMindState,
  TwinRole,
  TwinTone,
  TwinTrainingRecord,
  WorldModelSummary,
} from '../types/twin';
import { DEFAULT_LLM_CONFIG, synthesizeTheoryOfMindWithModel } from '../services/llmProvider';
import { generateSimulatedReply, recordSilentReply } from '../engine/replyOptimizer';
import { scorePeopleSearch } from '../engine/scoringEngine';
import { MOONSHOT_IDEAS, MoonshotIdea } from '../data/moonshotIdeas';
import {
  getLegendById,
  LegendProfile,
  matchLegendsForIdea,
} from '../data/legends';
import {
  AccountServerConfig,
  fetchAccountConfig,
  PrivySyncPayload,
  PrivySyncResult,
  readAccountServerUrl,
  saveAccountCompanion,
  syncPrivyIdentityToPlatform,
  writeAccountServerUrl,
} from '../services/accountBridge';
import {
  AgentSourceKind,
  CustomExternalAgent,
  deleteCustomExternalAgent,
  ExternalEndpointProtocol,
  loadCustomExternalAgents,
  saveCustomExternalAgent,
} from '../services/agentRuntime';
import {
  acceptCallRemote,
  CallInvitation,
  checkPlatformHealth,
  confirmInviteJoinRemote,
  createRoomRemote,
  declineCallRemote,
  DEFAULT_PLATFORM_API_URL,
  endCallRemote,
  endRoomRemote,
  fetchRoomMessagesRemote,
  fetchSystemIntegrations,
  fetchTwinTrainingRemote,
  getServerBaseUrl,
  getSessionBearerToken,
  inviteCallRemote,
  loadApiBaseUrl,
  PlatformHealthResult,
  pollPendingCallsRemote,
  postRoomMessageRemote,
  saveApiBaseUrl,
  saveTwinNameRemote,
  SaveTwinNameResult,
  saveTwinTrainingRemote,
  sendAuthCode,
  SendAuthCodeResult,
  sendSmsAuthCodeRemote,
  SendSmsAuthCodeResult,
  sendChatTurnRemote,
  sendEmailInvitesRemote,
  setSessionBearerToken,
  verifyAuthCode,
  VerifyAuthCodeResult,
  verifySmsAuthCodeRemote,
  VerifySmsAuthCodeResult,
} from '../services/platformApi';
import {
  evolveOutreachWithLlm,
  persistOutreachLogEntry,
} from '../services/standaloneOutreach';
import {
  createFreshVaultIdentity,
  decryptVaultEvent,
  loadNostrVaultState,
  NostrVaultEvent,
  NostrVaultIdentity,
  saveNostrVaultState,
  sealAndSyncNostrEvent,
} from '../services/nostrVault';

const MIND_KEY = '@lokachat/twin-mind-v2';
const THREADS_KEY = '@lokachat/twin-threads-v1';
const AUTH_SESSION_KEY = '@lokachat/auth-session-v1';
const TWIN_TRAINING_KEY = '@lokachat/twin-training-v1';
const BYOK_CONFIG_KEY = '@lokachat/byok-llm-v1';

export const DEFAULT_BYOK_CONFIG: ByokLlmConfig = {
  provider: 'auto',
  apiKey: '',
  baseUrl: '',
  model: '',
};
export const DEFAULT_GOAL =
  'Building a recurring-revenue exchange and verifying how institutional buyers underwrite bids';

export const SOURCE_CATALOG: SourceCatalogItem[] = [
  {
    id: 'linkedin',
    title: 'LinkedIn / Public Bio',
    boost: 8,
    placeholder: 'https://linkedin.com/in/your-profile',
    desc: 'Collect work history, operating roles, and verified track record.',
  },
  {
    id: 'x',
    title: 'X / Public Writing',
    boost: 7,
    placeholder: 'https://x.com/yourhandle',
    desc: 'Learn your voice, thesis patterns, and people you follow closely.',
  },
  {
    id: 'github',
    title: 'GitHub / Shipped Work',
    boost: 6,
    placeholder: 'https://github.com/yourhandle',
    desc: 'Index repositories, technical depth, and firsthand projects.',
  },
  {
    id: 'notes',
    title: 'Personal Notes & Thesis',
    boost: 6,
    placeholder: 'e.g. Institutional buyers only bid once data is clean…',
    desc: 'Import working hypotheses, deal criteria, and judgment guardrails.',
  },
  {
    id: 'nostr_graph',
    title: 'Nostr Relay Social Graph',
    boost: 5,
    placeholder: 'wss://relay.loka.chat',
    desc: 'Sync cryptographic web-of-trust edges and verified peer keys.',
  },
];

export const TRAINING_CATALOG: TrainingTaskItem[] = [
  {
    id: 'onboarding',
    title: '3-step identity & voice setup',
    boost: 10,
    desc: 'Named your Twin, set your core problem, and locked message voice.',
  },
  {
    id: 'tom_calibrate',
    title: 'Calibrate Theory of Mind',
    boost: 4,
    desc: 'Confirm or sharpen your Twin’s live read of your unspoken focus.',
  },
  {
    id: 'first_search',
    title: 'Run a 10-check people search',
    boost: 4,
    desc: 'Let your Twin score real candidates against your proof criteria.',
  },
  {
    id: 'auto_iterate',
    title: 'Auto-iterate a low-match batch',
    boost: 4,
    desc: 'Train the Finder agent to raise ~51% matches through deeper checks.',
  },
  {
    id: 'rate_candidate',
    title: 'Rate a candidate Yes / No',
    boost: 3,
    desc: 'Teach your Twin which profiles truly fit your taste.',
  },
];

export interface RoundtableParticipant {
  id: string;
  name: string;
  initials: string;
  role: string;
  organization: string;
  kind: 'legend' | 'builder' | 'twin';
  voicePitch?: number;
  voiceRate?: number;
  voiceLangHint?: 'en-US' | 'en-GB';
  email?: string;
  agentSourceKind?: AgentSourceKind;
  upstreamSkillUrl?: string;
  hfModelId?: string;
  externalEndpointUrl?: string;
  externalProtocol?: ExternalEndpointProtocol;
  externalApiKey?: string;
  externalModel?: string;
}

export interface RoundtableTurn {
  id: string;
  sender: 'you' | 'peer' | 'ai';
  senderName: string;
  speakerId?: string;
  text: string;
  createdAt: number;
  nostrEventId?: string;
  syncedToBackend?: boolean;
  cipher?: string;
  provider?: string;
  model?: string;
  agentSourceLabel?: string;
  latencyMs?: number;
  voicePitch?: number;
  voiceRate?: number;
  voiceLangHint?: 'en-US' | 'en-GB';
  savedToTraining?: boolean;
}

export interface RoundtableLlmError {
  code: string;
  detail: string;
  failedMessage: string;
  speakerName: string;
}

export interface ActiveVoiceCall {
  callId: string;
  roomId: string;
  topic: string;
  ideaSubtitle?: string;
  query?: string;
  category?: string;
  mode: DiscussionMode;
  peerName: string;
  peerRole: string;
  peerOrg: string;
  peerInitials: string;
  participants: RoundtableParticipant[];
  legendsBackup: RoundtableParticipant[];
  buildersBackup: RoundtableParticipant[];
  worldManifestHash?: string;
  worldModelSummary?: WorldModelSummary | null;
  roomCompileError?: string | null;
  emailInviteReceipt: EmailInviteReceipt | null;
  invitingEmail: boolean;
  awaitingReply: boolean;
  llmError: RoundtableLlmError | null;
  addressedParticipantId: string | null;
  relayAll: boolean;
  capturedTrainingCount: number;
  startedAt: number;
  source: 'api' | 'local';
  suggestedQuestions: string[];
  turns: RoundtableTurn[];
}

export function computeSimilarity(
  connectedSources: Record<string, ConnectedSourceRecord>,
  completedTasks: Record<string, boolean>,
): number {
  let score = 54;
  for (const src of SOURCE_CATALOG) {
    if (connectedSources?.[src.id]?.connected) score += src.boost;
  }
  for (const task of TRAINING_CATALOG) {
    if (completedTasks?.[task.id]) score += task.boost;
  }
  return Math.min(99, Math.max(54, score));
}

export function biasLabelOf(bias: TwinBias): string {
  return { evidence: 'Proof first', demand: 'Fast signal', owner: 'Direct owners' }[bias] || 'Proof first';
}

function buildCognitivePair(
  twinName: string,
  role: TwinRole,
  goal: string,
  bias: TwinBias,
  tone: TwinTone,
): CognitivePair {
  const isCashflow = /recurring|exchange|underwrit|cash[- ]?flow|receivable|pipe|bid/i.test(goal);
  if (isCashflow) {
    return {
      id: 'pair_primary',
      observedLabel: 'Persistent attention · 6w · 14 traces · 1 silence',
      observed:
        'Over 6 weeks you kept returning to recurring-revenue underwriting notes, opened 2 acquisition-financing profiles twice, and sent 0 messages.',
      inferredLabel: `Theory of Mind · ${twinName}’s read`,
      inferred:
        'You doubt growth pitches—what’s still unproven is why institutional buyers bid on day one, and opaque cohort terms made you pause.',
      actionLabel: 'Deploy Find people →',
      actionQuery:
        'Find cash-flow and recurring-revenue exchange founders who unlocked institutional bids, with buyer counterparty verification.',
      status: 'active',
      feedbackNote: '',
    };
  }
  const biasText =
    bias === 'demand'
      ? 'reachable decision-makers'
      : bias === 'owner'
        ? 'hands-on builders who shipped it themselves'
        : 'firsthand operating proof over credentials';
  return {
    id: 'pair_primary',
    observedLabel: 'Persistent attention · live profile signals',
    observed: `Tracked your ${role.toLowerCase()} focus (“${goal.slice(0, 74)}${goal.length > 74 ? '…' : ''}”) calibrated for ${biasLabelOf(bias).toLowerCase()}.`,
    inferredLabel: `Theory of Mind · ${twinName}’s read`,
    inferred: `You don’t want generic advice—you want ${biasText} who already solved this exact bottleneck, written to in a ${tone.toLowerCase()} voice.`,
    actionLabel: 'Deploy Find people →',
    actionQuery: goal,
    status: 'active',
    feedbackNote: '',
  };
}

function createSeedMind(): TwinMindState {
  const twinName = 'Nora';
  const role: TwinRole = 'Founder';
  const bias: TwinBias = 'evidence';
  const tone: TwinTone = 'Brief';
  const connectedSources: Record<string, ConnectedSourceRecord> = {
    nostr_graph: { connected: true, value: 'wss://relay.loka.chat', connectedAt: Date.now() },
  };
  const completedTasks: Record<string, boolean> = { onboarding: true };
  return {
    version: 2,
    onboarded: true,
    twinName,
    role,
    currentGoal: DEFAULT_GOAL,
    bias,
    tone,
    focusDimension: '',
    similarityPct: computeSimilarity(connectedSources, completedTasks),
    lastSimilarityGain: '',
    connectedSources,
    completedTasks,
    attention: { weeks: 6, traces: 14, silences: 1, lastFlash: '' },
    hesitationInspections: [],
    liveNudge: null,
    hypothesis: 'Institutional buyers only bid on recurring revenue once raw billing data removes adverse selection.',
    cognitivePair: buildCognitivePair(twinName, role, DEFAULT_GOAL, bias, tone),
    remembered: [
      'Weighs firsthand operating proof over job titles',
      'Checks both sides of a transaction before committing',
    ],
    llmConfig: DEFAULT_LLM_CONFIG,
  };
}

function initialsFrom(name: string): string {
  const parts = (name || 'LC').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'LC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function legendToParticipant(legend: LegendProfile): RoundtableParticipant {
  return {
    id: legend.id,
    name: legend.name,
    initials: legend.initials,
    role: legend.role,
    organization: legend.organization,
    kind: 'legend',
    voicePitch: legend.voicePitch,
    voiceRate: legend.voiceRate,
    voiceLangHint: legend.voiceLangHint,
    agentSourceKind: legend.agentSourceKind,
    upstreamSkillUrl: legend.upstreamSkillUrl,
    hfModelId: legend.hfModelId,
  };
}

function buildFallbackBuildersForTopic(topic: string, query?: string): RoundtableParticipant[] {
  const scored = scorePeopleSearch(query || topic || 'founder systems builder', { bias: 'evidence' });
  return scored.candidates.slice(0, 2).map((c, idx) => ({
    id: c.key,
    name: c.person.name,
    initials: initialsFrom(c.person.name),
    role: c.person.role,
    organization: c.person.organization,
    kind: 'builder' as const,
    voicePitch: idx === 0 ? 0.98 : 1.02,
    voiceRate: idx === 0 ? 0.99 : 1.01,
    voiceLangHint: idx === 0 ? ('en-US' as const) : ('en-GB' as const),
  }));
}

interface TwinContextValue {
  hydrated: boolean;
  mind: TwinMindState;
  threads: MessageThread[];
  unreadCount: number;
  // Auth & 3-step onboarding session (Email + Phone SMS Verification first)
  authSession: AuthSession | null;
  requestEmailCode: (email: string) => Promise<SendAuthCodeResult>;
  verifyEmailSession: (email: string, code: string) => Promise<VerifyAuthCodeResult>;
  requestSmsCode: (email: string, phone: string, countryCode?: string) => Promise<SendSmsAuthCodeResult>;
  verifySmsSession: (
    email: string,
    phone: string,
    code: string,
    countryCode?: string,
  ) => Promise<VerifySmsAuthCodeResult>;
  startStandaloneSession: (optionalEmail?: string) => Promise<AuthSession>;
  saveTwinName: (twinName: string) => Promise<SaveTwinNameResult>;
  signOutAndResetSetup: () => Promise<void>;
  // Dual Discussion Mode
  discussionMode: DiscussionMode;
  setDiscussionMode: (mode: DiscussionMode) => void;
  // Real BYOK LLM & System Integrations
  byokConfig: ByokLlmConfig;
  updateByokConfig: (patch: Partial<ByokLlmConfig>) => void;
  integrations: SystemIntegrationsStatus | null;
  refreshIntegrations: () => Promise<SystemIntegrationsStatus | null>;
  // Connected External & Upstream Custom Agents
  customExternalAgents: CustomExternalAgent[];
  addCustomExternalAgent: (
    draft: Omit<CustomExternalAgent, 'id' | 'initials' | 'createdAt'> & { id?: string },
  ) => Promise<CustomExternalAgent>;
  removeCustomExternalAgent: (id: string) => Promise<void>;
  // Twin Training conclusions
  twinTraining: TwinTrainingRecord[];
  recordTwinTrainingConclusion: (input: {
    roomId: string;
    topic: string;
    mode: DiscussionMode;
    participants: string[];
    yourConclusion: string;
    twinConclusion: string;
  }) => Promise<TwinTrainingRecord>;
  syncTwinTraining: () => Promise<void>;
  // Platform backend status
  apiBaseUrl: string;
  apiOnline: boolean;
  apiHealth: PlatformHealthResult | null;
  updateApiBaseUrl: (rawUrl: string) => Promise<PlatformHealthResult>;
  pingPlatformApi: () => Promise<PlatformHealthResult>;
  // Account Server (:8780) & Privy Identity Bridge
  accountServerUrl: string;
  accountConfig: AccountServerConfig | null;
  walletAddress?: string;
  privyUserId?: string;
  updateAccountServerUrl: (rawUrl: string) => Promise<{ ok: boolean; config: AccountServerConfig; error?: string }>;
  probeAccountServer: (overrideUrl?: string) => Promise<{ ok: boolean; config: AccountServerConfig; error?: string }>;
  syncPrivySession: (payload: PrivySyncPayload) => Promise<PrivySyncResult>;
  // Nostr E2EE Vault
  vaultIdentity: NostrVaultIdentity;
  vaultEvents: NostrVaultEvent[];
  sealVaultMessage: (input: { roomId: string; roomTitle: string; senderName: string; plaintext: string; kind?: number }) => Promise<NostrVaultEvent>;
  rotateVaultKey: () => Promise<NostrVaultIdentity>;
  updateRelayUrl: (relayUrl: string) => Promise<void>;
  decryptVaultEventLocal: (event: NostrVaultEvent) => Promise<{ ok: boolean; plaintext?: string; error?: string }>;
  // Incoming Call & Voice Roundtable
  incomingCall: CallInvitation | null;
  activeCall: ActiveVoiceCall | null;
  triggerSimulatedCall: (custom?: {
    callerName?: string;
    callerRole?: string;
    callerOrg?: string;
    topic?: string;
    ideaId?: string;
    ideaSubtitle?: string;
  }) => Promise<CallInvitation>;
  acceptIncomingCall: () => Promise<void>;
  declineIncomingCall: () => Promise<void>;
  startDirectCall: (params: {
    peerName: string;
    peerRole: string;
    peerOrg: string;
    topic: string;
    ideaSubtitle?: string;
    query?: string;
    category?: string;
    mode?: DiscussionMode;
    participants?: RoundtableParticipant[];
    buildersBackup?: RoundtableParticipant[];
    legendsBackup?: RoundtableParticipant[];
    suggestedQuestions?: string[];
  }) => Promise<void>;
  resendRoomEmailInvites: () => Promise<EmailInviteReceipt | null>;
  evolveRoomOutreachRecipient: (
    recipientIndex: number,
  ) => Promise<{ ok: boolean; error?: string }>;
  confirmInviteJoinAndRing: (recipient?: EmailInviteRecipient) => Promise<CallInvitation | null>;
  sendRoundtableUtterance: (text: string) => Promise<void>;
  retryLastRoundtableTurn: () => Promise<void>;
  setAddressedParticipant: (participantId: string | null) => void;
  setRelayAllMode: (enabled: boolean) => void;
  endActiveCall: () => Promise<void>;
  // Existing Twin actions
  completeOnboarding: (payload: {
    twinName: string;
    role: TwinRole;
    currentGoal: string;
    bias: TwinBias;
    tone: TwinTone;
    skipped?: boolean;
  }) => void;
  updateProfile: (patch: Partial<{ twinName: string; role: TwinRole; currentGoal: string; bias: TwinBias; tone: TwinTone }>) => void;
  updateLlmConfig: (patch: Partial<LlmConfig>) => void;
  setFocusDimension: (dim: DimKey | '') => void;
  connectSource: (sourceId: string, rawValue: string) => void;
  disconnectSource: (sourceId: string) => void;
  completeTrainingTask: (taskId: string) => void;
  confirmPair: () => void;
  refinePair: (payload: { bias?: TwinBias; customText?: string; note?: string }) => void;
  recordInspectWithoutMessage: (person: PersonRecord) => void;
  resolveLiveNudge: (accept: boolean) => void;
  recordSearchEvent: (query: string) => void;
  recordBatchIterated: (avgMatch: number) => void;
  recordCandidateFeedback: (person: PersonRecord, verdict: 'yes' | 'no') => void;
  sendMessage: (person: PersonRecord, text: string) => void;
  simulateReply: (person: PersonRecord) => void;
  resetOnboarding: () => void;
}

const TwinContext = createContext<TwinContextValue | null>(null);

export function TwinProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [mind, setMind] = useState<TwinMindState>(createSeedMind);
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [discussionMode, setDiscussionMode] = useState<DiscussionMode>('unified');
  const [twinTraining, setTwinTraining] = useState<TwinTrainingRecord[]>([]);
  const [byokConfig, setByokConfig] = useState<ByokLlmConfig>(DEFAULT_BYOK_CONFIG);
  const [integrations, setIntegrations] = useState<SystemIntegrationsStatus | null>(null);
  const [customExternalAgents, setCustomExternalAgents] = useState<CustomExternalAgent[]>([]);

  const authSessionRef = useRef<AuthSession | null>(null);
  authSessionRef.current = authSession;
  const mindRef = useRef<TwinMindState>(mind);
  mindRef.current = mind;
  const byokConfigRef = useRef<ByokLlmConfig>(byokConfig);
  byokConfigRef.current = byokConfig;
  const twinTrainingRef = useRef<TwinTrainingRecord[]>(twinTraining);
  twinTrainingRef.current = twinTraining;
  const customExternalAgentsRef = useRef<CustomExternalAgent[]>(customExternalAgents);
  customExternalAgentsRef.current = customExternalAgents;

  // Platform API state
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(DEFAULT_PLATFORM_API_URL);
  const [apiHealth, setApiHealth] = useState<PlatformHealthResult | null>(null);
  const apiOnline = Boolean(apiHealth?.ok);

  // Account Server (:8780) & Privy Bridge state
  const [accountServerUrl, setAccountServerUrl] = useState<string>('');
  const [accountConfig, setAccountConfig] = useState<AccountServerConfig | null>(null);
  const accountServerUrlRef = useRef<string>('');
  accountServerUrlRef.current = accountServerUrl;

  // Nostr Vault state
  const [vaultIdentity, setVaultIdentity] = useState<NostrVaultIdentity>(() => createFreshVaultIdentity(1));
  const [vaultEvents, setVaultEvents] = useState<NostrVaultEvent[]>([]);
  const vaultIdentityRef = useRef<NostrVaultIdentity>(vaultIdentity);
  vaultIdentityRef.current = vaultIdentity;

  // Incoming Call + Voice Roundtable state
  const [incomingCall, setIncomingCall] = useState<CallInvitation | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveVoiceCall | null>(null);
  const seenCallIdsRef = useRef<Set<string>>(new Set());
  const incomingCallRef = useRef<CallInvitation | null>(null);
  const activeCallRef = useRef<ActiveVoiceCall | null>(null);
  incomingCallRef.current = incomingCall;
  activeCallRef.current = activeCall;

  // Hydrate auth session, twin training, mind, threads, platform URL & Nostr vault
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rawMind, rawThreads, rawSession, rawTraining, rawByok, savedUrl, savedAccountUrl, vaultState] = await Promise.all([
          AsyncStorage.getItem(MIND_KEY),
          AsyncStorage.getItem(THREADS_KEY),
          AsyncStorage.getItem(AUTH_SESSION_KEY),
          AsyncStorage.getItem(TWIN_TRAINING_KEY),
          AsyncStorage.getItem(BYOK_CONFIG_KEY),
          loadApiBaseUrl(),
          readAccountServerUrl(),
          loadNostrVaultState(),
        ]);
        if (!alive) return;

        let parsedSession: AuthSession | null = null;
        if (rawSession) {
          try {
            const s = JSON.parse(rawSession) as AuthSession;
            if (s && typeof s.email === 'string') {
              parsedSession = s;
              setAuthSession(s);
              setSessionBearerToken(s.token);
            }
          } catch {
            // ignore corrupted session
          }
        }

        if (rawByok) {
          try {
            const parsedB = JSON.parse(rawByok) as Partial<ByokLlmConfig>;
            if (parsedB && typeof parsedB === 'object') {
              const mergedByok = { ...DEFAULT_BYOK_CONFIG, ...parsedB };
              byokConfigRef.current = mergedByok;
              setByokConfig(mergedByok);
            }
          } catch {
            // ignore corrupted BYOK config
          }
        }

        if (rawTraining) {
          try {
            const parsedTr = JSON.parse(rawTraining);
            if (Array.isArray(parsedTr)) {
              setTwinTraining(parsedTr as TwinTrainingRecord[]);
            }
          } catch {
            // ignore corrupted training records
          }
        }

        if (rawMind) {
          const parsed = JSON.parse(rawMind);
          if (parsed && parsed.version === 2) {
            const connectedSources = parsed.connectedSources || {};
            const completedTasks = parsed.completedTasks || {};
            const resolvedTwinName =
              (parsedSession?.twinName && parsedSession.twinName.trim()) || parsed.twinName || 'Nora';
            setMind({
              ...createSeedMind(),
              ...parsed,
              twinName: resolvedTwinName,
              onboarded: Boolean(
                parsedSession?.verified &&
                  parsedSession?.email?.trim() &&
                  parsedSession?.phoneVerified &&
                  parsedSession?.twinNamed,
              ),
              connectedSources,
              completedTasks,
              similarityPct: computeSimilarity(connectedSources, completedTasks),
              llmConfig: { ...DEFAULT_LLM_CONFIG, ...(parsed.llmConfig || {}) },
            });
          }
        } else if (parsedSession?.twinName) {
          setMind(prev => ({
            ...prev,
            twinName: parsedSession!.twinName,
            onboarded: Boolean(parsedSession!.verified && parsedSession!.twinNamed),
          }));
        }

        if (rawThreads) {
          const parsedT = JSON.parse(rawThreads);
          if (Array.isArray(parsedT)) setThreads(parsedT);
        }
        setApiBaseUrl(savedUrl);
        setAccountServerUrl(savedAccountUrl);
        accountServerUrlRef.current = savedAccountUrl;
        setVaultIdentity(vaultState.identity);
        setVaultEvents(vaultState.events);

        // Only probe Account Server (:8780) when user explicitly configured a URL (zero standalone timeout)
        if (savedAccountUrl) {
          fetchAccountConfig(savedAccountUrl)
            .then(cfgRes => {
              if (alive && cfgRes.ok) {
                setAccountConfig(cfgRes.config);
              }
            })
            .catch(() => {});
        }

        loadCustomExternalAgents(savedUrl, parsedSession?.token || '')
          .then(list => {
            if (alive) {
              customExternalAgentsRef.current = list;
              setCustomExternalAgents(list);
            }
          })
          .catch(() => {});

        // Initial non-blocking health check + remote twin training sync
        checkPlatformHealth(savedUrl)
          .then(res => {
            if (!alive) return;
            setApiHealth(res);
            if (res.ok) {
              fetchSystemIntegrations()
                .then(intRes => {
                  if (alive && intRes.ok && intRes.data) setIntegrations(intRes.data);
                })
                .catch(() => {});
              fetchTwinTrainingRemote({
                email: parsedSession?.email,
                userId: parsedSession?.userId,
              })
                .then(remote => {
                  if (!alive || !remote.ok || remote.records.length === 0) return;
                  setTwinTraining(prev => {
                    const map = new Map<string, TwinTrainingRecord>();
                    for (const r of [...remote.records, ...prev]) {
                      if (!map.has(r.id)) map.set(r.id, r);
                    }
                    const merged = Array.from(map.values())
                      .sort((a, b) => b.createdAt - a.createdAt)
                      .slice(0, 80);
                    AsyncStorage.setItem(TWIN_TRAINING_KEY, JSON.stringify(merged)).catch(() => {});
                    return merged;
                  });
                })
                .catch(() => {});
            }
          })
          .catch(() => {});
      } catch {
        // fallback gracefully
      }
      if (alive) setHydrated(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Poll `/api/v1/calls/pending?user_id=me` every 3s for real backend call invitations
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      if (!alive || incomingCallRef.current || activeCallRef.current) return;
      const pending = await pollPendingCallsRemote('me');
      if (!alive || !pending.length) return;
      const fresh = pending.find(
        c => !seenCallIdsRef.current.has(c.id) && (c.status === 'pending' || c.status === 'ringing'),
      );
      if (fresh) {
        seenCallIdsRef.current.add(fresh.id);
        setIncomingCall(fresh);
      }
    };
    const timer = setInterval(poll, 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  // Real-time room message sync when backend is reachable (Hermes-safe polling)
  useEffect(() => {
    if (!activeCall || activeCall.source !== 'api') return;
    let alive = true;
    const roomId = activeCall.roomId;
    const syncRoom = async () => {
      if (!alive || !activeCallRef.current || activeCallRef.current.roomId !== roomId) return;
      if (activeCallRef.current.awaitingReply) return;
      const res = await fetchRoomMessagesRemote(roomId);
      if (!alive || !res.ok || !res.messages.length) return;
      setActiveCall(prev => {
        if (!prev || prev.roomId !== roomId) return prev;
        const existingIds = new Set(prev.turns.map(t => t.id));
        const existingNostrIds = new Set(
          prev.turns.map(t => t.nostrEventId).filter((v): v is string => Boolean(v)),
        );
        const existingHumanTexts = new Set(
          prev.turns.filter(t => t.sender === 'you').map(t => t.text.trim()),
        );
        const existingAiTexts = new Set(
          prev.turns.filter(t => t.sender !== 'you').map(t => t.text.trim()),
        );
        const additions: RoundtableTurn[] = [];
        for (const msg of res.messages) {
          const cleanText = (msg.content || '').trim();
          if (!cleanText) continue;
          if (existingIds.has(msg.message_id)) continue;
          if (msg.nostr_event_id && existingNostrIds.has(msg.nostr_event_id)) continue;
          const resolvedRole = (msg.role || msg.sender_role || '').toLowerCase();
          const isHuman = resolvedRole === 'human' || resolvedRole === 'user';
          if (isHuman && existingHumanTexts.has(cleanText)) continue;
          if (!isHuman && existingAiTexts.has(cleanText)) continue;

          if (isHuman) existingHumanTexts.add(cleanText);
          else existingAiTexts.add(cleanText);
          existingIds.add(msg.message_id);

          additions.push({
            id: msg.message_id,
            sender: isHuman ? 'you' : 'peer',
            senderName: msg.sender_name || (isHuman ? 'Guest' : 'Agent'),
            speakerId: msg.sender_name,
            text: cleanText,
            createdAt: Date.parse(msg.created_at) || Date.now(),
            nostrEventId: msg.nostr_event_id || undefined,
            syncedToBackend: true,
            provider: msg.provider || undefined,
            model: msg.model || undefined,
          });
        }
        if (additions.length === 0) return prev;
        return { ...prev, turns: [...prev.turns, ...additions] };
      });
    };
    const timer = setInterval(syncRoom, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [activeCall?.roomId, activeCall?.source]);

  const persistMind = useCallback((updater: (prev: TwinMindState) => TwinMindState) => {
    setMind(prev => {
      const next = updater(prev);
      AsyncStorage.setItem(MIND_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const persistThreads = useCallback((updater: (prev: MessageThread[]) => MessageThread[]) => {
    setThreads(prev => {
      const next = updater(prev);
      AsyncStorage.setItem(THREADS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const pingPlatformApi = useCallback(async () => {
    const res = await checkPlatformHealth();
    setApiHealth(res);
    return res;
  }, []);

  const updateApiBaseUrl = useCallback(async (rawUrl: string) => {
    const normalized = await saveApiBaseUrl(rawUrl);
    setApiBaseUrl(normalized);
    const res = await checkPlatformHealth(normalized);
    setApiHealth(res);
    return res;
  }, []);

  const probeAccountServer = useCallback(async (overrideUrl?: string) => {
    const targetUrl = overrideUrl !== undefined ? overrideUrl : accountServerUrlRef.current;
    if (!targetUrl.trim()) {
      setAccountConfig(null);
      return {
        ok: false,
        config: { appId: '', clientId: '', ready: false },
        error: 'Not configured',
      };
    }
    const res = await fetchAccountConfig(targetUrl);
    setAccountConfig(res.ok ? res.config : null);
    return res;
  }, []);

  const updateAccountServerUrl = useCallback(async (rawUrl: string) => {
    const normalized = await writeAccountServerUrl(rawUrl);
    accountServerUrlRef.current = normalized;
    setAccountServerUrl(normalized);
    if (!normalized) {
      setAccountConfig(null);
      return {
        ok: false,
        config: { appId: '', clientId: '', ready: false },
        error: 'Cleared (Standalone mode)',
      };
    }
    const res = await fetchAccountConfig(normalized);
    setAccountConfig(res.ok ? res.config : null);
    return res;
  }, []);

  const syncPrivySession = useCallback(
    async (payload: PrivySyncPayload): Promise<PrivySyncResult> => {
      const result = await syncPrivyIdentityToPlatform(getServerBaseUrl(), {
        ...payload,
        nostr_npub: payload.nostr_npub || vaultIdentityRef.current.npub,
        twin_name: payload.twin_name || mindRef.current.twinName,
      });

      const current = authSessionRef.current;
      const mergedSession: AuthSession = {
        userId: result.accountId || current?.userId || payload.privy_user_id,
        accountId: result.accountId || current?.accountId || payload.privy_user_id,
        email: payload.email || current?.email || '',
        token: result.token || current?.token,
        accountToken: payload.access_token || current?.accountToken,
        walletAddress: result.walletAddress || payload.wallet_address || current?.walletAddress,
        privyUserId: result.privyUserId || payload.privy_user_id || current?.privyUserId,
        verified: true,
        twinName: result.twinName || payload.twin_name || current?.twinName || mindRef.current.twinName,
        twinNamed: Boolean(result.twinName || payload.twin_name || current?.twinNamed),
        signedInAt: current?.signedInAt || Date.now(),
        source: result.ok ? 'api' : current?.source || 'standalone',
      };
      if (result.token) {
        setSessionBearerToken(result.token);
      }
      authSessionRef.current = mergedSession;
      setAuthSession(mergedSession);
      await AsyncStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(mergedSession)).catch(() => {});
      return result;
    },
    [],
  );

  const sealVaultMessage = useCallback(
    async (input: { roomId: string; roomTitle: string; senderName: string; plaintext: string; kind?: number }) => {
      const sealed = await sealAndSyncNostrEvent({
        identity: vaultIdentityRef.current,
        ...input,
      });
      setVaultEvents(prev => {
        const next = [sealed, ...prev].slice(0, 60);
        saveNostrVaultState({ identity: vaultIdentityRef.current, events: next }).catch(() => {});
        return next;
      });
      return sealed;
    },
    [],
  );

  const rotateVaultKey = useCallback(async () => {
    const current = vaultIdentityRef.current;
    const nextIdentity = createFreshVaultIdentity(current.keyEpoch + 1, current.relayUrl);
    vaultIdentityRef.current = nextIdentity;
    setVaultIdentity(nextIdentity);
    setVaultEvents(prev => {
      saveNostrVaultState({ identity: nextIdentity, events: prev }).catch(() => {});
      return prev;
    });
    return nextIdentity;
  }, []);

  const updateRelayUrl = useCallback(async (relayUrl: string) => {
    const clean = relayUrl.trim() || 'wss://relay.loka.chat';
    const nextIdentity: NostrVaultIdentity = { ...vaultIdentityRef.current, relayUrl: clean };
    vaultIdentityRef.current = nextIdentity;
    setVaultIdentity(nextIdentity);
    setVaultEvents(prev => {
      saveNostrVaultState({ identity: nextIdentity, events: prev }).catch(() => {});
      return prev;
    });
  }, []);

  const decryptVaultEventLocal = useCallback(async (event: NostrVaultEvent) => {
    return decryptVaultEvent(event, vaultIdentityRef.current);
  }, []);

  /* ---------- Auth & 2-Step Onboarding Session ---------- */

  const requestEmailCode = useCallback(async (email: string) => {
    return sendAuthCode(email);
  }, []);

  const requestSmsCode = useCallback(
    async (email: string, phone: string, countryCode = '+1') => {
      return sendSmsAuthCodeRemote(email, phone, countryCode);
    },
    [],
  );

  const refreshIntegrations = useCallback(async () => {
    const res = await fetchSystemIntegrations();
    if (res.ok && res.data) {
      setIntegrations(res.data);
      return res.data;
    }
    setIntegrations(null);
    return null;
  }, []);

  const updateByokConfig = useCallback((patch: Partial<ByokLlmConfig>) => {
    setByokConfig(prev => {
      const next = { ...prev, ...patch };
      byokConfigRef.current = next;
      AsyncStorage.setItem(BYOK_CONFIG_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const addCustomExternalAgent = useCallback(
    async (draft: Omit<CustomExternalAgent, 'id' | 'initials' | 'createdAt'> & { id?: string }) => {
      const saved = await saveCustomExternalAgent(
        draft,
        getServerBaseUrl(),
        getSessionBearerToken(),
      );
      setCustomExternalAgents(prev => {
        const next = [saved, ...prev.filter(a => a.id !== saved.id)];
        customExternalAgentsRef.current = next;
        return next;
      });
      return saved;
    },
    [],
  );

  const removeCustomExternalAgent = useCallback(async (id: string) => {
    const next = await deleteCustomExternalAgent(
      id,
      getServerBaseUrl(),
      getSessionBearerToken(),
    );
    customExternalAgentsRef.current = next;
    setCustomExternalAgents(next);
  }, []);

  const verifyEmailSession = useCallback(
    async (email: string, code: string) => {
      const res = await verifyAuthCode(email, code, vaultIdentityRef.current.npub);
      if (res.ok && res.session) {
        const nextSession = res.session;
        authSessionRef.current = nextSession;
        setSessionBearerToken(nextSession.token);
        setAuthSession(nextSession);
        AsyncStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(nextSession)).catch(() => {});
        if (nextSession.twinName) {
          persistMind(prev => ({
            ...prev,
            twinName: nextSession.twinName,
            onboarded: Boolean(nextSession.verified && nextSession.twinNamed),
            cognitivePair: buildCognitivePair(
              nextSession.twinName,
              prev.role,
              prev.currentGoal,
              prev.bias,
              prev.tone,
            ),
          }));
        }
      }
      return res;
    },
    [persistMind],
  );

  const verifySmsSession = useCallback(
    async (email: string, phone: string, code: string, countryCode = '+1') => {
      const res = await verifySmsAuthCodeRemote(
        email,
        phone,
        code,
        countryCode,
        vaultIdentityRef.current.npub,
      );
      if (res.ok && res.session) {
        const nextSession: AuthSession = {
          ...res.session,
          phone: res.session.phone || phone,
          phoneVerified: true,
        };
        authSessionRef.current = nextSession;
        setSessionBearerToken(nextSession.token);
        setAuthSession(nextSession);
        await AsyncStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(nextSession)).catch(() => {});
        if (nextSession.twinName) {
          persistMind(prev => ({
            ...prev,
            twinName: nextSession.twinName,
            onboarded: Boolean(
              nextSession.verified &&
                nextSession.email &&
                nextSession.phoneVerified &&
                nextSession.twinNamed,
            ),
            cognitivePair: buildCognitivePair(
              nextSession.twinName,
              prev.role,
              prev.currentGoal,
              prev.bias,
              prev.tone,
            ),
          }));
        }
      }
      return res;
    },
    [persistMind],
  );

  const startStandaloneSession = useCallback(async (optionalEmail?: string): Promise<AuthSession> => {
    const cleanEmail = (optionalEmail || '').trim().toLowerCase();
    const npub = vaultIdentityRef.current.npub || `npub_local_${Date.now().toString(36)}`;
    const accountId = npub.slice(0, 26);
    const session: AuthSession = {
      userId: accountId,
      accountId,
      email: cleanEmail,
      verified: true,
      twinName: mindRef.current.twinName || '',
      twinNamed: false,
      signedInAt: Date.now(),
      source: 'standalone',
    };
    setSessionBearerToken(null);
    authSessionRef.current = session;
    setAuthSession(session);
    await AsyncStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session)).catch(() => {});
    return session;
  }, []);

  const saveTwinName = useCallback(
    async (rawTwinName: string) => {
      const cleanName = rawTwinName.trim().slice(0, 24) || 'Nora';
      const currentSession = authSessionRef.current;
      const email = currentSession?.email || '';
      const isStandalone = currentSession?.source === 'standalone';
      const res = await saveTwinNameRemote({
        email,
        twinName: cleanName,
        userId: currentSession?.accountId || currentSession?.userId,
        token: currentSession?.token,
        nostrPubkey: vaultIdentityRef.current.npub,
        standalone: isStandalone,
      });

      if (!res.ok) {
        return res;
      }

      const npubId = vaultIdentityRef.current.npub.slice(0, 26);
      const updatedSession: AuthSession = {
        userId: currentSession?.userId || npubId || `usr_${Date.now().toString(36)}`,
        accountId: currentSession?.accountId || currentSession?.userId || npubId,
        email,
        phone: currentSession?.phone,
        phoneVerified: currentSession?.phoneVerified,
        token: currentSession?.token,
        accountToken: currentSession?.accountToken,
        walletAddress: currentSession?.walletAddress,
        privyUserId: currentSession?.privyUserId,
        verified: true,
        twinName: res.twinName,
        twinNamed: true,
        signedInAt: currentSession?.signedInAt || Date.now(),
        source: res.source === 'standalone' ? 'standalone' : 'api',
      };
      authSessionRef.current = updatedSession;
      setAuthSession(updatedSession);
      await AsyncStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(updatedSession)).catch(() => {});

      // Also sync Twin name to Account Server (:8780) `/api/companion` if configured & token present
      const acctTok = currentSession?.accountToken || currentSession?.token || '';
      if (accountServerUrlRef.current && acctTok) {
        saveAccountCompanion(accountServerUrlRef.current, acctTok, res.twinName).catch(() => {});
      }

      persistMind(prev => {
        const completedTasks = { ...prev.completedTasks, onboarding: true };
        const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
        return {
          ...prev,
          onboarded: true,
          twinName: res.twinName,
          completedTasks,
          similarityPct,
          lastSimilarityGain: `1:1 Twin "${res.twinName}" calibrated · ${similarityPct}%`,
          cognitivePair: buildCognitivePair(res.twinName, prev.role, prev.currentGoal, prev.bias, prev.tone),
          remembered: [
            `Named 1:1 Twin: ${res.twinName}${email ? ` (${email})` : ' (Standalone Nostr)'}`,
            ...prev.remembered.filter(l => !l.startsWith('Named 1:1 Twin:')),
          ].slice(0, 6),
        };
      });
      return res;
    },
    [persistMind],
  );

  const signOutAndResetSetup = useCallback(async () => {
    setActiveCall(null);
    setIncomingCall(null);
    authSessionRef.current = null;
    setSessionBearerToken(null);
    setAuthSession(null);
    await AsyncStorage.removeItem(AUTH_SESSION_KEY).catch(() => {});
    persistMind(prev => ({
      ...prev,
      onboarded: false,
    }));
  }, [persistMind]);

  /* ---------- Twin Training (Your Conclusion + Twin Conclusion) ---------- */

  const recordTwinTrainingConclusion = useCallback(
    async (input: {
      roomId: string;
      topic: string;
      mode: DiscussionMode;
      participants: string[];
      yourConclusion: string;
      twinConclusion: string;
    }): Promise<TwinTrainingRecord> => {
      const id = `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const twinName = mindRef.current.twinName || 'Nora';
      const createdAt = Date.now();
      const draftRecord: TwinTrainingRecord = {
        id,
        roomId: input.roomId,
        topic: input.topic,
        mode: input.mode,
        participants: input.participants,
        yourConclusion: input.yourConclusion,
        twinConclusion: input.twinConclusion,
        twinName,
        createdAt,
        syncedToBackend: false,
      };

      setTwinTraining(prev => {
        const next = [draftRecord, ...prev].slice(0, 80);
        AsyncStorage.setItem(TWIN_TRAINING_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });

      persistMind(prev => ({
        ...prev,
        attention: {
          ...prev.attention,
          traces: prev.attention.traces + 1,
          lastFlash: `Captured conclusion on ${input.topic} into Twin Training.`,
        },
        remembered: [
          `Trained on "${input.topic}": ${input.yourConclusion.slice(0, 56)}`,
          ...prev.remembered,
        ].slice(0, 6),
      }));

      const remoteRes = await saveTwinTrainingRemote({
        id,
        roomId: input.roomId,
        topic: input.topic,
        mode: input.mode,
        participants: input.participants,
        yourConclusion: input.yourConclusion,
        twinConclusion: input.twinConclusion,
        twinName,
        email: authSessionRef.current?.email,
        userId: authSessionRef.current?.userId,
        createdAt,
      });

      if (remoteRes.synced) {
        setTwinTraining(prev => {
          const next = prev.map(item =>
            item.id === id ? { ...item, id: remoteRes.record.id, syncedToBackend: true } : item,
          );
          AsyncStorage.setItem(TWIN_TRAINING_KEY, JSON.stringify(next)).catch(() => {});
          return next;
        });
        return remoteRes.record;
      }

      return draftRecord;
    },
    [persistMind],
  );

  const syncTwinTraining = useCallback(async () => {
    const remote = await fetchTwinTrainingRemote({
      email: authSessionRef.current?.email,
      userId: authSessionRef.current?.userId,
      twinName: mindRef.current.twinName,
    });
    if (!remote.ok || remote.records.length === 0) return;
    setTwinTraining(prev => {
      const map = new Map<string, TwinTrainingRecord>();
      for (const r of [...remote.records, ...prev]) {
        if (!map.has(r.id)) map.set(r.id, r);
      }
      const merged = Array.from(map.values())
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 80);
      AsyncStorage.setItem(TWIN_TRAINING_KEY, JSON.stringify(merged)).catch(() => {});
      return merged;
    });
  }, []);

  /* ---------- Voice Roundtable + Dual Mode + Auto Email Invites ---------- */

  const dispatchRoomEmailInvites = useCallback(
    async (roomId: string, topic: string, builders: RoundtableParticipant[]): Promise<EmailInviteReceipt | null> => {
      if (!builders.length) return null;
      setActiveCall(prev =>
        prev && prev.roomId === roomId ? { ...prev, invitingEmail: true } : prev,
      );
      const receipt = await sendEmailInvitesRemote({
        roomId,
        topic,
        inviterEmail: authSessionRef.current?.email,
        inviterName: authSessionRef.current?.email
          ? authSessionRef.current.email.split('@')[0]
          : 'Loka Founder',
        twinName: mindRef.current.twinName || 'Nora',
        invitees: builders.map(b => ({
          key: b.id,
          name: b.name,
          role: b.role,
          organization: b.organization,
          email: b.email,
        })),
      });
      setActiveCall(prev =>
        prev && prev.roomId === roomId
          ? { ...prev, invitingEmail: false, emailInviteReceipt: receipt }
          : prev,
      );
      return receipt;
    },
    [],
  );

  const openRoundtableSession = useCallback(
    async (params: {
      callId: string;
      roomId: string;
      peerName: string;
      peerRole: string;
      peerOrg: string;
      peerInitials?: string;
      topic: string;
      ideaSubtitle?: string;
      query?: string;
      category?: string;
      mode?: DiscussionMode;
      participants?: RoundtableParticipant[];
      buildersBackup?: RoundtableParticipant[];
      legendsBackup?: RoundtableParticipant[];
      source: 'api' | 'local';
      suggestedQuestions?: string[];
    }) => {
      const resolvedMode: DiscussionMode = params.mode || 'unified';
      const twinName = mindRef.current.twinName || 'Nora';

      const legendsBackup: RoundtableParticipant[] =
        params.legendsBackup && params.legendsBackup.length > 0
          ? params.legendsBackup
          : matchLegendsForIdea(
              {
                title: params.topic,
                category: params.category,
                query: params.query,
                broadcastLine: params.ideaSubtitle,
              },
              2,
            ).map(legendToParticipant);

      const buildersBackup: RoundtableParticipant[] =
        params.buildersBackup && params.buildersBackup.length > 0
          ? params.buildersBackup
          : resolvedMode === 'builders' && params.participants && params.participants.length > 0
            ? params.participants.filter(p => p.kind === 'builder')
            : resolvedMode === 'builders'
              ? [
                  {
                    id: `peer_${params.peerName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
                    name: params.peerName,
                    initials: params.peerInitials || initialsFrom(params.peerName),
                    role: params.peerRole,
                    organization: params.peerOrg,
                    kind: 'builder',
                    voicePitch: 0.99,
                    voiceRate: 1.0,
                    voiceLangHint: 'en-US',
                  },
                ]
              : buildFallbackBuildersForTopic(params.topic, params.query);

      const activeParticipants =
        params.participants && params.participants.length > 0
          ? params.participants
          : resolvedMode === 'unified'
            ? [...legendsBackup.slice(0, 1), ...buildersBackup.slice(0, 2)]
            : resolvedMode === 'legends'
              ? legendsBackup
              : buildersBackup;

      const builderInviteTargets = activeParticipants.filter(p => p.kind === 'builder');

      // Compile real Scenario World Model W(q, t) in SQLite via POST /api/v1/rooms when server is reachable;
      // in standalone mode (no server), room still opens cleanly with zero blocking errors.
      const roomRes = await createRoomRemote({
        accountId: authSessionRef.current?.accountId || authSessionRef.current?.userId || 'me',
        topic: params.topic,
        twinName,
        userName: authSessionRef.current?.email
          ? authSessionRef.current.email.split('@')[0]
          : 'Founder',
        roomId: params.roomId,
        participants: activeParticipants.map(p => ({
          key: p.id,
          name: p.name,
          role: p.role,
          org: p.organization,
          kind: p.kind,
        })),
      });

      const resolvedRoomId = roomRes.roomId || params.roomId;
      // Standalone mobile users ALSO automatically get full Reach Intelligence + ready-to-send Mail/X/LinkedIn drafts
      const shouldAutoInvite = builderInviteTargets.length > 0;

      const defaultQuestions = params.suggestedQuestions?.length
        ? params.suggestedQuestions
        : [
            `What is the fastest 14-day proof we can ship for "${params.topic}"?`,
            `What is the sharpest first-principles constraint we must falsify first?`,
            'How do we validate this with the first 5 real domain operators?',
          ];

      const primaryPeerName =
        activeParticipants.map(p => p.name).join(' & ') || params.peerName;
      const primaryPeerOrg =
        activeParticipants.length >= 2
          ? `${activeParticipants[0].organization} × ${activeParticipants[1].organization}`
          : activeParticipants[0]?.organization || params.peerOrg;
      const primaryPeerRole =
        resolvedMode === 'unified'
          ? 'Optimal Cast Roundtable'
          : resolvedMode === 'legends'
            ? 'Legends Voice Roundtable'
            : activeParticipants.length >= 2
              ? 'Real Builders Roundtable'
              : activeParticipants[0]?.role || params.peerRole;

      setActiveCall({
        callId: params.callId,
        roomId: resolvedRoomId,
        topic: params.topic,
        ideaSubtitle: params.ideaSubtitle,
        query: params.query,
        category: params.category,
        mode: resolvedMode,
        peerName: primaryPeerName,
        peerRole: primaryPeerRole,
        peerOrg: primaryPeerOrg,
        peerInitials: activeParticipants[0]?.initials || params.peerInitials || initialsFrom(primaryPeerName),
        participants: activeParticipants,
        legendsBackup,
        buildersBackup,
        worldManifestHash: roomRes.worldManifestHash,
        worldModelSummary: roomRes.worldModelSummary || null,
        roomCompileError: roomRes.ok ? null : roomRes.error || 'World model compilation offline',
        emailInviteReceipt: null,
        invitingEmail: shouldAutoInvite,
        awaitingReply: false,
        llmError: null,
        addressedParticipantId: null,
        relayAll: false,
        capturedTrainingCount: 0,
        startedAt: Date.now(),
        source: roomRes.ok ? 'api' : params.source,
        suggestedQuestions: defaultQuestions,
        turns: [],
      });

      // Automatically dispatch real outreach invites via POST /api/v1/invites/email (honest delivery_status)
      if (shouldAutoInvite) {
        dispatchRoomEmailInvites(resolvedRoomId, params.topic, builderInviteTargets).catch(() => {});
      }
    },
    [dispatchRoomEmailInvites],
  );

  const triggerSimulatedCall = useCallback(
    async (custom?: {
      callerName?: string;
      callerRole?: string;
      callerOrg?: string;
      topic?: string;
      ideaId?: string;
      ideaSubtitle?: string;
    }) => {
      const randomIdea: MoonshotIdea = MOONSHOT_IDEAS[Math.floor(Math.random() * MOONSHOT_IDEAS.length)];
      const invite = await inviteCallRemote({
        callerName: custom?.callerName || randomIdea.suggestedCaller.name,
        callerRole: custom?.callerRole || randomIdea.suggestedCaller.role,
        callerOrg: custom?.callerOrg || randomIdea.suggestedCaller.org,
        topic: custom?.topic || randomIdea.title,
        ideaId: custom?.ideaId || randomIdea.id,
        ideaSubtitle: custom?.ideaSubtitle || randomIdea.broadcastLine,
      });
      seenCallIdsRef.current.add(invite.id);
      setIncomingCall(invite);
      return invite;
    },
    [],
  );

  const acceptIncomingCall = useCallback(async () => {
    const call = incomingCallRef.current;
    if (!call) return;
    setIncomingCall(null);
    await acceptCallRemote(call.id);
    await openRoundtableSession({
      callId: call.id,
      roomId: call.roomId,
      peerName: call.callerName,
      peerRole: call.callerRole,
      peerOrg: call.callerOrg,
      peerInitials: call.callerInitials,
      topic: call.topic,
      ideaSubtitle: call.ideaSubtitle,
      mode: 'builders',
      source: call.source,
    });
  }, [openRoundtableSession]);

  const declineIncomingCall = useCallback(async () => {
    const call = incomingCallRef.current;
    if (!call) return;
    setIncomingCall(null);
    await declineCallRemote(call.id);
  }, []);

  const startDirectCall = useCallback(
    async (params: {
      peerName: string;
      peerRole: string;
      peerOrg: string;
      topic: string;
      ideaSubtitle?: string;
      query?: string;
      category?: string;
      mode?: DiscussionMode;
      participants?: RoundtableParticipant[];
      buildersBackup?: RoundtableParticipant[];
      legendsBackup?: RoundtableParticipant[];
      suggestedQuestions?: string[];
    }) => {
      const callId = `direct_${Date.now().toString(36)}`;
      const roomId = `room_${Date.now().toString(36)}`;
      await openRoundtableSession({
        callId,
        roomId,
        peerName: params.peerName,
        peerRole: params.peerRole,
        peerOrg: params.peerOrg,
        topic: params.topic,
        ideaSubtitle: params.ideaSubtitle,
        query: params.query,
        category: params.category,
        mode: params.mode || 'builders',
        participants: params.participants,
        buildersBackup: params.buildersBackup,
        legendsBackup: params.legendsBackup,
        source: apiOnline ? 'api' : 'local',
        suggestedQuestions: params.suggestedQuestions,
      });
    },
    [apiOnline, openRoundtableSession],
  );

  const resendRoomEmailInvites = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return null;
    const builderTargets = current.participants.filter(p => p.kind === 'builder');
    const targets = builderTargets.length > 0 ? builderTargets : current.buildersBackup;
    return dispatchRoomEmailInvites(current.roomId, current.topic, targets);
  }, [dispatchRoomEmailInvites]);

  const evolveRoomOutreachRecipient = useCallback(
    async (recipientIndex: number): Promise<{ ok: boolean; error?: string }> => {
      const current = activeCallRef.current;
      const receipt = current?.emailInviteReceipt;
      if (!current || !receipt || !receipt.recipients[recipientIndex]) {
        return { ok: false, error: 'No outreach draft available to evolve.' };
      }
      const target = receipt.recipients[recipientIndex];
      const inviterName = authSessionRef.current?.email
        ? authSessionRef.current.email.split('@')[0]
        : 'Founder';
      const evolved = await evolveOutreachWithLlm({
        recipient: target,
        topic: current.topic,
        roomId: current.roomId,
        inviterName,
        twinName: mindRef.current.twinName || 'Nora',
        attemptCount: 2,
        byok: byokConfigRef.current,
      });
      if (!evolved.ok || !evolved.recipient) {
        return { ok: false, error: evolved.error || 'AI Evolve failed.' };
      }
      const nextRecipients = receipt.recipients.map((r, idx) =>
        idx === recipientIndex ? evolved.recipient! : r,
      );
      const nextReceipt: EmailInviteReceipt = { ...receipt, recipients: nextRecipients };
      setActiveCall(prev =>
        prev && prev.roomId === current.roomId
          ? { ...prev, emailInviteReceipt: nextReceipt }
          : prev,
      );
      persistOutreachLogEntry(nextReceipt).catch(() => {});
      return { ok: true };
    },
    [],
  );

  const confirmInviteJoinAndRing = useCallback(
    async (recipient?: EmailInviteRecipient): Promise<CallInvitation | null> => {
      const current = activeCallRef.current;
      if (!current) return null;
      const targetRec =
        recipient ||
        current.emailInviteReceipt?.recipients?.[0] ||
        (() => {
          const b = current.participants.find(p => p.kind === 'builder') || current.buildersBackup[0];
          if (!b) return null;
          return {
            invite_id: current.emailInviteReceipt?.id,
            name: b.name,
            email: b.email || '',
            role: b.role,
            organization: b.organization,
            status: 'queued' as const,
          };
        })();

      if (!targetRec) return null;

      const inviteId =
        targetRec.invite_id ||
        current.emailInviteReceipt?.id ||
        `local_inv_${Date.now().toString(36)}`;

      const call = await confirmInviteJoinRemote({
        inviteId,
        roomId: current.roomId,
        topic: current.topic,
        callerName: targetRec.name,
        callerRole: targetRec.role || 'Founder',
        callerOrg: targetRec.organization || 'Loka Network',
        ideaSubtitle: `Accepted your outreach · Live on "${current.topic}"`,
        userId: authSessionRef.current?.userId || 'me',
      });

      seenCallIdsRef.current.add(call.id);
      setActiveCall(null);
      setTimeout(() => {
        setIncomingCall(call);
      }, 120);
      return call;
    },
    [],
  );

  const setAddressedParticipant = useCallback((participantId: string | null) => {
    setActiveCall(prev => {
      if (!prev) return prev;
      const nextId = prev.addressedParticipantId === participantId ? null : participantId;
      return {
        ...prev,
        addressedParticipantId: nextId,
        // Selecting a single addressee turns off Relay All for crisp intent
        relayAll: nextId ? false : prev.relayAll,
      };
    });
  }, []);

  const setRelayAllMode = useCallback((enabled: boolean) => {
    setActiveCall(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        relayAll: enabled,
        addressedParticipantId: enabled ? null : prev.addressedParticipantId,
      };
    });
  }, []);

  const executeLiveChatTurn = useCallback(
    async (current: ActiveVoiceCall, userText: string, nostrEventId: string) => {
      const speakerPool = current.participants;
      const fallbackTwin: RoundtableParticipant = {
        id: 'twin',
        name: mindRef.current.twinName || 'Nora',
        initials: (mindRef.current.twinName || 'NO').slice(0, 2).toUpperCase(),
        role: '1:1 AI Twin',
        organization: 'LokaChat',
        kind: 'twin',
        voicePitch: 1.0,
        voiceRate: 1.0,
        voiceLangHint: 'en-US',
      };

      let targetResponders: RoundtableParticipant[] = [];
      if (current.relayAll && speakerPool.length > 0) {
        // Multi-Agent Debate Relay: every active participant replies sequentially seeing prior responses
        targetResponders = speakerPool.slice(0, 3);
      } else if (current.addressedParticipantId) {
        const pinned = speakerPool.find(p => p.id === current.addressedParticipantId);
        targetResponders = [pinned || speakerPool[0] || fallbackTwin];
      } else {
        const rotated =
          speakerPool[current.turns.filter(t => t.sender !== 'you').length % Math.max(1, speakerPool.length)] ||
          fallbackTwin;
        targetResponders = [rotated];
      }

      const trainingForLlm = twinTrainingRef.current.slice(0, 6).map(tr => ({
        topic: tr.topic,
        yourConclusion: tr.yourConclusion,
        twinConclusion: tr.twinConclusion,
      }));

      // Maintain rolling history across sequential Relay All turns
      const rollingHistory = current.turns.slice(-12).map(t => ({
        role: (t.sender === 'you' ? 'user' : 'assistant') as 'user' | 'assistant',
        speakerName: t.senderName,
        content: t.text,
      }));

      for (let i = 0; i < targetResponders.length; i += 1) {
        if (!activeCallRef.current || activeCallRef.current.roomId !== current.roomId) return;

        const responder = targetResponders[i];
        const legendMeta = getLegendById(responder.id);
        const customMeta = customExternalAgentsRef.current.find(a => a.id === responder.id);
        const speakerBio = legendMeta
          ? `${legendMeta.domain}. ${legendMeta.tagline}`
          : customMeta
            ? customMeta.tagline
            : `${responder.role} at ${responder.organization}`;

        const resolvedExternalEndpoint =
          responder.externalEndpointUrl || customMeta?.externalEndpointUrl;
        const resolvedExternalProtocol =
          responder.externalProtocol || customMeta?.externalProtocol;
        const resolvedExternalApiKey =
          responder.externalApiKey || customMeta?.externalApiKey;
        const resolvedExternalModel =
          responder.externalModel || customMeta?.externalModel;
        const resolvedUpstreamSkillUrl =
          responder.upstreamSkillUrl || customMeta?.upstreamSkillUrl || legendMeta?.upstreamSkillUrl;
        const resolvedHfModelId =
          responder.hfModelId || customMeta?.hfModelId || legendMeta?.hfModelId;

        setActiveCall(prev =>
          prev && prev.roomId === current.roomId
            ? { ...prev, awaitingReply: true, llmError: null }
            : prev,
        );

        const promptForThisResponder =
          i === 0
            ? userText
            : `Responding to the user's point ("${userText}") and building on or challenging the previous speaker's remark above, share your distinct perspective directly.`;

        const res = await sendChatTurnRemote({
          roomId: current.roomId,
          accountId: authSessionRef.current?.accountId || authSessionRef.current?.userId || 'me',
          speakerKey: responder.id,
          speakerName: responder.name,
          speakerRole: responder.role,
          speakerBio,
          twinName: mindRef.current.twinName || 'Nora',
          topic: current.topic,
          userMessage: promptForThisResponder,
          userName: authSessionRef.current?.email
            ? authSessionRef.current.email.split('@')[0]
            : 'You',
          nostrEventId: i === 0 ? nostrEventId : '',
          persistUserMessage: i === 0,
          byok: byokConfigRef.current,
          history: rollingHistory.slice(-12),
          trainingMemories: trainingForLlm,
          externalEndpointUrl: resolvedExternalEndpoint,
          externalProtocol: resolvedExternalProtocol,
          externalApiKey: resolvedExternalApiKey,
          externalModel: resolvedExternalModel,
          upstreamSkillUrl: resolvedUpstreamSkillUrl,
          hfModelId: resolvedHfModelId,
        });

        if (!activeCallRef.current || activeCallRef.current.roomId !== current.roomId) return;

        if (!res.ok || !res.replyText) {
          // Honest error banner — zero fabricated canned replies
          setActiveCall(prev =>
            prev && prev.roomId === current.roomId
              ? {
                  ...prev,
                  awaitingReply: false,
                  llmError: {
                    code: res.code || 'LLM_NOT_CONFIGURED',
                    detail:
                      res.detail ||
                      'No live LLM connected — configure API key in Twin Hub or start Ollama.',
                    failedMessage: userText,
                    speakerName: responder.name,
                  },
                }
              : prev,
          );
          return;
        }

        const sealedReply = await sealVaultMessage({
          roomId: current.roomId,
          roomTitle: current.topic,
          senderName: res.speakerName || responder.name,
          plaintext: res.replyText,
        });

        const replyTurn: RoundtableTurn = {
          id: res.replyMessageId || `ai_${Date.now()}_${i}`,
          sender: responder.kind === 'twin' ? 'ai' : 'peer',
          senderName: res.speakerName || responder.name,
          speakerId: responder.id,
          text: res.replyText,
          createdAt: Date.now(),
          nostrEventId: sealedReply.id,
          syncedToBackend: sealedReply.syncedToBackend,
          cipher: sealedReply.cipher,
          provider: res.provider,
          model: res.model,
          agentSourceLabel: res.agentSourceLabel,
          latencyMs: res.latencyMs,
          voicePitch: responder.voicePitch ?? 1.0,
          voiceRate: responder.voiceRate ?? 0.99,
          voiceLangHint: responder.voiceLangHint ?? 'en-US',
        };

        // Feed this agent's reply into history so the next Relay All agent sees & responds to it
        rollingHistory.push({
          role: 'assistant',
          speakerName: replyTurn.senderName,
          content: replyTurn.text,
        });

        const isLastResponder = i === targetResponders.length - 1;
        setActiveCall(prev =>
          prev && prev.roomId === current.roomId
            ? {
                ...prev,
                awaitingReply: !isLastResponder,
                llmError: null,
                turns: [...prev.turns, replyTurn],
                capturedTrainingCount: prev.capturedTrainingCount + 1,
              }
            : prev,
        );

        // Persist genuine user conclusion + live LLM response into Twin Training
        recordTwinTrainingConclusion({
          roomId: current.roomId,
          topic: current.topic,
          mode: current.mode,
          participants: current.participants.map(p => p.name),
          yourConclusion: userText,
          twinConclusion: res.replyText,
        }).catch(() => {});
      }
    },
    [recordTwinTrainingConclusion, sealVaultMessage],
  );

  const sendRoundtableUtterance = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      const current = activeCallRef.current;
      if (!clean || !current || current.awaitingReply) return;

      const sealedYou = await sealVaultMessage({
        roomId: current.roomId,
        roomTitle: current.topic,
        senderName: 'You',
        plaintext: clean,
      });

      const yourTurn: RoundtableTurn = {
        id: `u_${Date.now()}`,
        sender: 'you',
        senderName: 'You',
        speakerId: 'you',
        text: clean,
        createdAt: Date.now(),
        nostrEventId: sealedYou.id,
        syncedToBackend: sealedYou.syncedToBackend,
        cipher: sealedYou.cipher,
        savedToTraining: true,
      };

      const nextSnapshot: ActiveVoiceCall = {
        ...current,
        turns: [...current.turns, yourTurn],
        llmError: null,
      };

      setActiveCall(prev =>
        prev && prev.roomId === current.roomId
          ? { ...prev, turns: [...prev.turns, yourTurn], llmError: null }
          : prev,
      );

      // Post human utterance to backend room log when online so multi-device rooms sync
      if (current.source === 'api') {
        postRoomMessageRemote(current.roomId, {
          senderName: authSessionRef.current?.email
            ? authSessionRef.current.email.split('@')[0]
            : 'You',
          senderRole: 'human',
          content: clean,
          nostrEventId: sealedYou.id,
        }).catch(() => {});
      }

      await executeLiveChatTurn(nextSnapshot, clean, sealedYou.id);
    },
    [executeLiveChatTurn, sealVaultMessage],
  );

  const retryLastRoundtableTurn = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || !current.llmError) return;
    await executeLiveChatTurn(current, current.llmError.failedMessage, '');
  }, [executeLiveChatTurn]);

  const endActiveCall = useCallback(async () => {
    const current = activeCallRef.current;
    setActiveCall(null);
    if (current) {
      await Promise.all([
        endRoomRemote(current.roomId).catch(() => false),
        endCallRemote(current.callId).catch(() => false),
      ]);
    }
  }, []);

  /* ---------- Existing Twin Methods (preserved for backwards compatibility) ---------- */

  const completeOnboarding = useCallback(
    ({
      twinName,
      role,
      currentGoal,
      bias,
      tone,
      skipped,
    }: {
      twinName: string;
      role: TwinRole;
      currentGoal: string;
      bias: TwinBias;
      tone: TwinTone;
      skipped?: boolean;
    }) => {
      persistMind(prev => {
        const finalName = skipped ? prev.twinName : twinName.trim().slice(0, 24) || 'Nora';
        const finalRole = skipped ? prev.role : role;
        const finalGoal = skipped ? prev.currentGoal : currentGoal.trim() || DEFAULT_GOAL;
        const finalBias = skipped ? prev.bias : bias;
        const finalTone = skipped ? prev.tone : tone;
        const completedTasks = { ...prev.completedTasks, onboarding: true };
        const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
        return {
          ...prev,
          onboarded: true,
          twinName: finalName,
          role: finalRole,
          currentGoal: finalGoal,
          bias: finalBias,
          tone: finalTone,
          focusDimension: '',
          completedTasks,
          similarityPct,
          lastSimilarityGain: `+10% similarity · now ${similarityPct}%`,
          hypothesis: finalGoal.slice(0, 108),
          cognitivePair: buildCognitivePair(finalName, finalRole, finalGoal, finalBias, finalTone),
          remembered: [`${finalName} profile: ${finalRole} · ${biasLabelOf(finalBias)} · ${finalTone}`, ...prev.remembered].slice(0, 6),
        };
      });
    },
    [persistMind],
  );

  const updateProfile = useCallback(
    (patch: Partial<{ twinName: string; role: TwinRole; currentGoal: string; bias: TwinBias; tone: TwinTone }>) => {
      let snapshotForLlm: TwinMindState | null = null;
      persistMind(prev => {
        const twinName = patch.twinName?.trim().slice(0, 24) || prev.twinName;
        const role = patch.role || prev.role;
        const currentGoal = patch.currentGoal?.trim() || prev.currentGoal;
        const bias = patch.bias || prev.bias;
        const tone = patch.tone || prev.tone;
        const next: TwinMindState = {
          ...prev,
          twinName,
          role,
          currentGoal,
          bias,
          tone,
          focusDimension: patch.bias ? '' : prev.focusDimension,
          hypothesis: currentGoal.slice(0, 108),
          attention: {
            ...prev.attention,
            traces: prev.attention.traces + 1,
            lastFlash: `Model updated → ${biasLabelOf(bias).toLowerCase()}, ${tone.toLowerCase()} voice.`,
          },
          cognitivePair: buildCognitivePair(twinName, role, currentGoal, bias, tone),
          remembered: [
            `Tuned ${twinName}: ${role} · ${biasLabelOf(bias)} · ${tone}`,
            ...prev.remembered.filter(l => !l.startsWith(`Tuned ${twinName}:`)),
          ].slice(0, 6),
        };
        snapshotForLlm = next;
        return next;
      });

      if (snapshotForLlm) {
        const snap = snapshotForLlm as TwinMindState;
        if (snap.llmConfig.mode === 'custom_llm') {
          synthesizeTheoryOfMindWithModel(snap.llmConfig, snap.twinName, snap.role, snap.currentGoal, snap.attention.traces)
            .then(inferred => {
              if (!inferred) return;
              persistMind(prev => ({
                ...prev,
                cognitivePair: { ...prev.cognitivePair, inferred, feedbackNote: 'Live local LLM inference' },
              }));
            })
            .catch(() => {});
        }
      }
    },
    [persistMind],
  );

  const updateLlmConfig = useCallback(
    (patch: Partial<LlmConfig>) => {
      persistMind(prev => ({
        ...prev,
        llmConfig: { ...prev.llmConfig, ...patch },
      }));
    },
    [persistMind],
  );

  const setFocusDimension = useCallback(
    (dim: DimKey | '') => {
      persistMind(prev => ({ ...prev, focusDimension: dim }));
    },
    [persistMind],
  );

  const connectSource = useCallback(
    (sourceId: string, rawValue: string) => {
      const src = SOURCE_CATALOG.find(s => s.id === sourceId);
      if (!src) return;
      persistMind(prev => {
        const val = rawValue.trim() || src.placeholder;
        const connectedSources: Record<string, ConnectedSourceRecord> = {
          ...prev.connectedSources,
          [sourceId]: { connected: true, value: val, connectedAt: Date.now() },
        };
        const similarityPct = computeSimilarity(connectedSources, prev.completedTasks);
        return {
          ...prev,
          connectedSources,
          similarityPct,
          lastSimilarityGain: `+${src.boost}% from ${src.title} · now ${similarityPct}%`,
          attention: {
            ...prev.attention,
            traces: prev.attention.traces + 3,
            lastFlash: `Collected ${src.title} · similarity rose to ${similarityPct}%.`,
          },
          remembered: [`Authorized ${src.title} (+${src.boost}% similarity)`, ...prev.remembered].slice(0, 6),
        };
      });
    },
    [persistMind],
  );

  const disconnectSource = useCallback(
    (sourceId: string) => {
      const src = SOURCE_CATALOG.find(s => s.id === sourceId);
      persistMind(prev => {
        const connectedSources = { ...prev.connectedSources };
        delete connectedSources[sourceId];
        const similarityPct = computeSimilarity(connectedSources, prev.completedTasks);
        return {
          ...prev,
          connectedSources,
          similarityPct,
          lastSimilarityGain: src ? `Disconnected ${src.title} · now ${similarityPct}%` : '',
        };
      });
    },
    [persistMind],
  );

  const completeTrainingTask = useCallback(
    (taskId: string) => {
      const task = TRAINING_CATALOG.find(t => t.id === taskId);
      if (!task) return;
      persistMind(prev => {
        if (prev.completedTasks[taskId]) return prev;
        const completedTasks = { ...prev.completedTasks, [taskId]: true };
        const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
        return {
          ...prev,
          completedTasks,
          similarityPct,
          lastSimilarityGain: `+${task.boost}% from ${task.title} · now ${similarityPct}%`,
          attention: {
            ...prev.attention,
            traces: prev.attention.traces + 2,
            lastFlash: `Trained: ${task.title} (+${task.boost}% similarity).`,
          },
          remembered: [`Completed training: ${task.title} (+${task.boost}%)`, ...prev.remembered].slice(0, 6),
        };
      });
    },
    [persistMind],
  );

  const confirmPair = useCallback(() => {
    persistMind(prev => {
      const wasDone = Boolean(prev.completedTasks.tom_calibrate);
      const completedTasks = { ...prev.completedTasks, tom_calibrate: true };
      const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
      return {
        ...prev,
        completedTasks,
        similarityPct,
        lastSimilarityGain: wasDone ? prev.lastSimilarityGain : `+4% similarity · now ${similarityPct}%`,
        attention: {
          ...prev.attention,
          traces: prev.attention.traces + 1,
          lastFlash: 'Model updated → locked active Theory of Mind read.',
        },
        cognitivePair: {
          ...prev.cognitivePair,
          status: 'confirmed',
          feedbackNote: 'Noted · Super Input locked',
        },
      };
    });
  }, [persistMind]);

  const refinePair = useCallback(
    ({ bias, customText, note }: { bias?: TwinBias; customText?: string; note?: string }) => {
      persistMind(prev => {
        const nextBias = bias || prev.bias;
        const nextGoal = customText?.trim() || prev.currentGoal;
        const basePair = buildCognitivePair(prev.twinName, prev.role, nextGoal, nextBias, prev.tone);
        const completedTasks = { ...prev.completedTasks, tom_calibrate: true };
        const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
        return {
          ...prev,
          bias: nextBias,
          currentGoal: nextGoal,
          completedTasks,
          similarityPct,
          focusDimension: bias === 'demand' ? 'contactability' : bias === 'owner' ? 'contribution' : prev.focusDimension,
          attention: {
            ...prev.attention,
            traces: prev.attention.traces + 1,
            lastFlash: note || `Model updated → ${biasLabelOf(nextBias)}.`,
          },
          cognitivePair: {
            ...basePair,
            inferred: customText?.trim()
              ? `Adjusted from you — focusing on “${customText.trim()}” and filtering surface-level profiles.`
              : basePair.inferred,
            actionQuery: customText?.trim() || basePair.actionQuery,
            status: 'revised',
            feedbackNote: note || 'Updated from you',
          },
        };
      });
    },
    [persistMind],
  );

  const recordInspectWithoutMessage = useCallback(
    (person: PersonRecord) => {
      persistMind(prev => {
        const list = prev.hesitationInspections.includes(person.key)
          ? prev.hesitationInspections
          : [...prev.hesitationInspections, person.key].slice(-5);
        const shouldNudge = list.length >= 2 && !prev.liveNudge;
        return {
          ...prev,
          hesitationInspections: list,
          attention: {
            ...prev.attention,
            traces: prev.attention.traces + 1,
            silences: shouldNudge ? prev.attention.silences + 1 : prev.attention.silences,
          },
          liveNudge: shouldNudge
            ? {
                id: 'nudge_' + Date.now(),
                text: `Noticed you checked ${list.length} profiles without writing — prioritize firsthand verified proof?`,
                actionLabel: 'Yes, tighten',
                dimKey: 'crossVerify',
              }
            : prev.liveNudge,
        };
      });
    },
    [persistMind],
  );

  const resolveLiveNudge = useCallback(
    (accept: boolean) => {
      persistMind(prev => ({
        ...prev,
        focusDimension: accept && prev.liveNudge ? prev.liveNudge.dimKey : prev.focusDimension,
        liveNudge: null,
        attention: {
          ...prev.attention,
          lastFlash: accept ? 'Model updated → tightened for multi-source verified proof.' : prev.attention.lastFlash,
        },
        remembered: accept
          ? ['Inferred hesitation: tightened ranking toward multi-source proof', ...prev.remembered].slice(0, 6)
          : prev.remembered,
      }));
    },
    [persistMind],
  );

  const recordSearchEvent = useCallback(
    (query: string) => {
      const clean = query.trim().replace(/\s+/g, ' ');
      const clipped = clean.length <= 92 ? clean : clean.slice(0, 92).replace(/\s+\S*$/, '') + '…';
      persistMind(prev => {
        const wasDone = Boolean(prev.completedTasks.first_search);
        const completedTasks = { ...prev.completedTasks, first_search: true };
        const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
        return {
          ...prev,
          hypothesis: `Exploring: ${clipped}`,
          hesitationInspections: [],
          liveNudge: null,
          completedTasks,
          similarityPct,
          lastSimilarityGain: wasDone ? prev.lastSimilarityGain : `+4% similarity · now ${similarityPct}%`,
          attention: { ...prev.attention, traces: prev.attention.traces + 1 },
        };
      });
    },
    [persistMind],
  );

  const recordBatchIterated = useCallback(
    (avgMatch: number) => {
      persistMind(prev => {
        const wasDone = Boolean(prev.completedTasks.auto_iterate);
        const completedTasks = { ...prev.completedTasks, auto_iterate: true };
        const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
        return {
          ...prev,
          completedTasks,
          similarityPct,
          lastSimilarityGain: wasDone ? prev.lastSimilarityGain : `+4% similarity · now ${similarityPct}%`,
          attention: {
            ...prev.attention,
            traces: prev.attention.traces + 1,
            lastFlash: `Auto-iterated low-match group → ${avgMatch}% avg match.`,
          },
          remembered: [`Auto-iterated low-match batch to ${avgMatch}% avg match`, ...prev.remembered].slice(0, 6),
        };
      });
    },
    [persistMind],
  );

  const recordCandidateFeedback = useCallback(
    (person: PersonRecord, verdict: 'yes' | 'no') => {
      persistMind(prev => {
        const wasDone = Boolean(prev.completedTasks.rate_candidate);
        const completedTasks = { ...prev.completedTasks, rate_candidate: true };
        const similarityPct = computeSimilarity(prev.connectedSources, completedTasks);
        return {
          ...prev,
          completedTasks,
          similarityPct,
          lastSimilarityGain: wasDone ? prev.lastSimilarityGain : `+3% similarity · now ${similarityPct}%`,
          attention: {
            ...prev.attention,
            traces: prev.attention.traces + 1,
            lastFlash:
              verdict === 'yes'
                ? `Model updated → favoring profiles like ${person.name}.`
                : `Model updated → deprioritized similar to ${person.name}.`,
          },
          remembered: [
            verdict === 'yes' ? `Useful match: ${person.name} (${person.organization})` : `Marked off-target: ${person.name}`,
            ...prev.remembered,
          ].slice(0, 6),
        };
      });
    },
    [persistMind],
  );

  const sendMessage = useCallback(
    (person: PersonRecord, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      sealVaultMessage({
        roomId: `dm_${person.key}`,
        roomTitle: `Direct · ${person.name}`,
        senderName: mind.twinName || 'You',
        plaintext: clean,
        kind: 4,
      }).catch(() => {});

      persistThreads(prev => {
        const idx = prev.findIndex(t => t.candidateKey === person.key);
        const msg = {
          id: 'm_' + Date.now(),
          sender: 'you' as const,
          text: clean,
          provenance: 'user_sent' as const,
          createdAt: Date.now(),
        };
        if (idx >= 0) {
          const updated: MessageThread = {
            ...prev[idx],
            status: prev[idx].status === 'replied' ? 'replied' : 'sent',
            updatedAt: Date.now(),
            messages: [...prev[idx].messages, msg],
          };
          return [updated, ...prev.filter((_, i) => i !== idx)];
        }
        return [{ candidateKey: person.key, person, status: 'sent', updatedAt: Date.now(), messages: [msg] }, ...prev];
      });
      persistMind(prev => ({
        ...prev,
        hesitationInspections: [],
        liveNudge: null,
        attention: {
          ...prev.attention,
          traces: prev.attention.traces + 1,
          lastFlash: `Sent to ${person.name} · watching for reply.`,
        },
      }));
    },
    [mind.twinName, persistThreads, persistMind, sealVaultMessage],
  );

  const simulateReply = useCallback(
    (person: PersonRecord) => {
      recordSilentReply();
      const replyText = generateSimulatedReply(person);
      persistThreads(prev => {
        const idx = prev.findIndex(t => t.candidateKey === person.key);
        const replyMsg = {
          id: 'r_' + Date.now(),
          sender: 'them' as const,
          text: replyText,
          provenance: 'demo_simulated' as const,
          createdAt: Date.now(),
        };
        if (idx >= 0) {
          const updated: MessageThread = {
            ...prev[idx],
            status: 'replied',
            updatedAt: Date.now(),
            messages: [...prev[idx].messages, replyMsg],
          };
          return [updated, ...prev.filter((_, i) => i !== idx)];
        }
        const autoOut = {
          id: 'm_' + (Date.now() - 500),
          sender: 'you' as const,
          text: `Hi ${person.name.split(' ')[0]}, I’ve been following your work at ${person.organization}. ${person.askFirst}`,
          provenance: 'user_sent' as const,
          createdAt: Date.now() - 500,
        };
        return [{ candidateKey: person.key, person, status: 'replied', updatedAt: Date.now(), messages: [autoOut, replyMsg] }, ...prev];
      });
      persistMind(prev => ({
        ...prev,
        remembered: [`${person.name} replied — silently refined future drafts`, ...prev.remembered].slice(0, 6),
      }));
    },
    [persistThreads, persistMind],
  );

  const resetOnboarding = useCallback(() => {
    persistMind(prev => ({ ...prev, onboarded: false }));
  }, [persistMind]);

  const unreadCount = threads.filter(t => t.messages.length > 0).length;

  return (
    <TwinContext.Provider
      value={{
        hydrated,
        mind,
        threads,
        unreadCount,
        authSession,
        requestEmailCode,
        verifyEmailSession,
        requestSmsCode,
        verifySmsSession,
        startStandaloneSession,
        saveTwinName,
        signOutAndResetSetup,
        discussionMode,
        setDiscussionMode,
        byokConfig,
        updateByokConfig,
        integrations,
        refreshIntegrations,
        customExternalAgents,
        addCustomExternalAgent,
        removeCustomExternalAgent,
        twinTraining,
        recordTwinTrainingConclusion,
        syncTwinTraining,
        apiBaseUrl,
        apiOnline,
        apiHealth,
        updateApiBaseUrl,
        pingPlatformApi,
        accountServerUrl,
        accountConfig,
        walletAddress: authSession?.walletAddress,
        privyUserId: authSession?.privyUserId,
        updateAccountServerUrl,
        probeAccountServer,
        syncPrivySession,
        vaultIdentity,
        vaultEvents,
        sealVaultMessage,
        rotateVaultKey,
        updateRelayUrl,
        decryptVaultEventLocal,
        incomingCall,
        activeCall,
        triggerSimulatedCall,
        acceptIncomingCall,
        declineIncomingCall,
        startDirectCall,
        resendRoomEmailInvites,
        evolveRoomOutreachRecipient,
        confirmInviteJoinAndRing,
        sendRoundtableUtterance,
        retryLastRoundtableTurn,
        setAddressedParticipant,
        setRelayAllMode,
        endActiveCall,
        completeOnboarding,
        updateProfile,
        updateLlmConfig,
        setFocusDimension,
        connectSource,
        disconnectSource,
        completeTrainingTask,
        confirmPair,
        refinePair,
        recordInspectWithoutMessage,
        resolveLiveNudge,
        recordSearchEvent,
        recordBatchIterated,
        recordCandidateFeedback,
        sendMessage,
        simulateReply,
        resetOnboarding,
      }}
    >
      {children}
    </TwinContext.Provider>
  );
}

export function useTwin() {
  const ctx = useContext(TwinContext);
  if (!ctx) throw new Error('useTwin must be used inside TwinProvider');
  return ctx;
}
