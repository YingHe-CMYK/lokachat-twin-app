import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  ArrowUp,
  Ban,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import {
  ALL_FEATURED_MINDS,
  LEGEND_PORTRAITS,
  LegendProfile,
  matchLegendsForIdea,
} from '../../src/data/legends';
import { buildMailtoUrl } from '../../src/services/standaloneOutreach';
import {
  HuntedCandidate,
  huntPeopleInfiniteMobile,
  loadPersistedPreChatDecisionsMobile,
  PersistedPreChatDecision,
  PreChatApprovedChannel,
  runBatchTwinPreMatchMobile,
  runTwinPreChatMobile,
  savePreChatDecisionMobile,
  smartClip,
  SwarmReport,
  TOTAL_STANDALONE_FOUNDERS,
  TwinPreMatchResult,
} from '../../src/services/twinMatchmaker';
import {
  ApprovedMaterialItem,
  askReceptionTwinMobile,
  buildBoardyCcIntroMobile,
  computeFitPathTiming,
  createReceptionLinkMobile,
  fetchPlaybooksMobile,
  FitPathTimingScore,
  IntentCriteria,
  loadApprovedMaterialsMobile,
  loadLedgerBetsMobile,
  loadReceptionLinksMobile,
  lockBetMobile,
  LockedBet,
  OutcomeStage,
  PlaybookCard,
  ReceptionLink,
  ReceptionTwinAnswer,
  respondToReceptionDecisionMobile,
  revokeReceptionLinkMobile,
  saveApprovedMaterialsMobile,
  settleBetOutcomeMobile,
} from '../../src/services/lokaStrategy';
import { RoundtableParticipant, useTwin } from '../../src/store/TwinContext';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ScreenViewMode = 'home' | 'results' | 'ledger' | 'intros';
type IntrosSubTab = 'waiting' | 'connected';
type LoungeDetailTab = 'rehearsal' | 'playbooks';
type ExpertTierFilter = 'all' | 'legend' | 'titan' | 'github_agent';
type FlowStepStage = 'lounge' | 'optin' | 'mutual';

const CUSTOM_TWIN_MEMORIES_KEY = '@lokachat/twin-custom-memories-v1';

const HUNT_SCAN_CHANNELS: Array<{ id: string; label: string; detail: string }> = [
  { id: 'x', label: 'X (Twitter)', detail: 'Scanning public founder & investor profiles' },
  { id: 'linkedin', label: 'LinkedIn', detail: 'Checking roles, teams & domain overlap' },
  { id: 'reddit', label: 'Reddit', detail: 'Reviewing active builder communities' },
  { id: 'github', label: 'GitHub', detail: 'Verifying shipped repos & technical work' },
  {
    id: 'index',
    label: '2,174 Founders & Twin screening',
    detail: 'Shortlisting your top 3 matches',
  },
];

function resolveScoreBreakdown(preMatch?: TwinPreMatchResult): {
  overall: number;
  verdictLabel: string;
  items: Array<{ id: string; label: string; value: number }>;
} | null {
  if (!preMatch?.ok) return null;
  const clamp = (v: number) => Math.max(1, Math.min(100, Math.round(v)));
  const overall = clamp(preMatch.mutualFitScore || 82);
  const ext = preMatch as unknown as {
    scoreBreakdown?: {
      domainFit?: number;
      stageFit?: number;
      stageAlignment?: number;
      timing?: number;
      dealUrgency?: number;
      warmPath?: number;
    };
  };
  const sb = ext.scoreBreakdown;
  const dims = preMatch.dimensions;
  const domainFit = clamp(sb?.domainFit ?? dims?.domainFit ?? overall + 2);
  const stageFit = clamp(sb?.stageFit ?? sb?.stageAlignment ?? dims?.stageAlignment ?? overall - 2);
  const timing = clamp(sb?.timing ?? dims?.dealUrgency ?? overall - 4);
  const warmPath = clamp(sb?.warmPath ?? dims?.warmPath ?? overall + 1);
  const verdictLabel =
    preMatch.verdict === 'strong_match' || overall >= 84
      ? 'Strong Match'
      : preMatch.verdict === 'pass' || overall < 65
        ? 'Low Match'
        : 'Good Match';

  return {
    overall,
    verdictLabel,
    items: [
      { id: 'domain', label: 'Domain Fit', value: domainFit },
      { id: 'stage', label: 'Stage Fit', value: stageFit },
      { id: 'timing', label: 'Timing', value: timing },
      { id: 'warmPath', label: 'Warm Path', value: warmPath },
    ],
  };
}

const HOME_FOUNDER_AVATARS = [
  { id: 'altman', source: LEGEND_PORTRAITS.altman },
  { id: 'karpathy', source: LEGEND_PORTRAITS.karpathy },
  { id: 'graham', source: LEGEND_PORTRAITS.graham },
  { id: 'naval', source: LEGEND_PORTRAITS.naval },
  { id: 'huang', source: LEGEND_PORTRAITS.huang },
  { id: 'jobs', source: LEGEND_PORTRAITS.jobs },
];

type FilterChipKind = 'include' | 'exclude' | 'approach';

interface LiveFilterChip {
  id: string;
  label: string;
  kind: FilterChipKind;
  tokens: string;
}

const FILTER_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'who', 'how', 'what', 'that', 'this', 'from', 'into',
  'find', 'need', 'looking', 'people', 'about', 'their', 'your', 'want', 'are', 'you',
  'meet', 'connect', 'someone', 'best', 'real', 'good', 'high', 'with', 'who', 'can',
]);

function deriveLiveFilterChips(rawInput?: string): {
  active: LiveFilterChip[];
  suggested: LiveFilterChip[];
} {
  const clean = (rawInput || '').trim();
  const q = clean.toLowerCase();

  if (/(voice|webrtc|cto|founding|architect|engineer|infra|systems|developer)/.test(q)) {
    const active: LiveFilterChip[] = [
      { id: 'c_role', label: /cto/.test(q) ? 'Founding CTO' : 'Systems Engineer', kind: 'include', tokens: 'founding cto engineer architect builder' },
      { id: 'c_domain', label: /voice|webrtc/.test(q) ? 'Voice AI' : 'AI Infra', kind: 'include', tokens: /voice|webrtc/.test(q) ? 'voice ai webrtc realtime audio' : 'ai infra distributed systems developer' },
      { id: 'c_ship', label: 'Hands-on shipper', kind: 'include', tokens: 'shipping building github open source systems' },
      { id: 'c_ex', label: 'No agencies', kind: 'exclude', tokens: 'agency recruiter staffing consulting' },
    ];
    const suggested: LiveFilterChip[] = [
      { id: 's_oss', label: 'Open-source', kind: 'include', tokens: 'github open source repos code' },
      { id: 's_li', label: 'LinkedIn warm', kind: 'approach', tokens: 'linkedin warm peer mutual bridge' },
    ];
    return { active, suggested };
  }

  if (/(investor|angel|seed|vc|partner|fund|raise|capital)/.test(q)) {
    const active: LiveFilterChip[] = [
      { id: 'c_inv', label: 'Seed investor', kind: 'include', tokens: 'seed investor angel vc partner fund' },
      { id: 'c_dom', label: /infra|dev/.test(q) ? 'AI infra' : 'AI thesis', kind: 'include', tokens: 'ai infrastructure developer tools saas' },
      { id: 'c_op', label: 'Former operator', kind: 'include', tokens: 'founder operator technical angel' },
      { id: 'c_ex', label: 'No late-stage', kind: 'exclude', tokens: 'growth late stage corporate recruiter' },
    ];
    const suggested: LiveFilterChip[] = [
      { id: 's_x', label: 'Active on X', kind: 'approach', tokens: 'x twitter dm social warm' },
      { id: 's_li', label: 'LinkedIn warm', kind: 'approach', tokens: 'linkedin warm peer mutual' },
    ];
    return { active, suggested };
  }

  if (/(buyer|enterprise|vp|customer|design partner|sales|head of)/.test(q)) {
    const active: LiveFilterChip[] = [
      { id: 'c_buy', label: 'Enterprise buyer', kind: 'include', tokens: 'enterprise buyer vp head director chief' },
      { id: 'c_ai', label: 'AI workflow', kind: 'include', tokens: 'ai workflow saas fintech engineering' },
      { id: 'c_dp', label: 'Design partner', kind: 'include', tokens: 'design partner pilot leader' },
      { id: 'c_ex', label: 'No recruiters', kind: 'exclude', tokens: 'recruiter agency intern staffing' },
    ];
    const suggested: LiveFilterChip[] = [
      { id: 's_li', label: 'LinkedIn warm', kind: 'approach', tokens: 'linkedin warm peer mutual' },
      { id: 's_ship', label: 'Recent launcher', kind: 'approach', tokens: 'recent shipping launch active' },
    ];
    return { active, suggested };
  }

  if (/(saas|profitable|revenue|b2b|founder|ceo)/.test(q)) {
    const active: LiveFilterChip[] = [
      { id: 'c_saas', label: /saas/.test(q) ? 'AI SaaS' : 'AI Startup', kind: 'include', tokens: 'ai saas b2b startup software' },
      { id: 'c_fdr', label: /profitable|revenue/.test(q) ? 'Profitable founder' : 'Founder / CEO', kind: 'include', tokens: 'profitable founder ceo revenue arr' },
      { id: 'c_act', label: 'Active shipper', kind: 'include', tokens: 'shipping building launching active' },
      { id: 'c_ex', label: 'No agencies', kind: 'exclude', tokens: 'agency recruiter staffing cold' },
    ];
    const suggested: LiveFilterChip[] = [
      { id: 's_oss', label: 'Open-source', kind: 'include', tokens: 'github open source builder' },
      { id: 's_li', label: 'LinkedIn warm', kind: 'approach', tokens: 'linkedin warm peer mutual' },
    ];
    return { active, suggested };
  }

  // Generic smart extraction for any custom user query
  const words = clean
    .replace(/[^a-zA-Z0-9\u4e00-\u9fff+#-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(w => w.length >= 2 && !FILTER_STOP_WORDS.has(w.toLowerCase()));

  const uniqueWords = Array.from(new Set(words));
  const active: LiveFilterChip[] = [];
  if (uniqueWords.length >= 2) {
    const firstPair = uniqueWords.slice(0, 2).join(' ');
    active.push({
      id: 'c_q1',
      label: smartClip(firstPair.charAt(0).toUpperCase() + firstPair.slice(1), 20),
      kind: 'include',
      tokens: firstPair.toLowerCase(),
    });
  } else if (uniqueWords.length === 1) {
    const w = uniqueWords[0];
    active.push({
      id: 'c_q1',
      label: smartClip(w.charAt(0).toUpperCase() + w.slice(1), 20),
      kind: 'include',
      tokens: w.toLowerCase(),
    });
  } else {
    active.push({
      id: 'c_q1',
      label: 'AI Founder',
      kind: 'include',
      tokens: 'ai founder builder startup',
    });
  }

  if (uniqueWords.length >= 3) {
    const secondPair = uniqueWords.slice(2, 4).join(' ');
    active.push({
      id: 'c_q2',
      label: smartClip(secondPair.charAt(0).toUpperCase() + secondPair.slice(1), 20),
      kind: 'include',
      tokens: secondPair.toLowerCase(),
    });
  } else {
    active.push({
      id: 'c_q2',
      label: 'Active builder',
      kind: 'include',
      tokens: 'active builder shipping founder',
    });
  }

  active.push({
    id: 'c_ex',
    label: 'No agencies',
    kind: 'exclude',
    tokens: 'agency recruiter staffing cold',
  });

  const suggested: LiveFilterChip[] = [
    { id: 's_oss', label: 'Open-source', kind: 'include', tokens: 'github open source repos code' },
    { id: 's_li', label: 'LinkedIn warm', kind: 'approach', tokens: 'linkedin warm peer mutual' },
  ];

  return { active, suggested };
}

function buildIntentCriteriaFromChips(
  chips: LiveFilterChip[],
  fallbackIntent: string,
): IntentCriteria {
  const wantTokens = chips
    .filter(c => c.kind === 'include')
    .map(c => c.tokens)
    .join(' ')
    .trim();
  const avoidTokens = chips
    .filter(c => c.kind === 'exclude')
    .map(c => c.tokens)
    .join(' ')
    .trim();
  const approachTokens = chips
    .filter(c => c.kind === 'approach')
    .map(c => c.tokens)
    .join(' ')
    .trim();

  return {
    want: wantTokens || fallbackIntent,
    avoid: avoidTokens,
    approach: approachTokens || 'Warm peer intro',
  };
}

const HOME_PROMPT_CHIPS: Array<{ id: string; label: string; query: string }> = [
  {
    id: 'ai_saas_founders',
    label: 'Profitable AI SaaS founders',
    query: 'profitable AI SaaS founder recurring revenue B2B startup CEO',
  },
  {
    id: 'ai_infra_investors',
    label: 'AI infra seed investors',
    query: 'AI infrastructure developer tools seed investor technical angel venture partner',
  },
  {
    id: 'voice_ai_cto',
    label: 'Founding Voice AI CTO',
    query: 'real-time voice AI WebRTC distributed systems founding CTO engineer',
  },
  {
    id: 'enterprise_ai_buyers',
    label: 'Enterprise AI buyers',
    query: 'enterprise AI buyer VP engineering fintech SaaS design partner leader',
  },
];

const OUTCOME_STAGE_OPTIONS: Array<{ id: OutcomeStage; label: string }> = [
  { id: 'met', label: 'Met' },
  { id: 'second_meeting', label: '2nd meeting' },
  { id: 'written_intent', label: 'Moving forward' },
  { id: 'wired', label: 'Closed' },
  { id: 'no_response', label: 'No reply' },
  { id: 'declined', label: 'Not a fit' },
];

async function copyTextBestEffort(text: string): Promise<boolean> {
  try {
    const nav = (
      globalThis as unknown as {
        navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } };
      }
    ).navigator;
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return true;
    }
  } catch {
    // ignore web clipboard error
  }
  return false;
}

function warmPlatformSignal(person: HuntedCandidate): string {
  const handle = person.handle?.trim();
  switch (person.sourcePlatform) {
    case 'GitHub Live':
      return handle ? `Active on GitHub · ${handle}` : 'Active on GitHub';
    case 'Reddit Live':
      return handle ? `Active on Reddit · ${handle}` : 'Active on Reddit';
    case 'X':
      return handle ? `Active on X · ${handle}` : 'Public profile on X';
    case 'LinkedIn':
      return person.organization
        ? `LinkedIn · ${person.organization}`
        : 'Public profile on LinkedIn';
    default:
      if (person.domain) return `Open web · ${person.domain}`;
      if (handle) return `Open web · ${handle}`;
      return 'Open web profile';
  }
}

function toApprovedChannel(
  ch?: TwinPreMatchResult['recommendedChannel'] | PlaybookCard['channel'],
): PreChatApprovedChannel {
  if (ch === 'x' || ch === 'linkedin' || ch === 'reddit' || ch === 'email') return ch;
  return 'email';
}

function outcomeStageLabel(stage: OutcomeStage): string {
  return OUTCOME_STAGE_OPTIONS.find(o => o.id === stage)?.label || stage;
}

function isPositiveOutcomeStage(stage: OutcomeStage): boolean {
  return (
    stage === 'met' ||
    stage === 'second_meeting' ||
    stage === 'written_intent' ||
    stage === 'wired'
  );
}

function buildSharedHighlights(
  candidate: HuntedCandidate,
  preMatch?: TwinPreMatchResult,
  intentText?: string,
): string[] {
  const bullets = (preMatch?.synergyBullets || [])
    .map(b => b.trim())
    .filter(Boolean);
  if (bullets.length >= 2) return bullets.slice(0, 3);

  const list: string[] = [...bullets];
  const summary = preMatch?.synergySummary?.trim();
  if (summary && !list.includes(summary)) {
    list.push(summary);
  }
  if (list.length < 2 && candidate.role && candidate.organization) {
    list.push(`Relevant overlap with ${candidate.role} work at ${candidate.organization}.`);
  }
  if (list.length < 3 && intentText?.trim()) {
    const shortIntent = smartClip(intentText.trim(), 66);
    list.push(`Aligned timing around ${shortIntent}.`);
  }
  return list.slice(0, 3);
}

export default function BroadcastScreen() {
  const router = useRouter();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const homeInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const lastMainViewRef = useRef<'home' | 'results'>('home');
  const timeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const scheduleSafeTimeout = useCallback((fn: () => void, ms: number) => {
    const handle = setTimeout(() => {
      timeoutsRef.current.delete(handle);
      fn();
    }, ms);
    timeoutsRef.current.add(handle);
    return handle;
  }, []);

  const sleepCancellable = useCallback(
    (ms: number) =>
      new Promise<void>(resolve => {
        const handle = setTimeout(() => {
          timeoutsRef.current.delete(handle);
          resolve();
        }, ms);
        timeoutsRef.current.add(handle);
      }),
    [],
  );

  const {
    mind,
    byokConfig,
    authSession,
    apiOnline,
    vaultIdentity,
    vaultEvents,
    rotateVaultKey,
    startDirectCall,
    recordSearchEvent,
  } = useTwin();

  const twinName = mind.twinName || 'Nora';

  // Core 4-State Navigation: Home (Direct Ask) | Results (Live Intent Strip + Twin Lounge + Double Opt-In) | Tracker | Intros
  const [viewMode, setViewMode] = useState<ScreenViewMode>('home');
  const [introsSubTab, setIntrosSubTab] = useState<IntrosSubTab>('waiting');

  // Search Inputs (Home + Follow-up)
  const [homeDraft, setHomeDraft] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState('');
  const [activePromptLabel, setActivePromptLabel] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');

  // Happenstance-style AI Live Filter Chips (2–4 word living capsules + instant re-rank)
  const [activeFilterChips, setActiveFilterChips] = useState<LiveFilterChip[]>([]);
  const [suggestedFilterChips, setSuggestedFilterChips] = useState<LiveFilterChip[]>([]);
  const [addingFilterChip, setAddingFilterChip] = useState(false);
  const [newFilterDraft, setNewFilterDraft] = useState('');
  const [newFilterIsExclude, setNewFilterIsExclude] = useState(false);
  const [calibrationToast, setCalibrationToast] = useState<string | null>(null);
  const [selectedPlaybookIdByKey, setSelectedPlaybookIdByKey] = useState<Record<string, string>>({});

  // Immediate Centered Confirmation Modal on "Want to meet" (Step 2 · Waiting on {FirstName})
  const [matchSentModalData, setMatchSentModalData] = useState<{
    candidate: HuntedCandidate;
    link: ReceptionLink;
    preMatch?: TwinPreMatchResult;
  } | null>(null);

  // Infinite Multi-Platform Hunter state
  const [hunting, setHunting] = useState(false);
  const [huntScanActive, setHuntScanActive] = useState(false);
  const [huntScanStep, setHuntScanStep] = useState(0);
  const [expandingHunt, setExpandingHunt] = useState(false);
  const [huntPage, setHuntPage] = useState(1);
  const [hasMoreHunt, setHasMoreHunt] = useState(false);
  const [candidates, setCandidates] = useState<HuntedCandidate[]>([]);
  const [swarmReport, setSwarmReport] = useState<SwarmReport | null>(null);
  const [trialBatchLabel, setTrialBatchLabel] = useState<string | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Inline Expansion, Transcripts & Private Prep Focus
  const [expandedCandidateKey, setExpandedCandidateKey] = useState<string | null>(null);
  const [expandedTranscriptKeys, setExpandedTranscriptKeys] = useState<Record<string, boolean>>({});
  const [decisionModalCandidateKey, setDecisionModalCandidateKey] = useState<string | null>(null);
  const [respondingDecision, setRespondingDecision] = useState<'accepted' | 'declined' | null>(null);
  const [highlightedMatchedKey, setHighlightedMatchedKey] = useState<string | null>(null);
  const [activeLoungeKey, setActiveLoungeKey] = useState<string | null>(null);
  const [loungeDetailTab, setLoungeDetailTab] = useState<LoungeDetailTab>('rehearsal');
  const [fullPoolExpanded, setFullPoolExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const userSelectedLoungeRef = useRef(false);

  // Studio Capabilities Modals (46 Experts, Twin Memory, Nostr E2E)
  const [expertsModalVisible, setExpertsModalVisible] = useState(false);
  const [expertSearchDraft, setExpertSearchDraft] = useState('');
  const [expertTierFilter, setExpertTierFilter] = useState<ExpertTierFilter>('all');
  const [memoryModalVisible, setMemoryModalVisible] = useState(false);
  const [customMemories, setCustomMemories] = useState<string[]>([]);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [nostrModalVisible, setNostrModalVisible] = useState(false);
  const [rotatingNostrKey, setRotatingNostrKey] = useState(false);

  // Silent Background Strategy Engine State (Fit x Path x Timing + Playbooks + Tracker)
  const [playbooksByKey, setPlaybooksByKey] = useState<
    Record<string, { fitPathTiming: FitPathTimingScore; playbooks: PlaybookCard[] }>
  >({});
  const [loadingPlaybookKey, setLoadingPlaybookKey] = useState<string | null>(null);
  const [ledgerBets, setLedgerBets] = useState<LockedBet[]>([]);
  const [lockingPlaybookId, setLockingPlaybookId] = useState<string | null>(null);
  const [settlingBetId, setSettlingBetId] = useState<string | null>(null);
  const [outcomeDraftStage, setOutcomeDraftStage] = useState<OutcomeStage>('met');

  // Guest Reception State (Editable Shared Q&A + Active Invite Pages)
  const [approvedMaterials, setApprovedMaterials] = useState<ApprovedMaterialItem[]>([]);
  const [receptionLinks, setReceptionLinks] = useState<ReceptionLink[]>([]);
  const [creatingLinkForKey, setCreatingLinkForKey] = useState<string | null>(null);
  const [testAskDraft, setTestAskDraft] = useState('');
  const [testAskLoading, setTestAskLoading] = useState(false);
  const [testAskAnswersByLinkId, setTestAskAnswersByLinkId] = useState<
    Record<string, ReceptionTwinAnswer>
  >({});
  const [addingMaterial, setAddingMaterial] = useState(false);
  const [newMaterialTitle, setNewMaterialTitle] = useState('');
  const [newMaterialContent, setNewMaterialContent] = useState('');
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [editMaterialTitle, setEditMaterialTitle] = useState('');
  const [editMaterialContent, setEditMaterialContent] = useState('');

  // Twin-to-Twin Pre-Screen + Persisted Double Opt-In Decisions
  const [preMatchesByKey, setPreMatchesByKey] = useState<Record<string, TwinPreMatchResult>>({});
  const [persistedDecisions, setPersistedDecisions] = useState<
    Record<string, PersistedPreChatDecision>
  >({});
  const [preMatchingKeys, setPreMatchingKeys] = useState<Record<string, boolean>>({});
  const [batchPreMatching, setBatchPreMatching] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [requiresApiKeyPrompt, setRequiresApiKeyPrompt] = useState(false);
  const [preMatchBannerError, setPreMatchBannerError] = useState<string | null>(null);

  const intentSessionRef = useRef(0);
  const persistedDecisionsRef = useRef(persistedDecisions);
  persistedDecisionsRef.current = persistedDecisions;

  const inviterDisplayName = useMemo(() => {
    const emailPrefix = authSession?.email?.split('@')[0];
    if (emailPrefix && emailPrefix.length >= 2) {
      return emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1);
    }
    return 'Founder';
  }, [authSession?.email]);

  // Hydrate persisted Double Opt-In decisions, Ledger Bets, Approved Materials & Reception Links
  useEffect(() => {
    let alive = true;
    loadPersistedPreChatDecisionsMobile()
      .then(saved => {
        if (!alive) return;
        setPersistedDecisions(saved);
        const restoredPreMatches: Record<string, TwinPreMatchResult> = {};
        for (const [key, rec] of Object.entries(saved)) {
          if (rec.preMatchSnapshot && rec.preMatchSnapshot.ok) {
            restoredPreMatches[key] = {
              ...rec.preMatchSnapshot,
              sessionId: rec.sessionId,
              decisionStatus: rec.decisionStatus,
              approvedChannel: rec.approvedChannel,
              outreachSentAt: rec.outreachSentAt,
            };
          }
        }
        if (Object.keys(restoredPreMatches).length > 0) {
          setPreMatchesByKey(prev => ({ ...restoredPreMatches, ...prev }));
        }
      })
      .catch(() => {});

    loadLedgerBetsMobile()
      .then(res => {
        if (alive) setLedgerBets(res.bets);
      })
      .catch(() => {});

    loadApprovedMaterialsMobile({
      ownerName: inviterDisplayName,
      role: mind.role,
      currentGoal: mind.currentGoal,
    })
      .then(mats => {
        if (alive) setApprovedMaterials(mats);
      })
      .catch(() => {});

    loadReceptionLinksMobile()
      .then(links => {
        if (alive) setReceptionLinks(links);
      })
      .catch(() => {});

    AsyncStorage.getItem(CUSTOM_TWIN_MEMORIES_KEY)
      .then(raw => {
        if (!alive || !raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setCustomMemories(parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0));
          }
        } catch {
          // ignore malformed custom memories
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [inviterDisplayName, mind.currentGoal, mind.role]);

  useEffect(() => {
    const activeTimeouts = timeoutsRef.current;
    return () => {
      intentSessionRef.current += 1;
      if (scanTimerRef.current) {
        clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      activeTimeouts.forEach(handle => clearTimeout(handle));
      activeTimeouts.clear();
    };
  }, []);

  // Gentle pulse dot while scouting or rehearsing
  useEffect(() => {
    if (!hunting && !huntScanActive && !batchPreMatching) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.28,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [batchPreMatching, huntScanActive, hunting, pulseAnim]);

  const allTwinMemories = useMemo(() => {
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const item of [...customMemories, ...(mind.remembered || [])]) {
      const clean = item.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(clean);
    }
    return combined;
  }, [customMemories, mind.remembered]);

  const filteredExperts = useMemo(() => {
    const q = expertSearchDraft.trim().toLowerCase();
    return ALL_FEATURED_MINDS.filter(item => {
      if (expertTierFilter !== 'all' && item.tier !== expertTierFilter) return false;
      if (!q) return true;
      const haystack = `${item.name} ${item.role} ${item.organization} ${item.domain} ${item.tagline}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [expertSearchDraft, expertTierFilter]);

  const activeIntentText = useMemo(
    () =>
      activePromptLabel ||
      activeSearchQuery ||
      mind.currentGoal ||
      'Profitable AI SaaS founders & technical seed investors',
    [activePromptLabel, activeSearchQuery, mind.currentGoal],
  );

  // AI Live Filter Chips actively driving computeFitPathTiming & real-time ranking
  const intentCriteria = useMemo<IntentCriteria>(
    () => buildIntentCriteriaFromChips(activeFilterChips, activeIntentText),
    [activeFilterChips, activeIntentText],
  );

  const trackerCounts = useMemo(() => {
    const inProgress = ledgerBets.filter(
      b => !b.outcome || b.outcome.stage === 'written_intent',
    ).length;
    const meetings = ledgerBets.filter(
      b => b.outcome?.stage === 'met' || b.outcome?.stage === 'second_meeting',
    ).length;
    const completed = ledgerBets.filter(b => b.outcome?.stage === 'wired').length;
    return { inProgress, meetings, completed };
  }, [ledgerBets]);

  const activeReceptionLinksCount = useMemo(
    () => receptionLinks.filter(l => l.status === 'active').length,
    [receptionLinks],
  );

  // Unified lookup map for candidate objects
  const candidateLookup = useMemo(() => {
    const map = new Map<string, HuntedCandidate>();
    for (const rec of Object.values(persistedDecisions)) {
      if (rec.candidateSnapshot) {
        map.set(rec.candidateKey, rec.candidateSnapshot);
      }
    }
    for (const c of candidates) {
      map.set(c.key, c);
    }
    return map;
  }, [candidates, persistedDecisions]);

  const getDecisionStatus = useCallback(
    (key: string): PersistedPreChatDecision['decisionStatus'] | undefined => {
      return persistedDecisions[key]?.decisionStatus ?? preMatchesByKey[key]?.decisionStatus;
    },
    [persistedDecisions, preMatchesByKey],
  );

  // Visible thread candidates (hides passed profiles & live-sorts via Fit x Path x Timing using want/avoid/approach)
  const visibleResults = useMemo(() => {
    const filtered = candidates.filter(c => getDecisionStatus(c.key) !== 'passed');
    return [...filtered].sort((a, b) => {
      const aFpt = computeFitPathTiming(a, activeIntentText, preMatchesByKey[a.key], intentCriteria);
      const bFpt = computeFitPathTiming(b, activeIntentText, preMatchesByKey[b.key], intentCriteria);
      const aScore = aFpt.rankScore ?? aFpt.product * 30;
      const bScore = bFpt.rankScore ?? bFpt.product * 30;
      if (bScore !== aScore) return bScore - aScore;
      return bFpt.product - aFpt.product;
    });
  }, [activeIntentText, candidates, getDecisionStatus, intentCriteria, preMatchesByKey]);

  // Unscreened candidates eligible for batch rehearsal
  const unscreenedResults = useMemo(() => {
    return visibleResults.filter(c => {
      const status = getDecisionStatus(c.key);
      if (status === 'approved' || status === 'connected') return false;
      return !preMatchesByKey[c.key]?.ok;
    });
  }, [getDecisionStatus, preMatchesByKey, visibleResults]);

  // Waiting for you: rehearsed candidates awaiting approval
  const waitingItems = useMemo(() => {
    const list: Array<{ candidate: HuntedCandidate; preMatch: TwinPreMatchResult }> = [];
    for (const [key, pm] of Object.entries(preMatchesByKey)) {
      if (!pm.ok) continue;
      const status = getDecisionStatus(key);
      if (status === 'passed' || status === 'approved' || status === 'connected') continue;
      const cand = candidateLookup.get(key);
      if (!cand) continue;
      list.push({ candidate: cand, preMatch: pm });
    }
    return list.sort((a, b) => b.preMatch.mutualFitScore - a.preMatch.mutualFitScore);
  }, [candidateLookup, getDecisionStatus, preMatchesByKey]);

  // Connected: Approved or connected warm intros
  const connectedItems = useMemo(() => {
    const list: Array<{
      candidate: HuntedCandidate;
      preMatch?: TwinPreMatchResult;
      decision: PersistedPreChatDecision;
    }> = [];

    for (const rec of Object.values(persistedDecisions)) {
      if (rec.decisionStatus !== 'approved' && rec.decisionStatus !== 'connected') continue;
      const cand = candidateLookup.get(rec.candidateKey) || rec.candidateSnapshot;
      if (!cand) continue;
      const pm = preMatchesByKey[rec.candidateKey] || rec.preMatchSnapshot;
      list.push({ candidate: cand, preMatch: pm, decision: rec });
    }

    return list.sort(
      (a, b) => Date.parse(b.decision.updatedAt || '') - Date.parse(a.decision.updatedAt || ''),
    );
  }, [candidateLookup, persistedDecisions, preMatchesByKey]);

  const totalIntrosCount = waitingItems.length + connectedItems.length;

  // Precision Top 3 tabs + any user-focused candidate outside Top 3
  const loungeTabs = useMemo(() => {
    const base = visibleResults.slice(0, 3);
    if (activeLoungeKey && !base.some(c => c.key === activeLoungeKey)) {
      const activeCand = visibleResults.find(c => c.key === activeLoungeKey);
      if (activeCand) {
        return [...base, activeCand];
      }
    }
    return base;
  }, [activeLoungeKey, visibleResults]);

  const activeLoungeCandidate = useMemo(() => {
    if (activeLoungeKey) {
      const found = visibleResults.find(c => c.key === activeLoungeKey);
      if (found) return found;
    }
    return visibleResults[0] || null;
  }, [activeLoungeKey, visibleResults]);

  const activeLoungePreMatch = useMemo(() => {
    if (!activeLoungeCandidate) return undefined;
    return preMatchesByKey[activeLoungeCandidate.key];
  }, [activeLoungeCandidate, preMatchesByKey]);

  // Remaining people outside the Top 3 tabs (shown in collapsed "More people" list)
  const morePeopleResults = useMemo(() => {
    const top3Keys = new Set(visibleResults.slice(0, 3).map(c => c.key));
    return visibleResults.filter(c => !top3Keys.has(c.key));
  }, [visibleResults]);

  const activeLoungeStrategy = useMemo(() => {
    if (!activeLoungeCandidate) return null;
    const liveFpt = computeFitPathTiming(
      activeLoungeCandidate,
      activeIntentText,
      activeLoungePreMatch,
      intentCriteria,
    );
    const cached = playbooksByKey[activeLoungeCandidate.key];
    return {
      fitPathTiming: liveFpt,
      playbooks: cached?.playbooks || ([] as PlaybookCard[]),
    };
  }, [activeIntentText, activeLoungeCandidate, activeLoungePreMatch, intentCriteria, playbooksByKey]);

  const sortedActivePlaybooks = useMemo(() => {
    const list = activeLoungeStrategy?.playbooks || [];
    if (list.length === 0) return [];
    return [...list].sort((a, b) => b.expectedValueScore - a.expectedValueScore);
  }, [activeLoungeStrategy?.playbooks]);

  const activeLoungeLockedBet = useMemo(() => {
    if (!activeLoungeCandidate) return null;
    return ledgerBets.find(b => b.candidateKey === activeLoungeCandidate.key) || null;
  }, [activeLoungeCandidate, ledgerBets]);

  const activeLoungeReceptionLink = useMemo(() => {
    if (!activeLoungeCandidate) return null;
    return (
      receptionLinks.find(
        l => l.candidateKey === activeLoungeCandidate.key && l.status === 'active',
      ) ||
      receptionLinks.find(l => l.candidateKey === activeLoungeCandidate.key) ||
      null
    );
  }, [activeLoungeCandidate, receptionLinks]);

  const decisionModalCandidate = useMemo(() => {
    if (!decisionModalCandidateKey) return null;
    return candidateLookup.get(decisionModalCandidateKey) || null;
  }, [candidateLookup, decisionModalCandidateKey]);

  const decisionModalPreMatch = useMemo(() => {
    if (!decisionModalCandidateKey) return undefined;
    return (
      preMatchesByKey[decisionModalCandidateKey] ||
      persistedDecisions[decisionModalCandidateKey]?.preMatchSnapshot
    );
  }, [decisionModalCandidateKey, persistedDecisions, preMatchesByKey]);

  const decisionModalLink = useMemo(() => {
    if (!decisionModalCandidateKey) return null;
    return (
      receptionLinks.find(
        l => l.candidateKey === decisionModalCandidateKey && l.status === 'active',
      ) ||
      receptionLinks.find(l => l.candidateKey === decisionModalCandidateKey) ||
      null
    );
  }, [decisionModalCandidateKey, receptionLinks]);

  // Honest Happenstance "Searched" provenance: ONLY non-zero platforms
  const searchedNonZeroPlatforms = useMemo(() => {
    const rc = swarmReport?.reachableChannels;
    const fromCandidates = {
      x: candidates.filter(c => c.platformKey === 'x' || Boolean(c.twitterUrl)).length,
      linkedin: candidates.filter(c => c.platformKey === 'linkedin' || Boolean(c.linkedinUrl)).length,
      github: candidates.filter(c => c.platformKey === 'github' || Boolean(c.githubUrl)).length,
      reddit: candidates.filter(c => c.platformKey === 'reddit' || Boolean(c.redditUrl)).length,
      graph: candidates.filter(c => c.platformKey === 'graph' || c.sourcePlatform === 'Graph').length,
    };

    const items: Array<{ label: string; count: number }> = [
      { label: 'X', count: Math.max(rc?.x ?? 0, fromCandidates.x) },
      { label: 'LinkedIn', count: Math.max(rc?.linkedin ?? 0, fromCandidates.linkedin) },
      { label: 'GitHub', count: Math.max(rc?.github ?? 0, fromCandidates.github) },
      { label: 'Reddit', count: Math.max(rc?.reddit ?? 0, fromCandidates.reddit) },
      { label: 'Open Graph', count: Math.max(rc?.emailDomain ?? 0, fromCandidates.graph) },
    ];

    return items.filter(item => item.count > 0);
  }, [candidates, swarmReport]);

  // Auto-load Playbook Cards whenever activeLoungeCandidate changes or finishes pre-match
  useEffect(() => {
    if (!activeLoungeCandidate || viewMode !== 'results') return;
    let alive = true;
    const key = activeLoungeCandidate.key;
    setLoadingPlaybookKey(key);
    fetchPlaybooksMobile({
      intent: activeIntentText,
      candidate: activeLoungeCandidate,
      preMatch: activeLoungePreMatch,
      intentCriteria,
      twinName,
      inviterName: inviterDisplayName,
      byokConfig,
    })
      .then(res => {
        if (!alive) return;
        setPlaybooksByKey(prev => ({
          ...prev,
          [key]: {
            fitPathTiming: res.fitPathTiming,
            playbooks: res.playbooks,
          },
        }));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingPlaybookKey(prev => (prev === key ? null : prev));
      });
    return () => {
      alive = false;
    };
  }, [
    activeIntentText,
    activeLoungeCandidate,
    activeLoungePreMatch,
    byokConfig,
    intentCriteria,
    inviterDisplayName,
    twinName,
    viewMode,
  ]);

  const markCopied = useCallback(
    async (id: string, text: string) => {
      await copyTextBestEffort(text);
      setCopiedId(id);
      scheduleSafeTimeout(() => {
        setCopiedId(prev => (prev === id ? null : prev));
      }, 1800);
    },
    [scheduleSafeTimeout],
  );

  // Execute multi-platform search + auto-launch Precision Top 3 Internal Rehearsal + Playbooks
  const runSearch = useCallback(
    async (
      displayLabel: string,
      queryText: string,
      options?: { pageSize?: number; trialLabel?: string | null },
    ) => {
      const cleanLabel = displayLabel.trim();
      const cleanQuery = queryText.trim();
      if (!cleanQuery) return;

      Keyboard.dismiss();
      const sid = intentSessionRef.current + 1;
      intentSessionRef.current = sid;
      userSelectedLoungeRef.current = false;

      setActivePromptLabel(cleanLabel);
      setActiveSearchQuery(cleanQuery);
      setTrialBatchLabel(options?.trialLabel ?? null);
      const derivedChips = deriveLiveFilterChips(`${cleanLabel} ${cleanQuery}`);
      setActiveFilterChips(derivedChips.active);
      setSuggestedFilterChips(derivedChips.suggested);
      setAddingFilterChip(false);
      setNewFilterDraft('');
      setNewFilterIsExclude(false);
      setCalibrationToast(null);
      lastMainViewRef.current = 'results';
      setViewMode('results');
      setHunting(true);
      setHuntScanActive(true);
      setHuntScanStep(0);
      if (scanTimerRef.current) {
        clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      scanTimerRef.current = setInterval(() => {
        setHuntScanStep(prev => (prev < HUNT_SCAN_CHANNELS.length - 1 ? prev + 1 : prev));
      }, 240);
      const scanStartedAt = Date.now();
      setExpandingHunt(false);
      setBatchPreMatching(false);
      setBatchProgress(null);
      setPreMatchingKeys({});
      setExpandedCandidateKey(null);
      setActiveLoungeKey(null);
      setLoungeDetailTab('rehearsal');
      setFullPoolExpanded(false);
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
      setHuntPage(1);
      setHasMoreHunt(false);
      setCandidates([]);
      setSwarmReport(null);

      recordSearchEvent(cleanLabel);
      scrollRef.current?.scrollTo({ y: 0, animated: false });

      let huntedCandidates: HuntedCandidate[] = [];
      try {
        const res = await huntPeopleInfiniteMobile({
          query: cleanQuery,
          platforms: 'all',
          swarmMode: '100x',
          page: 1,
          pageSize: options?.pageSize ?? 8,
          excludeKeys: [],
          bias: mind.bias,
          focusDimension: mind.focusDimension,
        });

        const elapsed = Date.now() - scanStartedAt;
        const minScanMs = 1300;
        if (elapsed < minScanMs && intentSessionRef.current === sid) {
          await sleepCancellable(minScanMs - elapsed);
        }

        if (intentSessionRef.current !== sid) return;
        huntedCandidates = res.candidates;
        setCandidates(res.candidates);
        setHasMoreHunt(res.hasMore);
        setSwarmReport(res.swarmReport);
      } finally {
        if (intentSessionRef.current === sid) {
          if (scanTimerRef.current) {
            clearInterval(scanTimerRef.current);
            scanTimerRef.current = null;
          }
          setHuntScanStep(HUNT_SCAN_CHANNELS.length);
          setHuntScanActive(false);
          setHunting(false);
        }
      }

      if (intentSessionRef.current !== sid) return;

      // Auto-launch Twin Lounge 4-round chat on Precision Top 3 immediately
      const nonPassed = huntedCandidates.filter(
        c => persistedDecisionsRef.current[c.key]?.decisionStatus !== 'passed',
      );
      const top3 = nonPassed.slice(0, 3);
      if (top3.length === 0) return;

      setActiveLoungeKey(top3[0].key);
      setBatchPreMatching(true);
      setBatchProgress({ done: 0, total: top3.length });
      const loadingMap: Record<string, boolean> = {};
      for (const c of top3) loadingMap[c.key] = true;
      setPreMatchingKeys(prev => ({ ...prev, ...loadingMap }));

      let bestKey: string | null = null;
      let bestScore = -1;

      try {
        const batch = await runBatchTwinPreMatchMobile({
          intent: cleanLabel || cleanQuery,
          myTwin: {
            twinName,
            role: mind.role,
            currentGoal: mind.currentGoal,
            bias: mind.bias,
            tone: mind.tone,
            hypothesis: mind.hypothesis,
            remembered: allTwinMemories,
          },
          candidates: top3,
          byokConfig,
          inviterName: inviterDisplayName,
          maxCandidates: 3,
          concurrency: 3,
          onUpdate: (result, done, total) => {
            if (intentSessionRef.current !== sid) return;
            setBatchProgress({ done, total });
            setPreMatchingKeys(prev => ({ ...prev, [result.candidateKey]: false }));
            if (result.ok) {
              const existingDecision = persistedDecisionsRef.current[result.candidateKey];
              const preserveStatus =
                existingDecision?.decisionStatus === 'approved' ||
                existingDecision?.decisionStatus === 'connected'
                  ? existingDecision.decisionStatus
                  : 'pending_review';
              const mergedResult: TwinPreMatchResult = {
                ...result,
                decisionStatus: preserveStatus,
                approvedChannel: existingDecision?.approvedChannel,
                outreachSentAt: existingDecision?.outreachSentAt,
              };
              setPreMatchesByKey(prev => ({
                ...prev,
                [result.candidateKey]: mergedResult,
              }));
              const candObj = top3.find(t => t.key === result.candidateKey);
              if (candObj) {
                savePreChatDecisionMobile(
                  mergedResult.sessionId || '',
                  candObj.key,
                  preserveStatus,
                  existingDecision?.approvedChannel,
                  { candidate: candObj, preMatch: mergedResult },
                )
                  .then(saved => {
                    if (intentSessionRef.current === sid) {
                      setPersistedDecisions(prev => ({ ...prev, [candObj.key]: saved.record }));
                    }
                  })
                  .catch(() => {});
              }
              if (result.mutualFitScore > bestScore) {
                bestScore = result.mutualFitScore;
                bestKey = result.candidateKey;
              }
            }
          },
        });

        if (intentSessionRef.current !== sid) return;
        if (!batch.ok && batch.error) {
          setPreMatchBannerError(batch.error);
        } else if (bestKey && !userSelectedLoungeRef.current) {
          setActiveLoungeKey(bestKey);
        }
      } finally {
        if (intentSessionRef.current === sid) {
          setBatchPreMatching(false);
          setBatchProgress(null);
          setPreMatchingKeys(prev => {
            const next = { ...prev };
            for (const c of top3) next[c.key] = false;
            return next;
          });
        }
      }
    },
    [
      allTwinMemories,
      byokConfig,
      inviterDisplayName,
      mind.bias,
      mind.currentGoal,
      mind.focusDimension,
      mind.hypothesis,
      mind.role,
      mind.tone,
      recordSearchEvent,
      sleepCancellable,
      twinName,
    ],
  );

  // Show a short auto-clearing toast using safe tracked timers
  const flashCalibrationToast = useCallback(
    (msg: string, durationMs = 2000) => {
      setCalibrationToast(msg);
      scheduleSafeTimeout(() => {
        setCalibrationToast(prev => (prev === msg ? null : prev));
      }, durationMs);
    },
    [scheduleSafeTimeout],
  );

  // Immediately re-rank visible candidates & Top 3 after any Live Filter Chip edit
  const focusTopAfterRerank = useCallback(
    (nextCriteria: IntentCriteria) => {
      const pool = candidates.filter(c => getDecisionStatus(c.key) !== 'passed');
      if (pool.length === 0) return;
      const ranked = [...pool].sort((a, b) => {
        const aFpt = computeFitPathTiming(a, activeIntentText, preMatchesByKey[a.key], nextCriteria);
        const bFpt = computeFitPathTiming(b, activeIntentText, preMatchesByKey[b.key], nextCriteria);
        const aScore = aFpt.rankScore ?? aFpt.product * 30;
        const bScore = bFpt.rankScore ?? bFpt.product * 30;
        if (bScore !== aScore) return bScore - aScore;
        return bFpt.product - aFpt.product;
      });
      const newTop = ranked[0];
      if (newTop) {
        userSelectedLoungeRef.current = false;
        setActiveLoungeKey(newTop.key);
      }
    },
    [activeIntentText, candidates, getDecisionStatus, preMatchesByKey],
  );

  // Remove a Live Filter Chip and immediately re-rank results
  const handleRemoveFilterChip = useCallback(
    (chip: LiveFilterChip) => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      const nextChips = activeFilterChips.filter(c => c.id !== chip.id);
      setActiveFilterChips(nextChips);
      focusTopAfterRerank(buildIntentCriteriaFromChips(nextChips, activeIntentText));
      flashCalibrationToast(`Removed "${chip.label}" · Re-ranked`, 1900);
    },
    [activeFilterChips, activeIntentText, flashCalibrationToast, focusTopAfterRerank],
  );

  // Adopt a shimmering AI Suggestion Chip and immediately re-rank results
  const handleAdoptSuggestedChip = useCallback(
    (chip: LiveFilterChip) => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      const nextActive = [
        ...activeFilterChips.filter(c => c.id !== chip.id),
        chip,
      ];
      setActiveFilterChips(nextActive);
      setSuggestedFilterChips(prev => prev.filter(s => s.id !== chip.id));
      focusTopAfterRerank(buildIntentCriteriaFromChips(nextActive, activeIntentText));
      flashCalibrationToast(`Added "${chip.label}" · Re-ranked`, 1900);
    },
    [activeFilterChips, activeIntentText, flashCalibrationToast, focusTopAfterRerank],
  );

  // Add a custom 2–4 word filter chip via "+ Filter"
  const handleAddCustomFilterChip = useCallback(() => {
    const raw = newFilterDraft.trim();
    if (!raw) return;
    Keyboard.dismiss();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const autoExclude = /^(no|not|exclude|avoid)\s+/i.test(raw);
    const isExclude = newFilterIsExclude || autoExclude;
    const cleanedTokens = raw.replace(/^(no|not|exclude|avoid)\s+/i, '').trim() || raw;
    const displayLabel = isExclude
      ? autoExclude
        ? smartClip(raw.charAt(0).toUpperCase() + raw.slice(1), 22)
        : `No ${smartClip(cleanedTokens, 18)}`
      : smartClip(raw.charAt(0).toUpperCase() + raw.slice(1), 22);

    const nextChip: LiveFilterChip = {
      id: `custom_${Date.now().toString(36)}`,
      label: displayLabel,
      kind: isExclude ? 'exclude' : 'include',
      tokens: cleanedTokens.toLowerCase(),
    };
    const nextActive = [...activeFilterChips, nextChip];
    setActiveFilterChips(nextActive);
    setNewFilterDraft('');
    setNewFilterIsExclude(false);
    setAddingFilterChip(false);
    focusTopAfterRerank(buildIntentCriteriaFromChips(nextActive, activeIntentText));
    flashCalibrationToast(`Added "${displayLabel}" · Re-ranked`, 1900);
  }, [
    activeFilterChips,
    activeIntentText,
    flashCalibrationToast,
    focusTopAfterRerank,
    newFilterDraft,
    newFilterIsExclude,
  ]);

  const handleFivePersonTrial = useCallback(async () => {
    const baseLabel = activePromptLabel.trim() || homeDraft.trim() || HOME_PROMPT_CHIPS[0].label;
    const includeBoost = activeFilterChips
      .filter(c => c.kind === 'include')
      .map(c => c.label)
      .slice(0, 3)
      .join(' ');
    const baseQuery = activeSearchQuery.trim() || baseLabel;
    const calibratedQuery = includeBoost ? `${baseQuery} ${includeBoost}`.trim() : baseQuery;
    setFollowUpDraft('');
    runSearch(baseLabel, calibratedQuery, { pageSize: 5, trialLabel: '5-person check' });
  }, [activeFilterChips, activePromptLabel, activeSearchQuery, homeDraft, runSearch]);

  // Zero-friction direct search from Home, Quick Chips, and Follow-up Bar
  const handleHomeSubmit = useCallback(() => {
    const clean = homeDraft.trim();
    if (!clean) {
      runSearch(HOME_PROMPT_CHIPS[0].label, HOME_PROMPT_CHIPS[0].query, {
        pageSize: 8,
        trialLabel: null,
      });
      return;
    }
    runSearch(clean, clean, { pageSize: 8, trialLabel: null });
  }, [homeDraft, runSearch]);

  const handleFollowUpSubmit = useCallback(() => {
    const clean = followUpDraft.trim();
    if (!clean) return;
    setFollowUpDraft('');
    runSearch(clean, clean, { pageSize: 8, trialLabel: null });
  }, [followUpDraft, runSearch]);

  const handleChipPress = useCallback(
    (chip: { id: string; label: string; query: string }) => {
      setHomeDraft(chip.label);
      runSearch(chip.label, chip.query, { pageSize: 8, trialLabel: null });
    },
    [runSearch],
  );

  const handleReturnHome = useCallback(() => {
    Keyboard.dismiss();
    lastMainViewRef.current = 'home';
    setViewMode('home');
  }, []);

  const handleToggleLedger = useCallback(() => {
    Keyboard.dismiss();
    if (viewMode === 'ledger') {
      const target =
        lastMainViewRef.current === 'results' && !activeSearchQuery
          ? 'home'
          : lastMainViewRef.current;
      setViewMode(target);
      return;
    }
    if (viewMode === 'home' || viewMode === 'results') {
      lastMainViewRef.current = viewMode;
    }
    loadLedgerBetsMobile()
      .then(res => setLedgerBets(res.bets))
      .catch(() => {});
    loadReceptionLinksMobile()
      .then(links => setReceptionLinks(links))
      .catch(() => {});
    setViewMode('ledger');
  }, [activeSearchQuery, viewMode]);

  const handleToggleIntros = useCallback(() => {
    Keyboard.dismiss();
    if (viewMode === 'intros') {
      const target =
        lastMainViewRef.current === 'results' && !activeSearchQuery
          ? 'home'
          : lastMainViewRef.current;
      setViewMode(target);
      return;
    }
    if (viewMode === 'home' || viewMode === 'results') {
      lastMainViewRef.current = viewMode;
    }
    if (waitingItems.length > 0) {
      setIntrosSubTab('waiting');
    } else if (connectedItems.length > 0) {
      setIntrosSubTab('connected');
    } else {
      setIntrosSubTab('waiting');
    }
    setViewMode('intros');
  }, [activeSearchQuery, connectedItems.length, viewMode, waitingItems.length]);

  const handleExpandHunt = useCallback(async () => {
    if (expandingHunt || hunting || !activeSearchQuery) return;
    const sid = intentSessionRef.current;
    setExpandingHunt(true);
    const nextPage = huntPage + 1;
    try {
      const res = await huntPeopleInfiniteMobile({
        query: activeSearchQuery,
        platforms: 'all',
        swarmMode: '100x',
        page: nextPage,
        pageSize: 8,
        excludeKeys: candidates.map(c => c.key),
        bias: mind.bias,
        focusDimension: mind.focusDimension,
      });
      if (intentSessionRef.current !== sid) return;
      if (res.candidates.length > 0) {
        setCandidates(prev => {
          const existing = new Set(prev.map(p => p.key.toLowerCase()));
          const fresh = res.candidates.filter(c => !existing.has(c.key.toLowerCase()));
          return [...prev, ...fresh];
        });
        setHuntPage(nextPage);
      }
      setHasMoreHunt(res.hasMore && res.candidates.length > 0);
      setSwarmReport(prev =>
        prev
          ? {
              ...res.swarmReport,
              queriesExecuted: prev.queriesExecuted + res.swarmReport.queriesExecuted,
              candidatesReturned: candidates.length + res.candidates.length,
            }
          : res.swarmReport,
      );
    } finally {
      if (intentSessionRef.current === sid) {
        setExpandingHunt(false);
      }
    }
  }, [
    activeSearchQuery,
    candidates,
    expandingHunt,
    huntPage,
    hunting,
    mind.bias,
    mind.focusDimension,
  ]);

  // Single candidate 4-round Internal Rehearsal
  const handleRunSinglePreChat = useCallback(
    async (candidate: HuntedCandidate, expandInlineRow = false) => {
      if (preMatchingKeys[candidate.key]) return;
      const sid = intentSessionRef.current;
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
      if (expandInlineRow) {
        setExpandedCandidateKey(candidate.key);
      }
      setPreMatchingKeys(prev => ({ ...prev, [candidate.key]: true }));
      try {
        const res = await runTwinPreChatMobile({
          intent: activeIntentText,
          myTwin: {
            twinName,
            role: mind.role,
            currentGoal: mind.currentGoal,
            bias: mind.bias,
            tone: mind.tone,
            hypothesis: mind.hypothesis,
            remembered: allTwinMemories,
          },
          candidate,
          byokConfig,
          inviterName: inviterDisplayName,
        });

        if (intentSessionRef.current !== sid) return;

        if (res.requiresApiKey) {
          setRequiresApiKeyPrompt(true);
          return;
        }
        if (!res.ok) {
          setPreMatchBannerError(res.error || 'Internal rehearsal failed.');
          return;
        }

        const existingDecision = persistedDecisionsRef.current[candidate.key];
        const preserveStatus =
          existingDecision?.decisionStatus === 'approved' ||
          existingDecision?.decisionStatus === 'connected'
            ? existingDecision.decisionStatus
            : 'pending_review';
        const withStatus: TwinPreMatchResult = {
          ...res,
          decisionStatus: preserveStatus,
          approvedChannel: existingDecision?.approvedChannel,
          outreachSentAt: existingDecision?.outreachSentAt,
        };
        setPreMatchesByKey(prev => ({ ...prev, [candidate.key]: withStatus }));
        const saved = await savePreChatDecisionMobile(
          withStatus.sessionId || '',
          candidate.key,
          preserveStatus,
          existingDecision?.approvedChannel,
          { candidate, preMatch: withStatus },
        );
        if (intentSessionRef.current === sid) {
          setPersistedDecisions(prev => ({ ...prev, [candidate.key]: saved.record }));
        }
      } finally {
        if (intentSessionRef.current === sid) {
          setPreMatchingKeys(prev => ({ ...prev, [candidate.key]: false }));
        }
      }
    },
    [
      activeIntentText,
      allTwinMemories,
      byokConfig,
      inviterDisplayName,
      mind.bias,
      mind.currentGoal,
      mind.hypothesis,
      mind.role,
      mind.tone,
      preMatchingKeys,
      twinName,
    ],
  );

  // Focus any candidate in Precision Top 3 / Internal Rehearsal
  const handleBringToLounge = useCallback(
    (candidate: HuntedCandidate) => {
      userSelectedLoungeRef.current = true;
      setActiveLoungeKey(candidate.key);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      if (!preMatchesByKey[candidate.key]?.ok && !preMatchingKeys[candidate.key]) {
        handleRunSinglePreChat(candidate, false);
      }
    },
    [handleRunSinglePreChat, preMatchesByKey, preMatchingKeys],
  );

  const handleAutoPreScreenTop4 = useCallback(async () => {
    const pool = unscreenedResults.length > 0 ? unscreenedResults : visibleResults;
    if (batchPreMatching || pool.length === 0) return;
    const sid = intentSessionRef.current;
    setRequiresApiKeyPrompt(false);
    setPreMatchBannerError(null);
    setBatchPreMatching(true);
    const targets = pool.slice(0, 4);
    setBatchProgress({ done: 0, total: targets.length });

    try {
      const batch = await runBatchTwinPreMatchMobile({
        intent: activeIntentText,
        myTwin: {
          twinName,
          role: mind.role,
          currentGoal: mind.currentGoal,
          bias: mind.bias,
          tone: mind.tone,
          hypothesis: mind.hypothesis,
          remembered: allTwinMemories,
        },
        candidates: targets,
        byokConfig,
        inviterName: inviterDisplayName,
        maxCandidates: 4,
        concurrency: 2,
        onUpdate: (result, done, total) => {
          if (intentSessionRef.current !== sid) return;
          setBatchProgress({ done, total });
          if (result.ok) {
            const withPending: TwinPreMatchResult = { ...result, decisionStatus: 'pending_review' };
            setPreMatchesByKey(prev => ({
              ...prev,
              [result.candidateKey]: withPending,
            }));
            const candObj = targets.find(t => t.key === result.candidateKey);
            if (candObj) {
              savePreChatDecisionMobile(
                withPending.sessionId || '',
                candObj.key,
                'pending_review',
                undefined,
                { candidate: candObj, preMatch: withPending },
              )
                .then(saved => {
                  if (intentSessionRef.current === sid) {
                    setPersistedDecisions(prev => ({ ...prev, [candObj.key]: saved.record }));
                  }
                })
                .catch(() => {});
            }
          }
        },
      });

      if (intentSessionRef.current !== sid) return;
      if (batch.requiresApiKey) {
        setRequiresApiKeyPrompt(true);
      } else if (!batch.ok && batch.error) {
        setPreMatchBannerError(batch.error);
      }
    } finally {
      if (intentSessionRef.current === sid) {
        setBatchPreMatching(false);
        setBatchProgress(null);
      }
    }
  }, [
    activeIntentText,
    allTwinMemories,
    batchPreMatching,
    byokConfig,
    inviterDisplayName,
    mind.bias,
    mind.currentGoal,
    mind.hypothesis,
    mind.role,
    mind.tone,
    twinName,
    unscreenedResults,
    visibleResults,
  ]);

  // Auto-run 4-round preview when a newly promoted Top 1 candidate (after re-rank or Pass) hasn't rehearsed yet
  const autoTriggeredPreChatKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (
      viewMode !== 'results' ||
      hunting ||
      huntScanActive ||
      batchPreMatching ||
      !activeLoungeCandidate
    ) {
      return;
    }
    const key = activeLoungeCandidate.key;
    if (
      preMatchesByKey[key]?.ok ||
      preMatchingKeys[key] ||
      autoTriggeredPreChatKeysRef.current.has(key)
    ) {
      return;
    }
    autoTriggeredPreChatKeysRef.current.add(key);
    handleRunSinglePreChat(activeLoungeCandidate, false);
  }, [
    activeLoungeCandidate,
    batchPreMatching,
    handleRunSinglePreChat,
    huntScanActive,
    hunting,
    preMatchesByKey,
    preMatchingKeys,
    viewMode,
  ]);

  // Smoothly bring in next 3 matches when Top 3 are all passed or pool is exhausted
  const handleBringNext3Matches = useCallback(async () => {
    if (expandingHunt || hunting || !activeSearchQuery) return;
    const sid = intentSessionRef.current;
    setExpandingHunt(true);
    const nextPage = huntPage + 1;
    try {
      const res = await huntPeopleInfiniteMobile({
        query: activeSearchQuery,
        platforms: 'all',
        swarmMode: '100x',
        page: nextPage,
        pageSize: 6,
        excludeKeys: candidates.map(c => c.key),
        bias: mind.bias,
        focusDimension: mind.focusDimension,
      });
      if (intentSessionRef.current !== sid) return;

      const existingKeys = new Set(candidates.map(p => p.key.toLowerCase()));
      const fresh = res.candidates.filter(
        c =>
          !existingKeys.has(c.key.toLowerCase()) &&
          persistedDecisionsRef.current[c.key]?.decisionStatus !== 'passed',
      );

      if (fresh.length > 0) {
        setCandidates(prev => [...prev, ...fresh]);
        setHuntPage(nextPage);
        setHasMoreHunt(res.hasMore);
        setSwarmReport(prev =>
          prev
            ? {
                ...res.swarmReport,
                queriesExecuted: prev.queriesExecuted + res.swarmReport.queriesExecuted,
                candidatesReturned: candidates.length + fresh.length,
              }
            : res.swarmReport,
        );

        const nextTop3 = fresh.slice(0, 3);
        userSelectedLoungeRef.current = false;
        setActiveLoungeKey(nextTop3[0].key);
        setBatchPreMatching(true);
        setBatchProgress({ done: 0, total: nextTop3.length });
        const loadingMap: Record<string, boolean> = {};
        for (const c of nextTop3) loadingMap[c.key] = true;
        setPreMatchingKeys(prev => ({ ...prev, ...loadingMap }));

        try {
          await runBatchTwinPreMatchMobile({
            intent: activeIntentText,
            myTwin: {
              twinName,
              role: mind.role,
              currentGoal: mind.currentGoal,
              bias: mind.bias,
              tone: mind.tone,
              hypothesis: mind.hypothesis,
              remembered: allTwinMemories,
            },
            candidates: nextTop3,
            byokConfig,
            inviterName: inviterDisplayName,
            maxCandidates: 3,
            concurrency: 3,
            onUpdate: (result, done, total) => {
              if (intentSessionRef.current !== sid) return;
              setBatchProgress({ done, total });
              setPreMatchingKeys(prev => ({ ...prev, [result.candidateKey]: false }));
              if (result.ok) {
                const withPending: TwinPreMatchResult = {
                  ...result,
                  decisionStatus: 'pending_review',
                };
                setPreMatchesByKey(prev => ({ ...prev, [result.candidateKey]: withPending }));
                const candObj = nextTop3.find(t => t.key === result.candidateKey);
                if (candObj) {
                  savePreChatDecisionMobile(
                    withPending.sessionId || '',
                    candObj.key,
                    'pending_review',
                    undefined,
                    { candidate: candObj, preMatch: withPending },
                  )
                    .then(saved => {
                      if (intentSessionRef.current === sid) {
                        setPersistedDecisions(prev => ({ ...prev, [candObj.key]: saved.record }));
                      }
                    })
                    .catch(() => {});
                }
              }
            },
          });
        } finally {
          if (intentSessionRef.current === sid) {
            setBatchPreMatching(false);
            setBatchProgress(null);
            setPreMatchingKeys(prev => {
              const next = { ...prev };
              for (const c of nextTop3) next[c.key] = false;
              return next;
            });
          }
        }
      } else {
        setHasMoreHunt(false);
        flashCalibrationToast('No more new matches for this search — try refining your ask', 2400);
      }
    } finally {
      if (intentSessionRef.current === sid) {
        setExpandingHunt(false);
      }
    }
  }, [
    activeIntentText,
    activeSearchQuery,
    allTwinMemories,
    byokConfig,
    candidates,
    expandingHunt,
    flashCalibrationToast,
    huntPage,
    hunting,
    inviterDisplayName,
    mind.bias,
    mind.currentGoal,
    mind.focusDimension,
    mind.hypothesis,
    mind.role,
    mind.tone,
    twinName,
  ]);

  const handlePassMatch = useCallback(
    async (candidate: HuntedCandidate, preMatch?: TwinPreMatchResult) => {
      const saved = await savePreChatDecisionMobile(
        preMatch?.sessionId || '',
        candidate.key,
        'passed',
        undefined,
        { candidate, preMatch },
      );
      setPersistedDecisions(prev => ({ ...prev, [candidate.key]: saved.record }));
      if (preMatch) {
        setPreMatchesByKey(prev => ({
          ...prev,
          [candidate.key]: { ...preMatch, decisionStatus: 'passed' },
        }));
      }
      setExpandedCandidateKey(prev => (prev === candidate.key ? null : prev));
      const remaining = visibleResults.filter(c => c.key !== candidate.key);
      setActiveLoungeKey(prev => {
        if (prev !== candidate.key) return prev;
        return remaining[0]?.key ?? null;
      });
    },
    [visibleResults],
  );

  const handleApproveMatch = useCallback(
    async (
      candidate: HuntedCandidate,
      preMatch?: TwinPreMatchResult,
      switchToConnected = false,
      preferredChannel?: PreChatApprovedChannel,
    ) => {
      const bestChannel = preferredChannel || toApprovedChannel(preMatch?.recommendedChannel);
      const saved = await savePreChatDecisionMobile(
        preMatch?.sessionId || '',
        candidate.key,
        'approved',
        bestChannel,
        { candidate, preMatch },
      );
      setPersistedDecisions(prev => ({ ...prev, [candidate.key]: saved.record }));
      if (preMatch) {
        setPreMatchesByKey(prev => ({
          ...prev,
          [candidate.key]: {
            ...preMatch,
            decisionStatus: 'approved',
            approvedChannel: bestChannel,
          },
        }));
      }
      setHighlightedMatchedKey(candidate.key);
      if (switchToConnected) {
        setIntrosSubTab('connected');
      }
    },
    [],
  );

  // Ensure a private bidirectional decision card link exists (silently created on "Want to meet")
  const ensureReceptionLinkForCandidate = useCallback(
    async (
      candidate: HuntedCandidate,
      preMatch?: TwinPreMatchResult,
      betId?: string,
    ): Promise<ReceptionLink> => {
      const existingActive = receptionLinks.find(
        l => l.candidateKey === candidate.key && l.status === 'active',
      );
      if (existingActive) return existingActive;

      setCreatingLinkForKey(candidate.key);
      try {
        const scoreInfo = resolveScoreBreakdown(preMatch);
        const matchScore =
          scoreInfo?.overall ?? Math.max(1, Math.min(100, Math.round(preMatch?.mutualFitScore || candidate.matchPct || 84)));
        const sharedHighlights = buildSharedHighlights(candidate, preMatch, activeIntentText);
        const link = await createReceptionLinkMobile({
          candidate,
          intent: activeIntentText,
          betId,
          approvedMaterials,
          ownerName: inviterDisplayName,
          twinName,
          matchScore,
          sharedHighlights,
        });
        setReceptionLinks(prev => [link, ...prev.filter(l => l.id !== link.id)]);
        return link;
      } finally {
        setCreatingLinkForKey(prev => (prev === candidate.key ? null : prev));
      }
    },
    [activeIntentText, approvedMaterials, inviterDisplayName, receptionLinks, twinName],
  );

  // Step 1 (Biseoting): User clicks "Want to meet" anywhere (Results, More people, Intros)
  // -> persist decision + ensure private ReceptionLink + immediately open centered confirmation modal!
  const handleWantToMeet = useCallback(
    async (
      candidate: HuntedCandidate,
      preMatch?: TwinPreMatchResult,
      switchToConnected = false,
    ) => {
      const existingBet = ledgerBets.find(b => b.candidateKey === candidate.key);
      await handleApproveMatch(candidate, preMatch, switchToConnected);
      const link = await ensureReceptionLinkForCandidate(candidate, preMatch, existingBet?.id);
      setMatchSentModalData({ candidate, link, preMatch });
    },
    [ensureReceptionLinkForCandidate, handleApproveMatch, ledgerBets],
  );

  // Advance smoothly to the next pending match from the centered Private Match Sent modal
  const handleReviewNextMatchFromModal = useCallback(
    (currentKey: string) => {
      setMatchSentModalData(null);
      const nextPending =
        visibleResults.find(c => {
          if (c.key === currentKey) return false;
          const st = getDecisionStatus(c.key);
          return st !== 'approved' && st !== 'connected' && st !== 'passed';
        }) || visibleResults.find(c => c.key !== currentKey);

      if (viewMode === 'intros') {
        if (waitingItems.some(item => item.candidate.key !== currentKey)) {
          setIntrosSubTab('waiting');
        } else if (nextPending) {
          setViewMode('results');
          userSelectedLoungeRef.current = true;
          setActiveLoungeKey(nextPending.key);
          if (!preMatchesByKey[nextPending.key]?.ok && !preMatchingKeys[nextPending.key]) {
            handleRunSinglePreChat(nextPending, false);
          }
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        }
        return;
      }

      if (nextPending) {
        userSelectedLoungeRef.current = true;
        setActiveLoungeKey(nextPending.key);
        if (!preMatchesByKey[nextPending.key]?.ok && !preMatchingKeys[nextPending.key]) {
          handleRunSinglePreChat(nextPending, false);
        }
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } else if (hasMoreHunt) {
        handleBringNext3Matches();
      }
    },
    [
      getDecisionStatus,
      handleBringNext3Matches,
      handleRunSinglePreChat,
      hasMoreHunt,
      preMatchesByKey,
      preMatchingKeys,
      viewMode,
      visibleResults,
      waitingItems,
    ],
  );

  const handleOpenDecisionCardPreview = useCallback(
    async (candidate: HuntedCandidate, preMatch?: TwinPreMatchResult) => {
      const existingBet = ledgerBets.find(b => b.candidateKey === candidate.key);
      await ensureReceptionLinkForCandidate(candidate, preMatch, existingBet?.id);
      setDecisionModalCandidateKey(candidate.key);
    },
    [ensureReceptionLinkForCandidate, ledgerBets],
  );

  const handleCopyPrivateMatchCardLink = useCallback(
    async (candidate: HuntedCandidate, preMatch?: TwinPreMatchResult) => {
      const existingBet = ledgerBets.find(b => b.candidateKey === candidate.key);
      const link = await ensureReceptionLinkForCandidate(candidate, preMatch, existingBet?.id);
      await markCopied(`link_${link.id}`, link.url);
    },
    [ensureReceptionLinkForCandidate, ledgerBets, markCopied],
  );

  // Step 2 -> Step 3: Real counterparty decision on the Visitor Decision Modal
  const handleCounterpartyDecision = useCallback(
    async (
      candidate: HuntedCandidate,
      link: ReceptionLink,
      preMatch: TwinPreMatchResult | undefined,
      decision: 'accepted' | 'declined',
    ) => {
      if (respondingDecision) return;
      setRespondingDecision(decision);
      try {
        const res = await respondToReceptionDecisionMobile(link.token, decision, {
          ownerName: inviterDisplayName,
        });
        if (res.link) {
          const updatedLink = res.link;
          setReceptionLinks(prev =>
            prev.map(l => (l.id === updatedLink.id || l.token === updatedLink.token ? updatedLink : l)),
          );
        }

        if (decision === 'accepted') {
          const existing = persistedDecisionsRef.current[candidate.key];
          const saved = await savePreChatDecisionMobile(
            preMatch?.sessionId || existing?.sessionId || '',
            candidate.key,
            'connected',
            'email',
            { candidate, preMatch },
          );
          setPersistedDecisions(prev => ({ ...prev, [candidate.key]: saved.record }));
          if (preMatch) {
            setPreMatchesByKey(prev => ({
              ...prev,
              [candidate.key]: {
                ...preMatch,
                decisionStatus: 'connected',
                approvedChannel: 'email',
                outreachSentAt: saved.record.outreachSentAt,
              },
            }));
          }
          setHighlightedMatchedKey(candidate.key);
        }

        setDecisionModalCandidateKey(null);
      } finally {
        setRespondingDecision(null);
      }
    },
    [inviterDisplayName, respondingDecision],
  );

  // Step 3 (Boardy): Send Double-CC Warm Intro Email
  const handleSendBoardyCcEmail = useCallback(
    async (candidate: HuntedCandidate, link?: ReceptionLink | null, preMatch?: TwinPreMatchResult) => {
      const fallbackLink: ReceptionLink = link || {
        id: `cc_${candidate.key}`,
        token: `cc_${candidate.key}`,
        url: '',
        candidateKey: candidate.key,
        candidateName: candidate.name,
        candidateOrg: candidate.organization,
        intent: activeIntentText,
        ownerName: inviterDisplayName,
        status: 'active',
        createdAt: new Date().toISOString(),
        expiresAt: '',
        approvedMaterialIds: [],
        escalationsCount: 0,
        sharedHighlights: buildSharedHighlights(candidate, preMatch, activeIntentText),
      };
      const generated = buildBoardyCcIntroMobile(fallbackLink, inviterDisplayName);
      const subject = link?.ccIntroSubject || generated.subject;
      const body = link?.ccIntroBody || generated.body;
      const mailtoUrl = buildMailtoUrl(candidate.email || '', subject, body);

      await copyTextBestEffort(`${subject}\n\n${body}`);
      Linking.openURL(mailtoUrl).catch(() => {
        Share.share({
          title: subject,
          message: `${subject}\n\n${body}`,
        }).catch(() => {});
      });
    },
    [activeIntentText, inviterDisplayName],
  );

  // LEAP 2: Select an opening angle & record to Tracker (decoupled from Double Opt-In — never auto-approves)
  const handleLockBet = useCallback(
    async (
      candidate: HuntedCandidate,
      playbook: PlaybookCard,
      fitPathTiming: FitPathTimingScore,
    ) => {
      setLockingPlaybookId(playbook.id);
      try {
        setSelectedPlaybookIdByKey(prev => ({ ...prev, [candidate.key]: playbook.id }));
        const locked = await lockBetMobile({
          intent: activeIntentText,
          candidate,
          playbook,
          fitPathTiming,
        });
        setLedgerBets(prev => [locked, ...prev.filter(b => b.id !== locked.id)]);
        flashCalibrationToast('Opening angle saved · Tap "Want to meet" when ready', 2400);
      } finally {
        setLockingPlaybookId(null);
      }
    },
    [activeIntentText, flashCalibrationToast],
  );

  // Silently settle outcome in background ledger
  const handleSaveBetOutcome = useCallback(
    async (betId: string) => {
      const updated = await settleBetOutcomeMobile({
        betId,
        stage: outcomeDraftStage,
        reason: 'other',
        responderType: 'human',
      });
      if (updated) {
        setLedgerBets(prev => prev.map(b => (b.id === betId ? updated : b)));
      }
      setSettlingBetId(null);
    },
    [outcomeDraftStage],
  );

  // LEAP 3: Generate Invite-Only Reception Link
  const handleGenerateReceptionLink = useCallback(
    async (candidate: HuntedCandidate, betId?: string) => {
      setCreatingLinkForKey(candidate.key);
      try {
        const link = await createReceptionLinkMobile({
          candidate,
          intent: activeIntentText,
          betId,
          approvedMaterials,
          ownerName: inviterDisplayName,
          twinName,
        });
        setReceptionLinks(prev => [link, ...prev.filter(l => l.id !== link.id)]);
        await markCopied(`link_${link.id}`, link.url);
      } finally {
        setCreatingLinkForKey(null);
      }
    },
    [activeIntentText, approvedMaterials, inviterDisplayName, markCopied, twinName],
  );

  const handleRevokeReceptionLink = useCallback(async (linkId: string) => {
    const updated = await revokeReceptionLinkMobile(linkId);
    if (updated) {
      setReceptionLinks(prev => prev.map(l => (l.id === linkId ? updated : l)));
    }
  }, []);

  const handleTestAskReceptionTwin = useCallback(
    async (link: ReceptionLink, overrideQuestion?: string) => {
      const q = (overrideQuestion ?? testAskDraft).trim();
      if (!q || testAskLoading) return;
      setTestAskLoading(true);
      if (!overrideQuestion) setTestAskDraft('');
      try {
        const ans = await askReceptionTwinMobile({
          link,
          question: q,
          approvedMaterials,
          ownerName: inviterDisplayName,
          twinName: `${twinName} Reception`,
        });
        setTestAskAnswersByLinkId(prev => ({ ...prev, [link.id]: ans }));
        if (ans.escalatedToOwner) {
          setReceptionLinks(prev =>
            prev.map(l =>
              l.id === link.id ? { ...l, escalationsCount: (l.escalationsCount || 0) + 1 } : l,
            ),
          );
        }
      } finally {
        setTestAskLoading(false);
      }
    },
    [approvedMaterials, inviterDisplayName, testAskDraft, testAskLoading, twinName],
  );

  const handleToggleApprovedMaterial = useCallback(
    async (id: string) => {
      const next = approvedMaterials.map(m => (m.id === id ? { ...m, enabled: !m.enabled } : m));
      setApprovedMaterials(next);
      await saveApprovedMaterialsMobile(next);
    },
    [approvedMaterials],
  );

  const handleAddApprovedMaterial = useCallback(async () => {
    const title = newMaterialTitle.trim();
    const content = newMaterialContent.trim();
    if (!title || !content) return;
    const item: ApprovedMaterialItem = {
      id: `mat_${Date.now().toString(36)}`,
      title,
      category: 'faq',
      content,
      enabled: true,
      updatedAt: new Date().toISOString(),
    };
    const next = [...approvedMaterials, item];
    setApprovedMaterials(next);
    await saveApprovedMaterialsMobile(next);
    setNewMaterialTitle('');
    setNewMaterialContent('');
    setAddingMaterial(false);
  }, [approvedMaterials, newMaterialContent, newMaterialTitle]);

  const handleSaveEditedMaterial = useCallback(async () => {
    if (!editingMaterialId) return;
    const title = editMaterialTitle.trim();
    const content = editMaterialContent.trim();
    if (!title || !content) return;
    const next = approvedMaterials.map(m =>
      m.id === editingMaterialId
        ? { ...m, title, content, updatedAt: new Date().toISOString() }
        : m,
    );
    setApprovedMaterials(next);
    await saveApprovedMaterialsMobile(next);
    setEditingMaterialId(null);
    setEditMaterialTitle('');
    setEditMaterialContent('');
  }, [approvedMaterials, editMaterialContent, editMaterialTitle, editingMaterialId]);

  const buildReachCopy = useCallback(
    (person: HuntedCandidate, pm?: TwinPreMatchResult) => {
      const firstName = person.name.split(/\s+/)[0] || person.name;
      const lockedBet = ledgerBets.find(b => b.candidateKey === person.key);
      const emailSubject =
        pm?.ok && pm.warmIntroEmail.subject
          ? pm.warmIntroEmail.subject
          : `${firstName} — quick note on ${smartClip(activeIntentText, 48)}`;
      const emailBody = lockedBet?.firstMessageSkeleton
        ? lockedBet.firstMessageSkeleton
        : pm?.ok && pm.warmIntroEmail.body
          ? pm.warmIntroEmail.body
          : `Hi ${firstName},\n\nSaw your work at ${person.organization}. I'm looking to connect around: ${activeIntentText}.\n\nWould love a brief 12-minute chat.\n\n— ${inviterDisplayName}`;
      const xDm =
        pm?.ok && pm.warmIntroXDm
          ? pm.warmIntroXDm
          : `Hi ${firstName} — saw your work at ${person.organization}. Reaching out around ${smartClip(activeIntentText, 120)}. Open to a quick chat?`;
      const linkedinDm =
        pm?.ok && pm.warmIntroLinkedinDm
          ? pm.warmIntroLinkedinDm
          : `Hi ${firstName}, saw your work at ${person.organization}. Focusing on ${smartClip(activeIntentText, 140)} and would love to connect.`;
      const mailtoUrl =
        pm?.ok && pm.warmIntroEmail.mailtoUrl
          ? pm.warmIntroEmail.mailtoUrl
          : buildMailtoUrl(person.email || '', emailSubject, emailBody);
      return { emailSubject, emailBody, xDm, linkedinDm, mailtoUrl };
    },
    [activeIntentText, inviterDisplayName, ledgerBets],
  );

  const handleOpenReachChannel = useCallback(
    async (
      person: HuntedCandidate,
      channel: 'email' | 'x' | 'linkedin' | 'github' | 'share',
      markConnected = false,
    ) => {
      const pm = preMatchesByKey[person.key];
      const copy = buildReachCopy(person, pm);

      if (markConnected && (channel === 'email' || channel === 'x' || channel === 'linkedin')) {
        const saved = await savePreChatDecisionMobile(
          pm?.sessionId || persistedDecisions[person.key]?.sessionId || '',
          person.key,
          'connected',
          channel,
          { candidate: person, preMatch: pm },
        );
        setPersistedDecisions(prev => ({ ...prev, [person.key]: saved.record }));
        if (pm) {
          setPreMatchesByKey(prev => ({
            ...prev,
            [person.key]: {
              ...pm,
              decisionStatus: 'connected',
              approvedChannel: channel,
              outreachSentAt: saved.record.outreachSentAt,
            },
          }));
        }
      }

      if (channel === 'email') {
        await copyTextBestEffort(`${copy.emailSubject}\n\n${copy.emailBody}`);
        Linking.openURL(copy.mailtoUrl).catch(() => {
          Share.share({
            title: copy.emailSubject,
            message: `${copy.emailSubject}\n\n${copy.emailBody}`,
          }).catch(() => {});
        });
        return;
      }

      if (channel === 'x') {
        await copyTextBestEffort(copy.xDm);
        const target =
          person.twitterUrl ||
          `https://x.com/search?q=${encodeURIComponent(`${person.name} ${person.organization}`)}&f=user`;
        Linking.openURL(target).catch(() => {});
        return;
      }

      if (channel === 'linkedin') {
        await copyTextBestEffort(copy.linkedinDm);
        const target =
          person.linkedinUrl ||
          `https://www.google.com/search?q=${encodeURIComponent(`site:linkedin.com/in ${person.name} ${person.organization}`)}`;
        Linking.openURL(target).catch(() => {});
        return;
      }

      if (channel === 'github') {
        await copyTextBestEffort(copy.xDm);
        const target =
          person.githubUrl ||
          `https://github.com/search?q=${encodeURIComponent(person.handle || person.name)}&type=users`;
        Linking.openURL(target).catch(() => {});
        return;
      }

      Share.share({
        title: `Intro to ${person.name}`,
        message: `${copy.emailSubject}\n\n${copy.emailBody}\n\nX DM:\n${copy.xDm}`,
      }).catch(() => {});
    },
    [buildReachCopy, persistedDecisions, preMatchesByKey],
  );

  // Real Voice Room call handoff
  const handleStartCall = useCallback(
    async (person: HuntedCandidate) => {
      const matchedLegends = matchLegendsForIdea(
        {
          id: 'custom',
          title: activeIntentText,
          query: activeSearchQuery || activeIntentText,
          category: 'Creation',
        },
        2,
        0,
      );
      const topLegend = matchedLegends[0];
      const chosenBuilder: RoundtableParticipant = {
        id: person.key,
        name: person.name,
        initials: person.initials,
        role: person.role,
        organization: person.organization,
        email: person.email,
        kind: 'builder',
        voicePitch: 0.99,
        voiceRate: 1.0,
        voiceLangHint: 'en-US',
      };
      const legendParticipants: RoundtableParticipant[] = matchedLegends.map(leg => ({
        id: leg.id,
        name: leg.name,
        initials: leg.initials,
        role: leg.role,
        organization: leg.organization,
        kind: 'legend',
        voicePitch: leg.voicePitch,
        voiceRate: leg.voiceRate,
        voiceLangHint: leg.voiceLangHint,
      }));
      const unifiedCast = [
        ...(topLegend ? [legendParticipants[0]] : []),
        chosenBuilder,
      ];

      await startDirectCall({
        peerName: person.name,
        peerRole: 'Warm Intro Voice Room',
        peerOrg: person.organization,
        topic: activeIntentText,
        ideaSubtitle: activeIntentText,
        query: activeSearchQuery || activeIntentText,
        category: 'Creation',
        mode: 'unified',
        participants: unifiedCast,
        buildersBackup: [chosenBuilder],
        legendsBackup: legendParticipants,
        suggestedQuestions: [
          person.askFirst,
          `What is the fastest way for us to collaborate around "${activeIntentText}"?`,
        ],
      });
    },
    [activeIntentText, activeSearchQuery, startDirectCall],
  );

  // Unified Voice Room launcher (with optional candidate or top experts for current goal)
  const handleJoinVoiceRoom = useCallback(
    async (person?: HuntedCandidate) => {
      if (person) {
        await handleStartCall(person);
        return;
      }
      const topic = homeDraft.trim() || activeIntentText;
      const matchedLegends = matchLegendsForIdea(
        {
          id: 'studio-voice',
          title: topic,
          query: activeSearchQuery || topic,
          category: 'Creation',
        },
        2,
        0,
      );
      const legendParticipants: RoundtableParticipant[] = matchedLegends.map(leg => ({
        id: leg.id,
        name: leg.name,
        initials: leg.initials,
        role: leg.role,
        organization: leg.organization,
        kind: 'legend',
        voicePitch: leg.voicePitch,
        voiceRate: leg.voiceRate,
        voiceLangHint: leg.voiceLangHint,
        agentSourceKind: leg.agentSourceKind,
        upstreamSkillUrl: leg.upstreamSkillUrl,
        hfModelId: leg.hfModelId,
      }));
      const lead = matchedLegends[0];
      await startDirectCall({
        peerName: lead ? lead.name : `${twinName} Studio`,
        peerRole: 'Voice Roundtable',
        peerOrg: lead ? lead.organization : 'LokaChat Studio',
        topic,
        ideaSubtitle: topic,
        query: activeSearchQuery || topic,
        category: 'Creation',
        mode: 'legends',
        participants: legendParticipants,
        legendsBackup: legendParticipants,
        suggestedQuestions: [
          lead?.askFirst || `Who are the 3 highest-signal people to meet for "${topic}"?`,
          `How should I frame the first 3-sentence warm intro for "${topic}"?`,
        ],
      });
    },
    [activeIntentText, activeSearchQuery, handleStartCall, homeDraft, startDirectCall, twinName],
  );

  const handleJoinVoiceRoomWithExpert = useCallback(
    async (expert: LegendProfile) => {
      setExpertsModalVisible(false);
      const topic = homeDraft.trim() || activeIntentText;
      const peerList = matchLegendsForIdea(
        {
          id: `expert-${expert.id}`,
          title: topic,
          query: topic,
          category: 'Creation',
        },
        3,
        0,
      ).filter(l => l.id !== expert.id);
      const primaryParticipant: RoundtableParticipant = {
        id: expert.id,
        name: expert.name,
        initials: expert.initials,
        role: expert.role,
        organization: expert.organization,
        kind: 'legend',
        voicePitch: expert.voicePitch,
        voiceRate: expert.voiceRate,
        voiceLangHint: expert.voiceLangHint,
        agentSourceKind: expert.agentSourceKind,
        upstreamSkillUrl: expert.upstreamSkillUrl,
        hfModelId: expert.hfModelId,
      };
      const coHost = peerList[0];
      const participants: RoundtableParticipant[] = [
        primaryParticipant,
        ...(coHost
          ? [
              {
                id: coHost.id,
                name: coHost.name,
                initials: coHost.initials,
                role: coHost.role,
                organization: coHost.organization,
                kind: 'legend' as const,
                voicePitch: coHost.voicePitch,
                voiceRate: coHost.voiceRate,
                voiceLangHint: coHost.voiceLangHint,
                agentSourceKind: coHost.agentSourceKind,
                upstreamSkillUrl: coHost.upstreamSkillUrl,
                hfModelId: coHost.hfModelId,
              },
            ]
          : []),
      ];

      await startDirectCall({
        peerName: expert.name,
        peerRole: expert.role,
        peerOrg: expert.organization,
        topic,
        ideaSubtitle: `${expert.domain} · ${topic}`,
        query: topic,
        category: 'Creation',
        mode: 'legends',
        participants,
        legendsBackup: participants,
        suggestedQuestions: [
          expert.askFirst,
          `From your lens (${expert.openingLens}), who should I meet next for "${topic}"?`,
        ],
      });
    },
    [activeIntentText, homeDraft, startDirectCall],
  );

  const handleAddTwinMemory = useCallback(async () => {
    const clean = memoryDraft.trim();
    if (!clean) return;
    const next = [clean, ...customMemories.filter(m => m.toLowerCase() !== clean.toLowerCase())].slice(0, 24);
    setCustomMemories(next);
    setMemoryDraft('');
    try {
      await AsyncStorage.setItem(CUSTOM_TWIN_MEMORIES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage error
    }
  }, [customMemories, memoryDraft]);

  const handleRemoveCustomMemory = useCallback(
    async (memoryText: string) => {
      const next = customMemories.filter(m => m !== memoryText);
      setCustomMemories(next);
      try {
        await AsyncStorage.setItem(CUSTOM_TWIN_MEMORIES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
    },
    [customMemories],
  );

  const handleRotateNostrKey = useCallback(async () => {
    if (rotatingNostrKey) return;
    setRotatingNostrKey(true);
    try {
      await rotateVaultKey();
    } finally {
      setRotatingNostrKey(false);
    }
  }, [rotateVaultKey, rotatingNostrKey]);

  const resultsFlowStage = useMemo<FlowStepStage>(() => {
    if (!activeLoungeCandidate || hunting || huntScanActive) return 'lounge';
    const decision = getDecisionStatus(activeLoungeCandidate.key);
    const linkAccepted = activeLoungeReceptionLink?.counterpartyDecision === 'accepted';
    if (decision === 'connected' || linkAccepted) return 'mutual';
    if (decision === 'approved') return 'optin';
    return 'lounge';
  }, [
    activeLoungeCandidate,
    activeLoungeReceptionLink?.counterpartyDecision,
    getDecisionStatus,
    huntScanActive,
    hunting,
  ]);

  const renderFlowStepper = (stage: FlowStepStage) => {
    const steps: Array<{
      id: string;
      label: string;
      done: boolean;
      active: boolean;
      onPress?: () => void;
    }> = [
      {
        id: 'ask',
        label: '1. Ask',
        done: true,
        active: false,
        onPress: handleReturnHome,
      },
      {
        id: 'lounge',
        label: '2. Twin Lounge',
        done: stage === 'optin' || stage === 'mutual',
        active: stage === 'lounge',
      },
      {
        id: 'optin',
        label: '3. Mutual Intro',
        done: stage === 'mutual',
        active: stage === 'optin',
      },
    ];

    return (
      <View style={styles.flowStepperShell}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.flowStepperContent}
        >
          {steps.map((step, idx) => {
            const pillStyle = [
              styles.flowStepPill,
              step.done && styles.flowStepPillDone,
              step.active && styles.flowStepPillActive,
            ];
            const textStyle = [
              styles.flowStepText,
              step.done && styles.flowStepTextDone,
              step.active && styles.flowStepTextActive,
            ];

            const inner = (
              <>
                {step.done ? (
                  <Check color={Colors.signalLive} size={10.5} strokeWidth={2.8} />
                ) : null}
                <Text style={textStyle} numberOfLines={1}>
                  {step.label}
                </Text>
              </>
            );

            return (
              <React.Fragment key={step.id}>
                {idx > 0 ? <Text style={styles.flowStepArrow}>→</Text> : null}
                {step.onPress ? (
                  <Pressable
                    onPress={step.onPress}
                    style={({ pressed }) => [...pillStyle, pressed && styles.pressed]}
                    accessibilityLabel={`Go to ${step.label}`}
                  >
                    {inner}
                  </Pressable>
                ) : (
                  <View style={pillStyle}>{inner}</View>
                )}
              </React.Fragment>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  const renderApiKeyPromptCard = (compact = false) => (
    <View style={[styles.apiPromptCard, compact && styles.apiPromptCardCompact]}>
      <View style={styles.apiPromptHeader}>
        <View style={styles.apiPromptIcon}>
          <KeyRound color={Colors.inkPrimary} size={15} strokeWidth={1.9} />
        </View>
        <Text style={styles.apiPromptTitle}>Connect a Model API Key</Text>
      </View>
      <Text style={styles.apiPromptBody}>
        {twinName} runs private conversation previews using your own model key. Add an OpenAI,
        DeepSeek, OpenRouter, Gemini, or Anthropic key in Twin Hub.
      </Text>
      <Pressable
        onPress={() => router.push('/(tabs)/brain')}
        style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
      >
        <Text style={styles.obsidianPillBtnText}>Open Twin Hub</Text>
        <ArrowRight color={Colors.ctaInk} size={13.5} strokeWidth={2.1} />
      </Pressable>
    </View>
  );

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* =================================================================
            MINIMAL HEADER: LokaChat + {twinName} | Tracker + Intros Pills
           ================================================================= */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Pressable
              onPress={handleReturnHome}
              style={({ pressed }) => [styles.brandPressable, pressed && styles.pressed]}
              accessibilityLabel="Return to LokaChat home"
            >
              <Text style={styles.brandTitle}>LokaChat</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                if (viewMode !== 'home') {
                  handleReturnHome();
                } else {
                  router.push('/(tabs)/brain');
                }
              }}
              style={({ pressed }) => [styles.twinPill, pressed && styles.pressed]}
              accessibilityLabel={
                viewMode !== 'home' ? 'Return to home canvas' : `Open ${twinName} Twin Hub`
              }
            >
              <View style={[styles.liveDot, !apiOnline && styles.liveDotMuted]} />
              <Text style={styles.twinPillText} numberOfLines={1}>
                {twinName}
              </Text>
            </Pressable>
          </View>

          <View style={styles.headerRight}>
            <Pressable
              onPress={() =>
                handleJoinVoiceRoom(
                  viewMode === 'results' ? activeLoungeCandidate || undefined : undefined,
                )
              }
              style={({ pressed }) => [styles.headerActionPill, pressed && styles.pressed]}
              accessibilityLabel="Open Voice Room"
            >
              <Phone color={Colors.inkSecondary} size={12} strokeWidth={2.1} />
              <Text style={styles.headerActionPillText}>Voice</Text>
            </Pressable>

            <Pressable
              onPress={handleToggleLedger}
              style={({ pressed }) => [
                styles.headerActionPill,
                viewMode === 'ledger' && styles.headerActionPillActive,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Open Tracker and Guest Reception"
            >
              <BookOpen
                color={viewMode === 'ledger' ? Colors.ctaInk : Colors.inkSecondary}
                size={12}
                strokeWidth={2}
              />
              <Text
                style={[
                  styles.headerActionPillText,
                  viewMode === 'ledger' && styles.headerActionPillTextActive,
                ]}
              >
                Tracker
              </Text>
              {ledgerBets.length > 0 ? (
                <View style={styles.headerCountBadge}>
                  <Text style={styles.headerCountText}>{ledgerBets.length}</Text>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              onPress={handleToggleIntros}
              style={({ pressed }) => [
                styles.headerActionPill,
                viewMode === 'intros' && styles.headerActionPillActive,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="View warm intros"
            >
              <Text
                style={[
                  styles.headerActionPillText,
                  viewMode === 'intros' && styles.headerActionPillTextActive,
                ]}
              >
                Intros
              </Text>
              {totalIntrosCount > 0 ? (
                <View style={styles.headerCountBadge}>
                  <Text style={styles.headerCountText}>{totalIntrosCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        <KeyboardAvoidingView
          style={styles.flex1}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          {/* =================================================================
              STEP 1 — ULTRA-CLEAN SINGLE-SCREEN HOME CANVAS (ASK)
             ================================================================= */}
          {viewMode === 'home' ? (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.homeScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.homeHeroBlock}>
                {/* 6 Overlapping Circular Real Founder Avatars */}
                <View style={styles.avatarStack}>
                  {HOME_FOUNDER_AVATARS.map((item, idx) => (
                    <View
                      key={item.id}
                      style={[
                        styles.stackAvatarRing,
                        idx > 0 && styles.stackAvatarOverlap,
                        { zIndex: HOME_FOUNDER_AVATARS.length - idx },
                      ]}
                    >
                      <Image source={item.source} style={styles.avatarImage} resizeMode="cover" />
                    </View>
                  ))}
                </View>

                {/* Editorial Display Headline */}
                <Text style={styles.homeHeadline}>Who do you want to meet?</Text>

                {/* Calm Subtitle */}
                <Text style={styles.homeSubtitle}>
                  {twinName} scouts the right people, previews fit privately in the Twin Lounge, and
                  only introduces on mutual yes.
                </Text>

                {/* Pure White Rounded Pill Search Bar */}
                <View style={styles.homeSearchPill}>
                  <TextInput
                    ref={homeInputRef}
                    value={homeDraft}
                    onChangeText={setHomeDraft}
                    onSubmitEditing={handleHomeSubmit}
                    returnKeyType="search"
                    placeholder="Connect me with…"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.homeSearchInput}
                  />
                  {homeDraft.length > 0 ? (
                    <Pressable
                      onPress={() => setHomeDraft('')}
                      style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
                      accessibilityLabel="Clear prompt"
                    >
                      <X color={Colors.inkTertiary} size={14} strokeWidth={2} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={handleHomeSubmit}
                    style={({ pressed }) => [styles.homeFindBtn, pressed && styles.pressed]}
                    accessibilityLabel="Find matches"
                  >
                    <Text style={styles.homeFindBtnText}>Find →</Text>
                  </Pressable>
                </View>

                {/* 4 Soft Quick Topic Chips */}
                <View style={styles.promptChipsWrap}>
                  {HOME_PROMPT_CHIPS.map(chip => {
                    const selected = homeDraft.trim() === chip.label;
                    return (
                      <Pressable
                        key={chip.id}
                        onPress={() => handleChipPress(chip)}
                        style={({ pressed }) => [
                          styles.promptChip,
                          selected && styles.promptChipSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.promptChipText,
                            selected && styles.promptChipTextSelected,
                          ]}
                        >
                          {chip.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Lightweight 1-Line 3-Step Flow Preview */}
                <View style={styles.homeFlowPreviewPill}>
                  <Text style={styles.homeFlowPreviewText} numberOfLines={1}>
                    <Text style={styles.homeFlowPreviewCurrent}>1. Ask</Text>
                    {' · 2. Twin Lounge · 3. Mutual Intro'}
                  </Text>
                </View>
              </View>

              {/* Bottom 4 Studio Capabilities Pills + Subtle Privacy Footer */}
              <View style={styles.homeBottomDock}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.studioQuickBar}
                >
                  <Pressable
                    onPress={() => handleJoinVoiceRoom()}
                    style={({ pressed }) => [styles.studioCapPill, pressed && styles.pressed]}
                    accessibilityLabel="Open Voice Room"
                  >
                    <Phone color={Colors.inkPrimary} size={12.5} strokeWidth={2} />
                    <Text style={styles.studioCapPillText}>Voice Room</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setExpertsModalVisible(true)}
                    style={({ pressed }) => [styles.studioCapPill, pressed && styles.pressed]}
                    accessibilityLabel="Browse 46 Experts and AI Agents"
                  >
                    <Users color={Colors.inkPrimary} size={12.5} strokeWidth={2} />
                    <Text style={styles.studioCapPillText}>46 Experts</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setMemoryModalVisible(true)}
                    style={({ pressed }) => [styles.studioCapPill, pressed && styles.pressed]}
                    accessibilityLabel="Open Twin Memory"
                  >
                    <Brain color={Colors.inkPrimary} size={12.5} strokeWidth={2} />
                    <Text style={styles.studioCapPillText}>Twin Memory</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setNostrModalVisible(true)}
                    style={({ pressed }) => [styles.studioCapPill, pressed && styles.pressed]}
                    accessibilityLabel="Inspect Nostr E2E encryption"
                  >
                    <Lock color={Colors.signalLive} size={12.5} strokeWidth={2} />
                    <Text style={styles.studioCapPillText}>Nostr E2E</Text>
                  </Pressable>
                </ScrollView>

                <View style={styles.homeTrustFooter}>
                  <ShieldCheck color={Colors.inkTertiary} size={13} strokeWidth={1.8} />
                  <Text style={styles.homeTrustText}>
                    Private prep · {twinName} never contacts anyone without your go-ahead
                  </Text>
                </View>
              </View>
            </ScrollView>
          ) : null}

          {/* =================================================================
              RESULTS — SCANNER -> LIVE INTENT STRIP -> TWIN LOUNGE -> DOUBLE OPT-IN
             ================================================================= */}
          {viewMode === 'results' ? (
            <View style={styles.flex1}>
              <ScrollView
                ref={scrollRef}
                style={styles.flex1}
                contentContainerStyle={styles.resultsScrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Unified Top 3-Step Linear Progress Bar */}
                {renderFlowStepper(resultsFlowStage)}

                {/* =================================================================
                    HAPPENSTANCE-STYLE AI LIVE FILTER CHIPS BAR (2–4 WORD CAPSULES)
                   ================================================================= */}
                <View style={styles.filterBarShell}>
                  {/* Top Row: Real-time Funnel Counter + Quick Filter / 5-Person Check */}
                  <View style={styles.filterTopRow}>
                    <View style={styles.funnelBadge}>
                      <Animated.View
                        style={[
                          styles.funnelLiveDot,
                          (hunting || huntScanActive || batchPreMatching) && {
                            opacity: pulseAnim,
                          },
                        ]}
                      />
                      <Text style={styles.funnelText} numberOfLines={1}>
                        ✦ {(swarmReport?.candidatesScanned || TOTAL_STANDALONE_FOUNDERS).toLocaleString()} →{' '}
                        {hunting ? '…' : visibleResults.length} → Top{' '}
                        {hunting ? '3' : Math.min(3, visibleResults.length)}
                      </Text>
                      {trialBatchLabel ? (
                        <Text style={styles.funnelTrialTag}>· 5-check</Text>
                      ) : null}
                    </View>

                    <View style={styles.filterTopActions}>
                      <Pressable
                        onPress={() => {
                          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                          setAddingFilterChip(prev => !prev);
                        }}
                        style={({ pressed }) => [
                          styles.addFilterPillBtn,
                          addingFilterChip && styles.addFilterPillBtnActive,
                          pressed && styles.pressed,
                        ]}
                        accessibilityLabel="Add live filter chip"
                      >
                        <Text
                          style={[
                            styles.addFilterPillText,
                            addingFilterChip && styles.addFilterPillTextActive,
                          ]}
                        >
                          + Filter
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={handleFivePersonTrial}
                        disabled={hunting || huntScanActive}
                        style={({ pressed }) => [
                          styles.liveIntentTrialBtn,
                          (hunting || huntScanActive) && styles.btnDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.liveIntentTrialText}>5-person check</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* Horizontal Scrollable Living Chips + Shimmering AI Suggestions */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterChipsScroll}
                  >
                    {activeFilterChips.map(chip => {
                      const isExclude = chip.kind === 'exclude';
                      const isApproach = chip.kind === 'approach';
                      return (
                        <View
                          key={chip.id}
                          style={[
                            styles.filterChip,
                            isExclude && styles.filterChipExclude,
                            isApproach && styles.filterChipApproach,
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterChipPrefix,
                              isExclude && styles.filterChipPrefixExclude,
                              isApproach && styles.filterChipPrefixApproach,
                            ]}
                          >
                            {isExclude ? '⊘' : '✦'}
                          </Text>
                          <Text
                            style={[
                              styles.filterChipText,
                              isExclude && styles.filterChipTextExclude,
                              isApproach && styles.filterChipTextApproach,
                            ]}
                            numberOfLines={1}
                          >
                            {chip.label}
                          </Text>
                          <Pressable
                            onPress={() => handleRemoveFilterChip(chip)}
                            hitSlop={6}
                            style={({ pressed }) => [
                              styles.filterChipRemoveBtn,
                              pressed && styles.pressed,
                            ]}
                            accessibilityLabel={`Remove ${chip.label} filter`}
                          >
                            <X
                              color={
                                isExclude
                                  ? Colors.signalDanger
                                  : isApproach
                                    ? Colors.signalLive
                                    : Colors.inkTertiary
                              }
                              size={11}
                              strokeWidth={2.4}
                            />
                          </Pressable>
                        </View>
                      );
                    })}

                    {suggestedFilterChips.map(sug => (
                      <Pressable
                        key={sug.id}
                        onPress={() => handleAdoptSuggestedChip(sug)}
                        style={({ pressed }) => [
                          styles.filterChipSuggested,
                          pressed && styles.pressed,
                        ]}
                        accessibilityLabel={`Add AI suggested filter ${sug.label}`}
                      >
                        <Text style={styles.filterChipSuggestedText} numberOfLines={1}>
                          ✨ + {sug.label}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  {/* Compact 1-Line "+ Filter" Inline Input */}
                  {addingFilterChip ? (
                    <View style={styles.addFilterInlineRow}>
                      <Pressable
                        onPress={() => setNewFilterIsExclude(prev => !prev)}
                        style={({ pressed }) => [
                          styles.addFilterModeToggle,
                          newFilterIsExclude && styles.addFilterModeToggleExclude,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.addFilterModeToggleText,
                            newFilterIsExclude && styles.addFilterModeToggleTextExclude,
                          ]}
                        >
                          {newFilterIsExclude ? '⊘ Avoid' : '✦ Want'}
                        </Text>
                      </Pressable>
                      <TextInput
                        value={newFilterDraft}
                        onChangeText={setNewFilterDraft}
                        onSubmitEditing={handleAddCustomFilterChip}
                        returnKeyType="done"
                        autoFocus
                        placeholder={
                          newFilterIsExclude
                            ? 'e.g. Agencies, consultants…'
                            : 'e.g. Open-source, YC founder…'
                        }
                        placeholderTextColor={Colors.inkTertiary}
                        style={styles.addFilterInlineInput}
                      />
                      <Pressable
                        onPress={handleAddCustomFilterChip}
                        disabled={!newFilterDraft.trim()}
                        style={({ pressed }) => [
                          styles.addFilterConfirmBtn,
                          !newFilterDraft.trim() && styles.btnDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.addFilterConfirmText}>Add</Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {calibrationToast ? (
                    <View style={styles.liveIntentToastRow}>
                      <Check color={Colors.signalLive} size={11.5} strokeWidth={2.6} />
                      <Text style={styles.liveIntentToastText}>{calibrationToast}</Text>
                    </View>
                  ) : null}
                </View>

                {/* =================================================================
                    WARM GRAY 5-CHANNEL SCAN CARD — AUTO-UNMOUNTS WHEN MATCHING FINISHES
                   ================================================================= */}
                {huntScanActive ? (
                  <View style={styles.huntScanCard}>
                    <View style={styles.huntScanHeader}>
                      <View style={styles.huntScanTitleRow}>
                        <Animated.View
                          style={[styles.huntScanPulseDot, { opacity: pulseAnim }]}
                        />
                        <Text style={styles.huntScanTitle}>
                          {twinName} is scanning 5 networks…
                        </Text>
                      </View>
                      <View style={styles.huntScanCounterPill}>
                        <Text style={styles.huntScanCounterText}>
                          {Math.min(huntScanStep + 1, HUNT_SCAN_CHANNELS.length)} /{' '}
                          {HUNT_SCAN_CHANNELS.length}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.huntScanList}>
                      {HUNT_SCAN_CHANNELS.map((ch, idx) => {
                        const isDone = idx < huntScanStep;
                        const isActive = idx === huntScanStep;
                        return (
                          <View
                            key={ch.id}
                            style={[
                              styles.huntScanRow,
                              isActive && styles.huntScanRowActive,
                            ]}
                          >
                            <View style={styles.huntScanRowLeft}>
                              {isDone ? (
                                <View style={styles.huntScanDoneDot}>
                                  <Check color="#6B6A65" size={9.5} strokeWidth={2.7} />
                                </View>
                              ) : isActive ? (
                                <Animated.View
                                  style={[
                                    styles.huntScanActiveDot,
                                    { opacity: pulseAnim },
                                  ]}
                                />
                              ) : (
                                <View style={styles.huntScanPendingDot} />
                              )}
                              <View style={styles.flex1}>
                                <Text
                                  style={[
                                    styles.huntScanChannelLabel,
                                    isActive && styles.huntScanChannelLabelActive,
                                    isDone && styles.huntScanChannelLabelDone,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {ch.label}
                                </Text>
                                {isActive ? (
                                  <Text style={styles.huntScanChannelDetail} numberOfLines={1}>
                                    {ch.detail}
                                  </Text>
                                ) : null}
                              </View>
                            </View>

                            <View
                              style={[
                                styles.huntScanTag,
                                isDone && styles.huntScanTagDone,
                                isActive && styles.huntScanTagActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.huntScanTagText,
                                  isActive && styles.huntScanTagTextActive,
                                ]}
                              >
                                {isDone ? 'Done' : isActive ? 'Scanning' : 'Queued'}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>

                    <View style={styles.huntScanProgressTrack}>
                      <View
                        style={[
                          styles.huntScanProgressFill,
                          {
                            width: `${Math.min(
                              100,
                              Math.round(((huntScanStep + 1) / HUNT_SCAN_CHANNELS.length) * 100),
                            )}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ) : null}

                {/* Compact Batch Preview Progress (only shown if previewing extra candidates) */}
                {!huntScanActive && batchPreMatching && batchProgress ? (
                  <View style={styles.compactProgressRow}>
                    <ActivityIndicator size="small" color={Colors.signalLive} />
                    <Text style={styles.preScreenLinkText}>
                      Previewing Top {batchProgress.total} ({batchProgress.done}/{batchProgress.total})…
                    </Text>
                  </View>
                ) : null}

                {preMatchBannerError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorBannerText}>{preMatchBannerError}</Text>
                  </View>
                ) : null}

                {requiresApiKeyPrompt ? renderApiKeyPromptCard(true) : null}

                {/* =================================================================
                    HERO TOP 3 CARD (Twin Lounge default | Ways to reach out)
                   ================================================================= */}
                {!hunting && !huntScanActive && activeLoungeCandidate ? (() => {
                  const loungeFirst =
                    activeLoungeCandidate.name.split(/\s+/)[0] || activeLoungeCandidate.name;
                  const loungePm = activeLoungePreMatch;
                  const loungeLoading =
                    Boolean(preMatchingKeys[activeLoungeCandidate.key]) ||
                    (batchPreMatching && !loungePm?.ok);
                  const loungeDecision = getDecisionStatus(activeLoungeCandidate.key);
                  const loungeApproved = loungeDecision === 'approved';
                  const linkAccepted =
                    activeLoungeReceptionLink?.counterpartyDecision === 'accepted';
                  const linkDeclined =
                    activeLoungeReceptionLink?.counterpartyDecision === 'declined';
                  const loungeConnected = loungeDecision === 'connected' || linkAccepted;
                  const loungeWaitingOnThem = !loungeConnected && loungeApproved;
                  const isLiveLlm = loungePm?.engineMode === 'live_llm';
                  const fpt = activeLoungeStrategy?.fitPathTiming;
                  const scoreBreakdown = resolveScoreBreakdown(loungePm);
                  const step1Done = loungeWaitingOnThem || loungeConnected;
                  const step2Done = loungeConnected;
                  const step3Done = loungeConnected;
                  const fallbackCcLink: ReceptionLink = activeLoungeReceptionLink || {
                    id: `cc_${activeLoungeCandidate.key}`,
                    token: `cc_${activeLoungeCandidate.key}`,
                    url: '',
                    candidateKey: activeLoungeCandidate.key,
                    candidateName: activeLoungeCandidate.name,
                    candidateOrg: activeLoungeCandidate.organization,
                    intent: activeIntentText,
                    ownerName: inviterDisplayName,
                    status: 'active',
                    createdAt: new Date().toISOString(),
                    expiresAt: '',
                    approvedMaterialIds: [],
                    escalationsCount: 0,
                    matchScore: scoreBreakdown?.overall,
                    sharedHighlights: buildSharedHighlights(
                      activeLoungeCandidate,
                      loungePm,
                      activeIntentText,
                    ),
                  };
                  const builtCcIntro = buildBoardyCcIntroMobile(
                    fallbackCcLink,
                    inviterDisplayName,
                  );
                  const ccIntroSubject =
                    activeLoungeReceptionLink?.ccIntroSubject || builtCcIntro.subject;
                  const ccIntroBody =
                    activeLoungeReceptionLink?.ccIntroBody || builtCcIntro.body;
                  const isLinkCopied =
                    Boolean(activeLoungeReceptionLink) &&
                    copiedId === `link_${activeLoungeReceptionLink?.id}`;
                  const isCcCopied = copiedId === `cc_intro_${activeLoungeCandidate.key}`;

                  return (
                    <View style={styles.loungeCard}>
                      {/* Quiet Private Prep Header */}
                      <View style={styles.loungeHeader}>
                        <View style={styles.loungeTitleWrap}>
                          <Animated.View
                            style={[
                              styles.loungeLiveDot,
                              loungeLoading && { opacity: pulseAnim },
                            ]}
                          />
                          <Text style={styles.privatePrepLabel}>
                            Virtual Twin Lounge · Private preview
                          </Text>
                        </View>

                        <View style={styles.loungeHeaderActions}>
                          <Pressable
                            onPress={() => handleJoinVoiceRoom(activeLoungeCandidate)}
                            style={({ pressed }) => [
                              styles.groundedBadge,
                              pressed && styles.pressed,
                            ]}
                            accessibilityLabel={`Start Voice Room with ${loungeFirst}`}
                          >
                            <Phone color={Colors.inkPrimary} size={10.5} strokeWidth={2.1} />
                            <Text style={styles.groundedBadgeText}>Voice</Text>
                          </Pressable>

                          {isLiveLlm ? (
                            <View style={styles.liveAiBadge}>
                              <Sparkles color={Colors.signalLive} size={11} strokeWidth={2.2} />
                              <Text style={styles.liveAiBadgeText}>Live AI</Text>
                            </View>
                          ) : (
                            <Pressable
                              onPress={() => router.push('/(tabs)/brain')}
                              style={({ pressed }) => [
                                styles.groundedBadge,
                                pressed && styles.pressed,
                              ]}
                              accessibilityLabel="Add AI key for live LLM"
                            >
                              <KeyRound color={Colors.inkSecondary} size={10.5} strokeWidth={2} />
                              <Text style={styles.groundedBadgeText}>Add Key</Text>
                            </Pressable>
                          )}
                        </View>
                      </View>

                      {/* Clean Top 3 Avatar Tabs */}
                      {loungeTabs.length > 0 ? (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.loungeTabsRow}
                        >
                          {loungeTabs.map(tabCand => {
                            const isActive = tabCand.key === activeLoungeCandidate.key;
                            const tabPm = preMatchesByKey[tabCand.key];
                            const tabLoading = Boolean(preMatchingKeys[tabCand.key]);
                            const tabFirst = tabCand.name.split(/\s+/)[0] || tabCand.name;
                            const tabStatus = getDecisionStatus(tabCand.key);
                            const tabChosen =
                              tabStatus === 'approved' || tabStatus === 'connected';
                            return (
                              <Pressable
                                key={tabCand.key}
                                onPress={() => {
                                  userSelectedLoungeRef.current = true;
                                  setActiveLoungeKey(tabCand.key);
                                  if (!tabPm?.ok && !tabLoading) {
                                    handleRunSinglePreChat(tabCand, false);
                                  }
                                }}
                                style={({ pressed }) => [
                                  styles.loungeAvatarTab,
                                  isActive && styles.loungeMiniTabActive,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <View
                                  style={[
                                    styles.tabAvatarCircle,
                                    isActive && styles.tabAvatarCircleActive,
                                  ]}
                                >
                                  {tabCand.avatarUrl ? (
                                    <Image
                                      source={{ uri: tabCand.avatarUrl }}
                                      style={styles.avatarImage}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <Text
                                      style={[
                                        styles.tabAvatarInitials,
                                        isActive && styles.tabAvatarInitialsActive,
                                      ]}
                                    >
                                      {tabCand.initials}
                                    </Text>
                                  )}
                                </View>
                                <Text
                                  style={[
                                    styles.loungeMiniTabName,
                                    isActive && styles.loungeMiniTabNameActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {tabFirst}
                                </Text>
                                {tabPm?.ok ? (
                                  <Text
                                    style={[
                                      styles.tabMiniScore,
                                      isActive && styles.tabMiniScoreActive,
                                    ]}
                                  >
                                    {Math.round(tabPm.mutualFitScore)}
                                  </Text>
                                ) : null}
                                {tabChosen ? (
                                  <Check
                                    color={isActive ? Colors.ctaInk : Colors.signalLive}
                                    size={11.5}
                                    strokeWidth={2.6}
                                  />
                                ) : null}
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      ) : null}

                      {/* Compact Unified Person + Match Score + 4 Mini-Metrics Header */}
                      <View style={styles.compactPersonScoreBox}>
                        <View style={styles.compactPersonRow}>
                          <View style={styles.compactAvatar38}>
                            {activeLoungeCandidate.avatarUrl ? (
                              <Image
                                source={{ uri: activeLoungeCandidate.avatarUrl }}
                                style={styles.avatarImage}
                                resizeMode="cover"
                              />
                            ) : (
                              <Text style={styles.compactAvatarInitials}>
                                {activeLoungeCandidate.initials}
                              </Text>
                            )}
                          </View>

                          <View style={styles.compactPersonMeta}>
                            <Text style={styles.compactPersonName} numberOfLines={1}>
                              {activeLoungeCandidate.name}
                            </Text>
                            <Text style={styles.compactPersonRole} numberOfLines={1}>
                              {activeLoungeCandidate.role} · {activeLoungeCandidate.organization}
                            </Text>
                          </View>

                          {scoreBreakdown ? (
                            <View style={styles.compactScoreBadge}>
                              <Text style={styles.compactScoreNum}>
                                {scoreBreakdown.overall}%
                              </Text>
                              <Text style={styles.compactScoreLabel}>
                                {scoreBreakdown.verdictLabel.replace(' Match', '')}
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.compactScoreBadge}>
                              <Text style={styles.compactScoreNum}>
                                {Math.round(activeLoungeCandidate.matchPct || 84)}%
                              </Text>
                              <Text style={styles.compactScoreLabel}>Match</Text>
                            </View>
                          )}
                        </View>

                        {scoreBreakdown ? (
                          <View style={styles.compactMiniDimsRow}>
                            {scoreBreakdown.items.map(dim => (
                              <View key={dim.id} style={styles.compactMiniDimPill}>
                                <Text style={styles.compactMiniDimLabel} numberOfLines={1}>
                                  {dim.label.replace(' Fit', '')}
                                </Text>
                                <Text
                                  style={[
                                    styles.compactMiniDimVal,
                                    dim.value >= 84 && styles.compactMiniDimValStrong,
                                  ]}
                                >
                                  {dim.value}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                      </View>

                      {/* Compact Segmented Toggle: Twin Lounge | Ways to reach out */}
                      <View style={styles.modeSegmentWrap}>
                        <Pressable
                          onPress={() => setLoungeDetailTab('rehearsal')}
                          style={({ pressed }) => [
                            styles.modeSegmentBtn,
                            loungeDetailTab === 'rehearsal' && styles.modeSegmentBtnActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.modeSegmentText,
                              loungeDetailTab === 'rehearsal' && styles.modeSegmentTextActive,
                            ]}
                          >
                            Twin Lounge · 4 rounds
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setLoungeDetailTab('playbooks')}
                          style={({ pressed }) => [
                            styles.modeSegmentBtn,
                            loungeDetailTab === 'playbooks' && styles.modeSegmentBtnActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.modeSegmentText,
                              loungeDetailTab === 'playbooks' && styles.modeSegmentTextActive,
                            ]}
                          >
                            Ways to reach out
                          </Text>
                        </Pressable>
                      </View>

                      {/* TAB 1 (DEFAULT): TWIN LOUNGE — CRISP 4-ROUND CHAT (<=18 WORDS EACH) */}
                      {loungeDetailTab === 'rehearsal' ? (
                        <View style={styles.loungeChatSection}>
                          {loungeLoading && !loungePm?.ok ? (
                            <View style={styles.loungeChatLoading}>
                              <ActivityIndicator size="small" color={Colors.signalLive} />
                              <Text style={styles.loungeChatLoadingText}>
                                {twinName} and {loungeFirst}&apos;s Twin are running a 4-round chat…
                              </Text>
                            </View>
                          ) : loungePm?.ok ? (
                            <View style={styles.loungeBubblesList}>
                              {loungePm.turns.slice(0, 4).map(turn => {
                                const isMine = turn.speaker === 'my_twin';
                                return (
                                  <View
                                    key={`${activeLoungeCandidate.key}_lounge_r${turn.round}`}
                                    style={[
                                      styles.loungeBubble,
                                      isMine ? styles.loungeBubbleMine : styles.loungeBubblePeer,
                                    ]}
                                  >
                                    <View style={styles.loungeBubbleMetaRow}>
                                      <Text
                                        style={[
                                          styles.loungeBubbleSpeaker,
                                          !isMine && styles.loungeBubbleSpeakerPeer,
                                        ]}
                                      >
                                        {isMine ? twinName : `${loungeFirst}'s Twin`}
                                      </Text>
                                      <Text style={styles.loungeRoundTag}>R{turn.round}</Text>
                                    </View>
                                    <Text style={styles.loungeBubbleText}>{turn.text}</Text>
                                  </View>
                                );
                              })}
                            </View>
                          ) : (
                            <Pressable
                              onPress={() => handleRunSinglePreChat(activeLoungeCandidate, false)}
                              style={({ pressed }) => [
                                styles.obsidianFullBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <MessageSquare color={Colors.ctaInk} size={14} strokeWidth={2} />
                              <Text style={styles.obsidianFullBtnText}>
                                Start Twin Lounge chat
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      ) : (
                        /* TAB 2: WAYS TO REACH OUT (Concise, no verbose Trade-off paragraphs) */
                        <View style={styles.playbooksSection}>
                          {loadingPlaybookKey === activeLoungeCandidate.key &&
                          sortedActivePlaybooks.length === 0 ? (
                            <View style={styles.loungeChatLoading}>
                              <ActivityIndicator size="small" color={Colors.signalLive} />
                              <Text style={styles.loungeChatLoadingText}>
                                Preparing outreach ideas for {loungeFirst}…
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.playbooksList}>
                              {sortedActivePlaybooks.map(pb => {
                                const isThisChosen =
                                  selectedPlaybookIdByKey[activeLoungeCandidate.key] === pb.id ||
                                  activeLoungeLockedBet?.playbookId === pb.id ||
                                  (activeLoungeLockedBet?.playbookTitle === pb.title &&
                                    activeLoungeLockedBet?.candidateKey ===
                                      activeLoungeCandidate.key);
                                const isChoosing = lockingPlaybookId === pb.id;
                                const isCopied = copiedId === `skel_${pb.id}`;

                                return (
                                  <View
                                    key={pb.id}
                                    style={[
                                      styles.playbookCard,
                                      isThisChosen && styles.playbookCardLocked,
                                    ]}
                                  >
                                    <Text style={styles.playbookTitle}>{pb.title}</Text>

                                    <Text style={styles.playbookMetaLine} numberOfLines={2}>
                                      {pb.angle}
                                    </Text>

                                    {/* Copyable Draft first message */}
                                    <View style={styles.skeletonBox}>
                                      <View style={styles.skeletonHeader}>
                                        <Text style={styles.skeletonLabel}>
                                          Draft first message
                                        </Text>
                                        <Pressable
                                          onPress={() =>
                                            markCopied(`skel_${pb.id}`, pb.firstMessageSkeleton)
                                          }
                                          style={({ pressed }) => [
                                            styles.copyMiniBtn,
                                            pressed && styles.pressed,
                                          ]}
                                        >
                                          {isCopied ? (
                                            <Check
                                              color={Colors.signalLive}
                                              size={11.5}
                                              strokeWidth={2.5}
                                            />
                                          ) : (
                                            <Copy
                                              color={Colors.inkSecondary}
                                              size={11.5}
                                              strokeWidth={2}
                                            />
                                          )}
                                          <Text
                                            style={[
                                              styles.copyMiniBtnText,
                                              isCopied && styles.copyMiniBtnTextDone,
                                            ]}
                                          >
                                            {isCopied ? 'Copied' : 'Copy'}
                                          </Text>
                                        </Pressable>
                                      </View>
                                      <Text style={styles.skeletonText}>
                                        {pb.firstMessageSkeleton}
                                      </Text>
                                    </View>

                                    {/* Select opening angle CTA (decoupled from Double Opt-In) */}
                                    {isThisChosen ? (
                                      <View style={styles.betLockedFooter}>
                                        <View style={styles.emeraldCuePill}>
                                          <Check
                                            color={Colors.signalLive}
                                            size={11}
                                            strokeWidth={2.5}
                                          />
                                          <Text style={styles.emeraldCueText}>Selected angle</Text>
                                        </View>
                                        <Pressable
                                          onPress={handleToggleLedger}
                                          style={({ pressed }) => [pressed && styles.pressed]}
                                        >
                                          <Text style={styles.viewLedgerLink}>Open Tracker →</Text>
                                        </Pressable>
                                      </View>
                                    ) : (
                                      <Pressable
                                        onPress={() => {
                                          if (fpt) {
                                            handleLockBet(activeLoungeCandidate, pb, fpt);
                                          }
                                        }}
                                        disabled={isChoosing || !fpt}
                                        style={({ pressed }) => [
                                          styles.lockBetBtn,
                                          isChoosing && styles.btnDisabled,
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        {isChoosing ? (
                                          <ActivityIndicator size="small" color={Colors.ctaInk} />
                                        ) : null}
                                        <Text style={styles.lockBetBtnText}>
                                          Select opening angle →
                                        </Text>
                                      </Pressable>
                                    )}
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      )}

                      {/* ===============================================================
                          3-STEP DOUBLE OPT-IN (BISEOTING + BOARDY DOUBLE-CC WARM INTRO)
                          1. Want to meet -> 2. {FirstName} decides -> 3. Mutual CC intro
                         =============================================================== */}
                      <View style={styles.doubleOptInBox}>
                        {/* 3-Step Visual Stepper */}
                        <View style={styles.optInStepperRow}>
                          <View
                            style={[
                              styles.optInStepPill,
                              step1Done
                                ? styles.optInStepPillDone
                                : styles.optInStepPillActive,
                            ]}
                          >
                            {step1Done ? (
                              <Check color={Colors.signalLive} size={10} strokeWidth={2.8} />
                            ) : null}
                            <Text
                              style={[
                                styles.optInStepText,
                                step1Done
                                  ? styles.optInStepTextDone
                                  : styles.optInStepTextActive,
                              ]}
                              numberOfLines={1}
                            >
                              {step1Done ? '1. Want to meet' : '1. Your pick'}
                            </Text>
                          </View>

                          <Text style={styles.optInStepArrow}>→</Text>

                          <View
                            style={[
                              styles.optInStepPill,
                              step2Done
                                ? styles.optInStepPillDone
                                : loungeWaitingOnThem && styles.optInStepPillActive,
                            ]}
                          >
                            {step2Done ? (
                              <Check color={Colors.signalLive} size={10} strokeWidth={2.8} />
                            ) : null}
                            <Text
                              style={[
                                styles.optInStepText,
                                step2Done
                                  ? styles.optInStepTextDone
                                  : loungeWaitingOnThem && styles.optInStepTextActive,
                              ]}
                              numberOfLines={1}
                            >
                              2. {loungeFirst} decides
                            </Text>
                          </View>

                          <Text style={styles.optInStepArrow}>→</Text>

                          <View
                            style={[
                              styles.optInStepPill,
                              step3Done && styles.optInStepPillDone,
                            ]}
                          >
                            {step3Done ? (
                              <Check color={Colors.signalLive} size={10} strokeWidth={2.8} />
                            ) : null}
                            <Text
                              style={[
                                styles.optInStepText,
                                step3Done && styles.optInStepTextDone,
                              ]}
                              numberOfLines={1}
                            >
                              3. Mutual intro
                            </Text>
                          </View>
                        </View>

                        {/* STEP 1: Pure Biseoting — Want to meet / Pass + Privacy Line */}
                        {!loungeWaitingOnThem && !loungeConnected ? (
                          <View style={styles.biseotingStep1Wrap}>
                            <View style={styles.optInDecisionRow}>
                              <Pressable
                                onPress={() =>
                                  handleWantToMeet(activeLoungeCandidate, loungePm, false)
                                }
                                disabled={creatingLinkForKey === activeLoungeCandidate.key}
                                style={({ pressed }) => [
                                  styles.optInPrimaryBtn,
                                  creatingLinkForKey === activeLoungeCandidate.key &&
                                    styles.btnDisabled,
                                  pressed && styles.pressed,
                                ]}
                              >
                                {creatingLinkForKey === activeLoungeCandidate.key ? (
                                  <ActivityIndicator size="small" color={Colors.ctaInk} />
                                ) : (
                                  <Text style={styles.optInPrimaryBtnText} numberOfLines={1}>
                                    Want to meet →
                                  </Text>
                                )}
                              </Pressable>

                              <Pressable
                                onPress={() =>
                                  handlePassMatch(activeLoungeCandidate, loungePm)
                                }
                                style={({ pressed }) => [
                                  styles.optInPassBtn,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Text style={styles.optInPassBtnText}>Pass</Text>
                              </Pressable>
                            </View>

                            <View style={styles.privacyNoticeRow}>
                              <Lock color={Colors.inkTertiary} size={11.5} strokeWidth={2} />
                              <Text style={styles.privacyNoticeText}>
                                Contact details stay private until {loungeFirst} also says yes.
                              </Text>
                            </View>
                          </View>
                        ) : null}

                        {/* STEP 2: Calm Waiting State — Zero Cold Email, Zero Fake Buttons */}
                        {loungeWaitingOnThem ? (
                          linkDeclined ? (
                            <View style={styles.waitingCalmCard}>
                              <View style={styles.waitingCalmHeader}>
                                <View style={styles.waitingDeclinedDot} />
                                <Text style={styles.waitingCalmTitle}>
                                  Not a match this time — contact details stayed private.
                                </Text>
                              </View>
                              <Pressable
                                onPress={() =>
                                  handlePassMatch(activeLoungeCandidate, loungePm)
                                }
                                style={({ pressed }) => [
                                  styles.optInPassBtn,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Text style={styles.optInPassBtnText}>Move to next match</Text>
                              </Pressable>
                            </View>
                          ) : (
                            <View style={styles.waitingCalmCard}>
                              <View style={styles.waitingCalmHeader}>
                                <View style={styles.waitingCalmDot} />
                                <Text style={styles.waitingCalmTitle}>
                                  Waiting for {loungeFirst} to decide privately
                                </Text>
                              </View>

                              <Text style={styles.waitingCalmSubtext}>
                                Your private match card is ready. Contact details and double-CC
                                intro unlock automatically once {loungeFirst} also says yes.
                              </Text>

                              <View style={styles.waitingCalmActionsCol}>
                                <Pressable
                                  onPress={() =>
                                    handleOpenDecisionCardPreview(
                                      activeLoungeCandidate,
                                      loungePm,
                                    )
                                  }
                                  disabled={creatingLinkForKey === activeLoungeCandidate.key}
                                  style={({ pressed }) => [
                                    styles.previewDecisionCardBtn,
                                    creatingLinkForKey === activeLoungeCandidate.key &&
                                      styles.btnDisabled,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  {creatingLinkForKey === activeLoungeCandidate.key ? (
                                    <ActivityIndicator size="small" color={Colors.ctaInk} />
                                  ) : (
                                    <Sparkles color={Colors.ctaInk} size={13.5} strokeWidth={2.1} />
                                  )}
                                  <Text
                                    style={styles.previewDecisionCardBtnText}
                                    numberOfLines={1}
                                  >
                                    Preview {loungeFirst}&apos;s decision card
                                  </Text>
                                </Pressable>

                                <Pressable
                                  onPress={() =>
                                    handleCopyPrivateMatchCardLink(
                                      activeLoungeCandidate,
                                      loungePm,
                                    )
                                  }
                                  disabled={creatingLinkForKey === activeLoungeCandidate.key}
                                  style={({ pressed }) => [
                                    styles.copyPrivateLinkBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  {isLinkCopied ? (
                                    <Check
                                      color={Colors.signalLive}
                                      size={13}
                                      strokeWidth={2.5}
                                    />
                                  ) : (
                                    <Link2
                                      color={Colors.inkPrimary}
                                      size={13}
                                      strokeWidth={2}
                                    />
                                  )}
                                  <Text
                                    style={[
                                      styles.copyPrivateLinkBtnText,
                                      isLinkCopied && styles.copyMiniBtnTextDone,
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {isLinkCopied
                                      ? 'Copied private match card link'
                                      : 'Copy private match card link'}
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          )
                        ) : null}

                        {/* STEP 3: Mutual Match — True Boardy Double-CC Warm Intro + Voice Room */}
                        {loungeConnected ? (
                          <View style={styles.mutualMatchStack}>
                            <View style={styles.mutualBanner}>
                              <Check color={Colors.signalLive} size={13.5} strokeWidth={2.6} />
                              <Text style={styles.mutualBannerText}>
                                ✓ Mutual Match · Both sides said yes
                              </Text>
                            </View>

                            {/* Boardy Double-CC Warm Intro Email Preview */}
                            <View style={styles.boardyCcCard}>
                              <View style={styles.boardyCcMetaRow}>
                                <View style={styles.boardyCcToWrap}>
                                  <Text style={styles.boardyCcToLabel} numberOfLines={1}>
                                    To: You &amp; {loungeFirst}
                                  </Text>
                                  <View style={styles.boardyCcTag}>
                                    <Text style={styles.boardyCcTagText}>CC Intro</Text>
                                  </View>
                                </View>

                                <Pressable
                                  onPress={() =>
                                    markCopied(
                                      `cc_intro_${activeLoungeCandidate.key}`,
                                      `${ccIntroSubject}\n\n${ccIntroBody}`,
                                    )
                                  }
                                  style={({ pressed }) => [
                                    styles.copyMiniBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  {isCcCopied ? (
                                    <Check
                                      color={Colors.signalLive}
                                      size={11.5}
                                      strokeWidth={2.5}
                                    />
                                  ) : (
                                    <Copy
                                      color={Colors.inkSecondary}
                                      size={11.5}
                                      strokeWidth={2}
                                    />
                                  )}
                                  <Text
                                    style={[
                                      styles.copyMiniBtnText,
                                      isCcCopied && styles.copyMiniBtnTextDone,
                                    ]}
                                  >
                                    {isCcCopied ? 'Copied' : 'Copy'}
                                  </Text>
                                </Pressable>
                              </View>

                              <Text style={styles.boardyCcSubject} numberOfLines={1}>
                                {ccIntroSubject}
                              </Text>
                              <Text style={styles.boardyCcBody}>{ccIntroBody}</Text>
                            </View>

                            <View style={styles.mutualActionsRow}>
                              <Pressable
                                onPress={() => handleJoinVoiceRoom(activeLoungeCandidate)}
                                style={({ pressed }) => [
                                  styles.joinVoicePrimaryBtn,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Phone color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                                <Text style={styles.joinVoicePrimaryBtnText}>
                                  Join Voice Room
                                </Text>
                              </Pressable>

                              <Pressable
                                onPress={() =>
                                  handleSendBoardyCcEmail(
                                    activeLoungeCandidate,
                                    activeLoungeReceptionLink,
                                    loungePm,
                                  )
                                }
                                style={({ pressed }) => [
                                  styles.emailIntroSecondaryBtn,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Mail color={Colors.inkPrimary} size={13.5} strokeWidth={2} />
                                <Text style={styles.emailIntroSecondaryBtnText}>
                                  Send CC Intro Email
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  );
                })() : null}

                {/* Empty / More People States (never rendered while scan card is active) */}
                {huntScanActive ? null : hunting && visibleResults.length === 0 ? (
                  <View style={styles.scoutingCard}>
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                    <Text style={styles.scoutingCardTitle}>
                      {twinName} is finding your top 3…
                    </Text>
                    <Text style={styles.scoutingCardBody}>
                      Checking public profiles quietly — nobody is notified.
                    </Text>
                  </View>
                ) : visibleResults.length === 0 ? (
                  <View style={styles.scoutingCard}>
                    <Text style={styles.scoutingCardTitle}>Ready for the next 3 matches?</Text>
                    <Text style={styles.scoutingCardBody}>
                      You passed on this round. Bring in a fresh set of 3 people or refine your
                      criteria above.
                    </Text>
                    {hasMoreHunt ? (
                      <Pressable
                        onPress={handleBringNext3Matches}
                        disabled={expandingHunt}
                        style={({ pressed }) => [
                          styles.obsidianPillBtn,
                          expandingHunt && styles.btnDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        {expandingHunt ? (
                          <ActivityIndicator size="small" color={Colors.ctaInk} />
                        ) : (
                          <Plus color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                        )}
                        <Text style={styles.obsidianPillBtnText}>
                          {expandingHunt ? 'Bringing in next 3…' : 'Bring in next 3 matches'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : morePeopleResults.length > 0 || hasMoreHunt ? (
                  /* Collapsed More People Toggle */
                  <View style={styles.matchesSection}>
                    {morePeopleResults.length > 0 ? (
                      <Pressable
                        onPress={() => setFullPoolExpanded(prev => !prev)}
                        style={({ pressed }) => [
                          styles.poolToggleBar,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.poolToggleText}>
                          More people ({morePeopleResults.length})
                        </Text>
                        {fullPoolExpanded ? (
                          <ChevronUp color={Colors.inkSecondary} size={15} strokeWidth={2.1} />
                        ) : (
                          <ChevronDown color={Colors.inkSecondary} size={15} strokeWidth={2.1} />
                        )}
                      </Pressable>
                    ) : null}

                    {fullPoolExpanded && morePeopleResults.length > 0 ? (
                      <>
                        <View style={styles.resultsCard}>
                          {morePeopleResults.map((person, index) => {
                            const expanded = expandedCandidateKey === person.key;
                            const isInLounge = activeLoungeCandidate?.key === person.key;
                            const decision = getDecisionStatus(person.key);
                            const isPreMatching = Boolean(preMatchingKeys[person.key]);
                            const isApproved = decision === 'approved';
                            const isConnected = decision === 'connected';
                            const isChosen = isApproved || isConnected;

                            return (
                              <View
                                key={person.key}
                                style={[
                                  styles.personRowWrap,
                                  index > 0 && styles.personRowDivider,
                                  isInLounge && styles.personRowInLounge,
                                ]}
                              >
                                <Pressable
                                  onPress={() =>
                                    setExpandedCandidateKey(prev =>
                                      prev === person.key ? null : person.key,
                                    )
                                  }
                                  style={({ pressed }) => [
                                    styles.personSummaryTap,
                                    pressed && styles.personRowPressed,
                                  ]}
                                >
                                  <View style={styles.personTopLine}>
                                    <View style={styles.avatar46}>
                                      {person.avatarUrl ? (
                                        <Image
                                          source={{ uri: person.avatarUrl }}
                                          style={styles.avatarImage}
                                          resizeMode="cover"
                                        />
                                      ) : (
                                        <Text style={styles.avatarInitials}>{person.initials}</Text>
                                      )}
                                    </View>

                                    <View style={styles.personMetaCol}>
                                      <View style={styles.personNameRow}>
                                        <Text style={styles.personName} numberOfLines={1}>
                                          {person.name}
                                        </Text>

                                        {isChosen ? (
                                          <Pressable
                                            onPress={() => handleBringToLounge(person)}
                                            style={styles.emeraldCuePill}
                                          >
                                            <Check
                                              color={Colors.signalLive}
                                              size={11}
                                              strokeWidth={2.5}
                                            />
                                            <Text style={styles.emeraldCueText}>
                                              {isConnected ? 'Sent' : 'Chosen'}
                                            </Text>
                                          </Pressable>
                                        ) : isPreMatching ? (
                                          <ActivityIndicator
                                            size="small"
                                            color={Colors.signalLive}
                                          />
                                        ) : (
                                          <Pressable
                                            onPress={() => handleBringToLounge(person)}
                                            style={styles.viewPersonPill}
                                          >
                                            <Text style={styles.viewPersonPillText}>View →</Text>
                                          </Pressable>
                                        )}
                                      </View>

                                      <Text style={styles.personRoleText} numberOfLines={1}>
                                        {person.role} · {person.organization}
                                      </Text>

                                      <Text style={styles.warmSignalText} numberOfLines={1}>
                                        {warmPlatformSignal(person)}
                                      </Text>
                                    </View>
                                  </View>

                                  <Text
                                    style={styles.personBioText}
                                    numberOfLines={expanded ? undefined : 2}
                                  >
                                    {person.bio}
                                  </Text>
                                </Pressable>

                                {expanded ? (
                                  <View style={styles.inlineDrawerRow}>
                                    <Pressable
                                      onPress={() => handleBringToLounge(person)}
                                      style={({ pressed }) => [
                                        styles.passBtn,
                                        styles.flex1,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Text style={styles.passBtnText}>Twin Lounge</Text>
                                    </Pressable>
                                    {isChosen ? (
                                      <Pressable
                                        onPress={() =>
                                          handleOpenDecisionCardPreview(
                                            person,
                                            preMatchesByKey[person.key],
                                          )
                                        }
                                        style={({ pressed }) => [
                                          styles.approveBtn,
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        <Text style={styles.approveBtnText}>
                                          Decision card
                                        </Text>
                                      </Pressable>
                                    ) : (
                                      <Pressable
                                        onPress={() =>
                                          handleWantToMeet(
                                            person,
                                            preMatchesByKey[person.key],
                                            false,
                                          )
                                        }
                                        disabled={creatingLinkForKey === person.key}
                                        style={({ pressed }) => [
                                          styles.approveBtn,
                                          creatingLinkForKey === person.key && styles.btnDisabled,
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        {creatingLinkForKey === person.key ? (
                                          <ActivityIndicator size="small" color={Colors.ctaInk} />
                                        ) : (
                                          <Text style={styles.approveBtnText}>
                                            Want to meet →
                                          </Text>
                                        )}
                                      </Pressable>
                                    )}
                                  </View>
                                ) : null}
                              </View>
                            );
                          })}
                        </View>

                        {hasMoreHunt ? (
                          <Pressable
                            onPress={handleExpandHunt}
                            disabled={expandingHunt || hunting}
                            style={({ pressed }) => [
                              styles.loadMoreBtn,
                              expandingHunt && styles.btnDisabled,
                              pressed && styles.pressed,
                            ]}
                          >
                            {expandingHunt ? (
                              <ActivityIndicator size="small" color={Colors.inkPrimary} />
                            ) : (
                              <Plus color={Colors.inkSecondary} size={14} strokeWidth={2} />
                            )}
                            <Text style={styles.loadMoreText}>
                              {expandingHunt ? 'Finding more people…' : 'Show more people'}
                            </Text>
                          </Pressable>
                        ) : null}
                      </>
                    ) : morePeopleResults.length === 0 && hasMoreHunt ? (
                      <Pressable
                        onPress={handleExpandHunt}
                        disabled={expandingHunt || hunting}
                        style={({ pressed }) => [
                          styles.loadMoreBtn,
                          expandingHunt && styles.btnDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        {expandingHunt ? (
                          <ActivityIndicator size="small" color={Colors.inkPrimary} />
                        ) : (
                          <Plus color={Colors.inkSecondary} size={14} strokeWidth={2} />
                        )}
                        <Text style={styles.loadMoreText}>
                          {expandingHunt ? 'Finding more people…' : 'Show more people'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </ScrollView>

              {/* Sticky Bottom Follow-Up Search Pill */}
              <View style={styles.stickyFollowUpBar}>
                <View style={styles.followUpPill}>
                  <TextInput
                    value={followUpDraft}
                    onChangeText={setFollowUpDraft}
                    onSubmitEditing={handleFollowUpSubmit}
                    returnKeyType="search"
                    placeholder={`Ask ${twinName} to narrow down or find someone else…`}
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.followUpInput}
                  />
                  <Pressable
                    onPress={handleFollowUpSubmit}
                    disabled={!followUpDraft.trim()}
                    style={({ pressed }) => [
                      styles.sendCircleBtnSm,
                      !followUpDraft.trim() && styles.sendCircleBtnIdle,
                      pressed && styles.pressed,
                    ]}
                    accessibilityLabel="Send follow-up search"
                  >
                    <ArrowUp color={Colors.ctaInk} size={15} strokeWidth={2.3} />
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          {/* =================================================================
              STATE C — TRACKER VIEW (In progress · Meetings · Completed + Guest reception)
             ================================================================= */}
          {viewMode === 'ledger' ? (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.introsScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* 3 Clean Counts */}
              <View style={styles.editorialCard}>
                <View style={styles.metricsGrid}>
                  <View style={styles.metricTile}>
                    <Text style={styles.metricValue}>{trackerCounts.inProgress}</Text>
                    <Text style={styles.metricLabel}>In progress</Text>
                  </View>
                  <View style={styles.metricTile}>
                    <Text style={styles.metricValue}>{trackerCounts.meetings}</Text>
                    <Text style={styles.metricLabel}>Meetings</Text>
                  </View>
                  <View style={styles.metricTile}>
                    <Text style={styles.metricValue}>{trackerCounts.completed}</Text>
                    <Text style={styles.metricLabel}>Completed</Text>
                  </View>
                </View>
              </View>

              {/* Simple Outreach Cards */}
              {ledgerBets.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <BookOpen color={Colors.inkSecondary} size={17} strokeWidth={2} />
                  </View>
                  <Text style={styles.emptyCardTitle}>Nothing tracked yet</Text>
                  <Text style={styles.emptyCardBody}>
                    Choose an approach for any of your top 3 to keep track of follow-ups and
                    meetings here.
                  </Text>
                  <Pressable
                    onPress={handleReturnHome}
                    style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.obsidianPillBtnText}>Find top 3</Text>
                    <ArrowRight color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                  </Pressable>
                </View>
              ) : (
                <View style={styles.cardsStack}>
                  {ledgerBets.map(bet => {
                    const isEditingOutcome = settlingBetId === bet.id;
                    return (
                      <View key={bet.id} style={styles.editorialCard}>
                        <View style={styles.personNameRow}>
                          <View style={styles.flex1}>
                            <Text style={styles.personName} numberOfLines={1}>
                              {bet.candidateName}
                            </Text>
                            <Text style={styles.personRoleText} numberOfLines={1}>
                              {bet.candidateRole} · {bet.candidateOrg}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.trackerApproachBox}>
                          <Text style={styles.playbookTitle}>{bet.playbookTitle}</Text>
                          <Text style={styles.trackerCheckinText}>
                            Follow up · {bet.checkInDate}
                          </Text>
                        </View>

                        {bet.outcome && !isEditingOutcome ? (
                          <View style={styles.outcomeSummaryRow}>
                            <View
                              style={[
                                styles.outcomeResultPill,
                                isPositiveOutcomeStage(bet.outcome.stage)
                                  ? styles.outcomeResultPillGood
                                  : styles.outcomeResultPillNeutral,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.outcomeResultText,
                                  isPositiveOutcomeStage(bet.outcome.stage) &&
                                    styles.outcomeResultTextGood,
                                ]}
                              >
                                {outcomeStageLabel(bet.outcome.stage)}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() => {
                                setOutcomeDraftStage(bet.outcome!.stage);
                                setSettlingBetId(bet.id);
                              }}
                              style={({ pressed }) => [pressed && styles.pressed]}
                            >
                              <Text style={styles.editOutcomeLink}>Update status</Text>
                            </Pressable>
                          </View>
                        ) : isEditingOutcome ? (
                          <View style={styles.outcomeEditor}>
                            <View style={styles.outcomeChipsWrap}>
                              {OUTCOME_STAGE_OPTIONS.map(opt => (
                                <Pressable
                                  key={opt.id}
                                  onPress={() => setOutcomeDraftStage(opt.id)}
                                  style={[
                                    styles.outcomeChip,
                                    outcomeDraftStage === opt.id && styles.outcomeChipActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.outcomeChipText,
                                      outcomeDraftStage === opt.id && styles.outcomeChipTextActive,
                                    ]}
                                  >
                                    {opt.label}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>

                            <View style={styles.decisionRow}>
                              <Pressable
                                onPress={() => setSettlingBetId(null)}
                                style={({ pressed }) => [styles.passBtn, pressed && styles.pressed]}
                              >
                                <Text style={styles.passBtnText}>Cancel</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => handleSaveBetOutcome(bet.id)}
                                style={({ pressed }) => [
                                  styles.approveBtn,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Text style={styles.approveBtnText}>Save</Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : (
                          <Pressable
                            onPress={() => {
                              setOutcomeDraftStage('met');
                              setSettlingBetId(bet.id);
                            }}
                            style={({ pressed }) => [
                              styles.recordOutcomeBtn,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={styles.recordOutcomeBtnText}>Update status</Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Clean Guest reception Section */}
              <View style={styles.ledgerSectionHeader}>
                <Text style={styles.ledgerSectionTitle}>Guest reception</Text>
                <Pressable
                  onPress={() => setAddingMaterial(prev => !prev)}
                  style={({ pressed }) => [styles.addSmallBtn, pressed && styles.pressed]}
                >
                  <Plus color={Colors.inkPrimary} size={12.5} strokeWidth={2.2} />
                  <Text style={styles.addSmallBtnText}>Add Q&amp;A</Text>
                </Pressable>
              </View>

              {addingMaterial ? (
                <View style={styles.editorialCard}>
                  <TextInput
                    value={newMaterialTitle}
                    onChangeText={setNewMaterialTitle}
                    placeholder="Topic (e.g. What we're building)"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.materialInput}
                  />
                  <TextInput
                    value={newMaterialContent}
                    onChangeText={setNewMaterialContent}
                    placeholder="Answer your twin can share with invited guests…"
                    placeholderTextColor={Colors.inkTertiary}
                    multiline
                    style={[styles.materialInput, styles.materialInputMultiline]}
                  />
                  <View style={styles.decisionRow}>
                    <Pressable
                      onPress={() => setAddingMaterial(false)}
                      style={({ pressed }) => [styles.passBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.passBtnText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      onPress={handleAddApprovedMaterial}
                      disabled={!newMaterialTitle.trim() || !newMaterialContent.trim()}
                      style={({ pressed }) => [
                        styles.approveBtn,
                        (!newMaterialTitle.trim() || !newMaterialContent.trim()) &&
                          styles.btnDisabled,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.approveBtnText}>Save</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {/* Editable Shared Q&A */}
              <View style={styles.resultsCard}>
                {approvedMaterials.map((mat, idx) => {
                  const isEditingThis = editingMaterialId === mat.id;
                  return (
                    <View
                      key={mat.id}
                      style={[styles.materialRow, idx > 0 && styles.personRowDivider]}
                    >
                      {isEditingThis ? (
                        <View style={styles.materialEditStack}>
                          <TextInput
                            value={editMaterialTitle}
                            onChangeText={setEditMaterialTitle}
                            placeholder="Topic"
                            placeholderTextColor={Colors.inkTertiary}
                            style={styles.materialInput}
                          />
                          <TextInput
                            value={editMaterialContent}
                            onChangeText={setEditMaterialContent}
                            placeholder="Answer"
                            placeholderTextColor={Colors.inkTertiary}
                            multiline
                            style={[styles.materialInput, styles.materialInputMultiline]}
                          />
                          <View style={styles.decisionRow}>
                            <Pressable
                              onPress={() => setEditingMaterialId(null)}
                              style={({ pressed }) => [styles.passBtn, pressed && styles.pressed]}
                            >
                              <Text style={styles.passBtnText}>Cancel</Text>
                            </Pressable>
                            <Pressable
                              onPress={handleSaveEditedMaterial}
                              disabled={!editMaterialTitle.trim() || !editMaterialContent.trim()}
                              style={({ pressed }) => [
                                styles.approveBtn,
                                (!editMaterialTitle.trim() || !editMaterialContent.trim()) &&
                                  styles.btnDisabled,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.approveBtnText}>Save</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <>
                          <View style={styles.materialRowTop}>
                            <Text style={styles.materialRowTitle} numberOfLines={1}>
                              {mat.title}
                            </Text>
                            <View style={styles.materialRowActions}>
                              <Pressable
                                onPress={() => {
                                  setEditingMaterialId(mat.id);
                                  setEditMaterialTitle(mat.title);
                                  setEditMaterialContent(mat.content);
                                }}
                                style={({ pressed }) => [
                                  styles.materialEditLinkBtn,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Text style={styles.materialEditLinkText}>Edit</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => handleToggleApprovedMaterial(mat.id)}
                                style={[
                                  styles.materialTogglePill,
                                  mat.enabled && styles.materialTogglePillOn,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.materialToggleText,
                                    mat.enabled && styles.materialToggleTextOn,
                                  ]}
                                >
                                  {mat.enabled ? 'On' : 'Off'}
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                          <Text style={styles.materialRowBody}>{mat.content}</Text>
                        </>
                      )}
                    </View>
                  );
                })}
              </View>

              {/* Active Invite Links */}
              <View style={styles.ledgerSectionHeader}>
                <Text style={styles.ledgerSectionTitle}>
                  Invite links ({activeReceptionLinksCount} active)
                </Text>
              </View>

              {receptionLinks.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardBody}>
                    No invite links yet. Choose an approach on any of your top 3 to create a
                    private 1-person page.
                  </Text>
                </View>
              ) : (
                <View style={styles.cardsStack}>
                  {receptionLinks.map(link => {
                    const isRevoked = link.status === 'revoked';
                    return (
                      <View key={link.id} style={styles.editorialCard}>
                        <View style={styles.personNameRow}>
                          <View style={styles.flex1}>
                            <Text style={styles.personName} numberOfLines={1}>
                              {link.candidateName}
                            </Text>
                            <Text style={styles.personRoleText} numberOfLines={1}>
                              {link.candidateOrg}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.linkStatusBadge,
                              isRevoked && styles.linkStatusBadgeRevoked,
                            ]}
                          >
                            <Text
                              style={[
                                styles.linkStatusText,
                                isRevoked && styles.linkStatusTextRevoked,
                              ]}
                            >
                              {isRevoked ? 'Off' : 'Active'}
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.receptionUrlText} numberOfLines={1}>
                          {link.url}
                        </Text>

                        <View style={styles.reachActionRow}>
                          {!isRevoked ? (
                            <>
                              <Pressable
                                onPress={() => markCopied(`ledger_link_${link.id}`, link.url)}
                                style={({ pressed }) => [
                                  styles.reachPill,
                                  styles.reachPillReady,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Copy color={Colors.inkPrimary} size={12.5} strokeWidth={2} />
                                <Text style={styles.reachPillText}>
                                  {copiedId === `ledger_link_${link.id}` ? 'Copied' : 'Copy link'}
                                </Text>
                              </Pressable>

                              <Pressable
                                onPress={() => handleRevokeReceptionLink(link.id)}
                                style={({ pressed }) => [
                                  styles.revokeKillBtn,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Ban color={Colors.signalDanger} size={12.5} strokeWidth={2.1} />
                                <Text style={styles.revokeKillBtnText}>Turn off</Text>
                              </Pressable>
                            </>
                          ) : (
                            <Text style={styles.revokedNoteText}>
                              Link turned off · No longer answering questions
                            </Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          ) : null}

          {/* =================================================================
              STATE D — CLEAN INTROS VIEW (Waiting for you · Connected)
             ================================================================= */}
          {viewMode === 'intros' ? (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.introsScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.introsToggleRow}>
                <Pressable
                  onPress={() => setIntrosSubTab('waiting')}
                  style={({ pressed }) => [
                    styles.introsTabPill,
                    introsSubTab === 'waiting' && styles.introsTabPillActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.introsTabText,
                      introsSubTab === 'waiting' && styles.introsTabTextActive,
                    ]}
                  >
                    Waiting for you
                  </Text>
                  {waitingItems.length > 0 ? (
                    <Text
                      style={[
                        styles.introsTabCount,
                        introsSubTab === 'waiting' && styles.introsTabCountActive,
                      ]}
                    >
                      {waitingItems.length}
                    </Text>
                  ) : null}
                </Pressable>

                <Pressable
                  onPress={() => setIntrosSubTab('connected')}
                  style={({ pressed }) => [
                    styles.introsTabPill,
                    introsSubTab === 'connected' && styles.introsTabPillActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.introsTabText,
                      introsSubTab === 'connected' && styles.introsTabTextActive,
                    ]}
                  >
                    Connected
                  </Text>
                  {connectedItems.length > 0 ? (
                    <Text
                      style={[
                        styles.introsTabCount,
                        introsSubTab === 'connected' && styles.introsTabCountActive,
                      ]}
                    >
                      {connectedItems.length}
                    </Text>
                  ) : null}
                </Pressable>
              </View>

              {preMatchBannerError ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{preMatchBannerError}</Text>
                </View>
              ) : null}

              {introsSubTab === 'waiting' ? (
                requiresApiKeyPrompt ? (
                  renderApiKeyPromptCard(false)
                ) : waitingItems.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconCircle}>
                      <Sparkles color={Colors.signalLive} size={18} strokeWidth={1.9} />
                    </View>
                    <Text style={styles.emptyCardTitle}>Nothing waiting for you</Text>
                    <Text style={styles.emptyCardBody}>
                      Find your top 3 to preview conversations privately. People you haven&apos;t
                      chosen yet wait here.
                    </Text>
                    <Pressable
                      onPress={() => {
                        if (activeSearchQuery && visibleResults.length > 0) {
                          setViewMode('results');
                        } else {
                          handleReturnHome();
                        }
                      }}
                      style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.obsidianPillBtnText}>
                        {activeSearchQuery && visibleResults.length > 0
                          ? 'Back to top 3'
                          : 'Find someone to meet'}
                      </Text>
                      <ArrowRight color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.cardsStack}>
                    {waitingItems.map(({ candidate, preMatch }) => {
                      const transcriptOpen = Boolean(expandedTranscriptKeys[candidate.key]);
                      const bullets =
                        preMatch.synergyBullets && preMatch.synergyBullets.length > 0
                          ? preMatch.synergyBullets
                          : [preMatch.synergySummary];

                      return (
                        <View key={candidate.key} style={styles.editorialCard}>
                          <View style={styles.personTopLine}>
                            <View style={styles.avatar46}>
                              {candidate.avatarUrl ? (
                                <Image
                                  source={{ uri: candidate.avatarUrl }}
                                  style={styles.avatarImage}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Text style={styles.avatarInitials}>{candidate.initials}</Text>
                              )}
                            </View>

                            <View style={styles.personMetaCol}>
                              <Text style={styles.personName} numberOfLines={1}>
                                {candidate.name}
                              </Text>
                              <Text style={styles.personRoleText} numberOfLines={1}>
                                {candidate.role} · {candidate.organization}
                              </Text>
                              <Text style={styles.warmSignalText} numberOfLines={1}>
                                {warmPlatformSignal(candidate)}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.synergyPanel}>
                            <Text style={styles.chemistryEyebrow}>
                              Preview summary · Best via {preMatch.recommendedChannel.toUpperCase()}
                            </Text>
                            {bullets.slice(0, 3).map((b, idx) => (
                              <View key={`${candidate.key}_w${idx}`} style={styles.bulletRow}>
                                <View style={styles.bulletDot} />
                                <Text style={styles.bulletText}>{b}</Text>
                              </View>
                            ))}
                          </View>

                          <Pressable
                            onPress={() =>
                              setExpandedTranscriptKeys(prev => ({
                                ...prev,
                                [candidate.key]: !prev[candidate.key],
                              }))
                            }
                            style={({ pressed }) => [
                              styles.transcriptToggle,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={styles.transcriptToggleText}>
                              {transcriptOpen ? 'Hide twin preview chat' : 'Read twin preview chat'}
                            </Text>
                            {transcriptOpen ? (
                              <ChevronUp color={Colors.inkSecondary} size={14} strokeWidth={2} />
                            ) : (
                              <ChevronDown color={Colors.inkSecondary} size={14} strokeWidth={2} />
                            )}
                          </Pressable>

                          {transcriptOpen ? (
                            <View style={styles.transcriptList}>
                              {preMatch.turns.map(turn => (
                                <View
                                  key={`${candidate.key}_wr${turn.round}`}
                                  style={[
                                    styles.transcriptBubble,
                                    turn.speaker === 'my_twin'
                                      ? styles.transcriptBubbleMine
                                      : styles.transcriptBubblePeer,
                                  ]}
                                >
                                  <Text style={styles.transcriptSpeaker}>{turn.speakerName}</Text>
                                  <Text style={styles.transcriptBody}>{turn.text}</Text>
                                </View>
                              ))}
                            </View>
                          ) : null}

                          <View style={styles.decisionRow}>
                            <Pressable
                              onPress={() => handlePassMatch(candidate, preMatch)}
                              style={({ pressed }) => [styles.passBtn, pressed && styles.pressed]}
                            >
                              <Text style={styles.passBtnText}>Pass</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleWantToMeet(candidate, preMatch, true)}
                              disabled={creatingLinkForKey === candidate.key}
                              style={({ pressed }) => [
                                styles.approveBtn,
                                creatingLinkForKey === candidate.key && styles.btnDisabled,
                                pressed && styles.pressed,
                              ]}
                            >
                              {creatingLinkForKey === candidate.key ? (
                                <ActivityIndicator size="small" color={Colors.ctaInk} />
                              ) : (
                                <Text style={styles.approveBtnText}>Want to meet →</Text>
                              )}
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )
              ) : null}

              {introsSubTab === 'connected' ? (
                connectedItems.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconCircle}>
                      <Check color={Colors.signalLive} size={18} strokeWidth={2.2} />
                    </View>
                    <Text style={styles.emptyCardTitle}>No mutual intros yet</Text>
                    <Text style={styles.emptyCardBody}>
                      Once you tap Want to meet, your private match cards wait quietly here until
                      both sides say yes and unlock a double-CC intro.
                    </Text>
                    <Pressable
                      onPress={handleReturnHome}
                      style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.obsidianPillBtnText}>Find someone to meet</Text>
                      <ArrowRight color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.cardsStack}>
                    {connectedItems.map(({ candidate, preMatch, decision }) => {
                      const firstName = candidate.name.split(/\s+/)[0] || candidate.name;
                      const candidateLink =
                        receptionLinks.find(
                          l => l.candidateKey === candidate.key && l.status === 'active',
                        ) ||
                        receptionLinks.find(l => l.candidateKey === candidate.key) ||
                        null;
                      const isHighlighted = highlightedMatchedKey === candidate.key;
                      const isMutual =
                        decision.decisionStatus === 'connected' ||
                        candidateLink?.counterpartyDecision === 'accepted';
                      const fallbackLink: ReceptionLink = candidateLink || {
                        id: `cc_${candidate.key}`,
                        token: `cc_${candidate.key}`,
                        url: '',
                        candidateKey: candidate.key,
                        candidateName: candidate.name,
                        candidateOrg: candidate.organization,
                        intent: activeIntentText,
                        ownerName: inviterDisplayName,
                        status: 'active',
                        createdAt: new Date().toISOString(),
                        expiresAt: '',
                        approvedMaterialIds: [],
                        escalationsCount: 0,
                        sharedHighlights: buildSharedHighlights(
                          candidate,
                          preMatch,
                          activeIntentText,
                        ),
                      };
                      const builtCc = buildBoardyCcIntroMobile(fallbackLink, inviterDisplayName);
                      const ccSubject = candidateLink?.ccIntroSubject || builtCc.subject;
                      const ccBody = candidateLink?.ccIntroBody || builtCc.body;
                      const isCardLinkCopied =
                        Boolean(candidateLink) && copiedId === `link_${candidateLink?.id}`;

                      return (
                        <View
                          key={candidate.key}
                          style={[
                            styles.editorialCard,
                            isHighlighted && styles.editorialCardHighlighted,
                          ]}
                        >
                          <View style={styles.personTopLine}>
                            <View style={styles.avatar46}>
                              {candidate.avatarUrl ? (
                                <Image
                                  source={{ uri: candidate.avatarUrl }}
                                  style={styles.avatarImage}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Text style={styles.avatarInitials}>{candidate.initials}</Text>
                              )}
                            </View>

                            <View style={styles.personMetaCol}>
                              <View style={styles.personNameRow}>
                                <Text style={styles.personName} numberOfLines={1}>
                                  {candidate.name}
                                </Text>
                                {isMutual ? (
                                  <View style={styles.emeraldCuePill}>
                                    <Check color={Colors.signalLive} size={11} strokeWidth={2.5} />
                                    <Text style={styles.emeraldCueText}>Mutual Match</Text>
                                  </View>
                                ) : (
                                  <View style={styles.waitingStatusPill}>
                                    <Text style={styles.waitingStatusPillText}>Waiting</Text>
                                  </View>
                                )}
                              </View>
                              <Text style={styles.personRoleText} numberOfLines={1}>
                                {candidate.role} · {candidate.organization}
                              </Text>
                              <Text style={styles.warmSignalText} numberOfLines={1}>
                                {warmPlatformSignal(candidate)}
                              </Text>
                            </View>
                          </View>

                          {isMutual ? (
                            <>
                              <View style={styles.boardyCcCard}>
                                <Text style={styles.boardyCcToLabel} numberOfLines={1}>
                                  To: You &amp; {firstName}
                                </Text>
                                <Text style={styles.boardyCcSubject} numberOfLines={1}>
                                  {ccSubject}
                                </Text>
                                <Text style={styles.boardyCcBody}>{ccBody}</Text>
                              </View>

                              <View style={styles.mutualActionsRow}>
                                <Pressable
                                  onPress={() => handleJoinVoiceRoom(candidate)}
                                  style={({ pressed }) => [
                                    styles.joinVoicePrimaryBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Phone color={Colors.ctaInk} size={13.5} strokeWidth={2.1} />
                                  <Text style={styles.joinVoicePrimaryBtnText}>
                                    Join Voice Room
                                  </Text>
                                </Pressable>

                                <Pressable
                                  onPress={() =>
                                    handleSendBoardyCcEmail(candidate, candidateLink, preMatch)
                                  }
                                  style={({ pressed }) => [
                                    styles.emailIntroSecondaryBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Mail color={Colors.inkPrimary} size={13} strokeWidth={2} />
                                  <Text style={styles.emailIntroSecondaryBtnText}>
                                    Send CC Intro Email
                                  </Text>
                                </Pressable>
                              </View>
                            </>
                          ) : (
                            <View style={styles.waitingCalmCard}>
                              <View style={styles.waitingCalmHeader}>
                                <View style={styles.waitingCalmDot} />
                                <Text style={styles.waitingCalmTitle}>
                                  Waiting for {firstName} to decide privately
                                </Text>
                              </View>
                              <Text style={styles.waitingCalmSubtext}>
                                Contact details stay private until {firstName} also says yes.
                              </Text>
                              <View style={styles.waitingCalmActionsCol}>
                                <Pressable
                                  onPress={() => handleOpenDecisionCardPreview(candidate, preMatch)}
                                  style={({ pressed }) => [
                                    styles.previewDecisionCardBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Sparkles color={Colors.ctaInk} size={13} strokeWidth={2.1} />
                                  <Text
                                    style={styles.previewDecisionCardBtnText}
                                    numberOfLines={1}
                                  >
                                    Preview {firstName}&apos;s decision card
                                  </Text>
                                </Pressable>

                                <Pressable
                                  onPress={() =>
                                    handleCopyPrivateMatchCardLink(candidate, preMatch)
                                  }
                                  style={({ pressed }) => [
                                    styles.copyPrivateLinkBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  {isCardLinkCopied ? (
                                    <Check color={Colors.signalLive} size={13} strokeWidth={2.5} />
                                  ) : (
                                    <Link2 color={Colors.inkPrimary} size={13} strokeWidth={2} />
                                  )}
                                  <Text
                                    style={[
                                      styles.copyPrivateLinkBtnText,
                                      isCardLinkCopied && styles.copyMiniBtnTextDone,
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {isCardLinkCopied
                                      ? 'Copied private match card link'
                                      : 'Copy private match card link'}
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )
              ) : null}
            </ScrollView>
          ) : null}
        </KeyboardAvoidingView>

        {/* =================================================================
            MODAL 1 — 46 EXPERTS & AI AGENTS (Searchable + 1-tap Voice Room)
           ================================================================= */}
        <Modal
          visible={expertsModalVisible}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setExpertsModalVisible(false)}
        >
          <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
            <View style={styles.modalHeader}>
              <View style={styles.flex1}>
                <Text style={styles.modalTitle}>46 Experts &amp; AI Agents</Text>
                <Text style={styles.modalSubtitle}>
                  Tap anyone to bring them straight into a live Voice Room
                </Text>
              </View>
              <Pressable
                onPress={() => setExpertsModalVisible(false)}
                style={({ pressed }) => [styles.modalCloseBtn, pressed && styles.pressed]}
                accessibilityLabel="Close experts directory"
              >
                <X color={Colors.inkPrimary} size={17} strokeWidth={2.2} />
              </Pressable>
            </View>

            <View style={styles.modalSearchWrap}>
              <Search color={Colors.inkTertiary} size={15} strokeWidth={2} />
              <TextInput
                value={expertSearchDraft}
                onChangeText={setExpertSearchDraft}
                placeholder="Search 46 legends, founders & AI agents…"
                placeholderTextColor={Colors.inkTertiary}
                style={styles.modalSearchInput}
              />
              {expertSearchDraft.length > 0 ? (
                <Pressable
                  onPress={() => setExpertSearchDraft('')}
                  style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
                >
                  <X color={Colors.inkTertiary} size={14} strokeWidth={2} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.modalFilterScroll}
              contentContainerStyle={styles.modalFilterRow}
            >
              {(
                [
                  { id: 'all', label: `All (${ALL_FEATURED_MINDS.length})` },
                  { id: 'legend', label: 'Legends' },
                  { id: 'titan', label: 'Titans' },
                  { id: 'github_agent', label: 'AI Agents' },
                ] as const
              ).map(tab => {
                const active = expertTierFilter === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setExpertTierFilter(tab.id)}
                    style={({ pressed }) => [
                      styles.modalFilterPill,
                      active && styles.modalFilterPillActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modalFilterPillText,
                        active && styles.modalFilterPillTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.modalListContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {filteredExperts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardTitle}>No matching experts</Text>
                  <Text style={styles.emptyCardBody}>
                    Try another keyword or switch back to All.
                  </Text>
                </View>
              ) : (
                filteredExperts.map(expert => (
                  <Pressable
                    key={expert.id}
                    onPress={() => handleJoinVoiceRoomWithExpert(expert)}
                    style={({ pressed }) => [styles.expertRowCard, pressed && styles.pressed]}
                  >
                    <View style={styles.expertAvatarWrap}>
                      <Image
                        source={expert.avatar || LEGEND_PORTRAITS[expert.id]}
                        style={styles.avatarImage}
                        resizeMode="cover"
                      />
                    </View>
                    <View style={styles.expertMetaCol}>
                      <View style={styles.expertTopLine}>
                        <Text style={styles.expertName} numberOfLines={1}>
                          {expert.name}
                        </Text>
                        <View style={styles.expertVoiceBadge}>
                          <Phone color={Colors.ctaInk} size={10.5} strokeWidth={2.2} />
                          <Text style={styles.expertVoiceBadgeText}>Talk</Text>
                        </View>
                      </View>
                      <Text style={styles.expertRole} numberOfLines={1}>
                        {expert.role} · {expert.organization}
                      </Text>
                      <Text style={styles.expertTagline} numberOfLines={2}>
                        {expert.tagline}
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </SafeAreaView>
        </Modal>

        {/* =================================================================
            MODAL 2 — TWIN MEMORY BANK (View + Add Persisted Memory Notes)
           ================================================================= */}
        <Modal
          visible={memoryModalVisible}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setMemoryModalVisible(false)}
        >
          <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
            <View style={styles.modalHeader}>
              <View style={styles.flex1}>
                <Text style={styles.modalTitle}>{twinName}&apos;s Memory</Text>
                <Text style={styles.modalSubtitle}>
                  Preferences and context {twinName} uses during Twin Lounge chats
                </Text>
              </View>
              <Pressable
                onPress={() => setMemoryModalVisible(false)}
                style={({ pressed }) => [styles.modalCloseBtn, pressed && styles.pressed]}
                accessibilityLabel="Close twin memory"
              >
                <X color={Colors.inkPrimary} size={17} strokeWidth={2.2} />
              </Pressable>
            </View>

            <View style={styles.memoryComposerCard}>
              <TextInput
                value={memoryDraft}
                onChangeText={setMemoryDraft}
                onSubmitEditing={handleAddTwinMemory}
                placeholder="Add a memory (e.g. Prefer technical founders with live revenue)…"
                placeholderTextColor={Colors.inkTertiary}
                returnKeyType="done"
                style={styles.memoryComposerInput}
              />
              <Pressable
                onPress={handleAddTwinMemory}
                disabled={!memoryDraft.trim()}
                style={({ pressed }) => [
                  styles.memoryAddBtn,
                  !memoryDraft.trim() && styles.btnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Plus color={Colors.ctaInk} size={14} strokeWidth={2.3} />
                <Text style={styles.memoryAddBtnText}>Save</Text>
              </Pressable>
            </View>

            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.modalListContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.memoryContextCard}>
                <Text style={styles.memorySectionLabel}>Active focus</Text>
                <Text style={styles.memoryFocusText}>
                  {mind.role} · {mind.currentGoal}
                </Text>
              </View>

              <Text style={styles.memorySectionHeading}>
                Remembered points ({allTwinMemories.length})
              </Text>

              {allTwinMemories.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardTitle}>No memory notes yet</Text>
                  <Text style={styles.emptyCardBody}>
                    Add your standards, deal criteria, or intro style above so {twinName} filters
                    smarter for you.
                  </Text>
                </View>
              ) : (
                allTwinMemories.map((item, idx) => {
                  const isCustom = customMemories.includes(item);
                  return (
                    <View key={`${idx}_${item.slice(0, 20)}`} style={styles.memoryItemCard}>
                      <View style={styles.memoryItemDot} />
                      <Text style={styles.memoryItemText}>{item}</Text>
                      {isCustom ? (
                        <Pressable
                          onPress={() => handleRemoveCustomMemory(item)}
                          style={({ pressed }) => [styles.memoryRemoveBtn, pressed && styles.pressed]}
                          accessibilityLabel="Remove memory note"
                        >
                          <X color={Colors.inkTertiary} size={13.5} strokeWidth={2} />
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })
              )}
            </ScrollView>
          </SafeAreaView>
        </Modal>

        {/* =================================================================
            MODAL 3 — NOSTR E2E IDENTITY & ENCRYPTION PANEL
           ================================================================= */}
        <Modal
          visible={nostrModalVisible}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setNostrModalVisible(false)}
        >
          <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
            <View style={styles.modalHeader}>
              <View style={styles.flex1}>
                <Text style={styles.modalTitle}>Nostr E2E Identity</Text>
                <Text style={styles.modalSubtitle}>
                  Your on-device encryption key for private twin messages
                </Text>
              </View>
              <Pressable
                onPress={() => setNostrModalVisible(false)}
                style={({ pressed }) => [styles.modalCloseBtn, pressed && styles.pressed]}
                accessibilityLabel="Close Nostr E2E panel"
              >
                <X color={Colors.inkPrimary} size={17} strokeWidth={2.2} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.modalListContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.nostrHeroCard}>
                <View style={styles.nostrStatusBadge}>
                  <ShieldCheck color={Colors.signalLive} size={13.5} strokeWidth={2.3} />
                  <Text style={styles.nostrStatusBadgeText}>
                    End-to-End Encrypted · Active on device
                  </Text>
                </View>

                <Text style={styles.nostrFieldLabel}>Public identity (npub)</Text>
                <View style={styles.nostrKeyBox}>
                  <Text style={styles.nostrKeyText} selectable>
                    {vaultIdentity.npub}
                  </Text>
                  <Pressable
                    onPress={() => markCopied('nostr_npub', vaultIdentity.npub)}
                    style={({ pressed }) => [styles.copyMiniBtn, pressed && styles.pressed]}
                  >
                    {copiedId === 'nostr_npub' ? (
                      <Check color={Colors.signalLive} size={11.5} strokeWidth={2.5} />
                    ) : (
                      <Copy color={Colors.inkSecondary} size={11.5} strokeWidth={2} />
                    )}
                    <Text
                      style={[
                        styles.copyMiniBtnText,
                        copiedId === 'nostr_npub' && styles.copyMiniBtnTextDone,
                      ]}
                    >
                      {copiedId === 'nostr_npub' ? 'Copied' : 'Copy'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.nostrMetaGrid}>
                  <View style={styles.nostrMetaTile}>
                    <Text style={styles.nostrMetaLabel}>Cipher</Text>
                    <Text style={styles.nostrMetaValue}>{vaultIdentity.cipherName}</Text>
                  </View>
                  <View style={styles.nostrMetaTile}>
                    <Text style={styles.nostrMetaLabel}>Key epoch</Text>
                    <Text style={styles.nostrMetaValue}>Epoch #{vaultIdentity.keyEpoch}</Text>
                  </View>
                  <View style={styles.nostrMetaTile}>
                    <Text style={styles.nostrMetaLabel}>Sealed events</Text>
                    <Text style={styles.nostrMetaValue}>{vaultEvents.length} messages</Text>
                  </View>
                  <View style={styles.nostrMetaTile}>
                    <Text style={styles.nostrMetaLabel}>Relay</Text>
                    <Text style={styles.nostrMetaValue} numberOfLines={1}>
                      {vaultIdentity.relayUrl.replace(/^wss:\/\//, '')}
                    </Text>
                  </View>
                </View>

                <View style={styles.nostrActionsRow}>
                  <Pressable
                    onPress={handleRotateNostrKey}
                    disabled={rotatingNostrKey}
                    style={({ pressed }) => [
                      styles.passBtn,
                      rotatingNostrKey && styles.btnDisabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    {rotatingNostrKey ? (
                      <ActivityIndicator size="small" color={Colors.inkPrimary} />
                    ) : (
                      <RefreshCw color={Colors.inkPrimary} size={13} strokeWidth={2} />
                    )}
                    <Text style={styles.passBtnText}>Rotate key</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setNostrModalVisible(false);
                      router.push('/(tabs)/brain');
                    }}
                    style={({ pressed }) => [styles.approveBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.approveBtnText}>Open Vault tab →</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>

        {/* =================================================================
            MODAL 4 — VISITOR PERSPECTIVE PRIVATE DECISION CARD (BISEOTING + RED-LINE TWIN)
           ================================================================= */}
        <Modal
          visible={Boolean(decisionModalCandidate && decisionModalLink)}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setDecisionModalCandidateKey(null)}
        >
          {decisionModalCandidate && decisionModalLink ? (() => {
            const modalFirst =
              decisionModalCandidate.name.split(/\s+/)[0] || decisionModalCandidate.name;
            const modalScore =
              decisionModalLink.matchScore ??
              resolveScoreBreakdown(decisionModalPreMatch)?.overall ??
              Math.max(1, Math.min(100, Math.round(decisionModalCandidate.matchPct || 84)));
            const modalHighlights =
              decisionModalLink.sharedHighlights && decisionModalLink.sharedHighlights.length > 0
                ? decisionModalLink.sharedHighlights.slice(0, 3)
                : buildSharedHighlights(
                    decisionModalCandidate,
                    decisionModalPreMatch,
                    decisionModalLink.intent || activeIntentText,
                  );
            const modalAnswer = testAskAnswersByLinkId[decisionModalLink.id];
            const modalLinkCopied = copiedId === `modal_link_${decisionModalLink.id}`;

            return (
              <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
                <View style={styles.modalHeader}>
                  <View style={styles.flex1}>
                    <Text style={styles.decisionModalEyebrow}>
                      Private Match Card · {modalFirst}&apos;s Perspective
                    </Text>
                    <Text style={styles.modalTitle}>Meet {inviterDisplayName}?</Text>
                    <Text style={styles.modalSubtitle}>
                      Double opt-in · Contact details stay hidden unless you also say yes
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setDecisionModalCandidateKey(null)}
                    style={({ pressed }) => [styles.modalCloseBtn, pressed && styles.pressed]}
                    accessibilityLabel="Close decision card preview"
                  >
                    <X color={Colors.inkPrimary} size={17} strokeWidth={2.2} />
                  </Pressable>
                </View>

                <KeyboardAvoidingView
                  style={styles.flex1}
                  behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                  <ScrollView
                    style={styles.flex1}
                    contentContainerStyle={styles.modalListContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                  >
                    {/* Top Match Score + 2–3 Core Consensus Highlights */}
                    <View style={styles.decisionHeroCard}>
                      <View style={styles.decisionHeroTopRow}>
                        <View style={styles.decisionScoreBadge}>
                          <Text style={styles.decisionScoreText}>
                            {modalScore} / 100 Match
                          </Text>
                        </View>
                        <View style={styles.decisionPrivatePill}>
                          <Lock color={Colors.inkSecondary} size={11} strokeWidth={2.1} />
                          <Text style={styles.decisionPrivatePillText}>Invite-only</Text>
                        </View>
                      </View>

                      <Text style={styles.decisionHeroSummary}>
                        {inviterDisplayName} ({mind.role}) would like to meet you. Both AI Twins
                        found clear overlap before reaching out:
                      </Text>

                      <View style={styles.decisionHighlightsList}>
                        {modalHighlights.map((point, idx) => (
                          <View
                            key={`${decisionModalLink.id}_hl_${idx}`}
                            style={styles.bulletRow}
                          >
                            <View style={styles.decisionHighlightDot} />
                            <Text style={styles.decisionHighlightText}>{point}</Text>
                          </View>
                        ))}
                      </View>

                      {/* Real Counterparty Decision Buttons */}
                      <View style={styles.decisionCtaStack}>
                        <Pressable
                          onPress={() =>
                            handleCounterpartyDecision(
                              decisionModalCandidate,
                              decisionModalLink,
                              decisionModalPreMatch,
                              'accepted',
                            )
                          }
                          disabled={Boolean(respondingDecision)}
                          style={({ pressed }) => [
                            styles.decisionAcceptBtn,
                            Boolean(respondingDecision) && styles.btnDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          {respondingDecision === 'accepted' ? (
                            <ActivityIndicator size="small" color={Colors.ctaInk} />
                          ) : (
                            <Check color={Colors.ctaInk} size={15} strokeWidth={2.5} />
                          )}
                          <Text style={styles.decisionAcceptBtnText}>
                            Yes, I&apos;d like to meet {inviterDisplayName}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() =>
                            handleCounterpartyDecision(
                              decisionModalCandidate,
                              decisionModalLink,
                              decisionModalPreMatch,
                              'declined',
                            )
                          }
                          disabled={Boolean(respondingDecision)}
                          style={({ pressed }) => [
                            styles.decisionDeclineBtn,
                            Boolean(respondingDecision) && styles.btnDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          {respondingDecision === 'declined' ? (
                            <ActivityIndicator size="small" color={Colors.inkSecondary} />
                          ) : null}
                          <Text style={styles.decisionDeclineBtnText}>Pass politely</Text>
                        </Pressable>
                      </View>

                      <Text style={styles.decisionPrivacyFoot}>
                        Saying yes triggers a brief double-CC warm intro and unlocks a private
                        Voice Room for both of you.
                      </Text>
                    </View>

                    {/* Optional AI Twin Red-Line Q&A */}
                    <View style={styles.decisionTwinQaCard}>
                      <View style={styles.decisionQaHeader}>
                        <ShieldCheck color={Colors.signalLive} size={14} strokeWidth={2.2} />
                        <Text style={styles.decisionQaTitle}>
                          Optional · Ask {twinName} before deciding
                        </Text>
                      </View>
                      <Text style={styles.decisionQaSubtitle}>
                        Answers strictly from {inviterDisplayName}&apos;s approved brief.
                        Valuation, pricing, and binding commitments are escalated privately.
                      </Text>

                      <View style={styles.testAskInputRow}>
                        <TextInput
                          value={testAskDraft}
                          onChangeText={setTestAskDraft}
                          onSubmitEditing={() => handleTestAskReceptionTwin(decisionModalLink)}
                          placeholder={`Ask ${twinName} a quick question as ${modalFirst}…`}
                          placeholderTextColor={Colors.inkTertiary}
                          style={styles.testAskInput}
                        />
                        <Pressable
                          onPress={() => handleTestAskReceptionTwin(decisionModalLink)}
                          disabled={!testAskDraft.trim() || testAskLoading}
                          style={({ pressed }) => [
                            styles.testAskSendBtn,
                            (!testAskDraft.trim() || testAskLoading) && styles.btnDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          {testAskLoading ? (
                            <ActivityIndicator size="small" color={Colors.ctaInk} />
                          ) : (
                            <Send color={Colors.ctaInk} size={12.5} strokeWidth={2.1} />
                          )}
                        </Pressable>
                      </View>

                      {modalAnswer ? (
                        <View
                          style={[
                            styles.receptionAnswerBox,
                            modalAnswer.escalatedToOwner &&
                              styles.receptionAnswerBoxGuardrail,
                          ]}
                        >
                          <View style={styles.receptionAnswerHead}>
                            {modalAnswer.escalatedToOwner ? (
                              <ShieldAlert
                                color={Colors.signalDanger}
                                size={12.5}
                                strokeWidth={2.2}
                              />
                            ) : (
                              <ShieldCheck
                                color={Colors.signalLive}
                                size={12.5}
                                strokeWidth={2.2}
                              />
                            )}
                            <Text
                              style={[
                                styles.receptionAnswerTag,
                                modalAnswer.escalatedToOwner &&
                                  styles.receptionAnswerTagGuardrail,
                              ]}
                            >
                              {modalAnswer.escalatedToOwner
                                ? `Red-line guardrail · Escalated to ${inviterDisplayName}`
                                : 'From approved brief'}
                            </Text>
                          </View>
                          <Text style={styles.receptionAnswerBody}>{modalAnswer.reply}</Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Private Link Controls */}
                    <View style={styles.decisionLinkFooterCard}>
                      <Text style={styles.receptionUrlText} numberOfLines={1}>
                        {decisionModalLink.url}
                      </Text>
                      <View style={styles.receptionUrlActions}>
                        <Pressable
                          onPress={() =>
                            markCopied(
                              `modal_link_${decisionModalLink.id}`,
                              decisionModalLink.url,
                            )
                          }
                          style={({ pressed }) => [styles.copyMiniBtn, pressed && styles.pressed]}
                        >
                          <Text
                            style={[
                              styles.copyMiniBtnText,
                              modalLinkCopied && styles.copyMiniBtnTextDone,
                            ]}
                          >
                            {modalLinkCopied ? 'Copied' : 'Copy'}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            Share.share({
                              title: `Private match card for ${modalFirst}`,
                              message: `Hi ${modalFirst} — here is a private match card where you can review our overlap and decide privately: ${decisionModalLink.url}`,
                            }).catch(() => {});
                          }}
                          style={({ pressed }) => [styles.copyMiniBtn, pressed && styles.pressed]}
                        >
                          <Text style={styles.copyMiniBtnText}>Share</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            handleRevokeReceptionLink(decisionModalLink.id);
                            setDecisionModalCandidateKey(null);
                          }}
                          style={({ pressed }) => [
                            styles.revokeMiniBtn,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.revokeMiniBtnText}>Turn off</Text>
                        </Pressable>
                      </View>
                    </View>
                  </ScrollView>
                </KeyboardAvoidingView>
              </SafeAreaView>
            );
          })() : null}
        </Modal>
        {/* =================================================================
            MODAL 5 — CENTERED CONFIRMATION: PRIVATE MATCH SENT (STEP 2 · WAITING)
           ================================================================= */}
        <Modal
          visible={Boolean(matchSentModalData)}
          animationType="fade"
          transparent
          onRequestClose={() => setMatchSentModalData(null)}
        >
          {matchSentModalData ? (() => {
            const { candidate: sentCand, link: sentLink, preMatch: sentPm } = matchSentModalData;
            const sentFirst = sentCand.name.split(/\s+/)[0] || sentCand.name;
            const isSentLinkCopied = copiedId === `sent_link_${sentLink.id}`;
            const myInitials = inviterDisplayName.slice(0, 2).toUpperCase();

            return (
              <View style={styles.sentModalBackdrop}>
                <Pressable
                  style={styles.sentModalScrimTap}
                  onPress={() => setMatchSentModalData(null)}
                  accessibilityLabel="Dismiss confirmation modal"
                />
                <View style={styles.sentModalCard}>
                  {/* Top Pill + Close Button */}
                  <View style={styles.sentModalTopRow}>
                    <View style={styles.sentModalStatusBadge}>
                      <Check color={Colors.signalLive} size={11.5} strokeWidth={2.7} />
                      <Text style={styles.sentModalStatusText}>
                        Private Match Sent · Double Opt-In
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setMatchSentModalData(null)}
                      style={({ pressed }) => [styles.sentModalCloseBtn, pressed && styles.pressed]}
                      accessibilityLabel="Close Private Match Sent dialog"
                    >
                      <X color={Colors.inkSecondary} size={15} strokeWidth={2.2} />
                    </Pressable>
                  </View>

                  {/* Title */}
                  <View style={styles.sentModalTitleBlock}>
                    <Text style={styles.sentModalTitle}>
                      Step 2 · Waiting on {sentFirst}
                    </Text>
                    <Text style={styles.sentModalSubtitle}>
                      {sentCand.role} · {sentCand.organization}
                    </Text>
                  </View>

                  {/* Two-Sided Avatar Connection Bridge */}
                  <View style={styles.sentAvatarBridgeRow}>
                    <View style={styles.sentAvatarCol}>
                      <View style={styles.sentAvatarYou}>
                        <Text style={styles.sentAvatarYouText}>{myInitials}</Text>
                        <View style={styles.sentAvatarBadgeDone}>
                          <Check color={Colors.ctaInk} size={9.5} strokeWidth={3} />
                        </View>
                      </View>
                      <Text style={styles.sentAvatarCaption}>You said yes</Text>
                    </View>

                    <View style={styles.sentBridgeCenter}>
                      <View style={styles.sentBridgeLine} />
                      <View style={styles.sentBridgeLockCircle}>
                        <Lock color={Colors.signalLive} size={12.5} strokeWidth={2.2} />
                      </View>
                      <View style={styles.sentBridgeLine} />
                    </View>

                    <View style={styles.sentAvatarCol}>
                      <View style={styles.sentAvatarPeer}>
                        {sentCand.avatarUrl ? (
                          <Image
                            source={{ uri: sentCand.avatarUrl }}
                            style={styles.sentAvatarPeerImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <Text style={styles.sentAvatarPeerText}>{sentCand.initials}</Text>
                        )}
                        <View style={styles.sentAvatarBadgeWaiting}>
                          <View style={styles.sentAvatarWaitingInnerDot} />
                        </View>
                      </View>
                      <Text style={styles.sentAvatarCaption} numberOfLines={1}>
                        {sentFirst} decides
                      </Text>
                    </View>
                  </View>

                  {/* 3-Step Visual Status Bar */}
                  <View style={styles.sentStepsStrip}>
                    <View style={[styles.sentStepPill, styles.sentStepPillDone]}>
                      <Text style={styles.sentStepTextDone} numberOfLines={1}>
                        ✓ 1. You said yes
                      </Text>
                    </View>
                    <Text style={styles.sentStepArrow}>→</Text>
                    <View style={[styles.sentStepPill, styles.sentStepPillWaiting]}>
                      <Text style={styles.sentStepTextWaiting} numberOfLines={1}>
                        ● 2. Waiting on {sentFirst}
                      </Text>
                    </View>
                    <Text style={styles.sentStepArrow}>→</Text>
                    <View style={styles.sentStepPill}>
                      <Text style={styles.sentStepTextPending} numberOfLines={1}>
                        3. Mutual CC Intro
                      </Text>
                    </View>
                  </View>

                  {/* Privacy Guarantee Box */}
                  <View style={styles.sentPrivacyBox}>
                    <ShieldCheck color={Colors.signalLive} size={14} strokeWidth={2.1} />
                    <Text style={styles.sentPrivacyText}>
                      Blind double opt-in active — your email and contact details stay private
                      until {sentFirst} also says yes.
                    </Text>
                  </View>

                  {/* 3 Immediate Action Buttons */}
                  <View style={styles.sentModalActions}>
                    <Pressable
                      onPress={() => {
                        setMatchSentModalData(null);
                        handleOpenDecisionCardPreview(sentCand, sentPm);
                      }}
                      style={({ pressed }) => [
                        styles.previewDecisionCardBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Sparkles color={Colors.ctaInk} size={13.5} strokeWidth={2.1} />
                      <Text style={styles.previewDecisionCardBtnText} numberOfLines={1}>
                        Preview {sentFirst}&apos;s decision card
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => markCopied(`sent_link_${sentLink.id}`, sentLink.url)}
                      style={({ pressed }) => [
                        styles.copyPrivateLinkBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      {isSentLinkCopied ? (
                        <Check color={Colors.signalLive} size={13} strokeWidth={2.5} />
                      ) : (
                        <Link2 color={Colors.inkPrimary} size={13} strokeWidth={2} />
                      )}
                      <Text
                        style={[
                          styles.copyPrivateLinkBtnText,
                          isSentLinkCopied && styles.copyMiniBtnTextDone,
                        ]}
                        numberOfLines={1}
                      >
                        {isSentLinkCopied
                          ? 'Copied private match link ✓'
                          : 'Copy private match link'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleReviewNextMatchFromModal(sentCand.key)}
                      style={({ pressed }) => [
                        styles.sentReviewNextBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.sentReviewNextBtnText}>Review next match →</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })() : null}
        </Modal>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bgCanvas,
  },
  safe: {
    flex: 1,
  },
  flex1: {
    flex: 1,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.985 }],
  },
  btnDisabled: {
    opacity: 0.48,
  },

  /* =================================================================
     MINIMAL HEADER (LokaChat + {twinName} | Ledger + Intros)
     ================================================================= */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: Colors.bgCanvas,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  brandPressable: {
    paddingVertical: 2,
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.55,
    color: Colors.inkPrimary,
  },
  twinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    maxWidth: 96,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: Colors.signalLive,
  },
  liveDotMuted: {
    backgroundColor: Colors.inkTertiary,
  },
  twinPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  headerActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.buttonLight,
  },
  headerActionPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  headerActionPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  headerActionPillTextActive: {
    color: Colors.ctaInk,
  },
  headerCountBadge: {
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4.5,
    borderRadius: 9,
    backgroundColor: Colors.signalLive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCountText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.ctaInk,
    fontVariant: ['tabular-nums'],
  },

  /* =================================================================
     STATE A — BOARDY HOME CANVAS + INTENT & AXIOM INTERVENTION
     ================================================================= */
  homeScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 24,
    gap: 24,
  },
  homeHeroBlock: {
    alignItems: 'center',
    paddingTop: 18,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  stackAvatarRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2.5,
    borderColor: Colors.bgCanvas,
    backgroundColor: Colors.surfaceActive,
    overflow: 'hidden',
    ...Shadows.card,
  },
  stackAvatarOverlap: {
    marginLeft: -10,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  homeHeadline: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.85,
    lineHeight: 34,
    color: Colors.inkPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  homeSubtitle: {
    fontSize: 13.5,
    lineHeight: 19.5,
    color: Colors.inkSecondary,
    textAlign: 'center',
    maxWidth: 328,
    marginBottom: 20,
  },
  homeSearchPill: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 18,
    paddingRight: 7,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    marginBottom: 14,
    ...Shadows.composer,
  },
  homeSearchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.inkPrimary,
    paddingVertical: 7,
  },
  clearBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  sendCircleBtnSm: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleBtnIdle: {
    backgroundColor: Colors.inkMuted,
    shadowOpacity: 0,
    elevation: 0,
  },
  promptChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 7,
    maxWidth: 368,
  },
  promptChip: {
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  promptChipSelected: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  promptChipText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  promptChipTextSelected: {
    color: Colors.ctaInk,
  },

  /* Leap 1 Cards */
  strategyHomeStack: {
    gap: 12,
  },
  calibrationToast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    alignSelf: 'center',
  },
  calibrationToastText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  strategyEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.65,
    color: Colors.inkTertiary,
  },
  intentCard: {
    padding: 15,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 8,
    ...Shadows.card,
  },
  intentCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  confidencePill: {
    paddingHorizontal: 8.5,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  confidencePillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  intentObjectiveText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: Colors.inkPrimary,
  },
  intentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  intentArchetypeText: {
    flex: 1,
    fontSize: 12,
    color: Colors.inkSecondary,
  },
  interventionCard: {
    padding: 16,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 12,
    ...Shadows.card,
  },
  interventionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  interventionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: Colors.inkPrimary,
  },
  fourLinesStack: {
    gap: 8.5,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  axiomLine: {
    gap: 2,
  },
  axiomLineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: Colors.inkTertiary,
  },
  axiomLineBody: {
    fontSize: 13,
    lineHeight: 18.5,
    color: Colors.inkPrimary,
  },
  calibrationBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  calBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8.5,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  calBtnAccepted: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  calBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  calBtnTextAccepted: {
    color: Colors.signalLive,
  },
  launchCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  trialBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trialBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  precisionTop3Btn: {
    width: '100%',
    height: 44,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  precisionTop3BtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  homeTrustFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
  homeTrustText: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
    letterSpacing: -0.1,
  },

  /* =================================================================
     STATE B — RESULTS (PRECISION TOP 3 + PLAYBOOKS + RECEPTION LINK)
     ================================================================= */
  resultsScrollContent: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 24,
    gap: 9,
  },
  userBubbleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '86%',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  userBubbleText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 19.5,
    color: Colors.ctaInk,
  },
  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  stepperItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderRadius: Radii.pill,
  },
  stepperItemActive: {
    backgroundColor: Colors.bgScreen,
  },
  stepperItemDone: {
    backgroundColor: Colors.signalLiveBg,
  },
  stepperText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  stepperTextActive: {
    color: Colors.inkPrimary,
  },
  stepperTextDone: {
    color: Colors.signalLive,
  },
  stepperSep: {
    fontSize: 11,
    color: Colors.inkMuted,
  },

  /* Hero Rehearsal & Playbook Card */
  loungeCard: {
    padding: 12,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 9,
    ...Shadows.card,
  },
  loungeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  loungeTitleCol: {
    flex: 1,
    gap: 2,
  },
  loungeTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  loungeLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: Colors.signalLive,
  },
  loungeTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.25,
    color: Colors.inkPrimary,
  },
  loungeSubtitleNote: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
    paddingLeft: 14,
  },
  liveAiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8.5,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  liveAiBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  groundedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8.5,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  groundedBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  loungeTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 1,
  },
  loungeMiniTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  loungeMiniTabActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  loungeMiniTabName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
    maxWidth: 108,
  },
  loungeMiniTabNameActive: {
    color: Colors.ctaInk,
  },
  loungeMiniTabScore: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  loungeMiniTabScoreActive: {
    color: 'rgba(255, 255, 255, 0.86)',
  },
  loungeMiniTabScoreLive: {
    color: Colors.signalLive,
  },
  faceOffBox: {
    padding: 11,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 7,
  },
  faceOffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  faceOffTwinChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  faceOffMyAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOffMyAvatarText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  faceOffPeerAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  faceOffPeerAvatarText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  faceOffChipMeta: {
    flex: 1,
    gap: 1,
  },
  faceOffTwinName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  faceOffTwinRole: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  faceOffBridge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOffBridgeArrows: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  faceOffSubline: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
    paddingTop: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },

  /* Fit × Path × Timing Multiplicative Strip */
  fptStrip: {
    padding: 12,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 8,
  },
  fptHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fptEquation: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  fptProductPill: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  fptProductText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  fptEvidenceStack: {
    gap: 4.5,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  fptEvidenceRow: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkSecondary,
  },
  fptEvidenceKey: {
    fontWeight: '700',
    color: Colors.inkPrimary,
  },

  /* Playbooks vs 4-Round Rehearsal Segmented Toggle */
  modeSegmentWrap: {
    flexDirection: 'row',
    padding: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  modeSegmentBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSegmentBtnActive: {
    backgroundColor: Colors.bgChassis,
    ...Shadows.segmentThumb,
  },
  modeSegmentText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  modeSegmentTextActive: {
    color: Colors.inkPrimary,
  },

  /* Playbook Cards */
  playbooksSection: {
    gap: 10,
  },
  playbookSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  playbookSortLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  playbookSortPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sortPill: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sortPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  sortPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  sortPillTextActive: {
    color: Colors.ctaInk,
  },
  playbooksList: {
    gap: 10,
  },
  playbookCard: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 9,
  },
  playbookCardLocked: {
    borderColor: Colors.signalLiveBorder,
    backgroundColor: Colors.bgChassis,
  },
  playbookCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  playbookTitleWrap: {
    flex: 1,
    gap: 2,
  },
  playbookTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.inkPrimary,
    letterSpacing: -0.2,
  },
  playbookChannelTag: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  probBadge: {
    paddingHorizontal: 8.5,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
    maxWidth: 160,
  },
  probBadgeGrounded: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  probBadgeUncertain: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
  },
  probBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  probBadgeTextUncertain: {
    color: Colors.inkSecondary,
  },
  playbookMetaStack: {
    gap: 4,
  },
  playbookMetaLine: {
    fontSize: 12.5,
    lineHeight: 17.5,
    color: Colors.inkSecondary,
  },
  playbookMetaKey: {
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  skeletonBox: {
    padding: 10.5,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 6,
  },
  skeletonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skeletonLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  copyMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  copyMiniBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  copyMiniBtnTextDone: {
    color: Colors.signalLive,
  },
  skeletonText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkPrimary,
  },
  lockBetBtn: {
    height: 41,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    ...Shadows.buttonDark,
  },
  lockBetBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  betLockedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  viewLedgerLink: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },

  /* 4-Round Rehearsal Bubbles — Compact & Glanceable */
  loungeChatSection: {
    gap: 6,
  },
  loungeChatLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  loungeChatLoadingText: {
    fontSize: 12,
    color: Colors.inkSecondary,
    flexShrink: 1,
  },
  loungeBubblesList: {
    gap: 5,
  },
  loungeBubble: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 2,
  },
  loungeBubbleMine: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderSubtle,
    marginRight: 10,
  },
  loungeBubblePeer: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.signalLiveBorder,
    marginLeft: 10,
  },
  loungeBubbleSpeaker: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.inkTertiary,
  },
  loungeBubbleSpeakerPeer: {
    color: Colors.signalLive,
  },
  loungeBubbleText: {
    fontSize: 12,
    lineHeight: 16.5,
    color: Colors.inkPrimary,
  },
  scorecardBox: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 11,
  },
  scorecardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scorecardHeroGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scorecardBigWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scorecardBigNum: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.7,
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  scorecardBigDenom: {
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.inkTertiary,
  },
  verdictPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  verdictPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  bestViaText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  dimGridRows: {
    gap: 9,
  },
  dimPairRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dimCell: {
    flex: 1,
    gap: 4,
  },
  dimLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dimLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  dimVal: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  dimTrack: {
    height: 4.5,
    borderRadius: 99,
    backgroundColor: Colors.surfaceActive,
    overflow: 'hidden',
  },
  dimFill: {
    height: '100%',
    borderRadius: 99,
  },
  whyMeetBlock: {
    gap: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  whyMeetLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: Colors.inkTertiary,
  },
  whyMeetBody: {
    fontSize: 12.5,
    lineHeight: 18.5,
    color: Colors.inkPrimary,
  },

  /* Unlocked Warm Intro + Invite-Only Reception Link */
  loungeUnlockedBox: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    gap: 9,
  },
  receptionCard: {
    marginTop: 4,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 9,
  },
  receptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  receptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  receptionDesc: {
    fontSize: 12,
    lineHeight: 17.5,
    color: Colors.inkSecondary,
  },
  receptionCtaBtn: {
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  receptionCtaBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  linkStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  linkStatusBadgeRevoked: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  linkStatusText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  linkStatusTextRevoked: {
    color: Colors.signalDanger,
  },
  receptionUrlBox: {
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 8,
  },
  receptionUrlText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  receptionUrlActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  revokeMiniBtn: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  revokeMiniBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
  testAskWrap: {
    gap: 7,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  testAskLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  testAskQuickChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  testAskChip: {
    paddingHorizontal: 9.5,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  testAskChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  testAskChipDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9.5,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  testAskChipDangerText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
  testAskInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  testAskInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    fontSize: 12.5,
    color: Colors.inkPrimary,
  },
  testAskSendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receptionAnswerBox: {
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    gap: 5,
  },
  receptionAnswerBoxGuardrail: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  receptionAnswerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  receptionAnswerTag: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  receptionAnswerTagGuardrail: {
    color: Colors.signalDanger,
  },
  receptionAnswerBody: {
    fontSize: 12,
    lineHeight: 17.5,
    color: Colors.inkPrimary,
  },

  /* Collapsed Full Pool */
  matchesSection: {
    gap: 9,
  },
  poolToggleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.buttonLight,
  },
  poolToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  personRowInLounge: {
    backgroundColor: Colors.bgScreen,
  },
  provenanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 2,
  },
  provenanceLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  provenanceDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: Colors.inkTertiary,
  },
  provenanceDotLive: {
    backgroundColor: Colors.signalLive,
  },
  provenanceText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  preScreenLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
  },
  preScreenLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  scoutingCard: {
    padding: 24,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    gap: 9,
    ...Shadows.card,
  },
  scoutingCardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  scoutingCardBody: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkSecondary,
    textAlign: 'center',
  },

  /* Pure White Rounded People Card */
  resultsCard: {
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    overflow: 'hidden',
    ...Shadows.card,
  },
  personRowWrap: {
    backgroundColor: Colors.bgChassis,
  },
  personRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  personSummaryTap: {
    paddingHorizontal: 15,
    paddingVertical: 14,
    gap: 9,
  },
  personRowPressed: {
    backgroundColor: Colors.bgScreen,
  },
  personTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar46: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontSize: 14.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  personMetaCol: {
    flex: 1,
    gap: 2,
  },
  personNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  personName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: Colors.inkPrimary,
  },
  personRoleText: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
  },
  warmSignalText: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
    marginTop: 1,
  },
  personBioText: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkSecondary,
  },
  emeraldCuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  emeraldCueText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  scoreCuePill: {
    paddingHorizontal: 8.5,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  scoreCueText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  inlineDrawer: {
    paddingHorizontal: 15,
    paddingBottom: 15,
    paddingTop: 2,
  },
  obsidianFullBtn: {
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    ...Shadows.buttonDark,
  },
  obsidianFullBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  decisionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 4,
  },
  passBtn: {
    paddingHorizontal: 14,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  approveBtn: {
    flex: 1,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  approveBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  approvedWarmTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reachActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  reachPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5.5,
    paddingHorizontal: 12,
    paddingVertical: 7.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  reachPillReady: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
  },
  reachPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  callDarkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5.5,
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  callDarkPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  stickyFollowUpBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: Colors.bgCanvas,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  followUpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.composer,
  },
  followUpInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.inkPrimary,
    paddingVertical: 6,
  },

  /* =================================================================
     STATE C — LEDGER VIEW (Metrics, Locked Bets, Materials, Links)
     ================================================================= */
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricTile: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  calibrationSubline: {
    fontSize: 12,
    color: Colors.inkSecondary,
  },
  ledgerSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingTop: 4,
  },
  ledgerSectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    letterSpacing: -0.2,
  },
  immutableBox: {
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 5,
  },
  immutableProbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  immutableProbText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  recordOutcomeBtn: {
    height: 39,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordOutcomeBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  outcomeSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  outcomeResultPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  outcomeResultPillGood: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  outcomeResultPillNeutral: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderSubtle,
  },
  outcomeResultText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  outcomeResultTextGood: {
    color: Colors.signalLive,
  },
  editOutcomeLink: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  outcomeEditor: {
    gap: 8,
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  outcomeEditorLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.55,
    color: Colors.inkTertiary,
    marginTop: 2,
  },
  outcomeChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  outcomeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  outcomeChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  outcomeChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  outcomeChipTextActive: {
    color: Colors.ctaInk,
  },
  addSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  addSmallBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  materialInput: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    fontSize: 13,
    color: Colors.inkPrimary,
  },
  materialInputMultiline: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  materialRow: {
    padding: 14,
    gap: 5,
  },
  materialRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  materialRowTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  materialRowBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  materialTogglePill: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  materialTogglePillOn: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  materialToggleText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  materialToggleTextOn: {
    color: Colors.signalLive,
  },
  revokeKillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5.5,
    paddingHorizontal: 12,
    paddingVertical: 7.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  revokeKillBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
  revokedNoteText: {
    fontSize: 12,
    color: Colors.inkTertiary,
  },

  /* =================================================================
     STATE D — CLEAN INTROS VIEW & SHARED CARDS
     ================================================================= */
  introsScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 13,
  },
  introsToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  introsTabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  introsTabPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  introsTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  introsTabTextActive: {
    color: Colors.ctaInk,
  },
  introsTabCount: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  introsTabCountActive: {
    color: 'rgba(255, 255, 255, 0.78)',
  },
  cardsStack: {
    gap: 12,
  },
  editorialCard: {
    padding: 15,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 11,
    ...Shadows.card,
  },
  editorialCardHighlighted: {
    borderColor: Colors.signalLiveBorder,
  },
  chemistryBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  chemistryScore: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chemistryDenom: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  chemistryEyebrow: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.signalLive,
    marginTop: 7.5,
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkPrimary,
  },
  transcriptToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  transcriptToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  transcriptList: {
    gap: 7,
  },
  transcriptBubble: {
    padding: 11,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 3,
  },
  transcriptBubbleMine: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderSubtle,
  },
  transcriptBubblePeer: {
    backgroundColor: Colors.bgCanvas,
    borderColor: Colors.borderSubtle,
  },
  transcriptSpeaker: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  transcriptBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkPrimary,
  },
  synergyPanel: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 7,
  },
  warmIntroBox: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 5,
  },
  warmIntroSubject: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  warmIntroBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  errorBanner: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  errorBannerText: {
    fontSize: 12.5,
    color: Colors.signalDanger,
    fontWeight: '500',
  },
  apiPromptCard: {
    padding: 18,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
    ...Shadows.card,
  },
  apiPromptCardCompact: {
    padding: 15,
  },
  apiPromptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  apiPromptIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  apiPromptTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  apiPromptBody: {
    fontSize: 12.5,
    lineHeight: 18.5,
    color: Colors.inkSecondary,
  },
  emptyCard: {
    padding: 24,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    gap: 10,
    ...Shadows.card,
  },
  emptyIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCardTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  emptyCardBody: {
    fontSize: 13,
    lineHeight: 19.5,
    color: Colors.inkSecondary,
    textAlign: 'center',
  },
  obsidianPillBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  obsidianPillBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },

  /* Simplified Consumer UI Additions */
  goalCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.25,
    color: Colors.inkPrimary,
  },
  goalHeaderLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goalHeaderAction: {
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  goalHeaderActionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  goalHeaderDot: {
    fontSize: 12,
    color: Colors.inkTertiary,
  },
  goalLinesStack: {
    gap: 7,
    paddingVertical: 4,
  },
  goalLineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  goalLineLabel: {
    width: 78,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkTertiary,
    lineHeight: 18,
  },
  goalLineValue: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.5,
    color: Colors.inkPrimary,
    fontWeight: '500',
  },
  tipSentenceText: {
    fontSize: 13.5,
    lineHeight: 19.5,
    fontWeight: '500',
    color: Colors.inkPrimary,
  },
  tipTradeoffText: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkTertiary,
  },
  privatePrepLabel: {
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  loungeAvatarTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 6,
    paddingRight: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  tabAvatarCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tabAvatarCircleActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  tabAvatarInitials: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  tabAvatarInitialsActive: {
    color: Colors.ctaInk,
  },
  whyPersonBox: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  whyPersonText: {
    fontSize: 13,
    lineHeight: 18.5,
    color: Colors.inkSecondary,
  },
  whyPersonLead: {
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  approachTradeoffLine: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkTertiary,
  },
  previewTakeawayBox: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  viewPersonPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  viewPersonPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  trackerApproachBox: {
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 3,
  },
  trackerCheckinText: {
    fontSize: 12,
    color: Colors.inkTertiary,
  },
  materialEditStack: {
    gap: 8,
  },
  materialRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  materialEditLinkBtn: {
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  materialEditLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },

  /* =================================================================
     HOME SEARCH FIND CTA & STUDIO CAPABILITIES QUICK BAR
     ================================================================= */
  homeFindBtn: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  homeFindBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ctaInk,
    letterSpacing: -0.15,
  },
  studioQuickBar: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 7,
    paddingVertical: 2,
  },
  studioCapPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.buttonLight,
  },
  studioCapPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
    letterSpacing: -0.1,
  },

  /* =================================================================
     WARM GRAY 5-CHANNEL SCAN CARD (AUTO-UNMOUNTS AFTER MATCH)
     ================================================================= */
  huntScanCard: {
    backgroundColor: Colors.surfaceActive,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: 16,
    gap: 12,
  },
  huntScanHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  huntScanTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  huntScanPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#6B6A65',
  },
  huntScanTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#4E4D48',
    letterSpacing: -0.2,
  },
  huntScanCounterPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: '#E7E5DD',
  },
  huntScanCounterText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B6A65',
    fontVariant: ['tabular-nums'],
  },
  huntScanList: {
    gap: 6,
  },
  huntScanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.md,
  },
  huntScanRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
  },
  huntScanRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  huntScanDoneDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E3E1D9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  huntScanActiveDot: {
    width: 10,
    height: 10,
    marginHorizontal: 3,
    borderRadius: 5,
    backgroundColor: '#6B6A65',
  },
  huntScanPendingDot: {
    width: 8,
    height: 8,
    marginHorizontal: 4,
    borderRadius: 4,
    backgroundColor: '#CFCDBE',
  },
  huntScanChannelLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#86857E',
  },
  huntScanChannelLabelActive: {
    fontWeight: '600',
    color: '#4A4944',
  },
  huntScanChannelLabelDone: {
    color: '#6B6A65',
  },
  huntScanChannelDetail: {
    fontSize: 11.5,
    color: '#6B6A65',
    marginTop: 1,
  },
  huntScanTag: {
    paddingHorizontal: 7.5,
    paddingVertical: 2.5,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(107, 106, 101, 0.08)',
  },
  huntScanTagDone: {
    backgroundColor: 'rgba(107, 106, 101, 0.14)',
  },
  huntScanTagActive: {
    backgroundColor: '#E3E1D9',
  },
  huntScanTagText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#6B6A65',
  },
  huntScanTagTextActive: {
    color: '#4A4944',
  },
  huntScanProgressTrack: {
    height: 4,
    borderRadius: 99,
    backgroundColor: '#E2E0D8',
    overflow: 'hidden',
  },
  huntScanProgressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: '#6B6A65',
  },

  /* =================================================================
     TWIN LOUNGE — 100-PT CONSUMER SCORE CARD & 4-ROUND CHAT
     ================================================================= */
  loungeHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tabMiniScore: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  tabMiniScoreActive: {
    color: 'rgba(255, 255, 255, 0.78)',
  },
  scoreCard: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 11,
  },
  scoreCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scoreHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    flexWrap: 'wrap',
  },
  scorePrimaryNum: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.inkPrimary,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  scoreOutOf: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
    marginRight: 4,
  },
  scoreVerdictPill: {
    paddingHorizontal: 8.5,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  scoreVerdictText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  scoreSubCaption: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.inkTertiary,
  },
  scoreBarsStack: {
    gap: 7,
  },
  scoreBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scoreBarLabel: {
    width: 76,
    fontSize: 12,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  scoreBarTrack: {
    flex: 1,
    height: 5,
    borderRadius: 99,
    backgroundColor: '#EAE8E1',
    overflow: 'hidden',
  },
  scoreBarFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: Colors.inkPrimary,
  },
  scoreBarFillStrong: {
    backgroundColor: Colors.signalLive,
  },
  scoreBarValue: {
    width: 24,
    textAlign: 'right',
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  loungeBubbleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  loungeRoundTag: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  keyTakeawayLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },

  /* =================================================================
     3-STEP DOUBLE OPT-IN & WARM INTRO TOOLKIT
     ================================================================= */
  doubleOptInBox: {
    marginTop: 2,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 8,
  },
  optInStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  optInStepPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  optInStepPillActive: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderActive,
  },
  optInStepPillDone: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  optInStepText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  optInStepTextActive: {
    color: Colors.inkPrimary,
  },
  optInStepTextDone: {
    color: Colors.signalLive,
  },
  optInStepArrow: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  optInDecisionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optInPrimaryBtn: {
    flex: 1,
    paddingVertical: 12.5,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  optInPrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.ctaInk,
    letterSpacing: -0.15,
  },
  optInPassBtn: {
    paddingVertical: 12.5,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optInPassBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  biseotingStep1Wrap: {
    gap: 8,
  },
  privacyNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 2,
  },
  privacyNoticeText: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
    textAlign: 'center',
  },
  waitingCalmCard: {
    padding: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
  },
  waitingCalmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  waitingCalmDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.signalAmber,
  },
  waitingDeclinedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.signalDanger,
  },
  waitingCalmTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    letterSpacing: -0.15,
  },
  waitingCalmSubtext: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  waitingCalmActionsCol: {
    gap: 8,
    paddingTop: 2,
  },
  previewDecisionCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11.5,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  previewDecisionCardBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  copyPrivateLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10.5,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  copyPrivateLinkBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  boardyCcCard: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 7,
  },
  boardyCcMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  boardyCcToWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  boardyCcToLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  boardyCcTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  boardyCcTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  boardyCcSubject: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    letterSpacing: -0.15,
  },
  boardyCcBody: {
    fontSize: 12.5,
    lineHeight: 18.5,
    color: Colors.inkSecondary,
  },
  decisionModalEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: Colors.signalLive,
    marginBottom: 2,
  },
  decisionHeroCard: {
    padding: 16,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 13,
    ...Shadows.card,
  },
  decisionHeroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  decisionScoreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  decisionScoreText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  decisionPrivatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  decisionPrivatePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  decisionHeroSummary: {
    fontSize: 13.5,
    lineHeight: 19.5,
    color: Colors.inkPrimary,
    fontWeight: '500',
  },
  decisionHighlightsList: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 8,
  },
  decisionHighlightDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.signalLive,
    marginTop: 6,
  },
  decisionHighlightText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.5,
    color: Colors.inkPrimary,
  },
  decisionCtaStack: {
    gap: 8,
    paddingTop: 2,
  },
  decisionAcceptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13.5,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  decisionAcceptBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  decisionDeclineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  decisionDeclineBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  decisionPrivacyFoot: {
    fontSize: 11.5,
    lineHeight: 16.5,
    color: Colors.inkTertiary,
    textAlign: 'center',
  },
  decisionTwinQaCard: {
    padding: 15,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
  },
  decisionQaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  decisionQaTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  decisionQaSubtitle: {
    fontSize: 12,
    lineHeight: 17.5,
    color: Colors.inkSecondary,
  },
  decisionLinkFooterCard: {
    padding: 12,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 8,
  },
  waitingToolkitStack: {
    gap: 10,
  },
  waitingStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  waitingStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: '#F2F1EC',
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  waitingStatusPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#5B5A55',
  },
  warmDraftPreviewBox: {
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  invitePageActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  inviteActionPillDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  inviteActionPillDarkText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  markAgreedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11.5,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  markAgreedBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  mutualMatchStack: {
    gap: 10,
  },
  mutualBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  mutualBannerText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  mutualActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  joinVoicePrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12.5,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  joinVoicePrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  emailIntroSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12.5,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  emailIntroSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },

  /* =================================================================
     STUDIO CAPABILITY MODALS (46 EXPERTS · TWIN MEMORY · NOSTR E2E)
     ================================================================= */
  modalRoot: {
    flex: 1,
    backgroundColor: Colors.bgCanvas,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.45,
    color: Colors.inkPrimary,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.inkSecondary,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 18,
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.inkPrimary,
    paddingVertical: 2,
  },
  modalFilterScroll: {
    maxHeight: 40,
    marginBottom: 10,
  },
  modalFilterRow: {
    paddingHorizontal: 18,
    gap: 7,
    alignItems: 'center',
  },
  modalFilterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  modalFilterPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  modalFilterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  modalFilterPillTextActive: {
    color: Colors.ctaInk,
  },
  modalListContent: {
    paddingHorizontal: 18,
    paddingBottom: 30,
    gap: 10,
  },
  expertRowCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.card,
  },
  expertAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceActive,
    overflow: 'hidden',
  },
  expertMetaCol: {
    flex: 1,
    gap: 3,
  },
  expertTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  expertName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  expertVoiceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  expertVoiceBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  expertRole: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  expertTagline: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkTertiary,
  },
  memoryComposerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 18,
    marginBottom: 14,
    paddingLeft: 14,
    paddingRight: 7,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  memoryComposerInput: {
    flex: 1,
    fontSize: 13.5,
    color: Colors.inkPrimary,
    paddingVertical: 6,
  },
  memoryAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  memoryAddBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  memoryContextCard: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  memorySectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: Colors.inkTertiary,
  },
  memoryFocusText: {
    fontSize: 13,
    lineHeight: 18.5,
    color: Colors.inkPrimary,
  },
  memorySectionHeading: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
    marginTop: 4,
  },
  memoryItemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  memoryItemDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.signalLive,
    marginTop: 6,
  },
  memoryItemText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: Colors.inkPrimary,
  },
  memoryRemoveBtn: {
    padding: 4,
  },
  nostrHeroCard: {
    padding: 16,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 12,
    ...Shadows.card,
  },
  nostrStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  nostrStatusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  nostrFieldLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  nostrKeyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  nostrKeyText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  nostrMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  nostrMetaTile: {
    width: '48%',
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 3,
  },
  nostrMetaLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  nostrMetaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  nostrActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },

  /* =================================================================
     4-STEP LINEAR FLOW STEPPER + HOME PREVIEW + STEP 2 INTENT CARD
     ================================================================= */
  homeFlowPreviewPill: {
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    maxWidth: '100%',
  },
  homeFlowPreviewText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: Colors.inkTertiary,
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  homeFlowPreviewCurrent: {
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  homeBottomDock: {
    gap: 12,
    paddingTop: 8,
  },
  flowStepperShell: {
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingVertical: 5,
    paddingHorizontal: 6,
    ...Shadows.buttonLight,
  },
  flowStepperContent: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  flowStepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  flowStepPillDone: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  flowStepPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  flowStepText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
    letterSpacing: -0.1,
  },
  flowStepTextDone: {
    color: Colors.signalLive,
  },
  flowStepTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
  flowStepArrow: {
    fontSize: 10.5,
    color: Colors.inkMuted,
  },
  intentStepScrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 13,
  },
  intentCardHeaderBlock: {
    gap: 4,
  },
  intentStepCardTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.35,
    color: Colors.inkPrimary,
  },
  intentStepCardExplain: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  intentAskContextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8.5,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  intentAskContextLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: Colors.inkTertiary,
  },
  intentAskContextValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  inlineEditWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  inlineEditInput: {
    flex: 1,
    fontSize: 13.5,
    color: Colors.inkPrimary,
    paddingVertical: 6,
  },
  inlineEditSaveBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  inlineEditSaveBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  intentSpecBox: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 9,
  },
  intentSpecDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.borderSubtle,
  },
  intentApproachCol: {
    flex: 1,
    gap: 5,
  },
  intentAppliedInlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  intentAppliedInlineText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  calBtnCompact: {
    paddingVertical: 8.5,
    paddingHorizontal: 13,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intentConfirmStack: {
    gap: 10,
    paddingTop: 4,
  },
  intentConfirmPrimaryBtn: {
    width: '100%',
    height: 52,
    paddingHorizontal: 20,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  intentConfirmPrimaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: Colors.ctaInk,
  },
  intentBackAskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    alignSelf: 'center',
  },
  intentBackAskBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  // Live Intent Strip (Results Top Non-Blocking Criteria Bar)
  liveIntentShell: {
    backgroundColor: Colors.bgChassis,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 10,
    ...Shadows.buttonLight,
  },
  liveIntentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  liveIntentSummaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  liveIntentDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.signalLive,
    flexShrink: 0,
  },
  liveIntentSummaryText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  liveIntentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  liveIntentTipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalAmberBg,
    borderWidth: 1,
    borderColor: Colors.signalAmberBorder,
  },
  liveIntentTipDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    backgroundColor: Colors.signalAmber,
  },
  liveIntentTipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.signalAmber,
  },
  liveIntentAppliedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  liveIntentAppliedText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  liveIntentRefineBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  liveIntentRefineBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  liveIntentRefineText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  liveIntentRefineTextActive: {
    color: Colors.ctaInk,
  },
  liveIntentTrialBtn: {
    paddingHorizontal: 8.5,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  liveIntentTrialText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  liveIntentToastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  liveIntentToastText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  liveIntentDrawer: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
    gap: 10,
  },
  liveIntentDrawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveIntentDrawerEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: Colors.inkTertiary,
  },
  liveIntentEditLink: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
  },
  liveIntentEditLinkText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  liveIntentEditForm: {
    gap: 8,
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  liveIntentEditField: {
    gap: 4,
  },
  liveIntentEditLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  liveIntentEditInput: {
    paddingHorizontal: 10,
    paddingVertical: 7.5,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    fontSize: 12.5,
    color: Colors.inkPrimary,
  },
  liveIntentSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 2,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  liveIntentSaveBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  liveIntentTipCard: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 8,
  },
  liveIntentTipBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalAmberBg,
    borderWidth: 1,
    borderColor: Colors.signalAmberBorder,
  },
  liveIntentTipBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.signalAmber,
  },
  liveIntentLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },

  /* =================================================================
     HAPPENSTANCE-STYLE AI LIVE FILTER CHIPS BAR
     ================================================================= */
  filterBarShell: {
    backgroundColor: Colors.bgChassis,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 8,
    ...Shadows.buttonLight,
  },
  filterTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  funnelBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  funnelLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.signalLive,
    flexShrink: 0,
  },
  funnelText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.15,
  },
  funnelTrialTag: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  filterTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  addFilterPillBtn: {
    paddingHorizontal: 8.5,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  addFilterPillBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  addFilterPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  addFilterPillTextActive: {
    color: Colors.ctaInk,
  },
  filterChipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 1,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
    paddingLeft: 9,
    paddingRight: 6,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  filterChipExclude: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  filterChipApproach: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  filterChipPrefix: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  filterChipPrefixExclude: {
    color: Colors.signalDanger,
  },
  filterChipPrefixApproach: {
    color: Colors.signalLive,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
    maxWidth: 132,
  },
  filterChipTextExclude: {
    color: Colors.signalDanger,
  },
  filterChipTextApproach: {
    color: Colors.signalLive,
  },
  filterChipRemoveBtn: {
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipSuggested: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9.5,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalAmberBg,
    borderWidth: 1,
    borderColor: Colors.signalAmberBorder,
    borderStyle: 'dashed',
  },
  filterChipSuggestedText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.signalAmber,
  },
  addFilterInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  addFilterModeToggle: {
    paddingHorizontal: 8,
    paddingVertical: 6.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  addFilterModeToggleExclude: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  addFilterModeToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  addFilterModeToggleTextExclude: {
    color: Colors.signalDanger,
  },
  addFilterInlineInput: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    fontSize: 12.5,
    color: Colors.inkPrimary,
  },
  addFilterConfirmBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  addFilterConfirmText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  compactProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 2,
  },

  /* =================================================================
     COMPACT PERSON + SCORE + MINI-DIMS STRIP (TWIN LOUNGE HEADER)
     ================================================================= */
  compactPersonScoreBox: {
    paddingHorizontal: 10,
    paddingVertical: 8.5,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 7,
  },
  compactPersonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  compactAvatar38: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  compactAvatarInitials: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  compactPersonMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  compactPersonName: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: Colors.inkPrimary,
  },
  compactPersonRole: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
  },
  compactScoreBadge: {
    alignItems: 'flex-end',
    paddingHorizontal: 8.5,
    paddingVertical: 4,
    borderRadius: Radii.md,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  compactScoreNum: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
    lineHeight: 16,
  },
  compactScoreLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.signalLive,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  compactMiniDimsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  compactMiniDimPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: Radii.xs,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  compactMiniDimLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: Colors.inkTertiary,
  },
  compactMiniDimVal: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  compactMiniDimValStrong: {
    color: Colors.signalLive,
  },
  inlineDrawerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 15,
    paddingBottom: 14,
    paddingTop: 2,
  },

  /* =================================================================
     MODAL 5 — CENTERED CONFIRMATION: PRIVATE MATCH SENT (STEP 2)
     ================================================================= */
  sentModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(24, 23, 21, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  sentModalScrimTap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sentModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Colors.bgChassis,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: 18,
    gap: 13,
    ...Shadows.composer,
  },
  sentModalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sentModalStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9.5,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  sentModalStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  sentModalCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentModalTitleBlock: {
    alignItems: 'center',
    gap: 2,
  },
  sentModalTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.45,
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  sentModalSubtitle: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
    textAlign: 'center',
  },
  sentAvatarBridgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sentAvatarCol: {
    alignItems: 'center',
    gap: 5,
    width: 82,
  },
  sentAvatarYou: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  sentAvatarYouText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  sentAvatarPeer: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1.5,
    borderColor: Colors.signalAmberBorder,
  },
  sentAvatarPeerText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  sentAvatarPeerImage: {
    width: '100%',
    height: '100%',
    borderRadius: 23,
  },
  sentAvatarBadgeDone: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: Colors.signalLive,
    borderWidth: 2,
    borderColor: Colors.bgChassis,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentAvatarBadgeWaiting: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: Colors.signalAmberBg,
    borderWidth: 2,
    borderColor: Colors.bgChassis,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentAvatarWaitingInnerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.signalAmber,
  },
  sentAvatarCaption: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
    textAlign: 'center',
  },
  sentBridgeCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    marginBottom: 16,
  },
  sentBridgeLine: {
    flex: 1,
    height: 1.5,
    backgroundColor: Colors.signalLiveBorder,
  },
  sentBridgeLockCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  sentStepsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
  },
  sentStepPill: {
    flex: 1,
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentStepPillDone: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  sentStepPillWaiting: {
    backgroundColor: Colors.signalAmberBg,
    borderColor: Colors.signalAmberBorder,
  },
  sentStepTextDone: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  sentStepTextWaiting: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.signalAmber,
  },
  sentStepTextPending: {
    fontSize: 9.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  sentStepArrow: {
    fontSize: 9.5,
    color: Colors.inkMuted,
  },
  sentPrivacyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sentPrivacyText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16.5,
    color: Colors.inkSecondary,
  },
  sentModalActions: {
    gap: 7.5,
  },
  sentReviewNextBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentReviewNextBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
});
