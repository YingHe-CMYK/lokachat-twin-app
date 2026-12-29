import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  ArrowUp,
  Ban,
  BookOpen,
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
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import { LEGEND_PORTRAITS, matchLegendsForIdea } from '../../src/data/legends';
import { buildMailtoUrl } from '../../src/services/standaloneOutreach';
import {
  computeScoreDimensions,
  HuntedCandidate,
  huntPeopleInfiniteMobile,
  loadPersistedPreChatDecisionsMobile,
  PersistedPreChatDecision,
  PreChatApprovedChannel,
  PreMatchVerdict,
  runBatchTwinPreMatchMobile,
  runTwinPreChatMobile,
  savePreChatDecisionMobile,
  SwarmReport,
  TwinPreMatchResult,
  TwinScoreDimensions,
} from '../../src/services/twinMatchmaker';
import {
  ApprovedMaterialItem,
  askReceptionTwinMobile,
  computeFitPathTiming,
  computeLedgerMetrics,
  createReceptionLinkMobile,
  fetchInterventionsMobile,
  fetchPlaybooksMobile,
  FitPathTimingScore,
  IntentCard,
  InterventionPoint,
  LedgerCalibrationMetrics,
  loadApprovedMaterialsMobile,
  loadLedgerBetsMobile,
  loadReceptionLinksMobile,
  lockBetMobile,
  LockedBet,
  OutcomeReason,
  OutcomeStage,
  PlaybookCard,
  ReceptionLink,
  ReceptionTwinAnswer,
  ResponderType,
  revokeReceptionLinkMobile,
  saveApprovedMaterialsMobile,
  saveCalibrationMobile,
  settleBetOutcomeMobile,
} from '../../src/services/lokaStrategy';
import { RoundtableParticipant, useTwin } from '../../src/store/TwinContext';

type ScreenViewMode = 'home' | 'results' | 'ledger' | 'intros';
type IntrosSubTab = 'waiting' | 'connected';
type LoungeDetailTab = 'playbooks' | 'rehearsal';
type PlaybookSortMode = 'ev' | 'probability';

const HOME_FOUNDER_AVATARS = [
  { id: 'altman', source: LEGEND_PORTRAITS.altman },
  { id: 'karpathy', source: LEGEND_PORTRAITS.karpathy },
  { id: 'graham', source: LEGEND_PORTRAITS.graham },
  { id: 'naval', source: LEGEND_PORTRAITS.naval },
  { id: 'huang', source: LEGEND_PORTRAITS.huang },
];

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
  { id: 'second_meeting', label: '2nd Meeting' },
  { id: 'written_intent', label: 'Written Intent' },
  { id: 'wired', label: 'Wired' },
  { id: 'no_response', label: 'No Response' },
  { id: 'declined', label: 'Declined' },
];

const OUTCOME_REASON_OPTIONS: Array<{ id: OutcomeReason; label: string }> = [
  { id: 'price', label: 'Price' },
  { id: 'trust', label: 'Trust' },
  { id: 'timing', label: 'Timing' },
  { id: 'other', label: 'Other' },
];

const RESPONDER_OPTIONS: Array<{ id: ResponderType; label: string }> = [
  { id: 'human', label: 'Human' },
  { id: 'their_ai', label: 'Their AI' },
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

function chemistryBadgeStyle(score: number) {
  if (score >= 80) {
    return {
      bg: Colors.signalLiveBg,
      border: Colors.signalLiveBorder,
      text: Colors.signalLive,
    };
  }
  if (score >= 62) {
    return {
      bg: Colors.surfaceActive,
      border: Colors.borderSubtle,
      text: Colors.inkPrimary,
    };
  }
  return {
    bg: Colors.bgScreen,
    border: Colors.borderSubtle,
    text: Colors.inkTertiary,
  };
}

function fptProductTone(product: number) {
  if (product >= 18) {
    return {
      bg: Colors.signalLiveBg,
      border: Colors.signalLiveBorder,
      text: Colors.signalLive,
      label: 'High Conviction',
    };
  }
  if (product >= 8) {
    return {
      bg: Colors.surfaceActive,
      border: Colors.borderActive,
      text: Colors.inkPrimary,
      label: 'Selective',
    };
  }
  return {
    bg: Colors.bgScreen,
    border: Colors.borderSubtle,
    text: Colors.inkSecondary,
    label: 'Hold / Sequence',
  };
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

function verdictMeta(verdict: PreMatchVerdict, score: number) {
  if (verdict === 'strong_match' || score >= 82) {
    return {
      label: 'Strong Match',
      bg: Colors.signalLiveBg,
      border: Colors.signalLiveBorder,
      text: Colors.signalLive,
    };
  }
  if (verdict === 'worth_exploring' || score >= 62) {
    return {
      label: 'Worth Exploring',
      bg: Colors.surfaceActive,
      border: Colors.borderSubtle,
      text: Colors.inkPrimary,
    };
  }
  return {
    label: 'Selective Fit',
    bg: Colors.bgScreen,
    border: Colors.borderSubtle,
    text: Colors.inkSecondary,
  };
}

function dimensionBarColor(val: number): string {
  if (val >= 82) return Colors.signalLive;
  if (val >= 66) return Colors.inkPrimary;
  return Colors.inkTertiary;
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

function outcomeReasonLabel(reason?: OutcomeReason): string {
  if (!reason) return '';
  return OUTCOME_REASON_OPTIONS.find(o => o.id === reason)?.label || reason;
}

function isPositiveOutcomeStage(stage: OutcomeStage): boolean {
  return (
    stage === 'met' ||
    stage === 'second_meeting' ||
    stage === 'written_intent' ||
    stage === 'wired'
  );
}

export default function BroadcastScreen() {
  const router = useRouter();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const {
    mind,
    byokConfig,
    authSession,
    apiOnline,
    startDirectCall,
    recordSearchEvent,
  } = useTwin();

  const twinName = mind.twinName || 'Nora';

  // Core 4-State Navigation: Home (default) | Results | Ledger | Intros
  const [viewMode, setViewMode] = useState<ScreenViewMode>('home');
  const [introsSubTab, setIntrosSubTab] = useState<IntrosSubTab>('waiting');

  // Search Inputs (Home + Follow-up)
  const [homeDraft, setHomeDraft] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState('');
  const [activePromptLabel, setActivePromptLabel] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');

  // LEAP 1: Guessed Intent Card + One-at-a-Time Axiom Intervention State
  const [intentCard, setIntentCard] = useState<IntentCard | null>(null);
  const [interventions, setInterventions] = useState<InterventionPoint[]>([]);
  const [activeInterventionIdx, setActiveInterventionIdx] = useState(0);
  const [loadingInterventions, setLoadingInterventions] = useState(false);
  const [acceptedIntervention, setAcceptedIntervention] = useState<InterventionPoint | null>(null);
  const [calibrationToast, setCalibrationToast] = useState<string | null>(null);

  // Infinite Multi-Platform Hunter state
  const [hunting, setHunting] = useState(false);
  const [expandingHunt, setExpandingHunt] = useState(false);
  const [huntPage, setHuntPage] = useState(1);
  const [hasMoreHunt, setHasMoreHunt] = useState(false);
  const [candidates, setCandidates] = useState<HuntedCandidate[]>([]);
  const [swarmReport, setSwarmReport] = useState<SwarmReport | null>(null);
  const [trialBatchLabel, setTrialBatchLabel] = useState<string | null>(null);

  // Inline Expansion, Transcripts & Internal Rehearsal Lounge
  const [expandedCandidateKey, setExpandedCandidateKey] = useState<string | null>(null);
  const [expandedTranscriptKeys, setExpandedTranscriptKeys] = useState<Record<string, boolean>>({});
  const [highlightedMatchedKey, setHighlightedMatchedKey] = useState<string | null>(null);
  const [activeLoungeKey, setActiveLoungeKey] = useState<string | null>(null);
  const [loungeDetailTab, setLoungeDetailTab] = useState<LoungeDetailTab>('playbooks');
  const [playbookSort, setPlaybookSort] = useState<PlaybookSortMode>('ev');
  const [fullPoolExpanded, setFullPoolExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const userSelectedLoungeRef = useRef(false);

  // LEAP 2: Playbooks + Fit x Path x Timing + Immutable Ledger State
  const [playbooksByKey, setPlaybooksByKey] = useState<
    Record<string, { fitPathTiming: FitPathTimingScore; playbooks: PlaybookCard[] }>
  >({});
  const [loadingPlaybookKey, setLoadingPlaybookKey] = useState<string | null>(null);
  const [ledgerBets, setLedgerBets] = useState<LockedBet[]>([]);
  const [lockingPlaybookId, setLockingPlaybookId] = useState<string | null>(null);
  const [settlingBetId, setSettlingBetId] = useState<string | null>(null);
  const [outcomeDraftStage, setOutcomeDraftStage] = useState<OutcomeStage>('met');
  const [outcomeDraftReason, setOutcomeDraftReason] = useState<OutcomeReason>('trust');
  const [outcomeDraftResponder, setOutcomeDraftResponder] = useState<ResponderType>('human');

  // LEAP 3: Approved Materials + Invite-Only Reception Links + Test-Ask State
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

    return () => {
      alive = false;
    };
  }, [inviterDisplayName, mind.currentGoal, mind.role]);

  // Refresh Guessed Intent Card + 7 Axiom Interventions as user types on Home Canvas
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setLoadingInterventions(true);
      fetchInterventionsMobile({
        rawInput: homeDraft.trim() || mind.currentGoal,
        twinName,
        role: mind.role,
        currentGoal: mind.currentGoal,
        bias: mind.bias,
      })
        .then(res => {
          if (!alive) return;
          setIntentCard(res.intentCard);
          setInterventions(res.interventions);
          setActiveInterventionIdx(0);
        })
        .catch(() => {})
        .finally(() => {
          if (alive) setLoadingInterventions(false);
        });
    }, homeDraft.trim() ? 320 : 0);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [homeDraft, mind.bias, mind.currentGoal, mind.role, twinName]);

  // Gentle pulse dot while scouting or rehearsing
  useEffect(() => {
    if (!hunting && !batchPreMatching) {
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
  }, [batchPreMatching, hunting, pulseAnim]);

  const activeIntentText = useMemo(
    () =>
      activePromptLabel ||
      activeSearchQuery ||
      intentCard?.rawInput ||
      'Profitable AI SaaS founders & technical seed investors',
    [activePromptLabel, activeSearchQuery, intentCard?.rawInput],
  );

  const currentIntervention = useMemo(() => {
    if (interventions.length === 0) return null;
    return interventions[activeInterventionIdx % interventions.length] || interventions[0];
  }, [activeInterventionIdx, interventions]);

  const ledgerMetrics: LedgerCalibrationMetrics = useMemo(
    () => computeLedgerMetrics(ledgerBets),
    [ledgerBets],
  );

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

  // Visible thread candidates (hides silently passed profiles)
  const visibleResults = useMemo(() => {
    return candidates.filter(c => getDecisionStatus(c.key) !== 'passed');
  }, [candidates, getDecisionStatus]);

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

  const activeLoungeDimensions: TwinScoreDimensions | null = useMemo(() => {
    if (!activeLoungeCandidate || !activeLoungePreMatch?.ok) return null;
    if (activeLoungePreMatch.dimensions) return activeLoungePreMatch.dimensions;
    return computeScoreDimensions(
      activeLoungeCandidate,
      activeIntentText,
      activeLoungePreMatch.mutualFitScore,
    );
  }, [activeIntentText, activeLoungeCandidate, activeLoungePreMatch]);

  const activeLoungeStrategy = useMemo(() => {
    if (!activeLoungeCandidate) return null;
    const cached = playbooksByKey[activeLoungeCandidate.key];
    if (cached) return cached;
    return {
      fitPathTiming: computeFitPathTiming(
        activeLoungeCandidate,
        activeIntentText,
        activeLoungePreMatch,
      ),
      playbooks: [] as PlaybookCard[],
    };
  }, [activeIntentText, activeLoungeCandidate, activeLoungePreMatch, playbooksByKey]);

  const sortedActivePlaybooks = useMemo(() => {
    const list = activeLoungeStrategy?.playbooks || [];
    if (list.length === 0) return [];
    const copy = [...list];
    if (playbookSort === 'probability') {
      return copy.sort((a, b) => {
        const aVal = a.probabilityMid ?? -1;
        const bVal = b.probabilityMid ?? -1;
        if (bVal !== aVal) return bVal - aVal;
        return b.expectedValueScore - a.expectedValueScore;
      });
    }
    return copy.sort((a, b) => b.expectedValueScore - a.expectedValueScore);
  }, [activeLoungeStrategy?.playbooks, playbookSort]);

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

  const hasAnyScreenedInBatch = useMemo(() => {
    return visibleResults.some(c => Boolean(preMatchesByKey[c.key]?.ok));
  }, [preMatchesByKey, visibleResults]);

  const hasAnyDecidedInBatch = useMemo(() => {
    return visibleResults.some(c => {
      const st = getDecisionStatus(c.key);
      return (
        st === 'approved' ||
        st === 'connected' ||
        ledgerBets.some(b => b.candidateKey === c.key)
      );
    });
  }, [getDecisionStatus, ledgerBets, visibleResults]);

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
    inviterDisplayName,
    twinName,
    viewMode,
  ]);

  const markCopied = useCallback(async (id: string, text: string) => {
    await copyTextBestEffort(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId(prev => (prev === id ? null : prev));
    }, 1800);
  }, []);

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
      setViewMode('results');
      setHunting(true);
      setExpandingHunt(false);
      setBatchPreMatching(false);
      setBatchProgress(null);
      setPreMatchingKeys({});
      setExpandedCandidateKey(null);
      setActiveLoungeKey(null);
      setLoungeDetailTab('playbooks');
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

        if (intentSessionRef.current !== sid) return;
        huntedCandidates = res.candidates;
        setCandidates(res.candidates);
        setHasMoreHunt(res.hasMore);
        setSwarmReport(res.swarmReport);
      } finally {
        if (intentSessionRef.current === sid) {
          setHunting(false);
        }
      }

      if (intentSessionRef.current !== sid) return;

      // Auto-launch Internal Rehearsal on Precision Top 3 immediately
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
            remembered: mind.remembered,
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
      byokConfig,
      inviterDisplayName,
      mind.bias,
      mind.currentGoal,
      mind.focusDimension,
      mind.hypothesis,
      mind.remembered,
      mind.role,
      mind.tone,
      recordSearchEvent,
      twinName,
    ],
  );

  // LEAP 1 handlers: Accept / Reject / Different angle / 5-Person Trial / Find Precision Top 3
  const handleInterventionAction = useCallback(
    async (action: 'accept' | 'reject' | 'different_angle') => {
      if (!currentIntervention) return;
      const baseText = homeDraft.trim() || intentCard?.rawInput || mind.currentGoal;
      await saveCalibrationMobile({
        interventionId: currentIntervention.id,
        category: currentIntervention.category,
        action,
        intentText: baseText,
      });

      if (action === 'accept') {
        setAcceptedIntervention(currentIntervention);
        setCalibrationToast(`Applied: ${currentIntervention.categoryLabel}`);
        setTimeout(() => setCalibrationToast(null), 2400);
        return;
      }

      if (action === 'reject') {
        if (acceptedIntervention?.id === currentIntervention.id) {
          setAcceptedIntervention(null);
        }
        setCalibrationToast(`Skipped ${currentIntervention.categoryLabel} · Trying next angle`);
        setTimeout(() => setCalibrationToast(null), 2200);
      }

      if (interventions.length > 1) {
        setActiveInterventionIdx(prev => (prev + 1) % interventions.length);
      }
    },
    [
      acceptedIntervention?.id,
      currentIntervention,
      homeDraft,
      intentCard?.rawInput,
      interventions.length,
      mind.currentGoal,
    ],
  );

  const buildCalibratedQuery = useCallback(() => {
    const baseLabel = homeDraft.trim() || intentCard?.rawInput || 'Profitable AI SaaS founders';
    const baseQuery = homeDraft.trim() || intentCard?.recommendedQuery || baseLabel;
    if (acceptedIntervention?.refinedQueryDelta) {
      return {
        label: baseLabel,
        query: `${baseQuery} ${acceptedIntervention.refinedQueryDelta}`.trim(),
      };
    }
    return { label: baseLabel, query: baseQuery };
  }, [acceptedIntervention?.refinedQueryDelta, homeDraft, intentCard?.rawInput, intentCard?.recommendedQuery]);

  const handleFindPrecisionTop3 = useCallback(() => {
    const { label, query } = buildCalibratedQuery();
    setFollowUpDraft('');
    runSearch(label, query, { pageSize: 8, trialLabel: null });
  }, [buildCalibratedQuery, runSearch]);

  const handleFivePersonTrial = useCallback(async () => {
    const { label, query } = buildCalibratedQuery();
    if (currentIntervention) {
      await saveCalibrationMobile({
        interventionId: currentIntervention.id,
        category: currentIntervention.category,
        action: 'trial_5',
        intentText: label,
      });
    }
    setFollowUpDraft('');
    runSearch(label, query, { pageSize: 5, trialLabel: '5-Person Trial' });
  }, [buildCalibratedQuery, currentIntervention, runSearch]);

  const handleHomeSubmit = useCallback(() => {
    const clean = homeDraft.trim();
    if (!clean) {
      handleFindPrecisionTop3();
      return;
    }
    setFollowUpDraft('');
    const delta = acceptedIntervention?.refinedQueryDelta
      ? ` ${acceptedIntervention.refinedQueryDelta}`
      : '';
    runSearch(clean, `${clean}${delta}`, { pageSize: 8, trialLabel: null });
  }, [acceptedIntervention?.refinedQueryDelta, handleFindPrecisionTop3, homeDraft, runSearch]);

  const handleFollowUpSubmit = useCallback(() => {
    const clean = followUpDraft.trim();
    if (!clean) return;
    setFollowUpDraft('');
    runSearch(clean, clean);
  }, [followUpDraft, runSearch]);

  const handleChipPress = useCallback((chip: { id: string; label: string; query: string }) => {
    setHomeDraft(chip.label);
    setAcceptedIntervention(null);
    setCalibrationToast(`Calibrating for "${chip.label}"`);
    setTimeout(() => setCalibrationToast(null), 1800);
  }, []);

  const handleReturnHome = useCallback(() => {
    Keyboard.dismiss();
    setViewMode('home');
  }, []);

  const handleToggleLedger = useCallback(() => {
    Keyboard.dismiss();
    if (viewMode === 'ledger') {
      setViewMode(activeSearchQuery ? 'results' : 'home');
      return;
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
      setViewMode(activeSearchQuery ? 'results' : 'home');
      return;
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
            remembered: mind.remembered,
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
      byokConfig,
      inviterDisplayName,
      mind.bias,
      mind.currentGoal,
      mind.hypothesis,
      mind.remembered,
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
          remembered: mind.remembered,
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
    batchPreMatching,
    byokConfig,
    inviterDisplayName,
    mind.bias,
    mind.currentGoal,
    mind.hypothesis,
    mind.remembered,
    mind.role,
    mind.tone,
    twinName,
    unscreenedResults,
    visibleResults,
  ]);

  const handlePassMatch = useCallback(
    async (candidate: HuntedCandidate, preMatch: TwinPreMatchResult) => {
      const saved = await savePreChatDecisionMobile(
        preMatch.sessionId || '',
        candidate.key,
        'passed',
        undefined,
        { candidate, preMatch },
      );
      setPersistedDecisions(prev => ({ ...prev, [candidate.key]: saved.record }));
      setPreMatchesByKey(prev => ({
        ...prev,
        [candidate.key]: { ...preMatch, decisionStatus: 'passed' },
      }));
      setExpandedCandidateKey(prev => (prev === candidate.key ? null : prev));
      setActiveLoungeKey(prev => {
        if (prev !== candidate.key) return prev;
        const remaining = visibleResults.filter(c => c.key !== candidate.key);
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

  // LEAP 2: Lock Bet immutably into Ledger & Unlock Warm Intro + Reception Link
  const handleLockBet = useCallback(
    async (
      candidate: HuntedCandidate,
      playbook: PlaybookCard,
      fitPathTiming: FitPathTimingScore,
    ) => {
      setLockingPlaybookId(playbook.id);
      try {
        const locked = await lockBetMobile({
          intent: activeIntentText,
          candidate,
          playbook,
          fitPathTiming,
        });
        setLedgerBets(prev => [locked, ...prev.filter(b => b.id !== locked.id)]);
        await handleApproveMatch(
          candidate,
          preMatchesByKey[candidate.key],
          false,
          toApprovedChannel(playbook.channel),
        );
      } finally {
        setLockingPlaybookId(null);
      }
    },
    [activeIntentText, handleApproveMatch, preMatchesByKey],
  );

  // LEAP 2: Settle Outcome on Locked Bet
  const handleSaveBetOutcome = useCallback(
    async (betId: string) => {
      const updated = await settleBetOutcomeMobile({
        betId,
        stage: outcomeDraftStage,
        reason: outcomeDraftReason,
        responderType: outcomeDraftResponder,
      });
      if (updated) {
        setLedgerBets(prev => prev.map(b => (b.id === betId ? updated : b)));
      }
      setSettlingBetId(null);
    },
    [outcomeDraftReason, outcomeDraftResponder, outcomeDraftStage],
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

  const buildReachCopy = useCallback(
    (person: HuntedCandidate, pm?: TwinPreMatchResult) => {
      const firstName = person.name.split(/\s+/)[0] || person.name;
      const lockedBet = ledgerBets.find(b => b.candidateKey === person.key);
      const emailSubject =
        pm?.ok && pm.warmIntroEmail.subject
          ? pm.warmIntroEmail.subject
          : `${firstName} — quick note on ${activeIntentText.slice(0, 48)}`;
      const emailBody = lockedBet?.firstMessageSkeleton
        ? lockedBet.firstMessageSkeleton
        : pm?.ok && pm.warmIntroEmail.body
          ? pm.warmIntroEmail.body
          : `Hi ${firstName},\n\nSaw your work at ${person.organization}. I'm looking to connect around: ${activeIntentText}.\n\nWould love a brief 12-minute chat.\n\n— ${inviterDisplayName}`;
      const xDm =
        pm?.ok && pm.warmIntroXDm
          ? pm.warmIntroXDm
          : `Hi ${firstName} — saw your work at ${person.organization}. Reaching out around ${activeIntentText.slice(0, 120)}. Open to a quick chat?`;
      const linkedinDm =
        pm?.ok && pm.warmIntroLinkedinDm
          ? pm.warmIntroLinkedinDm
          : `Hi ${firstName}, saw your work at ${person.organization}. Focusing on ${activeIntentText.slice(0, 140)} and would love to connect.`;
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
      channel: 'email' | 'x' | 'linkedin' | 'share',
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

  const renderApiKeyPromptCard = (compact = false) => (
    <View style={[styles.apiPromptCard, compact && styles.apiPromptCardCompact]}>
      <View style={styles.apiPromptHeader}>
        <View style={styles.apiPromptIcon}>
          <KeyRound color={Colors.inkPrimary} size={15} strokeWidth={1.9} />
        </View>
        <Text style={styles.apiPromptTitle}>Connect a Model API Key</Text>
      </View>
      <Text style={styles.apiPromptBody}>
        {twinName} runs real 4-round internal rehearsal and never fabricates scores or transcripts.
        Add an OpenAI, DeepSeek, OpenRouter, Gemini, or Anthropic key in Twin Hub.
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
            MINIMAL HEADER: LokaChat + {twinName} | Ledger + Intros Pills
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
              onPress={handleToggleLedger}
              style={({ pressed }) => [
                styles.headerActionPill,
                viewMode === 'ledger' && styles.headerActionPillActive,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Open Decision Ledger and Reception Links"
            >
              <BookOpen
                color={viewMode === 'ledger' ? Colors.ctaInk : Colors.inkSecondary}
                size={12.5}
                strokeWidth={2}
              />
              <Text
                style={[
                  styles.headerActionPillText,
                  viewMode === 'ledger' && styles.headerActionPillTextActive,
                ]}
              >
                Ledger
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
              STATE A — BOARDY HOME CANVAS + GUESSED INTENT & AXIOM INTERVENTION
             ================================================================= */}
          {viewMode === 'home' ? (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.homeScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.homeHeroBlock}>
                {/* Overlapping Circular Founder Avatars */}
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
                  {twinName} diagnoses the sharpest angle, runs private rehearsal on Precision Top
                  3, and only introduces when you lock the bet.
                </Text>

                {/* Pure White Rounded Pill Search Bar */}
                <View style={styles.homeSearchPill}>
                  <TextInput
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
                    style={({ pressed }) => [styles.sendCircleBtn, pressed && styles.pressed]}
                    accessibilityLabel="Find Precision Top 3"
                  >
                    <ArrowUp color={Colors.ctaInk} size={16} strokeWidth={2.3} />
                  </Pressable>
                </View>

                {/* 4 Soft Quick Chips */}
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
              </View>

              {/* ===============================================================
                  LEAP 1: GUESSED INTENT CARD + ONE-AT-A-TIME AXIOM INTERVENTION
                 =============================================================== */}
              <View style={styles.strategyHomeStack}>
                {calibrationToast ? (
                  <View style={styles.calibrationToast}>
                    <Check color={Colors.signalLive} size={12.5} strokeWidth={2.5} />
                    <Text style={styles.calibrationToastText}>{calibrationToast}</Text>
                  </View>
                ) : null}

                {/* Guessed Intent Card */}
                {intentCard ? (
                  <View style={styles.intentCard}>
                    <View style={styles.intentCardTop}>
                      <View style={styles.eyebrowRow}>
                        <Sparkles color={Colors.signalLive} size={12} strokeWidth={2.2} />
                        <Text style={styles.strategyEyebrow}>GUESSED INTENT</Text>
                      </View>
                      <View style={styles.confidencePill}>
                        <Text style={styles.confidencePillText}>
                          {intentCard.confidence === 'high' ? 'High signal' : 'Calibrating'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.intentObjectiveText}>{intentCard.guessedObjective}</Text>
                    <View style={styles.intentMetaRow}>
                      <Text style={styles.intentArchetypeText} numberOfLines={1}>
                        Target: {intentCard.targetArchetype}
                      </Text>
                      {acceptedIntervention ? (
                        <View style={styles.emeraldCuePill}>
                          <Check color={Colors.signalLive} size={10.5} strokeWidth={2.5} />
                          <Text style={styles.emeraldCueText}>
                            {acceptedIntervention.categoryLabel}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {/* One-at-a-Time Axiom Intervention Card (Strictly 4 Lines) */}
                {currentIntervention ? (
                  <View style={styles.interventionCard}>
                    <View style={styles.interventionHeader}>
                      <Text style={styles.strategyEyebrow}>
                        AXIOM INTERVENTION · {activeInterventionIdx + 1}/{interventions.length}
                      </Text>
                      <View style={styles.categoryChip}>
                        <Text style={styles.categoryChipText}>
                          {currentIntervention.categoryLabel}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.interventionTitle}>{currentIntervention.title}</Text>

                    {/* Strictly 4 Structured Sentences */}
                    <View style={styles.fourLinesStack}>
                      <View style={styles.axiomLine}>
                        <Text style={styles.axiomLineLabel}>Where to move</Text>
                        <Text style={styles.axiomLineBody}>
                          {currentIntervention.whereToMove}
                        </Text>
                      </View>
                      <View style={styles.axiomLine}>
                        <Text style={styles.axiomLineLabel}>What changes</Text>
                        <Text style={styles.axiomLineBody}>
                          {currentIntervention.whatChanges}
                        </Text>
                      </View>
                      <View style={styles.axiomLine}>
                        <Text style={styles.axiomLineLabel}>Cost</Text>
                        <Text style={styles.axiomLineBody}>{currentIntervention.cost}</Text>
                      </View>
                      <View style={styles.axiomLine}>
                        <Text style={styles.axiomLineLabel}>Wrong if</Text>
                        <Text style={styles.axiomLineBody}>{currentIntervention.wrongIf}</Text>
                      </View>
                    </View>

                    {/* Accept / Reject / Different angle */}
                    <View style={styles.calibrationBtnRow}>
                      <Pressable
                        onPress={() => handleInterventionAction('accept')}
                        style={({ pressed }) => [
                          styles.calBtn,
                          acceptedIntervention?.id === currentIntervention.id &&
                            styles.calBtnAccepted,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Check
                          color={
                            acceptedIntervention?.id === currentIntervention.id
                              ? Colors.signalLive
                              : Colors.inkPrimary
                          }
                          size={12.5}
                          strokeWidth={2.3}
                        />
                        <Text
                          style={[
                            styles.calBtnText,
                            acceptedIntervention?.id === currentIntervention.id &&
                              styles.calBtnTextAccepted,
                          ]}
                        >
                          Accept
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handleInterventionAction('reject')}
                        style={({ pressed }) => [styles.calBtn, pressed && styles.pressed]}
                      >
                        <X color={Colors.inkSecondary} size={12.5} strokeWidth={2.1} />
                        <Text style={styles.calBtnText}>Reject</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handleInterventionAction('different_angle')}
                        style={({ pressed }) => [styles.calBtn, pressed && styles.pressed]}
                      >
                        <RefreshCw color={Colors.inkSecondary} size={12} strokeWidth={2} />
                        <Text style={styles.calBtnText}>Different angle</Text>
                      </Pressable>
                    </View>

                    {/* 5-Person Trial + Find Precision Top 3 → */}
                    <View style={styles.launchCtaRow}>
                      <Pressable
                        onPress={handleFivePersonTrial}
                        style={({ pressed }) => [styles.trialBtn, pressed && styles.pressed]}
                      >
                        <Text style={styles.trialBtnText}>5-Person Trial</Text>
                      </Pressable>

                      <Pressable
                        onPress={handleFindPrecisionTop3}
                        style={({ pressed }) => [styles.precisionTop3Btn, pressed && styles.pressed]}
                      >
                        <Text style={styles.precisionTop3BtnText} numberOfLines={1}>
                          Find Precision Top 3 →
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : loadingInterventions ? (
                  <View style={styles.scoutingCard}>
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                    <Text style={styles.scoutingCardBody}>
                      {twinName} is preparing your axiom intervention…
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Subtle Bottom Trust Note */}
              <View style={styles.homeTrustFooter}>
                <ShieldCheck color={Colors.inkTertiary} size={13} strokeWidth={1.8} />
                <Text style={styles.homeTrustText}>
                  Internal Rehearsal stays private · {twinName} never reaches out until you approve
                </Text>
              </View>
            </ScrollView>
          ) : null}

          {/* =================================================================
              STATE B — PRECISION TOP 3 + INTERNAL REHEARSAL + PLAYBOOKS + LINK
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
                {/* Right-Aligned Dark Obsidian User Prompt Bubble */}
                <View style={styles.userBubbleRow}>
                  <View style={styles.userBubble}>
                    <Text style={styles.userBubbleText}>
                      {trialBatchLabel ? `[${trialBatchLabel}] ` : ''}
                      {activePromptLabel}
                    </Text>
                  </View>
                </View>

                {/* Sleek 3-Step Progress Row */}
                <View style={styles.stepperBar}>
                  <View style={styles.stepperItem}>
                    <Text
                      style={[
                        styles.stepperText,
                        !hunting ? styles.stepperTextDone : styles.stepperTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {!hunting ? '✓ 1. Top 3' : '● 1. Scouting'}
                    </Text>
                  </View>
                  <Text style={styles.stepperSep}>→</Text>
                  <View
                    style={[
                      styles.stepperItem,
                      !hunting && !hasAnyDecidedInBatch && styles.stepperItemActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stepperText,
                        hasAnyScreenedInBatch && !batchPreMatching && hasAnyDecidedInBatch
                          ? styles.stepperTextDone
                          : !hunting
                            ? styles.stepperTextActive
                            : null,
                      ]}
                      numberOfLines={1}
                    >
                      {hunting
                        ? '2. Playbooks'
                        : hasAnyDecidedInBatch
                          ? '✓ 2. Playbooks'
                          : '● 2. Playbooks'}
                    </Text>
                  </View>
                  <Text style={styles.stepperSep}>→</Text>
                  <View
                    style={[
                      styles.stepperItem,
                      hasAnyDecidedInBatch && styles.stepperItemDone,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stepperText,
                        hasAnyDecidedInBatch && styles.stepperTextDone,
                      ]}
                      numberOfLines={1}
                    >
                      {hasAnyDecidedInBatch ? '✓ 3. Locked' : '3. Lock Bet'}
                    </Text>
                  </View>
                </View>

                {/* Quiet Happenstance "Searched" Provenance Row */}
                <View style={styles.provenanceRow}>
                  <View style={styles.provenanceLeft}>
                    <Animated.View
                      style={[
                        styles.provenanceDot,
                        (hunting || batchPreMatching) && styles.provenanceDotLive,
                        { opacity: pulseAnim },
                      ]}
                    />
                    <Text style={styles.provenanceText} numberOfLines={1}>
                      {hunting
                        ? `${twinName} finding Precision Top 3…`
                        : searchedNonZeroPlatforms.length > 0
                          ? `Searched ${searchedNonZeroPlatforms.map(p => p.label).join(' · ')}`
                          : 'Searched open web'}
                    </Text>
                  </View>

                  {!hunting && visibleResults.length > 0 && unscreenedResults.length > 0 ? (
                    <Pressable
                      onPress={handleAutoPreScreenTop4}
                      disabled={batchPreMatching}
                      style={({ pressed }) => [
                        styles.preScreenLink,
                        batchPreMatching && styles.btnDisabled,
                        pressed && styles.pressed,
                      ]}
                    >
                      {batchPreMatching ? (
                        <ActivityIndicator size="small" color={Colors.signalLive} />
                      ) : (
                        <Sparkles color={Colors.signalLive} size={12.5} strokeWidth={2.1} />
                      )}
                      <Text style={styles.preScreenLinkText}>
                        {batchPreMatching && batchProgress
                          ? `Rehearsing ${batchProgress.done}/${batchProgress.total}…`
                          : 'Rehearse more'}
                      </Text>
                    </Pressable>
                  ) : batchPreMatching && batchProgress ? (
                    <View style={styles.preScreenLink}>
                      <ActivityIndicator size="small" color={Colors.signalLive} />
                      <Text style={styles.preScreenLinkText}>
                        Rehearsing {batchProgress.done}/${batchProgress.total}…
                      </Text>
                    </View>
                  ) : null}
                </View>

                {preMatchBannerError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorBannerText}>{preMatchBannerError}</Text>
                  </View>
                ) : null}

                {requiresApiKeyPrompt ? renderApiKeyPromptCard(true) : null}

                {/* =================================================================
                    HERO PRECISION TOP 3 CARD (Internal Rehearsal + Playbooks + Link)
                   ================================================================= */}
                {!hunting && activeLoungeCandidate ? (() => {
                  const loungeFirst =
                    activeLoungeCandidate.name.split(/\s+/)[0] || activeLoungeCandidate.name;
                  const loungePm = activeLoungePreMatch;
                  const loungeLoading =
                    Boolean(preMatchingKeys[activeLoungeCandidate.key]) ||
                    (batchPreMatching && !loungePm?.ok);
                  const loungeDecision = getDecisionStatus(activeLoungeCandidate.key);
                  const loungeApproved = loungeDecision === 'approved';
                  const loungeConnected = loungeDecision === 'connected';
                  const loungeUnlocked =
                    loungeApproved || loungeConnected || Boolean(activeLoungeLockedBet);
                  const loungeCopy = buildReachCopy(activeLoungeCandidate, loungePm);
                  const isLiveLlm = loungePm?.engineMode === 'live_llm';
                  const vMeta = loungePm?.ok
                    ? verdictMeta(loungePm.verdict, loungePm.mutualFitScore)
                    : null;
                  const dims = activeLoungeDimensions;
                  const dimRows: Array<{ key: string; label: string; value: number }> = dims
                    ? [
                        { key: 'domainFit', label: 'Domain Fit', value: dims.domainFit },
                        { key: 'stageAlignment', label: 'Stage Fit', value: dims.stageAlignment },
                        { key: 'dealUrgency', label: 'Urgency', value: dims.dealUrgency },
                        { key: 'warmPath', label: 'Warm Path', value: dims.warmPath },
                      ]
                    : [];
                  const fpt = activeLoungeStrategy?.fitPathTiming;
                  const fptTone = fpt ? fptProductTone(fpt.product) : null;
                  const activeLinkAnswer = activeLoungeReceptionLink
                    ? testAskAnswersByLinkId[activeLoungeReceptionLink.id]
                    : undefined;

                  return (
                    <View style={styles.loungeCard}>
                      {/* Clear Internal Rehearsal Header */}
                      <View style={styles.loungeHeader}>
                        <View style={styles.loungeTitleCol}>
                          <View style={styles.loungeTitleWrap}>
                            <Animated.View
                              style={[
                                styles.loungeLiveDot,
                                loungeLoading && { opacity: pulseAnim },
                              ]}
                            />
                            <Text style={styles.loungeTitle}>
                              Internal Rehearsal · Private to You
                            </Text>
                          </View>
                          <Text style={styles.loungeSubtitleNote}>
                            Precision Top 3 · Simulated locally; nobody is notified yet
                          </Text>
                        </View>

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

                      {/* Switchable Precision Top-3 Mini Tabs */}
                      {loungeTabs.length > 1 ? (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.loungeTabsRow}
                        >
                          {loungeTabs.map((tabCand, tabIdx) => {
                            const isActive = tabCand.key === activeLoungeCandidate.key;
                            const tabPm = preMatchesByKey[tabCand.key];
                            const tabLoading = Boolean(preMatchingKeys[tabCand.key]);
                            const tabFirst = tabCand.name.split(/\s+/)[0] || tabCand.name;
                            const tabLocked = ledgerBets.some(b => b.candidateKey === tabCand.key);
                            const tabFpt =
                              playbooksByKey[tabCand.key]?.fitPathTiming ||
                              computeFitPathTiming(tabCand, activeIntentText, tabPm);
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
                                  styles.loungeMiniTab,
                                  isActive && styles.loungeMiniTabActive,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.loungeMiniTabName,
                                    isActive && styles.loungeMiniTabNameActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  #{tabIdx + 1} {tabFirst}
                                </Text>
                                {tabLoading && !tabPm?.ok ? (
                                  <ActivityIndicator
                                    size="small"
                                    color={isActive ? Colors.ctaInk : Colors.signalLive}
                                  />
                                ) : (
                                  <Text
                                    style={[
                                      styles.loungeMiniTabScore,
                                      isActive && styles.loungeMiniTabScoreActive,
                                      tabLocked && styles.loungeMiniTabScoreLive,
                                    ]}
                                  >
                                    · {tabFpt.product}/27
                                  </Text>
                                )}
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      ) : null}

                      {/* Candidate Identity & Dual-Twin Rehearsal Strip */}
                      <View style={styles.faceOffBox}>
                        <View style={styles.faceOffRow}>
                          <View style={styles.faceOffTwinChip}>
                            <View style={styles.faceOffMyAvatar}>
                              <Text style={styles.faceOffMyAvatarText}>
                                {twinName.slice(0, 1).toUpperCase()}
                              </Text>
                            </View>
                            <View style={styles.faceOffChipMeta}>
                              <Text style={styles.faceOffTwinName} numberOfLines={1}>
                                {twinName}
                              </Text>
                              <Text style={styles.faceOffTwinRole} numberOfLines={1}>
                                Your Twin
                              </Text>
                            </View>
                          </View>

                          <View style={styles.faceOffBridge}>
                            <Text style={styles.faceOffBridgeArrows}>↔</Text>
                          </View>

                          <View style={styles.faceOffTwinChip}>
                            <View style={styles.faceOffPeerAvatar}>
                              {activeLoungeCandidate.avatarUrl ? (
                                <Image
                                  source={{ uri: activeLoungeCandidate.avatarUrl }}
                                  style={styles.avatarImage}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Text style={styles.faceOffPeerAvatarText}>
                                  {activeLoungeCandidate.initials}
                                </Text>
                              )}
                            </View>
                            <View style={styles.faceOffChipMeta}>
                              <Text style={styles.faceOffTwinName} numberOfLines={1}>
                                {loungeFirst}&apos;s Model
                              </Text>
                              <Text style={styles.faceOffTwinRole} numberOfLines={1}>
                                {activeLoungeCandidate.organization}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <Text style={styles.faceOffSubline} numberOfLines={1}>
                          {activeLoungeCandidate.name} · {activeLoungeCandidate.role} ·{' '}
                          {warmPlatformSignal(activeLoungeCandidate)}
                        </Text>
                      </View>

                      {/* LEAP 2: Fit × Path × Timing = {product}/27 Multiplicative Strip */}
                      {fpt && fptTone ? (
                        <View style={styles.fptStrip}>
                          <View style={styles.fptHeaderRow}>
                            <Text style={styles.fptEquation}>
                              Fit {fpt.fit.score} × Path {fpt.path.score} × Timing{' '}
                              {fpt.timing.score}
                            </Text>
                            <View
                              style={[
                                styles.fptProductPill,
                                { backgroundColor: fptTone.bg, borderColor: fptTone.border },
                              ]}
                            >
                              <Text style={[styles.fptProductText, { color: fptTone.text }]}>
                                = {fpt.product}/27
                              </Text>
                            </View>
                          </View>

                          <View style={styles.fptEvidenceStack}>
                            <Text style={styles.fptEvidenceRow} numberOfLines={2}>
                              <Text style={styles.fptEvidenceKey}>Fit ({fpt.fit.score}/3): </Text>
                              {fpt.fit.evidence}
                            </Text>
                            <Text style={styles.fptEvidenceRow} numberOfLines={2}>
                              <Text style={styles.fptEvidenceKey}>Path ({fpt.path.score}/3): </Text>
                              {fpt.path.evidence}
                            </Text>
                            <Text style={styles.fptEvidenceRow} numberOfLines={2}>
                              <Text style={styles.fptEvidenceKey}>
                                Timing ({fpt.timing.score}/3):{' '}
                              </Text>
                              {fpt.timing.evidence}
                            </Text>
                          </View>
                        </View>
                      ) : null}

                      {/* Smooth Segmented Toggle: Playbook Cards | 4-Round Rehearsal */}
                      <View style={styles.modeSegmentWrap}>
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
                            Playbook Cards
                          </Text>
                        </Pressable>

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
                            4-Round Rehearsal
                          </Text>
                        </Pressable>
                      </View>

                      {/* TAB 1: PLAYBOOK CARDS */}
                      {loungeDetailTab === 'playbooks' ? (
                        <View style={styles.playbooksSection}>
                          <View style={styles.playbookSortRow}>
                            <Text style={styles.playbookSortLabel}>Sort strategies:</Text>
                            <View style={styles.playbookSortPills}>
                              <Pressable
                                onPress={() => setPlaybookSort('ev')}
                                style={[
                                  styles.sortPill,
                                  playbookSort === 'ev' && styles.sortPillActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.sortPillText,
                                    playbookSort === 'ev' && styles.sortPillTextActive,
                                  ]}
                                >
                                  Expected Value
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => setPlaybookSort('probability')}
                                style={[
                                  styles.sortPill,
                                  playbookSort === 'probability' && styles.sortPillActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.sortPillText,
                                    playbookSort === 'probability' && styles.sortPillTextActive,
                                  ]}
                                >
                                  Probability
                                </Text>
                              </Pressable>
                            </View>
                          </View>

                          {loadingPlaybookKey === activeLoungeCandidate.key &&
                          sortedActivePlaybooks.length === 0 ? (
                            <View style={styles.loungeChatLoading}>
                              <ActivityIndicator size="small" color={Colors.signalLive} />
                              <Text style={styles.loungeChatLoadingText}>
                                Generating calibrated playbooks for {loungeFirst}…
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.playbooksList}>
                              {sortedActivePlaybooks.map(pb => {
                                const isThisLocked =
                                  activeLoungeLockedBet?.playbookId === pb.id ||
                                  (activeLoungeLockedBet?.playbookTitle === pb.title &&
                                    activeLoungeLockedBet?.candidateKey ===
                                      activeLoungeCandidate.key);
                                const isLocking = lockingPlaybookId === pb.id;
                                const isCopied = copiedId === `skel_${pb.id}`;

                                return (
                                  <View
                                    key={pb.id}
                                    style={[
                                      styles.playbookCard,
                                      isThisLocked && styles.playbookCardLocked,
                                    ]}
                                  >
                                    <View style={styles.playbookCardTop}>
                                      <View style={styles.playbookTitleWrap}>
                                        <Text style={styles.playbookTitle}>{pb.title}</Text>
                                        <Text style={styles.playbookChannelTag}>
                                          {pb.channel.replace('_', ' ').toUpperCase()} · Check-in{' '}
                                          {pb.checkInDate}
                                        </Text>
                                      </View>

                                      <View
                                        style={[
                                          styles.probBadge,
                                          pb.isTooUncertain
                                            ? styles.probBadgeUncertain
                                            : styles.probBadgeGrounded,
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.probBadgeText,
                                            pb.isTooUncertain && styles.probBadgeTextUncertain,
                                          ]}
                                        >
                                          {pb.probabilityDisplay}
                                        </Text>
                                      </View>
                                    </View>

                                    <View style={styles.playbookMetaStack}>
                                      <Text style={styles.playbookMetaLine}>
                                        <Text style={styles.playbookMetaKey}>Expected Value: </Text>
                                        {pb.expectedValueLabel}
                                      </Text>
                                      <Text style={styles.playbookMetaLine}>
                                        <Text style={styles.playbookMetaKey}>Downside: </Text>
                                        {pb.downside}
                                      </Text>
                                    </View>

                                    {/* Copyable First-Message Skeleton */}
                                    <View style={styles.skeletonBox}>
                                      <View style={styles.skeletonHeader}>
                                        <Text style={styles.skeletonLabel}>
                                          FIRST-MESSAGE SKELETON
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

                                    {/* Lock Bet & Prepare Intro CTA */}
                                    {isThisLocked ? (
                                      <View style={styles.betLockedFooter}>
                                        <View style={styles.emeraldCuePill}>
                                          <Lock
                                            color={Colors.signalLive}
                                            size={10.5}
                                            strokeWidth={2.4}
                                          />
                                          <Text style={styles.emeraldCueText}>
                                            Bet Locked · Immutable in Ledger
                                          </Text>
                                        </View>
                                        <Pressable
                                          onPress={handleToggleLedger}
                                          style={({ pressed }) => [pressed && styles.pressed]}
                                        >
                                          <Text style={styles.viewLedgerLink}>Open Ledger →</Text>
                                        </Pressable>
                                      </View>
                                    ) : (
                                      <Pressable
                                        onPress={() => {
                                          if (fpt) {
                                            handleLockBet(activeLoungeCandidate, pb, fpt);
                                          }
                                        }}
                                        disabled={isLocking || !fpt}
                                        style={({ pressed }) => [
                                          styles.lockBetBtn,
                                          isLocking && styles.btnDisabled,
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        {isLocking ? (
                                          <ActivityIndicator size="small" color={Colors.ctaInk} />
                                        ) : (
                                          <Lock color={Colors.ctaInk} size={13} strokeWidth={2.2} />
                                        )}
                                        <Text style={styles.lockBetBtnText}>
                                          Lock Bet &amp; Prepare Intro →
                                        </Text>
                                      </Pressable>
                                    )}
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      ) : (
                        /* TAB 2: 4-ROUND INTERNAL REHEARSAL */
                        <View style={styles.loungeChatSection}>
                          {loungeLoading && !loungePm?.ok ? (
                            <View style={styles.loungeChatLoading}>
                              <ActivityIndicator size="small" color={Colors.signalLive} />
                              <Text style={styles.loungeChatLoadingText}>
                                {twinName} is running private 4-round rehearsal with {loungeFirst}
                                &apos;s model…
                              </Text>
                            </View>
                          ) : loungePm?.ok ? (
                            <>
                              <View style={styles.loungeBubblesList}>
                                {loungePm.turns.map(turn => {
                                  const isMine = turn.speaker === 'my_twin';
                                  return (
                                    <View
                                      key={`${activeLoungeCandidate.key}_lounge_r${turn.round}`}
                                      style={[
                                        styles.loungeBubble,
                                        isMine ? styles.loungeBubbleMine : styles.loungeBubblePeer,
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.loungeBubbleSpeaker,
                                          !isMine && styles.loungeBubbleSpeakerPeer,
                                        ]}
                                      >
                                        R{turn.round} · {isMine ? twinName : `${loungeFirst}'s Model`}
                                      </Text>
                                      <Text style={styles.loungeBubbleText}>{turn.text}</Text>
                                    </View>
                                  );
                                })}
                              </View>

                              {/* 100-Point Rehearsal Scorecard */}
                              {vMeta ? (
                                <View style={styles.scorecardBox}>
                                  <View style={styles.scorecardTopRow}>
                                    <View style={styles.scorecardHeroGroup}>
                                      <View style={styles.scorecardBigWrap}>
                                        <Text style={styles.scorecardBigNum}>
                                          {loungePm.mutualFitScore}
                                        </Text>
                                        <Text style={styles.scorecardBigDenom}> / 100</Text>
                                      </View>
                                      <View
                                        style={[
                                          styles.verdictPill,
                                          { backgroundColor: vMeta.bg, borderColor: vMeta.border },
                                        ]}
                                      >
                                        <Text
                                          style={[styles.verdictPillText, { color: vMeta.text }]}
                                        >
                                          {vMeta.label}
                                        </Text>
                                      </View>
                                    </View>
                                    <Text style={styles.bestViaText}>
                                      Best via {loungePm.recommendedChannel.toUpperCase()}
                                    </Text>
                                  </View>

                                  {dimRows.length === 4 ? (
                                    <View style={styles.dimGridRows}>
                                      {[dimRows.slice(0, 2), dimRows.slice(2, 4)].map(
                                        (pair, pIdx) => (
                                          <View key={`dim_row_${pIdx}`} style={styles.dimPairRow}>
                                            {pair.map(dim => (
                                              <View key={dim.key} style={styles.dimCell}>
                                                <View style={styles.dimLabelRow}>
                                                  <Text style={styles.dimLabel} numberOfLines={1}>
                                                    {dim.label}
                                                  </Text>
                                                  <Text style={styles.dimVal}>{dim.value}</Text>
                                                </View>
                                                <View style={styles.dimTrack}>
                                                  <View
                                                    style={[
                                                      styles.dimFill,
                                                      {
                                                        width: `${Math.max(8, Math.min(100, dim.value))}%`,
                                                        backgroundColor: dimensionBarColor(
                                                          dim.value,
                                                        ),
                                                      },
                                                    ]}
                                                  />
                                                </View>
                                              </View>
                                            ))}
                                          </View>
                                        ),
                                      )}
                                    </View>
                                  ) : null}

                                  <View style={styles.whyMeetBlock}>
                                    <Text style={styles.whyMeetLabel}>REHEARSAL SYNTHESIS</Text>
                                    <Text style={styles.whyMeetBody}>
                                      {loungePm.synergySummary}
                                    </Text>
                                  </View>
                                </View>
                              ) : null}

                              {!loungeUnlocked ? (
                                <View style={styles.decisionRow}>
                                  <Pressable
                                    onPress={() => handlePassMatch(activeLoungeCandidate, loungePm)}
                                    style={({ pressed }) => [
                                      styles.passBtn,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Text style={styles.passBtnText}>Pass silently</Text>
                                  </Pressable>

                                  <Pressable
                                    onPress={() => setLoungeDetailTab('playbooks')}
                                    style={({ pressed }) => [
                                      styles.approveBtn,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Text style={styles.approveBtnText} numberOfLines={1}>
                                      Choose Playbook &amp; Lock →
                                    </Text>
                                  </Pressable>
                                </View>
                              ) : null}
                            </>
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
                                Run 4-Round Internal Rehearsal
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      )}

                      {/* ===============================================================
                          LEAP 3: UNLOCKED WARM INTRO + INVITE-ONLY RECEPTION LINK
                         =============================================================== */}
                      {loungeUnlocked ? (
                        <View style={styles.loungeUnlockedBox}>
                          <View style={styles.approvedWarmTop}>
                            <View style={styles.emeraldCuePill}>
                              <Check color={Colors.signalLive} size={11} strokeWidth={2.5} />
                              <Text style={styles.emeraldCueText}>
                                {loungeConnected
                                  ? `Sent via ${(persistedDecisions[activeLoungeCandidate.key]?.approvedChannel || 'direct').toUpperCase()}`
                                  : activeLoungeLockedBet
                                    ? `Bet locked · Check-in ${activeLoungeLockedBet.checkInDate}`
                                    : 'Warm intro unlocked'}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.warmIntroSubject} numberOfLines={1}>
                            {loungeCopy.emailSubject}
                          </Text>
                          <Text style={styles.warmIntroBody} numberOfLines={3}>
                            {loungeCopy.emailBody}
                          </Text>

                          <View style={styles.reachActionRow}>
                            <Pressable
                              onPress={() =>
                                handleOpenReachChannel(activeLoungeCandidate, 'email', true)
                              }
                              style={({ pressed }) => [
                                styles.reachPill,
                                styles.reachPillReady,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Mail color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                              <Text style={styles.reachPillText}>Email</Text>
                            </Pressable>

                            <Pressable
                              onPress={() =>
                                handleOpenReachChannel(activeLoungeCandidate, 'x', true)
                              }
                              style={({ pressed }) => [
                                styles.reachPill,
                                styles.reachPillReady,
                                pressed && styles.pressed,
                              ]}
                            >
                              <ExternalLink color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                              <Text style={styles.reachPillText}>X DM</Text>
                            </Pressable>

                            <Pressable
                              onPress={() =>
                                handleOpenReachChannel(activeLoungeCandidate, 'linkedin', true)
                              }
                              style={({ pressed }) => [
                                styles.reachPill,
                                styles.reachPillReady,
                                pressed && styles.pressed,
                              ]}
                            >
                              <ExternalLink color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                              <Text style={styles.reachPillText}>LinkedIn</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleStartCall(activeLoungeCandidate)}
                              style={({ pressed }) => [
                                styles.callDarkPill,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Phone color={Colors.ctaInk} size={12.5} strokeWidth={2.1} />
                              <Text style={styles.callDarkPillText}>Voice</Text>
                            </Pressable>
                          </View>

                          {/* Invite-Only Reception Link Panel */}
                          <View style={styles.receptionCard}>
                            <View style={styles.receptionHeader}>
                              <View style={styles.eyebrowRow}>
                                <Link2 color={Colors.inkPrimary} size={13} strokeWidth={2.1} />
                                <Text style={styles.receptionTitle}>
                                  Invite-Only Reception Link
                                </Text>
                              </View>
                              {activeLoungeReceptionLink ? (
                                <View
                                  style={[
                                    styles.linkStatusBadge,
                                    activeLoungeReceptionLink.status === 'revoked' &&
                                      styles.linkStatusBadgeRevoked,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.linkStatusText,
                                      activeLoungeReceptionLink.status === 'revoked' &&
                                        styles.linkStatusTextRevoked,
                                    ]}
                                  >
                                    {activeLoungeReceptionLink.status === 'active'
                                      ? 'Active · 1-Person'
                                      : 'Revoked'}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            {!activeLoungeReceptionLink ||
                            activeLoungeReceptionLink.status === 'revoked' ? (
                              <>
                                <Text style={styles.receptionDesc}>
                                  Share a 1-person Reception Twin link exclusively for {loungeFirst}
                                  . Strictly answers from your{' '}
                                  {approvedMaterials.filter(m => m.enabled).length} Approved
                                  Materials and escalates valuation/terms directly to you.
                                </Text>
                                <Pressable
                                  onPress={() =>
                                    handleGenerateReceptionLink(
                                      activeLoungeCandidate,
                                      activeLoungeLockedBet?.id,
                                    )
                                  }
                                  disabled={creatingLinkForKey === activeLoungeCandidate.key}
                                  style={({ pressed }) => [
                                    styles.receptionCtaBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  {creatingLinkForKey === activeLoungeCandidate.key ? (
                                    <ActivityIndicator size="small" color={Colors.ctaInk} />
                                  ) : (
                                    <Link2 color={Colors.ctaInk} size={13.5} strokeWidth={2.1} />
                                  )}
                                  <Text style={styles.receptionCtaBtnText}>
                                    Generate Invite-Only Reception Link
                                  </Text>
                                </Pressable>
                              </>
                            ) : (
                              <>
                                <View style={styles.receptionUrlBox}>
                                  <Text style={styles.receptionUrlText} numberOfLines={1}>
                                    {activeLoungeReceptionLink.url}
                                  </Text>
                                  <View style={styles.receptionUrlActions}>
                                    <Pressable
                                      onPress={() =>
                                        markCopied(
                                          `link_${activeLoungeReceptionLink.id}`,
                                          activeLoungeReceptionLink.url,
                                        )
                                      }
                                      style={({ pressed }) => [
                                        styles.copyMiniBtn,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Text style={styles.copyMiniBtnText}>
                                        {copiedId === `link_${activeLoungeReceptionLink.id}`
                                          ? 'Copied'
                                          : 'Copy'}
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() => {
                                        Share.share({
                                          title: `Private Reception Brief for ${loungeFirst}`,
                                          message: `Hi ${loungeFirst} — here is a private 1-person Reception Link where you can skim my approved context or ask a quick question: ${activeLoungeReceptionLink.url}`,
                                        }).catch(() => {});
                                      }}
                                      style={({ pressed }) => [
                                        styles.copyMiniBtn,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Text style={styles.copyMiniBtnText}>Share</Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() =>
                                        handleRevokeReceptionLink(activeLoungeReceptionLink.id)
                                      }
                                      style={({ pressed }) => [
                                        styles.revokeMiniBtn,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Text style={styles.revokeMiniBtnText}>Revoke</Text>
                                    </Pressable>
                                  </View>
                                </View>

                                {/* Inline Test-Ask Reception Twin */}
                                <View style={styles.testAskWrap}>
                                  <Text style={styles.testAskLabel}>
                                    Test-ask your Reception Twin as {loungeFirst}
                                  </Text>
                                  <View style={styles.testAskQuickChips}>
                                    <Pressable
                                      onPress={() =>
                                        handleTestAskReceptionTwin(
                                          activeLoungeReceptionLink,
                                          'What are you focused on right now?',
                                        )
                                      }
                                      style={({ pressed }) => [
                                        styles.testAskChip,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Text style={styles.testAskChipText}>
                                        Ask approved context
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() =>
                                        handleTestAskReceptionTwin(
                                          activeLoungeReceptionLink,
                                          'What is your valuation and equity terms?',
                                        )
                                      }
                                      style={({ pressed }) => [
                                        styles.testAskChipDanger,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <ShieldAlert
                                        color={Colors.signalDanger}
                                        size={11}
                                        strokeWidth={2.1}
                                      />
                                      <Text style={styles.testAskChipDangerText}>
                                        Test valuation red-line
                                      </Text>
                                    </Pressable>
                                  </View>

                                  <View style={styles.testAskInputRow}>
                                    <TextInput
                                      value={testAskDraft}
                                      onChangeText={setTestAskDraft}
                                      onSubmitEditing={() =>
                                        handleTestAskReceptionTwin(activeLoungeReceptionLink)
                                      }
                                      placeholder="Ask anything to test guardrails…"
                                      placeholderTextColor={Colors.inkTertiary}
                                      style={styles.testAskInput}
                                    />
                                    <Pressable
                                      onPress={() =>
                                        handleTestAskReceptionTwin(activeLoungeReceptionLink)
                                      }
                                      disabled={!testAskDraft.trim() || testAskLoading}
                                      style={({ pressed }) => [
                                        styles.testAskSendBtn,
                                        (!testAskDraft.trim() || testAskLoading) &&
                                          styles.btnDisabled,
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

                                  {activeLinkAnswer ? (
                                    <View
                                      style={[
                                        styles.receptionAnswerBox,
                                        activeLinkAnswer.escalatedToOwner &&
                                          styles.receptionAnswerBoxGuardrail,
                                      ]}
                                    >
                                      <View style={styles.receptionAnswerHead}>
                                        {activeLinkAnswer.escalatedToOwner ? (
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
                                            activeLinkAnswer.escalatedToOwner &&
                                              styles.receptionAnswerTagGuardrail,
                                          ]}
                                        >
                                          {activeLinkAnswer.escalatedToOwner
                                            ? 'Red-Line Guardrail · Escalated to You'
                                            : `Approved Materials · ${activeLinkAnswer.citedMaterialTitles.join(', ')}`}
                                        </Text>
                                      </View>
                                      <Text style={styles.receptionAnswerBody}>
                                        {activeLinkAnswer.reply}
                                      </Text>
                                    </View>
                                  ) : null}
                                </View>
                              </>
                            )}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })() : null}

                {/* Scouting / Empty States */}
                {hunting && visibleResults.length === 0 ? (
                  <View style={styles.scoutingCard}>
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                    <Text style={styles.scoutingCardTitle}>
                      {twinName} is selecting Precision Top 3…
                    </Text>
                    <Text style={styles.scoutingCardBody}>
                      Checking public signals and scoring Fit × Path × Timing before anyone is
                      notified.
                    </Text>
                  </View>
                ) : visibleResults.length === 0 ? (
                  <View style={styles.scoutingCard}>
                    <Text style={styles.scoutingCardTitle}>No matches left in this batch</Text>
                    <Text style={styles.scoutingCardBody}>
                      Ask {twinName} a follow-up below or load more profiles from the open web.
                    </Text>
                    {hasMoreHunt ? (
                      <Pressable
                        onPress={handleExpandHunt}
                        style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
                      >
                        <Plus color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                        <Text style={styles.obsidianPillBtnText}>Load more people</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  /* Collapsed Full Pool Toggle (keeps focus on Precision Top 3) */
                  <View style={styles.matchesSection}>
                    <Pressable
                      onPress={() => setFullPoolExpanded(prev => !prev)}
                      style={({ pressed }) => [
                        styles.poolToggleBar,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.poolToggleText}>
                        {fullPoolExpanded
                          ? `Hide full pool (${visibleResults.length})`
                          : `View full pool (${visibleResults.length})`}
                      </Text>
                      {fullPoolExpanded ? (
                        <ChevronUp color={Colors.inkSecondary} size={15} strokeWidth={2.1} />
                      ) : (
                        <ChevronDown color={Colors.inkSecondary} size={15} strokeWidth={2.1} />
                      )}
                    </Pressable>

                    {fullPoolExpanded ? (
                      <>
                        <View style={styles.resultsCard}>
                          {visibleResults.map((person, index) => {
                            const expanded = expandedCandidateKey === person.key;
                            const isInLounge = activeLoungeCandidate?.key === person.key;
                            const pm = preMatchesByKey[person.key];
                            const decision = getDecisionStatus(person.key);
                            const isPreMatching = Boolean(preMatchingKeys[person.key]);
                            const isApproved = decision === 'approved';
                            const isConnected = decision === 'connected';
                            const isLocked = ledgerBets.some(b => b.candidateKey === person.key);
                            const fptItem =
                              playbooksByKey[person.key]?.fitPathTiming ||
                              computeFitPathTiming(person, activeIntentText, pm);
                            const fptItemTone = fptProductTone(fptItem.product);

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

                                        {isConnected ? (
                                          <Pressable
                                            onPress={() => handleBringToLounge(person)}
                                            style={styles.emeraldCuePill}
                                          >
                                            <Check
                                              color={Colors.signalLive}
                                              size={11}
                                              strokeWidth={2.5}
                                            />
                                            <Text style={styles.emeraldCueText}>Sent</Text>
                                          </Pressable>
                                        ) : isLocked || isApproved ? (
                                          <Pressable
                                            onPress={() => handleBringToLounge(person)}
                                            style={styles.emeraldCuePill}
                                          >
                                            <Lock
                                              color={Colors.signalLive}
                                              size={10.5}
                                              strokeWidth={2.4}
                                            />
                                            <Text style={styles.emeraldCueText}>Locked</Text>
                                          </Pressable>
                                        ) : isPreMatching ? (
                                          <ActivityIndicator
                                            size="small"
                                            color={Colors.signalLive}
                                          />
                                        ) : (
                                          <Pressable
                                            onPress={() => handleBringToLounge(person)}
                                            style={[
                                              styles.scoreCuePill,
                                              {
                                                backgroundColor: fptItemTone.bg,
                                                borderColor: fptItemTone.border,
                                              },
                                            ]}
                                          >
                                            <Text
                                              style={[
                                                styles.scoreCueText,
                                                { color: fptItemTone.text },
                                              ]}
                                            >
                                              {fptItem.product}/27
                                            </Text>
                                          </Pressable>
                                        )}
                                      </View>

                                      <Text style={styles.personRoleText} numberOfLines={1}>
                                        {person.role} · {person.organization}
                                      </Text>

                                      <Text style={styles.warmSignalText} numberOfLines={1}>
                                        {isInLounge ? 'Active in Top 3 · ' : ''}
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
                                  <View style={styles.inlineDrawer}>
                                    <Pressable
                                      onPress={() => handleBringToLounge(person)}
                                      style={({ pressed }) => [
                                        styles.obsidianFullBtn,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Sparkles color={Colors.ctaInk} size={14} strokeWidth={2} />
                                      <Text style={styles.obsidianFullBtnText}>
                                        Open Playbooks &amp; Rehearsal →
                                      </Text>
                                    </Pressable>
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
                    ) : null}
                  </View>
                )}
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
              STATE C — LEDGER VIEW (Locked Bets, Outcomes, Approved Materials & Links)
             ================================================================= */}
          {viewMode === 'ledger' ? (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.introsScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Calibration Metrics Summary */}
              <View style={styles.editorialCard}>
                <View style={styles.loungeHeader}>
                  <View style={styles.eyebrowRow}>
                    <BookOpen color={Colors.inkPrimary} size={14} strokeWidth={2.1} />
                    <Text style={styles.loungeTitle}>Decision Ledger &amp; Calibration</Text>
                  </View>
                  <Text style={styles.bestViaText}>Immutable odds</Text>
                </View>

                <View style={styles.metricsGrid}>
                  <View style={styles.metricTile}>
                    <Text style={styles.metricValue}>{ledgerMetrics.totalBets}</Text>
                    <Text style={styles.metricLabel}>Locked Bets</Text>
                  </View>
                  <View style={styles.metricTile}>
                    <Text style={styles.metricValue}>{ledgerMetrics.settledBets}</Text>
                    <Text style={styles.metricLabel}>Settled</Text>
                  </View>
                  <View style={styles.metricTile}>
                    <Text style={styles.metricValue}>
                      {ledgerMetrics.hitRatePct !== null ? `${ledgerMetrics.hitRatePct}%` : '—'}
                    </Text>
                    <Text style={styles.metricLabel}>Hit Rate</Text>
                  </View>
                  <View style={styles.metricTile}>
                    <Text style={styles.metricValue}>
                      {ledgerMetrics.avgPredictedMidPct !== null
                        ? `${ledgerMetrics.avgPredictedMidPct}%`
                        : '—'}
                    </Text>
                    <Text style={styles.metricLabel}>Predicted</Text>
                  </View>
                </View>

                <Text style={styles.calibrationSubline}>
                  Responses: {ledgerMetrics.humanResponseCount} Human ·{' '}
                  {ledgerMetrics.theirAiResponseCount} Their AI
                  {ledgerMetrics.calibrationGapPct !== null
                    ? ` · Gap ${ledgerMetrics.calibrationGapPct >= 0 ? '+' : ''}${ledgerMetrics.calibrationGapPct}%`
                    : ''}
                </Text>
              </View>

              {/* Locked Bets List */}
              <View style={styles.ledgerSectionHeader}>
                <Text style={styles.ledgerSectionTitle}>
                  Locked Bets ({ledgerBets.length})
                </Text>
              </View>

              {ledgerBets.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <Lock color={Colors.inkSecondary} size={17} strokeWidth={2} />
                  </View>
                  <Text style={styles.emptyCardTitle}>No locked bets yet</Text>
                  <Text style={styles.emptyCardBody}>
                    Pick a Playbook Card on your Precision Top 3 and tap &ldquo;Lock Bet &amp;
                    Prepare Intro&rdquo; to freeze probabilities and track real outcomes.
                  </Text>
                  <Pressable
                    onPress={handleReturnHome}
                    style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.obsidianPillBtnText}>Find Precision Top 3</Text>
                    <ArrowRight color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                  </Pressable>
                </View>
              ) : (
                <View style={styles.cardsStack}>
                  {ledgerBets.map(bet => {
                    const isEditingOutcome = settlingBetId === bet.id;
                    const betTone = fptProductTone(bet.fitPathTiming?.product ?? 0);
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
                          <View
                            style={[
                              styles.fptProductPill,
                              { backgroundColor: betTone.bg, borderColor: betTone.border },
                            ]}
                          >
                            <Text style={[styles.fptProductText, { color: betTone.text }]}>
                              {bet.fitPathTiming?.product ?? 0}/27
                            </Text>
                          </View>
                        </View>

                        <View style={styles.immutableBox}>
                          <Text style={styles.playbookTitle}>{bet.playbookTitle}</Text>
                          <View style={styles.immutableProbRow}>
                            <Lock color={Colors.inkSecondary} size={11.5} strokeWidth={2.2} />
                            <Text style={styles.immutableProbText}>
                              Locked: {bet.lockedProbabilityDisplay} · Check-in {bet.checkInDate}
                            </Text>
                          </View>
                          <Text style={styles.playbookMetaLine}>
                            <Text style={styles.playbookMetaKey}>Downside: </Text>
                            {bet.lockedDownside}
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
                                {bet.outcome.reason
                                  ? ` · ${outcomeReasonLabel(bet.outcome.reason)}`
                                  : ''}
                                {' · '}
                                {bet.outcome.responderType === 'their_ai' ? 'Their AI' : 'Human'}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() => {
                                setOutcomeDraftStage(bet.outcome!.stage);
                                setOutcomeDraftReason(bet.outcome!.reason || 'trust');
                                setOutcomeDraftResponder(bet.outcome!.responderType);
                                setSettlingBetId(bet.id);
                              }}
                              style={({ pressed }) => [pressed && styles.pressed]}
                            >
                              <Text style={styles.editOutcomeLink}>Edit</Text>
                            </Pressable>
                          </View>
                        ) : isEditingOutcome ? (
                          <View style={styles.outcomeEditor}>
                            <Text style={styles.outcomeEditorLabel}>OUTCOME STAGE</Text>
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

                            <Text style={styles.outcomeEditorLabel}>PRIMARY DRIVER</Text>
                            <View style={styles.outcomeChipsWrap}>
                              {OUTCOME_REASON_OPTIONS.map(opt => (
                                <Pressable
                                  key={opt.id}
                                  onPress={() => setOutcomeDraftReason(opt.id)}
                                  style={[
                                    styles.outcomeChip,
                                    outcomeDraftReason === opt.id && styles.outcomeChipActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.outcomeChipText,
                                      outcomeDraftReason === opt.id && styles.outcomeChipTextActive,
                                    ]}
                                  >
                                    {opt.label}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>

                            <Text style={styles.outcomeEditorLabel}>RESPONDER</Text>
                            <View style={styles.outcomeChipsWrap}>
                              {RESPONDER_OPTIONS.map(opt => (
                                <Pressable
                                  key={opt.id}
                                  onPress={() => setOutcomeDraftResponder(opt.id)}
                                  style={[
                                    styles.outcomeChip,
                                    outcomeDraftResponder === opt.id && styles.outcomeChipActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.outcomeChipText,
                                      outcomeDraftResponder === opt.id &&
                                        styles.outcomeChipTextActive,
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
                                <Text style={styles.approveBtnText}>Save Outcome</Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : (
                          <Pressable
                            onPress={() => {
                              setOutcomeDraftStage('met');
                              setOutcomeDraftReason('trust');
                              setOutcomeDraftResponder('human');
                              setSettlingBetId(bet.id);
                            }}
                            style={({ pressed }) => [
                              styles.recordOutcomeBtn,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={styles.recordOutcomeBtnText}>Record Outcome →</Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Approved Materials Section */}
              <View style={styles.ledgerSectionHeader}>
                <Text style={styles.ledgerSectionTitle}>
                  Approved Materials ({approvedMaterials.filter(m => m.enabled).length}/
                  {approvedMaterials.length})
                </Text>
                <Pressable
                  onPress={() => setAddingMaterial(prev => !prev)}
                  style={({ pressed }) => [styles.addSmallBtn, pressed && styles.pressed]}
                >
                  <Plus color={Colors.inkPrimary} size={12.5} strokeWidth={2.2} />
                  <Text style={styles.addSmallBtnText}>Add</Text>
                </Pressable>
              </View>

              {addingMaterial ? (
                <View style={styles.editorialCard}>
                  <TextInput
                    value={newMaterialTitle}
                    onChangeText={setNewMaterialTitle}
                    placeholder="Material title (e.g. Customer Proof Note)"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.materialInput}
                  />
                  <TextInput
                    value={newMaterialContent}
                    onChangeText={setNewMaterialContent}
                    placeholder="Approved text your Reception Twin is allowed to share…"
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
                      <Text style={styles.approveBtnText}>Save Material</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <View style={styles.resultsCard}>
                {approvedMaterials.map((mat, idx) => (
                  <View
                    key={mat.id}
                    style={[styles.materialRow, idx > 0 && styles.personRowDivider]}
                  >
                    <View style={styles.materialRowTop}>
                      <Text style={styles.materialRowTitle} numberOfLines={1}>
                        {mat.title}
                      </Text>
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
                          {mat.enabled ? 'Allowed' : 'Paused'}
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={styles.materialRowBody}>{mat.content}</Text>
                  </View>
                ))}
              </View>

              {/* Active Reception Links + Revoke Kill-Switch */}
              <View style={styles.ledgerSectionHeader}>
                <Text style={styles.ledgerSectionTitle}>
                  Reception Links ({activeReceptionLinksCount} active)
                </Text>
              </View>

              {receptionLinks.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardBody}>
                    No invite-only Reception Links generated yet. Lock a bet on Precision Top 3 to
                    issue a 1-person link with red-line guardrails.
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
                              {link.candidateOrg} · Escalations: {link.escalationsCount}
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
                              {isRevoked ? 'Revoked' : 'Active'}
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
                                  {copiedId === `ledger_link_${link.id}` ? 'Copied' : 'Copy Link'}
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
                                <Text style={styles.revokeKillBtnText}>Revoke Kill-Switch</Text>
                              </Pressable>
                            </>
                          ) : (
                            <Text style={styles.revokedNoteText}>
                              Link disabled · No longer answering questions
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
                      Run Precision Top 3 to rehearse fit privately. Candidates you haven&apos;t
                      locked yet wait here for your decision.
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
                          ? 'Back to Precision Top 3'
                          : 'Find someone to meet'}
                      </Text>
                      <ArrowRight color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.cardsStack}>
                    {waitingItems.map(({ candidate, preMatch }) => {
                      const chem = chemistryBadgeStyle(preMatch.mutualFitScore);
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

                            <View
                              style={[
                                styles.chemistryBadge,
                                { backgroundColor: chem.bg, borderColor: chem.border },
                              ]}
                            >
                              <Text style={[styles.chemistryScore, { color: chem.text }]}>
                                {preMatch.mutualFitScore}
                              </Text>
                              <Text style={[styles.chemistryDenom, { color: chem.text }]}>
                                /100
                              </Text>
                            </View>
                          </View>

                          <View style={styles.synergyPanel}>
                            <Text style={styles.chemistryEyebrow}>
                              Internal Rehearsal brief · Best via{' '}
                              {preMatch.recommendedChannel.toUpperCase()}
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
                              {transcriptOpen
                                ? 'Hide rehearsal transcript'
                                : `Read ${preMatch.turns.length}-round rehearsal`}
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
                                  <Text style={styles.transcriptSpeaker}>
                                    Round {turn.round} · {turn.speakerName}
                                  </Text>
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
                              <Text style={styles.passBtnText}>Pass silently</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleApproveMatch(candidate, preMatch, true)}
                              style={({ pressed }) => [
                                styles.approveBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.approveBtnText}>Approve warm intro →</Text>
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
                    <Text style={styles.emptyCardTitle}>No warm intros yet</Text>
                    <Text style={styles.emptyCardBody}>
                      Once you lock a bet or approve a match, your warm intro draft and 1-click
                      Email, X DM, and Call handoffs live here.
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
                      const copy = buildReachCopy(candidate, preMatch);
                      const isHighlighted = highlightedMatchedKey === candidate.key;
                      const isSent = decision.decisionStatus === 'connected';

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
                                <View style={styles.emeraldCuePill}>
                                  <Check color={Colors.signalLive} size={11} strokeWidth={2.5} />
                                  <Text style={styles.emeraldCueText}>
                                    {isSent
                                      ? `Sent · ${(decision.approvedChannel || 'direct').toUpperCase()}`
                                      : 'Approved'}
                                  </Text>
                                </View>
                              </View>
                              <Text style={styles.personRoleText} numberOfLines={1}>
                                {candidate.role} · {candidate.organization}
                              </Text>
                              <Text style={styles.warmSignalText} numberOfLines={1}>
                                {warmPlatformSignal(candidate)}
                                {preMatch?.ok ? ` · ${preMatch.mutualFitScore}/100` : ''}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.warmIntroBox}>
                            <Text style={styles.warmIntroSubject} numberOfLines={1}>
                              {copy.emailSubject}
                            </Text>
                            <Text style={styles.warmIntroBody} numberOfLines={3}>
                              {copy.emailBody}
                            </Text>
                          </View>

                          <View style={styles.reachActionRow}>
                            <Pressable
                              onPress={() => handleOpenReachChannel(candidate, 'email', true)}
                              style={({ pressed }) => [
                                styles.reachPill,
                                styles.reachPillReady,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Mail color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                              <Text style={styles.reachPillText}>Email</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleOpenReachChannel(candidate, 'x', true)}
                              style={({ pressed }) => [
                                styles.reachPill,
                                styles.reachPillReady,
                                pressed && styles.pressed,
                              ]}
                            >
                              <ExternalLink color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                              <Text style={styles.reachPillText}>X DM</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleOpenReachChannel(candidate, 'linkedin', true)}
                              style={({ pressed }) => [
                                styles.reachPill,
                                styles.reachPillReady,
                                pressed && styles.pressed,
                              ]}
                            >
                              <ExternalLink color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                              <Text style={styles.reachPillText}>LinkedIn</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleStartCall(candidate)}
                              style={({ pressed }) => [
                                styles.callDarkPill,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Phone color={Colors.ctaInk} size={12.5} strokeWidth={2.1} />
                              <Text style={styles.callDarkPillText}>Call</Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )
              ) : null}
            </ScrollView>
          ) : null}
        </KeyboardAvoidingView>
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
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 18,
  },
  homeHeroBlock: {
    alignItems: 'center',
    paddingTop: 8,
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
    flex: 1,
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
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 13,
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
    padding: 15,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 13,
    ...Shadows.card,
  },
  loungeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
    paddingVertical: 8,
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
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.55,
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

  /* 4-Round Rehearsal Bubbles */
  loungeChatSection: {
    gap: 10,
  },
  loungeChatLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  loungeChatLoadingText: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
    flexShrink: 1,
  },
  loungeBubblesList: {
    gap: 7,
  },
  loungeBubble: {
    paddingHorizontal: 12,
    paddingVertical: 9.5,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 3,
  },
  loungeBubbleMine: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderSubtle,
    marginRight: 14,
  },
  loungeBubblePeer: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.signalLiveBorder,
    marginLeft: 14,
  },
  loungeBubbleSpeaker: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkTertiary,
  },
  loungeBubbleSpeakerPeer: {
    color: Colors.signalLive,
  },
  loungeBubbleText: {
    fontSize: 12.5,
    lineHeight: 18,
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
});
