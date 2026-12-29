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
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import { LEGEND_PORTRAITS, matchLegendsForIdea } from '../../src/data/legends';
import { hasDirectLlmConfigured } from '../../src/services/directLlm';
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
import { RoundtableParticipant, useTwin } from '../../src/store/TwinContext';

type ScreenViewMode = 'home' | 'results' | 'intros';
type IntrosSubTab = 'waiting' | 'connected';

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
  ch?: TwinPreMatchResult['recommendedChannel'],
): PreChatApprovedChannel {
  if (ch === 'x' || ch === 'linkedin' || ch === 'reddit' || ch === 'email') return ch;
  return 'email';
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
  const hasModelKeyReady = apiOnline || hasDirectLlmConfigured(byokConfig);

  // Core 3-State Navigation: Home (default) | Results | Intros
  const [viewMode, setViewMode] = useState<ScreenViewMode>('home');
  const [introsSubTab, setIntrosSubTab] = useState<IntrosSubTab>('waiting');

  // Search Inputs (Home + Follow-up)
  const [homeDraft, setHomeDraft] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState('');
  const [activePromptLabel, setActivePromptLabel] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');

  // Infinite Multi-Platform Hunter state (silently runs '100x' in background)
  const [hunting, setHunting] = useState(false);
  const [expandingHunt, setExpandingHunt] = useState(false);
  const [huntPage, setHuntPage] = useState(1);
  const [hasMoreHunt, setHasMoreHunt] = useState(false);
  const [candidates, setCandidates] = useState<HuntedCandidate[]>([]);
  const [swarmReport, setSwarmReport] = useState<SwarmReport | null>(null);

  // Inline Expansion, Transcripts & Virtual Twin Lounge
  const [expandedCandidateKey, setExpandedCandidateKey] = useState<string | null>(null);
  const [expandedTranscriptKeys, setExpandedTranscriptKeys] = useState<Record<string, boolean>>({});
  const [highlightedMatchedKey, setHighlightedMatchedKey] = useState<string | null>(null);
  const [activeLoungeKey, setActiveLoungeKey] = useState<string | null>(null);
  const [loungeChatVisible, setLoungeChatVisible] = useState<boolean>(true);
  const userSelectedLoungeRef = useRef(false);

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

  // Hydrate persisted Double Opt-In decisions across launches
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
    return () => {
      alive = false;
    };
  }, []);

  // Gentle pulse dot while scouting or pre-screening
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
    () => activePromptLabel || activeSearchQuery || mind.currentGoal || 'high-signal founders and operators',
    [activePromptLabel, activeSearchQuery, mind.currentGoal],
  );

  const inviterDisplayName = useMemo(() => {
    const emailPrefix = authSession?.email?.split('@')[0];
    if (emailPrefix && emailPrefix.length >= 2) {
      return emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1);
    }
    return 'Founder';
  }, [authSession?.email]);

  // Execute a real multi-platform search silently in '100x' mode + auto-launch Virtual Twin Lounge on Top 3
  const runSearch = useCallback(
    async (displayLabel: string, queryText: string) => {
      const cleanLabel = displayLabel.trim();
      const cleanQuery = queryText.trim();
      if (!cleanQuery) return;

      Keyboard.dismiss();
      const sid = intentSessionRef.current + 1;
      intentSessionRef.current = sid;
      userSelectedLoungeRef.current = false;

      setActivePromptLabel(cleanLabel);
      setActiveSearchQuery(cleanQuery);
      setViewMode('results');
      setHunting(true);
      setExpandingHunt(false);
      setBatchPreMatching(false);
      setBatchProgress(null);
      setPreMatchingKeys({});
      setExpandedCandidateKey(null);
      setActiveLoungeKey(null);
      setLoungeChatVisible(true);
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
          pageSize: 8,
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

      // Auto-launch Virtual Twin Lounge deep-chat & 100-point scoring on Top 3 candidates immediately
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

  const handleHomeSubmit = useCallback(() => {
    const clean = homeDraft.trim();
    if (!clean) return;
    setFollowUpDraft('');
    runSearch(clean, clean);
  }, [homeDraft, runSearch]);

  const handleFollowUpSubmit = useCallback(() => {
    const clean = followUpDraft.trim();
    if (!clean) return;
    setFollowUpDraft('');
    runSearch(clean, clean);
  }, [followUpDraft, runSearch]);

  const handleChipPress = useCallback(
    (chip: { id: string; label: string; query: string }) => {
      setHomeDraft('');
      setFollowUpDraft('');
      runSearch(chip.label, chip.query);
    },
    [runSearch],
  );

  const handleReturnHome = useCallback(() => {
    Keyboard.dismiss();
    setViewMode('home');
  }, []);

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

  // Unscreened candidates eligible for batch pre-screen
  const unscreenedResults = useMemo(() => {
    return visibleResults.filter(c => {
      const status = getDecisionStatus(c.key);
      if (status === 'approved' || status === 'connected') return false;
      return !preMatchesByKey[c.key]?.ok;
    });
  }, [getDecisionStatus, preMatchesByKey, visibleResults]);

  // Waiting for you: pre-screened candidates awaiting Double Opt-In approval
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

  // Connected: Double Opt-In approved or connected warm intros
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

  // Virtual Twin Lounge tabs: Top 3 visible matches + any currently focused candidate outside Top 3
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

  const hasAnyScreenedInBatch = useMemo(() => {
    return visibleResults.some(c => Boolean(preMatchesByKey[c.key]?.ok));
  }, [preMatchesByKey, visibleResults]);

  const hasAnyDecidedInBatch = useMemo(() => {
    return visibleResults.some(c => {
      const st = getDecisionStatus(c.key);
      return st === 'approved' || st === 'connected';
    });
  }, [getDecisionStatus, visibleResults]);

  // Honest Happenstance "Searched" provenance: ONLY non-zero platforms (zero Reddit 0 / GitHub 0 noise)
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

  // Single candidate 4-round Twin-to-Twin pre-screen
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
          setPreMatchBannerError(res.error || 'Twin pre-screen failed.');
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

  // Focus any candidate in the Virtual Twin Lounge (triggering deep-chat if not yet scored)
  const handleBringToLounge = useCallback(
    (candidate: HuntedCandidate) => {
      userSelectedLoungeRef.current = true;
      setActiveLoungeKey(candidate.key);
      setLoungeChatVisible(true);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      if (!preMatchesByKey[candidate.key]?.ok && !preMatchingKeys[candidate.key]) {
        handleRunSinglePreChat(candidate, false);
      }
    },
    [handleRunSinglePreChat, preMatchesByKey, preMatchingKeys],
  );

  // Batch pre-screen top 4 candidates inline
  const handleAutoPreScreenTop4 = useCallback(async () => {
    const pool = unscreenedResults.length > 0 ? unscreenedResults : visibleResults;
    if (batchPreMatching || pool.length === 0) return;
    const sid = intentSessionRef.current;
    setRequiresApiKeyPrompt(false);
    setPreMatchBannerError(null);
    setBatchPreMatching(true);
    const targets = pool.slice(0, 4);
    setBatchProgress({ done: 0, total: targets.length });

    let bestCandidateKey: string | null = null;
    let bestScore = -1;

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
            if (result.mutualFitScore > bestScore) {
              bestScore = result.mutualFitScore;
              bestCandidateKey = result.candidateKey;
            }
          }
        },
      });

      if (intentSessionRef.current !== sid) return;

      if (batch.requiresApiKey) {
        setRequiresApiKeyPrompt(true);
      } else if (!batch.ok && batch.error) {
        setPreMatchBannerError(batch.error);
      } else if (bestCandidateKey && viewMode === 'results') {
        setExpandedCandidateKey(bestCandidateKey);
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
    viewMode,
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
    async (candidate: HuntedCandidate, preMatch: TwinPreMatchResult, switchToConnected = false) => {
      const bestChannel = toApprovedChannel(preMatch.recommendedChannel);
      const saved = await savePreChatDecisionMobile(
        preMatch.sessionId || '',
        candidate.key,
        'approved',
        bestChannel,
        { candidate, preMatch },
      );
      setPersistedDecisions(prev => ({ ...prev, [candidate.key]: saved.record }));
      setPreMatchesByKey(prev => ({
        ...prev,
        [candidate.key]: {
          ...preMatch,
          decisionStatus: 'approved',
          approvedChannel: bestChannel,
        },
      }));
      setHighlightedMatchedKey(candidate.key);
      if (switchToConnected) {
        setIntrosSubTab('connected');
      }
    },
    [],
  );

  const buildReachCopy = useCallback(
    (person: HuntedCandidate, pm?: TwinPreMatchResult) => {
      const firstName = person.name.split(/\s+/)[0] || person.name;
      const emailSubject =
        pm?.ok && pm.warmIntroEmail.subject
          ? pm.warmIntroEmail.subject
          : `${firstName} — quick note on ${activeIntentText.slice(0, 48)}`;
      const emailBody =
        pm?.ok && pm.warmIntroEmail.body
          ? pm.warmIntroEmail.body
          : `Hi ${firstName},\n\nSaw your work at ${person.organization}. I'm looking to connect around: ${activeIntentText}.\n\nWould love a brief 10-minute chat.\n\n— ${inviterDisplayName}`;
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
    [activeIntentText, inviterDisplayName],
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
        {twinName} runs real 4-round Twin-to-Twin pre-screening and never fabricates scores or
        transcripts. Add an OpenAI, DeepSeek, OpenRouter, Gemini, or Anthropic key in Twin Hub.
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
            MINIMAL LUXURY HEADER: LokaChat + {twinName} | Single Intros Pill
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

          <Pressable
            onPress={handleToggleIntros}
            style={({ pressed }) => [
              styles.introsPill,
              viewMode === 'intros' && styles.introsPillActive,
              pressed && styles.pressed,
            ]}
            accessibilityLabel="View warm intros"
          >
            <Text
              style={[
                styles.introsPillText,
                viewMode === 'intros' && styles.introsPillTextActive,
              ]}
            >
              Intros
            </Text>
            {totalIntrosCount > 0 ? (
              <View
                style={[
                  styles.introsCountBadge,
                  viewMode === 'intros' && styles.introsCountBadgeOnDark,
                ]}
              >
                <Text style={styles.introsCountText}>{totalIntrosCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={styles.flex1}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          {/* =================================================================
              STATE A — PURE CENTERED BOARDY HOME CANVAS (Default Landing)
             ================================================================= */}
          {viewMode === 'home' ? (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.homeScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.homeCenterBlock}>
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
                  {twinName} scouts the open web, talks to their Twin first, and only introduces
                  once you both say yes.
                </Text>

                {/* ONE Pure White Rounded Pill Search Bar (No 1x/10x/100x Toggle) */}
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
                    disabled={!homeDraft.trim()}
                    style={({ pressed }) => [
                      styles.sendCircleBtn,
                      !homeDraft.trim() && styles.sendCircleBtnIdle,
                      pressed && styles.pressed,
                    ]}
                    accessibilityLabel="Search people"
                  >
                    <ArrowUp color={Colors.ctaInk} size={16} strokeWidth={2.3} />
                  </Pressable>
                </View>

                {/* 4 Soft Prompt Chips */}
                <View style={styles.promptChipsWrap}>
                  {HOME_PROMPT_CHIPS.map(chip => (
                    <Pressable
                      key={chip.id}
                      onPress={() => handleChipPress(chip)}
                      style={({ pressed }) => [styles.promptChip, pressed && styles.pressed]}
                    >
                      <Text style={styles.promptChipText}>{chip.label}</Text>
                    </Pressable>
                  ))}
                </View>

                {/* Compact 3-Step AI Superpower Strip */}
                <View style={styles.homeStepsStrip}>
                  <View style={styles.homeStepCol}>
                    <Text style={styles.homeStepNum}>01</Text>
                    <Text style={styles.homeStepTitle}>Scout</Text>
                    <Text style={styles.homeStepSub} numberOfLines={1}>
                      Open web
                    </Text>
                  </View>
                  <Text style={styles.homeStepArrow}>→</Text>
                  <View style={styles.homeStepCol}>
                    <Text style={[styles.homeStepNum, styles.homeStepNumLive]}>02</Text>
                    <Text style={styles.homeStepTitle}>Twin Lounge</Text>
                    <Text style={styles.homeStepSub} numberOfLines={1}>
                      Chat &amp; score
                    </Text>
                  </View>
                  <Text style={styles.homeStepArrow}>→</Text>
                  <View style={styles.homeStepCol}>
                    <Text style={styles.homeStepNum}>03</Text>
                    <Text style={styles.homeStepTitle}>Double Opt-In</Text>
                    <Text style={styles.homeStepSub} numberOfLines={1}>
                      Warm intro
                    </Text>
                  </View>
                </View>
              </View>

              {/* Subtle Bottom Trust Note */}
              <View style={styles.homeTrustFooter}>
                <ShieldCheck color={Colors.inkTertiary} size={13} strokeWidth={1.8} />
                <Text style={styles.homeTrustText}>
                  Double opt-in · {twinName} never reaches out until you approve
                </Text>
              </View>
            </ScrollView>
          ) : null}

          {/* =================================================================
              STATE B — RESULTS + AUTO-LAUNCHED VIRTUAL TWIN LOUNGE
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
                    <Text style={styles.userBubbleText}>{activePromptLabel}</Text>
                  </View>
                </View>

                {/* Sleek 3-Step Progress Row: 1. Scouted -> 2. Twin Lounge -> 3. Decide */}
                <View style={styles.stepperBar}>
                  <View style={styles.stepperItem}>
                    <Text
                      style={[
                        styles.stepperText,
                        !hunting ? styles.stepperTextDone : styles.stepperTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {!hunting ? '✓ 1. Scouted' : '● 1. Scouting'}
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
                        ? '2. Twin Lounge'
                        : hasAnyDecidedInBatch
                          ? '✓ 2. Twin Lounge'
                          : '● 2. Twin Lounge'}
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
                      {hasAnyDecidedInBatch ? '✓ 3. Decided' : '3. Decide'}
                    </Text>
                  </View>
                </View>

                {/* Quiet Happenstance "Searched" Provenance Row (Non-Zero Platforms Only) */}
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
                        ? `${twinName} searching the open web…`
                        : searchedNonZeroPlatforms.length > 0
                          ? `Searched ${searchedNonZeroPlatforms.map(p => p.label).join(' · ')}`
                          : `Searched open web`}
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
                          ? `Lounge ${batchProgress.done}/${batchProgress.total}…`
                          : 'Screen more'}
                      </Text>
                    </Pressable>
                  ) : batchPreMatching && batchProgress ? (
                    <View style={styles.preScreenLink}>
                      <ActivityIndicator size="small" color={Colors.signalLive} />
                      <Text style={styles.preScreenLinkText}>
                        Lounge {batchProgress.done}/{batchProgress.total}…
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
                    HERO VIRTUAL TWIN LOUNGE CARD (Auto-Launched on Top 3 Matches)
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
                  const loungeUnlocked = loungeApproved || loungeConnected;
                  const loungeCopy = buildReachCopy(activeLoungeCandidate, loungePm);
                  const isLiveLlm = loungePm?.engineMode === 'live_llm';
                  const vMeta = loungePm?.ok
                    ? verdictMeta(loungePm.verdict, loungePm.mutualFitScore)
                    : null;
                  const dims = activeLoungeDimensions;
                  const dimRows: Array<{ key: string; label: string; value: number }> = dims
                    ? [
                        { key: 'domainFit', label: 'Domain Fit', value: dims.domainFit },
                        { key: 'stageAlignment', label: 'Deal & Stage', value: dims.stageAlignment },
                        { key: 'dealUrgency', label: 'Urgency', value: dims.dealUrgency },
                        { key: 'warmPath', label: 'Warm Path', value: dims.warmPath },
                      ]
                    : [];

                  return (
                    <View style={styles.loungeCard}>
                      {/* Lounge Header: Title + Honest Engine Mode Badge */}
                      <View style={styles.loungeHeader}>
                        <View style={styles.loungeTitleWrap}>
                          <Animated.View
                            style={[
                              styles.loungeLiveDot,
                              loungeLoading && { opacity: pulseAnim },
                            ]}
                          />
                          <Text style={styles.loungeTitle}>Virtual Twin Lounge</Text>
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
                            <Text style={styles.groundedBadgeText}>
                              Profile-Grounded · Add Key
                            </Text>
                          </Pressable>
                        )}
                      </View>

                      {/* Switchable Top-3 Candidate Mini Tabs */}
                      {loungeTabs.length > 1 ? (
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
                            const tabDec = getDecisionStatus(tabCand.key);
                            const tabUnlocked = tabDec === 'approved' || tabDec === 'connected';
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
                                  {tabFirst}
                                </Text>
                                {tabLoading && !tabPm?.ok ? (
                                  <ActivityIndicator
                                    size="small"
                                    color={isActive ? Colors.ctaInk : Colors.signalLive}
                                  />
                                ) : tabPm?.ok ? (
                                  <Text
                                    style={[
                                      styles.loungeMiniTabScore,
                                      isActive && styles.loungeMiniTabScoreActive,
                                      tabUnlocked && styles.loungeMiniTabScoreLive,
                                    ]}
                                  >
                                    · {tabPm.mutualFitScore}
                                  </Text>
                                ) : null}
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      ) : null}

                      {/* Dual-Twin Face-Off Header */}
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
                                {loungeFirst}&apos;s Twin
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

                      {/* 4-Round Twin-to-Twin Deep-Chat Bubbles (Visible by Default, Collapsible) */}
                      <View style={styles.loungeChatSection}>
                        <Pressable
                          onPress={() => setLoungeChatVisible(prev => !prev)}
                          style={({ pressed }) => [
                            styles.loungeChatHeaderToggle,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.loungeChatHeaderLeft}>
                            <MessageSquare
                              color={Colors.inkSecondary}
                              size={13}
                              strokeWidth={2}
                            />
                            <Text style={styles.loungeChatHeaderLabel}>
                              {loungePm?.ok
                                ? `${loungePm.turns.length}-round private Twin chat`
                                : 'Private Twin-to-Twin check'}
                            </Text>
                          </View>
                          <View style={styles.loungeChatToggleRight}>
                            <Text style={styles.loungeChatToggleText}>
                              {loungeChatVisible ? 'Hide chat' : 'Read 4-round chat'}
                            </Text>
                            {loungeChatVisible ? (
                              <ChevronUp color={Colors.inkSecondary} size={14} strokeWidth={2} />
                            ) : (
                              <ChevronDown color={Colors.inkSecondary} size={14} strokeWidth={2} />
                            )}
                          </View>
                        </Pressable>

                        {loungeChatVisible ? (
                          loungeLoading && !loungePm?.ok ? (
                            <View style={styles.loungeChatLoading}>
                              <ActivityIndicator size="small" color={Colors.signalLive} />
                              <Text style={styles.loungeChatLoadingText}>
                                {twinName} is talking with {loungeFirst}&apos;s Twin to score fit…
                              </Text>
                            </View>
                          ) : loungePm?.ok ? (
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
                                      R{turn.round} · {isMine ? twinName : `${loungeFirst}'s Twin`}
                                    </Text>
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
                                Start 4-round Twin chat
                              </Text>
                            </Pressable>
                          )
                        ) : null}
                      </View>

                      {/* 100-Point Chemistry Scorecard + 4-Dimension Bars + Why You Should Meet */}
                      {loungePm?.ok && vMeta ? (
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
                                <Text style={[styles.verdictPillText, { color: vMeta.text }]}>
                                  {vMeta.label}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.bestViaText}>
                              Best via {loungePm.recommendedChannel.toUpperCase()}
                            </Text>
                          </View>

                          {/* 4-Dimension Mini Progress Bars (2x2 Grid) */}
                          {dimRows.length === 4 ? (
                            <View style={styles.dimGridRows}>
                              {[dimRows.slice(0, 2), dimRows.slice(2, 4)].map((pair, pIdx) => (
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
                                              backgroundColor: dimensionBarColor(dim.value),
                                            },
                                          ]}
                                        />
                                      </View>
                                    </View>
                                  ))}
                                </View>
                              ))}
                            </View>
                          ) : null}

                          {/* Why You Should Meet Summary */}
                          <View style={styles.whyMeetBlock}>
                            <Text style={styles.whyMeetLabel}>WHY YOU SHOULD MEET</Text>
                            <Text style={styles.whyMeetBody}>{loungePm.synergySummary}</Text>
                          </View>
                        </View>
                      ) : null}

                      {/* Double Opt-In Decision Bar OR Unlocked Warm Intro Drawer */}
                      {loungePm?.ok ? (
                        !loungeUnlocked ? (
                          <View style={styles.decisionRow}>
                            <Pressable
                              onPress={() => handlePassMatch(activeLoungeCandidate, loungePm)}
                              style={({ pressed }) => [styles.passBtn, pressed && styles.pressed]}
                            >
                              <Text style={styles.passBtnText}>Pass silently</Text>
                            </Pressable>

                            <Pressable
                              onPress={() =>
                                handleApproveMatch(activeLoungeCandidate, loungePm, false)
                              }
                              style={({ pressed }) => [
                                styles.approveBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.approveBtnText} numberOfLines={1}>
                                Approve &amp; Unlock Warm Intro →
                              </Text>
                            </Pressable>
                          </View>
                        ) : (
                          <View style={styles.loungeUnlockedBox}>
                            <View style={styles.approvedWarmTop}>
                              <View style={styles.emeraldCuePill}>
                                <Check color={Colors.signalLive} size={11} strokeWidth={2.5} />
                                <Text style={styles.emeraldCueText}>
                                  {loungeConnected
                                    ? `Sent via ${(persistedDecisions[activeLoungeCandidate.key]?.approvedChannel || 'direct').toUpperCase()}`
                                    : 'Warm intro unlocked · Saved to Intros'}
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
                                <ExternalLink
                                  color={Colors.inkPrimary}
                                  size={13}
                                  strokeWidth={1.9}
                                />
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
                                <ExternalLink
                                  color={Colors.inkPrimary}
                                  size={13}
                                  strokeWidth={1.9}
                                />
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
                                <Text style={styles.callDarkPillText}>Voice Room</Text>
                              </Pressable>
                            </View>
                          </View>
                        )
                      ) : null}

                      {/* Honest Transparency Footer when running Profile-Grounded Preview */}
                      {loungePm?.ok && !isLiveLlm ? (
                        <Pressable
                          onPress={() => router.push('/(tabs)/brain')}
                          style={({ pressed }) => [
                            styles.groundedFooterRow,
                            pressed && styles.pressed,
                          ]}
                        >
                          <KeyRound color={Colors.inkTertiary} size={11.5} strokeWidth={1.9} />
                          <Text style={styles.groundedFooterText}>
                            Profile-Grounded · Add AI Key for Live LLM →
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })() : null}

                {/* Single Pure White Rounded Card with Hairline-Divided Breathable Person Rows */}
                {hunting && visibleResults.length === 0 ? (
                  <View style={styles.scoutingCard}>
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                    <Text style={styles.scoutingCardTitle}>
                      {twinName} is finding people for you…
                    </Text>
                    <Text style={styles.scoutingCardBody}>
                      Checking public profiles and verifying who fits best before anyone is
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
                  <View style={styles.matchesSection}>
                    <View style={styles.matchesSectionHeader}>
                      <Text style={styles.matchesSectionTitle}>
                        All matches ({visibleResults.length})
                      </Text>
                      <Text style={styles.matchesSectionHint}>
                        Tap score or Deep-chat to open in Lounge
                      </Text>
                    </View>

                    <View style={styles.resultsCard}>
                      {visibleResults.map((person, index) => {
                        const expanded = expandedCandidateKey === person.key;
                        const isInLounge = activeLoungeCandidate?.key === person.key;
                        const pm = preMatchesByKey[person.key];
                        const decision = getDecisionStatus(person.key);
                        const isPreMatching = Boolean(preMatchingKeys[person.key]);
                        const isApproved = decision === 'approved';
                        const isConnected = decision === 'connected';
                        const isApprovedOrConnected = isApproved || isConnected;
                        const transcriptOpen = Boolean(expandedTranscriptKeys[person.key]);
                        const chem = pm?.ok ? chemistryBadgeStyle(pm.mutualFitScore) : null;
                        const reachCopy = expanded ? buildReachCopy(person, pm) : null;
                        const bullets =
                          pm?.ok && pm.synergyBullets && pm.synergyBullets.length > 0
                            ? pm.synergyBullets
                            : pm?.ok
                              ? [pm.synergySummary]
                              : [];

                        return (
                          <View
                            key={person.key}
                            style={[
                              styles.personRowWrap,
                              index > 0 && styles.personRowDivider,
                              isInLounge && styles.personRowInLounge,
                            ]}
                          >
                            {/* Tappable Summary Row */}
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
                                {/* 46px Avatar */}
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

                                {/* Name / Role + Warm Platform Signal */}
                                <View style={styles.personMetaCol}>
                                  <View style={styles.personNameRow}>
                                    <Text style={styles.personName} numberOfLines={1}>
                                      {person.name}
                                    </Text>

                                    {/* Right Cue: Emerald Status / Score Badge (opens Lounge) OR Deep-chat → */}
                                    {isConnected ? (
                                      <Pressable
                                        onPress={() => handleBringToLounge(person)}
                                        style={({ pressed }) => [
                                          styles.emeraldCuePill,
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        <Check color={Colors.signalLive} size={11} strokeWidth={2.5} />
                                        <Text style={styles.emeraldCueText}>Sent</Text>
                                      </Pressable>
                                    ) : isApproved ? (
                                      <Pressable
                                        onPress={() => handleBringToLounge(person)}
                                        style={({ pressed }) => [
                                          styles.emeraldCuePill,
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        <Check color={Colors.signalLive} size={11} strokeWidth={2.5} />
                                        <Text style={styles.emeraldCueText}>Intro ready</Text>
                                      </Pressable>
                                    ) : pm?.ok && chem ? (
                                      <Pressable
                                        onPress={() => handleBringToLounge(person)}
                                        style={({ pressed }) => [
                                          styles.scoreCuePill,
                                          {
                                            backgroundColor: chem.bg,
                                            borderColor: chem.border,
                                          },
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        <Text style={[styles.scoreCueText, { color: chem.text }]}>
                                          {pm.mutualFitScore} / 100
                                        </Text>
                                      </Pressable>
                                    ) : isPreMatching ? (
                                      <ActivityIndicator size="small" color={Colors.signalLive} />
                                    ) : (
                                      <Pressable
                                        onPress={() => handleBringToLounge(person)}
                                        style={({ pressed }) => [
                                          styles.deepChatBtn,
                                          pressed && styles.pressed,
                                        ]}
                                      >
                                        <Text style={styles.deepChatBtnText}>Deep-chat →</Text>
                                      </Pressable>
                                    )}
                                  </View>

                                  <Text style={styles.personRoleText} numberOfLines={1}>
                                    {person.role} · {person.organization}
                                  </Text>

                                  <Text style={styles.warmSignalText} numberOfLines={1}>
                                    {isInLounge ? 'In Twin Lounge · ' : ''}
                                    {warmPlatformSignal(person)}
                                  </Text>
                                </View>
                              </View>

                              {/* 1-2 Line Breathable Bio */}
                              <Text
                                style={styles.personBioText}
                                numberOfLines={expanded ? undefined : 2}
                              >
                                {person.bio}
                              </Text>
                            </Pressable>

                            {/* Inline Expanded Workspace */}
                            {expanded ? (
                              <View style={styles.inlineDrawer}>
                                {/* Case 1: Not yet pre-screened */}
                                {!pm?.ok ? (
                                  <View style={styles.inlinePreScreenBlock}>
                                    <Pressable
                                      onPress={() => handleBringToLounge(person)}
                                      disabled={isPreMatching}
                                      style={({ pressed }) => [
                                        styles.obsidianFullBtn,
                                        isPreMatching && styles.btnDisabled,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      {isPreMatching ? (
                                        <ActivityIndicator size="small" color={Colors.ctaInk} />
                                      ) : (
                                        <MessageSquare
                                          color={Colors.ctaInk}
                                          size={14}
                                          strokeWidth={2}
                                        />
                                      )}
                                      <Text style={styles.obsidianFullBtnText}>
                                        {isPreMatching
                                          ? `${twinName} talking to ${person.name.split(/\s+/)[0]}'s Twin…`
                                          : `Bring into Twin Lounge →`}
                                      </Text>
                                    </Pressable>
                                    <Text style={styles.inlineHintText}>
                                      Private 4-round Twin-to-Twin check ·{' '}
                                      {person.name.split(/\s+/)[0]} is never notified unless you
                                      approve.
                                    </Text>
                                  </View>
                                ) : (
                                  /* Case 2: 100-Point Chemistry Report + 4-Round Transcript */
                                  <View style={styles.chemistrySection}>
                                    <View style={styles.chemistryHeaderRow}>
                                      <Text style={styles.chemistryEyebrow}>
                                        {twinName}&apos;s chemistry brief · Best via{' '}
                                        {pm.recommendedChannel.toUpperCase()}
                                      </Text>
                                      {chem ? (
                                        <Pressable
                                          onPress={() => handleBringToLounge(person)}
                                          style={[
                                            styles.chemistryMiniScore,
                                            {
                                              backgroundColor: chem.bg,
                                              borderColor: chem.border,
                                            },
                                          ]}
                                        >
                                          <Text
                                            style={[
                                              styles.chemistryMiniScoreNum,
                                              { color: chem.text },
                                            ]}
                                          >
                                            {pm.mutualFitScore}
                                          </Text>
                                          <Text
                                            style={[
                                              styles.chemistryMiniScoreDenom,
                                              { color: chem.text },
                                            ]}
                                          >
                                            /100
                                          </Text>
                                        </Pressable>
                                      ) : null}
                                    </View>

                                    <View style={styles.bulletsStack}>
                                      {bullets.slice(0, 3).map((b, bIdx) => (
                                        <View key={`${person.key}_b${bIdx}`} style={styles.bulletRow}>
                                          <View style={styles.bulletDot} />
                                          <Text style={styles.bulletText}>{b}</Text>
                                        </View>
                                      ))}
                                    </View>

                                    {/* 4-Round Twin Transcript Toggle */}
                                    <Pressable
                                      onPress={() =>
                                        setExpandedTranscriptKeys(prev => ({
                                          ...prev,
                                          [person.key]: !prev[person.key],
                                        }))
                                      }
                                      style={({ pressed }) => [
                                        styles.transcriptToggle,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Text style={styles.transcriptToggleText}>
                                        {transcriptOpen
                                          ? 'Hide Twin transcript'
                                          : `Read ${pm.turns.length}-round Twin transcript`}
                                      </Text>
                                      {transcriptOpen ? (
                                        <ChevronUp
                                          color={Colors.inkSecondary}
                                          size={14}
                                          strokeWidth={2}
                                        />
                                      ) : (
                                        <ChevronDown
                                          color={Colors.inkSecondary}
                                          size={14}
                                          strokeWidth={2}
                                        />
                                      )}
                                    </Pressable>

                                    {transcriptOpen ? (
                                      <View style={styles.transcriptList}>
                                        {pm.turns.map(turn => (
                                          <View
                                            key={`${person.key}_r${turn.round}`}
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

                                    {/* Pass silently vs Approve warm intro → */}
                                    {!isApprovedOrConnected ? (
                                      <View style={styles.decisionRow}>
                                        <Pressable
                                          onPress={() => handlePassMatch(person, pm)}
                                          style={({ pressed }) => [
                                            styles.passBtn,
                                            pressed && styles.pressed,
                                          ]}
                                        >
                                          <Text style={styles.passBtnText}>Pass silently</Text>
                                        </Pressable>

                                        <Pressable
                                          onPress={() => handleApproveMatch(person, pm, false)}
                                          style={({ pressed }) => [
                                            styles.approveBtn,
                                            pressed && styles.pressed,
                                          ]}
                                        >
                                          <Text style={styles.approveBtnText}>
                                            Approve warm intro →
                                          </Text>
                                        </Pressable>
                                      </View>
                                    ) : reachCopy ? (
                                      <View style={styles.approvedWarmBox}>
                                        <View style={styles.approvedWarmTop}>
                                          <View style={styles.emeraldCuePill}>
                                            <Check
                                              color={Colors.signalLive}
                                              size={11}
                                              strokeWidth={2.5}
                                            />
                                            <Text style={styles.emeraldCueText}>
                                              {isConnected
                                                ? `Sent via ${(persistedDecisions[person.key]?.approvedChannel || 'direct').toUpperCase()}`
                                                : 'Warm intro approved'}
                                            </Text>
                                          </View>
                                        </View>
                                        <Text style={styles.warmIntroSubject} numberOfLines={1}>
                                          {reachCopy.emailSubject}
                                        </Text>
                                        <Text style={styles.warmIntroBody} numberOfLines={3}>
                                          {reachCopy.emailBody}
                                        </Text>
                                      </View>
                                    ) : null}
                                  </View>
                                )}

                                {/* Clean Reach Bar: Email / X DM / Call */}
                                <View style={styles.reachActionRow}>
                                  <Pressable
                                    onPress={() =>
                                      handleOpenReachChannel(person, 'email', isApprovedOrConnected)
                                    }
                                    style={({ pressed }) => [
                                      styles.reachPill,
                                      isApprovedOrConnected && styles.reachPillReady,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Mail color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                                    <Text style={styles.reachPillText}>Email</Text>
                                  </Pressable>

                                  <Pressable
                                    onPress={() =>
                                      handleOpenReachChannel(person, 'x', isApprovedOrConnected)
                                    }
                                    style={({ pressed }) => [
                                      styles.reachPill,
                                      isApprovedOrConnected && styles.reachPillReady,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <ExternalLink
                                      color={Colors.inkPrimary}
                                      size={13}
                                      strokeWidth={1.9}
                                    />
                                    <Text style={styles.reachPillText}>X DM</Text>
                                  </Pressable>

                                  <Pressable
                                    onPress={() => handleStartCall(person)}
                                    style={({ pressed }) => [
                                      styles.reachPill,
                                      isApprovedOrConnected && styles.reachPillReady,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Phone color={Colors.inkPrimary} size={13} strokeWidth={1.9} />
                                    <Text style={styles.reachPillText}>Voice Room</Text>
                                  </Pressable>
                                </View>
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* Quiet Load More Footer */}
                {visibleResults.length > 0 && hasMoreHunt ? (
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
              STATE C — CLEAN INTROS VIEW (Waiting for you · Connected)
             ================================================================= */}
          {viewMode === 'intros' ? (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={styles.introsScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Simple 2-Pill Toggle */}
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

              {/* SUB-TAB 1: WAITING FOR YOU (100-Point Chemistry Cards) */}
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
                      Ask {twinName} who you want to meet. After private Twin-to-Twin pre-screening,
                      your highest-chemistry matches wait here for your Double Opt-In.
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
                          ? 'Back to search results'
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
                              {twinName}&apos;s chemistry brief · Best via{' '}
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
                                ? 'Hide Twin transcript'
                                : `Read ${preMatch.turns.length}-round Twin transcript`}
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

              {/* SUB-TAB 2: CONNECTED (Approved Warm Intros) */}
              {introsSubTab === 'connected' ? (
                connectedItems.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconCircle}>
                      <Check color={Colors.signalLive} size={18} strokeWidth={2.2} />
                    </View>
                    <Text style={styles.emptyCardTitle}>No warm intros yet</Text>
                    <Text style={styles.emptyCardBody}>
                      Once you approve a chemistry match, your personalized warm intro and 1-click
                      Email, X DM, and Call handoffs live here.
                    </Text>
                    {waitingItems.length > 0 ? (
                      <Pressable
                        onPress={() => setIntrosSubTab('waiting')}
                        style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
                      >
                        <Text style={styles.obsidianPillBtnText}>
                          Review {waitingItems.length} waiting
                        </Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={handleReturnHome}
                        style={({ pressed }) => [styles.obsidianPillBtn, pressed && styles.pressed]}
                      >
                        <Text style={styles.obsidianPillBtnText}>Find someone to meet</Text>
                        <ArrowRight color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                      </Pressable>
                    )}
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
     MINIMAL HEADER
     ================================================================= */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: Colors.bgCanvas,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandPressable: {
    paddingVertical: 2,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: Colors.inkPrimary,
  },
  twinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    maxWidth: 120,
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
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  introsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.buttonLight,
  },
  introsPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  introsPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  introsPillTextActive: {
    color: Colors.ctaInk,
  },
  introsCountBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: Colors.signalLive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introsCountBadgeOnDark: {
    backgroundColor: Colors.signalLive,
  },
  introsCountText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.ctaInk,
    fontVariant: ['tabular-nums'],
  },

  /* =================================================================
     STATE A — PURE CENTERED BOARDY HOME CANVAS
     ================================================================= */
  homeScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 22,
  },
  homeCenterBlock: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 24,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  stackAvatarRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2.5,
    borderColor: Colors.bgCanvas,
    backgroundColor: Colors.surfaceActive,
    overflow: 'hidden',
    ...Shadows.card,
  },
  stackAvatarOverlap: {
    marginLeft: -11,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  homeHeadline: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.9,
    lineHeight: 36,
    color: Colors.inkPrimary,
    textAlign: 'center',
    marginBottom: 10,
  },
  homeSubtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    color: Colors.inkSecondary,
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: 26,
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
    marginBottom: 18,
    ...Shadows.composer,
  },
  homeSearchInput: {
    flex: 1,
    fontSize: 15.5,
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
    gap: 8,
    maxWidth: 360,
  },
  promptChip: {
    paddingHorizontal: 14,
    paddingVertical: 8.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  promptChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  homeStepsStrip: {
    width: '100%',
    maxWidth: 360,
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.card,
  },
  homeStepCol: {
    flex: 1,
    alignItems: 'center',
    gap: 1.5,
  },
  homeStepNum: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  homeStepNumLive: {
    color: Colors.signalLive,
  },
  homeStepTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  homeStepSub: {
    fontSize: 10.5,
    color: Colors.inkTertiary,
    textAlign: 'center',
  },
  homeStepArrow: {
    fontSize: 12,
    color: Colors.inkMuted,
    paddingHorizontal: 2,
  },
  homeTrustFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 12,
  },
  homeTrustText: {
    fontSize: 12,
    color: Colors.inkTertiary,
    letterSpacing: -0.1,
  },

  /* =================================================================
     STATE B — HAPPENSTANCE CONVERSATIONAL RESULTS THREAD
     ================================================================= */
  resultsScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 14,
  },
  userBubbleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '84%',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  userBubbleText: {
    fontSize: 14.5,
    fontWeight: '500',
    lineHeight: 20,
    color: Colors.ctaInk,
  },

  /* 3-Step Progress Row */
  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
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
    paddingHorizontal: 6,
    borderRadius: Radii.pill,
  },
  stepperItemActive: {
    backgroundColor: Colors.bgScreen,
  },
  stepperItemDone: {
    backgroundColor: Colors.signalLiveBg,
  },
  stepperText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
    letterSpacing: -0.1,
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

  /* =================================================================
     VIRTUAL TWIN LOUNGE HERO CARD
     ================================================================= */
  loungeCard: {
    padding: 16,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 13,
    ...Shadows.card,
  },
  loungeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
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
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: Colors.inkPrimary,
  },
  liveAiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  liveAiBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  groundedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
    paddingHorizontal: 9,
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
    maxWidth: 92,
  },
  loungeMiniTabNameActive: {
    color: Colors.ctaInk,
  },
  loungeMiniTabScore: {
    fontSize: 12,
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

  /* Dual-Twin Face-Off */
  faceOffBox: {
    padding: 12,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 8,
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
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOffMyAvatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  faceOffPeerAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  faceOffPeerAvatarText: {
    fontSize: 11.5,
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
    letterSpacing: -0.15,
  },
  faceOffTwinRole: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  faceOffBridge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOffBridgeArrows: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  faceOffSubline: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
    paddingTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },

  /* 4-Round Deep-Chat Bubbles inside Lounge */
  loungeChatSection: {
    gap: 9,
  },
  loungeChatHeaderToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  loungeChatHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  loungeChatHeaderLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  loungeChatToggleRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  loungeChatToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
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
    letterSpacing: 0.1,
  },
  loungeBubbleSpeakerPeer: {
    color: Colors.signalLive,
  },
  loungeBubbleText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkPrimary,
  },

  /* 100-Point Chemistry Scorecard + 4-Dimension Bars */
  scorecardBox: {
    padding: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 12,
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
    gap: 9,
    flexWrap: 'wrap',
  },
  scorecardBigWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scorecardBigNum: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  scorecardBigDenom: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  verdictPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  verdictPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bestViaText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  dimGridRows: {
    gap: 10,
  },
  dimPairRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dimCell: {
    flex: 1,
    gap: 4.5,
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
    paddingTop: 9,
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
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkPrimary,
  },
  loungeUnlockedBox: {
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    gap: 8,
  },
  groundedFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 2,
  },
  groundedFooterText: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.inkTertiary,
  },

  /* All Matches Section below Lounge */
  matchesSection: {
    gap: 8,
  },
  matchesSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  matchesSectionTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  matchesSectionHint: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  personRowInLounge: {
    backgroundColor: Colors.bgScreen,
  },
  deepChatBtn: {
    paddingHorizontal: 9.5,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  deepChatBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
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
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  preScreenLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  preScreenLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },

  scoutingCard: {
    padding: 28,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    gap: 10,
    ...Shadows.card,
  },
  scoutingCardTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  scoutingCardBody: {
    fontSize: 13.5,
    lineHeight: 20,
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
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 10,
  },
  personRowPressed: {
    backgroundColor: Colors.bgScreen,
  },
  personTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  avatar46: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontSize: 15,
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
    fontSize: 15.5,
    fontWeight: '600',
    letterSpacing: -0.25,
    color: Colors.inkPrimary,
  },
  personRoleText: {
    fontSize: 13,
    color: Colors.inkSecondary,
  },
  warmSignalText: {
    fontSize: 12,
    color: Colors.inkTertiary,
    marginTop: 1,
  },
  personBioText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: Colors.inkSecondary,
  },
  meetCueText: {
    fontSize: 12.5,
    fontWeight: '600',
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

  /* Inline Expanded Drawer inside Person Row */
  inlineDrawer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 2,
    gap: 12,
  },
  inlinePreScreenBlock: {
    gap: 8,
  },
  obsidianFullBtn: {
    height: 44,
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
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  inlineHintText: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkTertiary,
    textAlign: 'center',
  },
  chemistrySection: {
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
  },
  chemistryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chemistryEyebrow: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  chemistryMiniScore: {
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  chemistryMiniScoreNum: {
    fontSize: 13.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chemistryMiniScoreDenom: {
    fontSize: 10.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  bulletsStack: {
    gap: 6,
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
  decisionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 4,
  },
  passBtn: {
    paddingHorizontal: 14,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  approveBtn: {
    flex: 1,
    height: 42,
    paddingHorizontal: 15,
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
  approvedWarmBox: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    gap: 5,
  },
  approvedWarmTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  reachActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  reachPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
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
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  callDarkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  callDarkPillText: {
    fontSize: 12.5,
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

  /* Sticky Bottom Follow-Up Bar */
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
    fontSize: 14.5,
    color: Colors.inkPrimary,
    paddingVertical: 6,
  },

  /* =================================================================
     STATE C — CLEAN INTROS VIEW
     ================================================================= */
  introsScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 14,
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
    fontSize: 13.5,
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
    padding: 16,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 13,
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
  synergyPanel: {
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 7,
  },
  warmIntroBox: {
    padding: 13,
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

  /* =================================================================
     SHARED BANNERS, API KEY PROMPT & EMPTY CARDS
     ================================================================= */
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
    padding: 20,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
    ...Shadows.card,
  },
  apiPromptCardCompact: {
    padding: 16,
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
    fontSize: 15,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  apiPromptBody: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkSecondary,
  },
  emptyCard: {
    padding: 26,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    gap: 10,
    ...Shadows.card,
  },
  emptyIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  emptyCardBody: {
    fontSize: 13.5,
    lineHeight: 20,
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
