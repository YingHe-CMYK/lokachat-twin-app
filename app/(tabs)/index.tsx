import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Linking,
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
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  KeyRound,
  Layers,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Send,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  X,
  Zap,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import {
  MOONSHOT_IDEAS,
  MoonshotIdea,
} from '../../src/data/moonshotIdeas';
import { LegendProfile, matchLegendsForIdea } from '../../src/data/legends';
import { hasDirectLlmConfigured } from '../../src/services/directLlm';
import { buildMailtoUrl } from '../../src/services/standaloneOutreach';
import {
  buildLiveXRayLinks,
  buildSwarmReport,
  HuntedCandidate,
  HuntPlatform,
  huntPeopleInfiniteMobile,
  LiveXRayLinks,
  loadPersistedPreChatDecisionsMobile,
  PersistedPreChatDecision,
  PreChatApprovedChannel,
  runBatchTwinPreMatchMobile,
  runTwinPreChatMobile,
  savePreChatDecisionMobile,
  SourcePlatformBadge,
  SwarmMode,
  SwarmReport,
  TwinPreMatchResult,
} from '../../src/services/twinMatchmaker';
import { biasLabelOf, RoundtableParticipant, useTwin } from '../../src/store/TwinContext';
import { TwinBias, TwinTone } from '../../src/types/twin';

type SinglePlatform = Exclude<HuntPlatform, 'all'>;
type PipelineStage = 'scouting' | 'decide' | 'matched';

const ALL_PLATFORMS: SinglePlatform[] = ['x', 'linkedin', 'reddit', 'github', 'graph'];

const PLATFORM_TOGGLE_ITEMS: Array<{ id: SinglePlatform; label: string }> = [
  { id: 'x', label: 'X' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'reddit', label: 'Reddit' },
  { id: 'github', label: 'GitHub' },
  { id: 'graph', label: 'Graph' },
];

const SWARM_DEPTH_OPTIONS: Array<{ id: SwarmMode; label: string }> = [
  { id: 'standard', label: '1x' },
  { id: '10x', label: '10x' },
  { id: '100x', label: '100x' },
];

const QUICK_HUNT_PRESETS: Array<{ id: string; label: string; query: string }> = [
  {
    id: 'cashflow',
    label: 'Cash-Flow',
    query: 'recurring revenue exchange cash flow underwriting fintech founder institutional credit',
  },
  {
    id: 'seed_vcs',
    label: 'Seed VCs',
    query: 'developer tools AI agent seed investor technical angel venture partner',
  },
  {
    id: 'founding_cto',
    label: 'Founding CTO',
    query: 'WebRTC real-time voice AI distributed systems founding CTO engineer',
  },
  {
    id: 'enterprise',
    label: 'Enterprise',
    query: 'fintech risk compliance VP engineering enterprise design partner founder',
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

function sourceBadgeColors(badge: SourcePlatformBadge) {
  if (badge === 'GitHub Live' || badge === 'Reddit Live') {
    return {
      bg: Colors.signalLiveBg,
      border: Colors.signalLiveBorder,
      text: Colors.signalLive,
    };
  }
  if (badge === 'X' || badge === 'LinkedIn') {
    return {
      bg: Colors.bgChassis,
      border: Colors.borderActive,
      text: Colors.inkPrimary,
    };
  }
  return {
    bg: Colors.bgScreen,
    border: Colors.borderSubtle,
    text: Colors.inkSecondary,
  };
}

function chemistryBadgeColors(score: number) {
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
      border: Colors.borderActive,
      text: Colors.inkPrimary,
    };
  }
  return {
    bg: Colors.bgScreen,
    border: Colors.borderSubtle,
    text: Colors.inkTertiary,
  };
}

function toApprovedChannel(
  ch?: TwinPreMatchResult['recommendedChannel'],
): PreChatApprovedChannel {
  if (ch === 'x' || ch === 'linkedin' || ch === 'reddit' || ch === 'email') return ch;
  return 'email';
}

/* Spacious, slow-gliding multi-line porcelain intent card track (inside collapsible Deal Intents drawer) */
function DanmakuTrack({
  items,
  selectedId,
  durationMs,
  reverse = false,
  onSelect,
}: {
  items: MoonshotIdea[];
  selectedId: string;
  durationMs: number;
  reverse?: boolean;
  onSelect: (idea: MoonshotIdea) => void;
}) {
  const [contentWidth, setContentWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (contentWidth <= 0) return;
    const half = contentWidth / 2;
    translateX.setValue(reverse ? -half : 0);
    const loop = Animated.loop(
      Animated.timing(translateX, {
        toValue: reverse ? 0 : -half,
        duration: durationMs,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [contentWidth, durationMs, reverse, translateX]);

  const doubled = useMemo(() => [...items, ...items], [items]);

  return (
    <View style={styles.marqueeRowClip}>
      <Animated.View
        onLayout={e => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - contentWidth) > 20) {
            setContentWidth(w);
          }
        }}
        style={[styles.marqueeTrack, { transform: [{ translateX }] }]}
      >
        {doubled.map((idea, idx) => {
          const active = idea.id === selectedId;
          return (
            <Pressable
              key={`${idea.id}_${idx}`}
              onPress={() => onSelect(idea)}
              style={({ pressed }) => [
                styles.intentCard,
                active && styles.intentCardActive,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.intentCardTopRow}>
                <View style={[styles.intentBadgePill, active && styles.intentBadgePillActive]}>
                  <Text
                    style={[styles.intentBadgeText, active && styles.intentBadgeTextActive]}
                    numberOfLines={1}
                  >
                    {idea.intentBadge}
                  </Text>
                </View>
                <Text style={styles.intentDealTarget} numberOfLines={1}>
                  {idea.dealTarget}
                </Text>
              </View>

              <Text style={styles.intentCardTitle} numberOfLines={2}>
                {idea.title}
              </Text>

              <Text style={styles.intentCardLookingFor} numberOfLines={2}>
                {idea.lookingFor}
              </Text>
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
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
    pingPlatformApi,
    triggerSimulatedCall,
    startDirectCall,
    updateProfile,
    recordSearchEvent,
  } = useTwin();

  const twinName = mind.twinName || 'Nora';
  const hasModelKeyReady = apiOnline || hasDirectLlmConfigured(byokConfig);

  // Zone 1: Boardy Concierge Card state
  const [selectedIdea, setSelectedIdea] = useState<MoonshotIdea>(MOONSHOT_IDEAS[0]);
  const [searchDraft, setSearchDraft] = useState('');
  const [customIntentQuery, setCustomIntentQuery] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [swarmMode, setSwarmMode] = useState<SwarmMode>('100x');
  const [enabledPlatforms, setEnabledPlatforms] = useState<SinglePlatform[]>(ALL_PLATFORMS);
  const [tuneOpen, setTuneOpen] = useState(false);
  const [intentsDrawerOpen, setIntentsDrawerOpen] = useState(false);

  // Zone 2: Biseoting Virtual Twin Lounge & Collapsible 4-Platform Matrix state
  const [matrixOpen, setMatrixOpen] = useState(true);

  // Zone 3: 3-Stage Biseoting Pipeline Tabs
  const [activeStage, setActiveStage] = useState<PipelineStage>('scouting');

  // Infinite Multi-Platform Hunter state
  const [hunting, setHunting] = useState(true);
  const [expandingHunt, setExpandingHunt] = useState(false);
  const [huntPage, setHuntPage] = useState(1);
  const [hasMoreHunt, setHasMoreHunt] = useState(true);
  const [huntNote, setHuntNote] = useState<string | null>(null);
  const [totalIndexed, setTotalIndexed] = useState<number>(2174);
  const [candidates, setCandidates] = useState<HuntedCandidate[]>([]);
  const [liveXRay, setLiveXRay] = useState<LiveXRayLinks>(() =>
    buildLiveXRayLinks(MOONSHOT_IDEAS[0].query),
  );
  const [swarmReport, setSwarmReport] = useState<SwarmReport>(() =>
    buildSwarmReport({
      query: MOONSHOT_IDEAS[0].query,
      swarmMode: '100x',
      liveXRay: buildLiveXRayLinks(MOONSHOT_IDEAS[0].query),
      pool: [],
      returned: [],
      queriesExecuted: 9,
      candidatesScanned: 2174,
      platformQueries: { x: 3, linkedin: 3, reddit: 2, github: 3 },
    }),
  );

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
  const [expandedTranscriptKeys, setExpandedTranscriptKeys] = useState<Record<string, boolean>>({});
  const [openReachKey, setOpenReachKey] = useState<string | null>(null);
  const [highlightedMatchedKey, setHighlightedMatchedKey] = useState<string | null>(null);

  // Async session guard: increments whenever intent, platform set, or swarm depth changes
  const intentSessionRef = useRef(0);

  const [legendOffset, setLegendOffset] = useState(0);
  const [simulatingCall, setSimulatingCall] = useState(false);
  const [ringingKey, setRingingKey] = useState<string | null>(null);

  // Hydrate Double Opt-In approved / passed / connected decisions across launches
  useEffect(() => {
    let alive = true;
    loadPersistedPreChatDecisionsMobile()
      .then(saved => {
        if (!alive) return;
        setPersistedDecisions(saved);
        // Rehydrate any saved preMatch snapshots so ② Decide & ③ Matched restore cleanly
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

  // Gentle pulse animation on the Virtual Twin Lounge status dot while scouting or pre-screening
  useEffect(() => {
    if (!hunting && !batchPreMatching) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.3,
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

  const platformsParam = useMemo<HuntPlatform[] | HuntPlatform>(() => {
    if (enabledPlatforms.length === ALL_PLATFORMS.length) return 'all';
    if (enabledPlatforms.length === 1) return enabledPlatforms[0];
    return enabledPlatforms;
  }, [enabledPlatforms]);

  const platformsKey = useMemo(() => enabledPlatforms.join(','), [enabledPlatforms]);

  const activeIntentText = useMemo(
    () =>
      customIntentQuery
        ? customIntentQuery
        : `${selectedIdea.title} — ${selectedIdea.lookingFor}`,
    [customIntentQuery, selectedIdea.lookingFor, selectedIdea.title],
  );

  const activeHuntQuery = useMemo(
    () => (customIntentQuery ? customIntentQuery : selectedIdea.query),
    [customIntentQuery, selectedIdea.query],
  );

  // Split all 15 high-value intents into 2 spacious slow-gliding porcelain lanes inside the collapsible drawer
  const intentLanes = useMemo(() => {
    const lane0: MoonshotIdea[] = [];
    const lane1: MoonshotIdea[] = [];
    MOONSHOT_IDEAS.forEach((item, idx) => {
      if (idx % 2 === 0) lane0.push(item);
      else lane1.push(item);
    });
    return [lane0, lane1];
  }, []);

  const bumpIntentSession = useCallback(() => {
    intentSessionRef.current += 1;
    setExpandingHunt(false);
    setBatchPreMatching(false);
    setBatchProgress(null);
    setPreMatchingKeys({});
  }, []);

  const handleSelectIdea = useCallback(
    (idea: MoonshotIdea) => {
      bumpIntentSession();
      setSelectedIdea(idea);
      setCustomIntentQuery(null);
      setActivePresetId(null);
      setSearchDraft(idea.title);
      setLegendOffset(0);
      setIntentsDrawerOpen(false);
      setOpenReachKey(null);
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
      setActiveStage('scouting');
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    },
    [bumpIntentSession],
  );

  const handleDeployTwin = useCallback(() => {
    const clean = searchDraft.trim();
    bumpIntentSession();
    setActivePresetId(null);
    setOpenReachKey(null);
    setRequiresApiKeyPrompt(false);
    setPreMatchBannerError(null);
    setActiveStage('scouting');
    if (clean) {
      setCustomIntentQuery(clean);
      recordSearchEvent(clean);
    } else {
      setCustomIntentQuery(null);
      recordSearchEvent(selectedIdea.query);
    }
  }, [bumpIntentSession, recordSearchEvent, searchDraft, selectedIdea.query]);

  const handleSelectPreset = useCallback(
    (preset: { id: string; label: string; query: string }) => {
      bumpIntentSession();
      setSearchDraft(
        preset.label === 'Cash-Flow'
          ? 'SaaS ARR cash-flow underwriters & exchange founders'
          : preset.query,
      );
      setCustomIntentQuery(preset.query);
      setActivePresetId(preset.id);
      setOpenReachKey(null);
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
      setActiveStage('scouting');
      recordSearchEvent(preset.query);
    },
    [bumpIntentSession, recordSearchEvent],
  );

  const handleClearCustomHunt = useCallback(() => {
    bumpIntentSession();
    setSearchDraft('');
    setCustomIntentQuery(null);
    setActivePresetId(null);
    setOpenReachKey(null);
  }, [bumpIntentSession]);

  const handleTogglePlatform = useCallback(
    (platform: SinglePlatform) => {
      bumpIntentSession();
      setOpenReachKey(null);
      setEnabledPlatforms(prev => {
        const exists = prev.includes(platform);
        if (exists) {
          if (prev.length === 1) return ALL_PLATFORMS;
          return prev.filter(p => p !== platform);
        }
        return [...prev, platform];
      });
    },
    [bumpIntentSession],
  );

  const handleFocusSinglePlatform = useCallback(
    (platform: SinglePlatform) => {
      bumpIntentSession();
      setOpenReachKey(null);
      setActiveStage('scouting');
      setEnabledPlatforms(prev =>
        prev.length === 1 && prev[0] === platform ? ALL_PLATFORMS : [platform],
      );
    },
    [bumpIntentSession],
  );

  const handleSelectAllPlatforms = useCallback(() => {
    if (enabledPlatforms.length === ALL_PLATFORMS.length) return;
    bumpIntentSession();
    setOpenReachKey(null);
    setEnabledPlatforms(ALL_PLATFORMS);
  }, [bumpIntentSession, enabledPlatforms.length]);

  const handleSelectSwarmMode = useCallback(
    (mode: SwarmMode) => {
      if (mode === swarmMode) return;
      bumpIntentSession();
      setSwarmMode(mode);
    },
    [bumpIntentSession, swarmMode],
  );

  // Live 100x Open-Web Swarm Hunt
  useEffect(() => {
    let alive = true;
    const sid = intentSessionRef.current + 1;
    intentSessionRef.current = sid;
    setHunting(true);
    setHuntPage(1);
    setHuntNote(null);
    const instantXRay = buildLiveXRayLinks(activeHuntQuery);
    setLiveXRay(instantXRay);

    huntPeopleInfiniteMobile({
      query: activeHuntQuery,
      platforms: platformsParam,
      swarmMode,
      page: 1,
      pageSize: 8,
      excludeKeys: [],
      bias: mind.bias,
      focusDimension: mind.focusDimension,
    })
      .then(res => {
        if (!alive || intentSessionRef.current !== sid) return;
        setCandidates(res.candidates);
        setHasMoreHunt(res.hasMore);
        setTotalIndexed(res.totalIndexed);
        setLiveXRay(res.liveXRay);
        setSwarmReport(res.swarmReport);
        setHuntNote(res.note || null);
      })
      .finally(() => {
        if (alive && intentSessionRef.current === sid) setHunting(false);
      });

    return () => {
      alive = false;
    };
  }, [activeHuntQuery, platformsKey, platformsParam, swarmMode, mind.bias, mind.focusDimension]);

  const handleExpandHunt = useCallback(async () => {
    if (expandingHunt || hunting) return;
    const sid = intentSessionRef.current;
    setExpandingHunt(true);
    setHuntNote(null);
    const nextPage = huntPage + 1;
    try {
      const res = await huntPeopleInfiniteMobile({
        query: activeHuntQuery,
        platforms: platformsParam,
        swarmMode,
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
      setSwarmReport(prev => ({
        ...res.swarmReport,
        queriesExecuted: prev.queriesExecuted + res.swarmReport.queriesExecuted,
        candidatesReturned: candidates.length + res.candidates.length,
      }));
      if (res.note) setHuntNote(res.note);
    } finally {
      if (intentSessionRef.current === sid) {
        setExpandingHunt(false);
      }
    }
  }, [
    activeHuntQuery,
    candidates,
    expandingHunt,
    huntPage,
    hunting,
    mind.bias,
    mind.focusDimension,
    platformsParam,
    swarmMode,
  ]);

  // Unified lookup map for candidate objects (current hunt + persisted snapshots)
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

  // ① Scouting List: active hunted candidates not silently passed and not yet approved/connected
  const scoutingCandidates = useMemo(() => {
    return candidates.filter(c => {
      const status = getDecisionStatus(c.key);
      return status !== 'passed' && status !== 'approved' && status !== 'connected';
    });
  }, [candidates, getDecisionStatus]);

  // ② Decide List: pre-screened candidates awaiting Double Opt-In decision (`pending_review`)
  const decideItems = useMemo(() => {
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

  // ③ Matched List: Double Opt-In approved or connected matches (persisted across app launches)
  const matchedItems = useMemo(() => {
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

  const inviterDisplayName = useMemo(() => {
    const emailPrefix = authSession?.email?.split('@')[0];
    if (emailPrefix && emailPrefix.length >= 2) {
      return emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1);
    }
    return 'Founder';
  }, [authSession?.email]);

  const handleRunSinglePreChat = useCallback(
    async (candidate: HuntedCandidate) => {
      if (preMatchingKeys[candidate.key]) return;
      const sid = intentSessionRef.current;
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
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
          setActiveStage('decide');
          return;
        }
        if (!res.ok) {
          setPreMatchBannerError(res.error || 'Twin Pre-Chat failed.');
          return;
        }

        const withPending: TwinPreMatchResult = { ...res, decisionStatus: 'pending_review' };
        setPreMatchesByKey(prev => ({ ...prev, [candidate.key]: withPending }));
        // Clear any prior persisted pass so user can review freshly
        if (persistedDecisions[candidate.key]?.decisionStatus === 'passed') {
          const saved = await savePreChatDecisionMobile(
            withPending.sessionId || '',
            candidate.key,
            'pending_review',
            undefined,
            { candidate, preMatch: withPending },
          );
          if (intentSessionRef.current === sid) {
            setPersistedDecisions(prev => ({ ...prev, [candidate.key]: saved.record }));
          }
        }
        setActiveStage('decide');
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
      persistedDecisions,
      preMatchingKeys,
      twinName,
    ],
  );

  const handleAutoPreScreenTop4 = useCallback(async () => {
    if (batchPreMatching || scoutingCandidates.length === 0) return;
    const sid = intentSessionRef.current;
    setRequiresApiKeyPrompt(false);
    setPreMatchBannerError(null);
    setBatchPreMatching(true);
    const targets = scoutingCandidates.slice(0, 4);
    setBatchProgress({ done: 0, total: targets.length });

    let anySuccess = false;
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
            anySuccess = true;
            setPreMatchesByKey(prev => ({
              ...prev,
              [result.candidateKey]: { ...result, decisionStatus: 'pending_review' },
            }));
          }
        },
      });

      if (intentSessionRef.current !== sid) return;

      if (batch.requiresApiKey) {
        setRequiresApiKeyPrompt(true);
        setActiveStage('decide');
      } else if (!batch.ok && batch.error) {
        setPreMatchBannerError(batch.error);
      } else if (anySuccess || batch.ok) {
        setActiveStage('decide');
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
    scoutingCandidates,
    twinName,
  ]);

  // Double Opt-In Decision Handlers: Silent Pass & Approve + Warm Intro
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
    },
    [],
  );

  const handleApproveMatch = useCallback(
    async (candidate: HuntedCandidate, preMatch: TwinPreMatchResult) => {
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
      setOpenReachKey(candidate.key);
      setActiveStage('matched');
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
          : `Hi ${firstName},\n\nSaw your work at ${person.organization}. I'm working on: ${activeIntentText}.\n\nWould value a quick 10-minute chat.\n\n— ${inviterDisplayName}`;
      const xDm =
        pm?.ok && pm.warmIntroXDm
          ? pm.warmIntroXDm
          : `Hi ${firstName} — saw your work at ${person.organization}. Reaching out regarding: ${activeIntentText.slice(0, 120)}. Open to a quick chat?`;
      const linkedinDm =
        pm?.ok && pm.warmIntroLinkedinDm
          ? pm.warmIntroLinkedinDm
          : `Hi ${firstName}, saw your work at ${person.organization}. I'm focused on ${activeIntentText.slice(0, 140)} and would love to connect.`;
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
      channel: 'email' | 'x' | 'linkedin' | 'github' | 'reddit' | 'share',
      markConnected = false,
    ) => {
      const pm = preMatchesByKey[person.key];
      const copy = buildReachCopy(person, pm);

      if (markConnected && (channel === 'email' || channel === 'x' || channel === 'linkedin' || channel === 'reddit')) {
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

      if (channel === 'github' && person.githubUrl) {
        await copyTextBestEffort(copy.xDm);
        Linking.openURL(person.githubUrl).catch(() => {});
        return;
      }

      if (channel === 'reddit' && person.redditUrl) {
        await copyTextBestEffort(copy.xDm);
        Linking.openURL(person.redditUrl).catch(() => {});
        return;
      }

      Share.share({
        title: `Intro to ${person.name}`,
        message: `${copy.emailSubject}\n\n${copy.emailBody}\n\nX / LinkedIn DM:\n${copy.xDm}`,
      }).catch(() => {});
    },
    [buildReachCopy, persistedDecisions, preMatchesByKey],
  );

  const matchedLegends = useMemo(
    () =>
      matchLegendsForIdea(
        customIntentQuery
          ? {
              id: 'custom',
              title: customIntentQuery,
              query: customIntentQuery,
              category: selectedIdea.category,
            }
          : selectedIdea,
        2,
        legendOffset,
      ),
    [customIntentQuery, legendOffset, selectedIdea],
  );
  const topLegend = matchedLegends[0];
  const topTwoBuilders = useMemo(() => scoutingCandidates.slice(0, 2), [scoutingCandidates]);

  const builderParticipantsBackup = useMemo<RoundtableParticipant[]>(
    () =>
      topTwoBuilders.map((p, idx) => ({
        id: p.key,
        name: p.name,
        initials: p.initials,
        role: p.role,
        organization: p.organization,
        email: p.email,
        kind: 'builder',
        voicePitch: idx === 0 ? 0.98 : 1.02,
        voiceRate: idx === 0 ? 0.99 : 1.01,
        voiceLangHint: idx === 0 ? 'en-US' : 'en-GB',
      })),
    [topTwoBuilders],
  );

  const legendParticipantsBackup = useMemo<RoundtableParticipant[]>(
    () =>
      matchedLegends.map(leg => ({
        id: leg.id,
        name: leg.name,
        initials: leg.initials,
        role: leg.role,
        organization: leg.organization,
        kind: 'legend',
        voicePitch: leg.voicePitch,
        voiceRate: leg.voiceRate,
        voiceLangHint: leg.voiceLangHint,
      })),
    [matchedLegends],
  );

  const handleShuffleCast = useCallback(() => {
    setLegendOffset(prev => (prev + 1) % 6);
    setCandidates(prev => {
      if (prev.length <= 2) return prev;
      return [...prev.slice(2), ...prev.slice(0, 2)];
    });
  }, []);

  const handleSimulateCall = useCallback(
    async (person?: HuntedCandidate) => {
      if (simulatingCall || ringingKey) return;
      if (person) setRingingKey(person.key);
      else setSimulatingCall(true);
      try {
        const target = person || scoutingCandidates[0];
        await triggerSimulatedCall({
          callerName: target?.name || selectedIdea.suggestedCaller.name,
          callerRole: target?.role || selectedIdea.suggestedCaller.role,
          callerOrg: target?.organization || selectedIdea.suggestedCaller.org,
          topic: customIntentQuery || selectedIdea.title,
          ideaId: selectedIdea.id,
          ideaSubtitle: customIntentQuery || selectedIdea.lookingFor,
        });
      } finally {
        setSimulatingCall(false);
        setRingingKey(null);
      }
    },
    [customIntentQuery, ringingKey, scoutingCandidates, selectedIdea, simulatingCall, triggerSimulatedCall],
  );

  const handleStartCall = useCallback(
    async (overrideBuilder?: HuntedCandidate) => {
      const top = overrideBuilder || topTwoBuilders[0];
      const chosenBuilder: RoundtableParticipant[] = top
        ? [
            {
              id: top.key,
              name: top.name,
              initials: top.initials,
              role: top.role,
              organization: top.organization,
              email: top.email,
              kind: 'builder',
              voicePitch: 0.99,
              voiceRate: 1.0,
              voiceLangHint: 'en-US',
            },
          ]
        : builderParticipantsBackup;
      const unifiedCast = [
        ...(topLegend ? [legendParticipantsBackup[0]] : []),
        ...chosenBuilder,
      ];
      await startDirectCall({
        peerName: unifiedCast.map(u => u.name).join(' & '),
        peerRole: 'Warm Intro Voice Room',
        peerOrg: top ? top.organization : selectedIdea.suggestedCaller.org,
        topic: customIntentQuery || selectedIdea.title,
        ideaSubtitle: customIntentQuery || selectedIdea.lookingFor,
        query: activeHuntQuery,
        category: selectedIdea.category,
        mode: 'unified',
        participants: unifiedCast,
        buildersBackup: builderParticipantsBackup,
        legendsBackup: legendParticipantsBackup,
        suggestedQuestions: [
          selectedIdea.firstStep,
          top ? top.askFirst : `What proof or traction matters most for "${selectedIdea.title}"?`,
          topLegend?.askFirst ||
            `How should ${selectedIdea.relLeft} and ${selectedIdea.relRight} structure week one?`,
        ],
      });
    },
    [
      activeHuntQuery,
      builderParticipantsBackup,
      customIntentQuery,
      legendParticipantsBackup,
      selectedIdea,
      startDirectCall,
      topLegend,
      topTwoBuilders,
    ],
  );

  const handleStartLegendCall = useCallback(
    async (overrideLegend?: LegendProfile) => {
      const leg = overrideLegend || topLegend;
      const legPart: RoundtableParticipant | null = leg
        ? {
            id: leg.id,
            name: leg.name,
            initials: leg.initials,
            role: leg.role,
            organization: leg.organization,
            kind: 'legend',
            voicePitch: leg.voicePitch,
            voiceRate: leg.voiceRate,
            voiceLangHint: leg.voiceLangHint,
          }
        : null;
      const unifiedCast = [...(legPart ? [legPart] : []), ...builderParticipantsBackup];

      await startDirectCall({
        peerName: unifiedCast.map(s => s.name).join(' & '),
        peerRole: 'Optimal Cast Roundtable',
        peerOrg: leg ? `${leg.era} · Live Builders` : selectedIdea.suggestedCaller.org,
        topic: customIntentQuery || selectedIdea.title,
        ideaSubtitle: customIntentQuery || selectedIdea.lookingFor,
        query: activeHuntQuery,
        category: selectedIdea.category,
        mode: 'unified',
        participants: unifiedCast,
        buildersBackup: builderParticipantsBackup,
        legendsBackup: legPart
          ? [legPart, ...legendParticipantsBackup.filter(l => l.id !== legPart.id)]
          : legendParticipantsBackup,
        suggestedQuestions: [
          selectedIdea.firstStep,
          leg?.askFirst || `What first-principles invariant governs "${selectedIdea.title}"?`,
          topTwoBuilders[0]?.askFirst || `What smallest proof closes this in 7 days?`,
        ],
      });
    },
    [
      activeHuntQuery,
      builderParticipantsBackup,
      customIntentQuery,
      legendParticipantsBackup,
      selectedIdea,
      startDirectCall,
      topLegend,
      topTwoBuilders,
    ],
  );

  const handleStartLiveVoice = useCallback(async () => {
    const unifiedCast: RoundtableParticipant[] = [
      ...(legendParticipantsBackup[0] ? [legendParticipantsBackup[0]] : []),
      ...builderParticipantsBackup,
    ];
    await startDirectCall({
      peerName: unifiedCast.map(p => p.name).join(' & ') || selectedIdea.suggestedCaller.name,
      peerRole: 'Optimal Cast · 1 Legend + 2 Matches',
      peerOrg:
        topTwoBuilders.length >= 2
          ? `${topTwoBuilders[0].organization} × ${topTwoBuilders[1].organization}`
          : topTwoBuilders[0]?.organization || selectedIdea.suggestedCaller.org,
      topic: customIntentQuery || selectedIdea.title,
      ideaSubtitle: customIntentQuery || selectedIdea.lookingFor,
      query: activeHuntQuery,
      category: selectedIdea.category,
      mode: 'unified',
      participants: unifiedCast,
      buildersBackup: builderParticipantsBackup,
      legendsBackup: legendParticipantsBackup,
      suggestedQuestions: [
        selectedIdea.firstStep,
        topLegend?.askFirst || `What first-principles invariant governs "${selectedIdea.title}"?`,
        topTwoBuilders[0]?.askFirst || `What constraint broke first in production?`,
      ],
    });
  }, [
    activeHuntQuery,
    builderParticipantsBackup,
    customIntentQuery,
    legendParticipantsBackup,
    selectedIdea,
    startDirectCall,
    topLegend,
    topTwoBuilders,
  ]);

  const loungeStatusText = useMemo(() => {
    const rc = swarmReport.reachableChannels;
    if (batchPreMatching && batchProgress) {
      return `${twinName} is pre-screening ${batchProgress.done}/${batchProgress.total} counterparties in Virtual Lounge…`;
    }
    if (hunting) {
      return `${twinName} is running ${swarmMode} open-web swarm across X, LinkedIn, Reddit, GitHub & Graph…`;
    }
    return `${swarmReport.queriesExecuted} Queries · ${swarmReport.candidatesScanned.toLocaleString()} Scanned · X (${rc.x}) · LinkedIn (${rc.linkedin}) · GitHub (${rc.github})${rc.reddit > 0 ? ` · Reddit (${rc.reddit})` : ''}`;
  }, [batchPreMatching, batchProgress, hunting, swarmMode, swarmReport, twinName]);

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Minimal Ceramic White Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Text style={styles.brandTitle}>LokaChat</Text>
            <Pressable
              onPress={() => router.push('/(tabs)/brain')}
              style={({ pressed }) => [styles.twinBadgeBtn, pressed && styles.pressed]}
              accessibilityLabel={`Open ${twinName} Twin Hub`}
            >
              <View style={[styles.liveDot, !apiOnline && styles.liveDotMuted]} />
              <Text style={styles.twinBadgeText} numberOfLines={1}>
                {twinName}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => pingPlatformApi()}
              style={({ pressed }) => [styles.liveInline, pressed && styles.pressed]}
              accessibilityLabel={apiOnline ? 'Live platform API connected' : 'Tap to reconnect platform API'}
            >
              <Text style={styles.liveInlineText}>{apiOnline ? 'Live' : 'Standalone'}</Text>
            </Pressable>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => handleSimulateCall()}
              style={({ pressed }) => [
                styles.iconCircleBtn,
                simulatingCall && styles.iconCircleBtnActive,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Simulate incoming call"
            >
              {simulatingCall ? (
                <ActivityIndicator size="small" color={Colors.inkPrimary} />
              ) : (
                <Bell color={Colors.inkPrimary} size={15} strokeWidth={1.9} />
              )}
            </Pressable>

            <Pressable
              onPress={() => router.push('/(tabs)/brain')}
              style={({ pressed }) => [styles.iconCircleBtn, pressed && styles.pressed]}
              accessibilityLabel="Open Twin Hub & Nostr E2EE Vault"
            >
              <Lock color={Colors.inkPrimary} size={15} strokeWidth={1.9} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          indicatorStyle="black"
          keyboardShouldPersistTaps="handled"
        >
          {/* =====================================================================
              ZONE 1 — BOARDY CONCIERGE CARD
             ===================================================================== */}
          <View style={styles.conciergeCard}>
            <View style={styles.conciergeHeaderRow}>
              <View style={styles.conciergeTitleCol}>
                <Text style={styles.conciergeHeadline}>
                  Tell {twinName} who you need to meet
                </Text>
                <Text style={styles.conciergeSubtitle}>
                  100x Open-Web Swarm (X · LinkedIn · Reddit · GitHub · {totalIndexed.toLocaleString()} Graph)
                </Text>
              </View>

              <Pressable
                onPress={() => setTuneOpen(prev => !prev)}
                style={({ pressed }) => [
                  styles.tuneMiniBtn,
                  tuneOpen && styles.tuneBtnActive,
                  pressed && styles.pressed,
                ]}
              >
                <SlidersHorizontal
                  color={tuneOpen ? Colors.ctaInk : Colors.inkSecondary}
                  size={12}
                  strokeWidth={2}
                />
              </Pressable>
            </View>

            {/* Concierge Input + Obsidian Deploy Twin CTA */}
            <View style={styles.amplifierBar}>
              <Search color={Colors.inkTertiary} size={15} strokeWidth={2} />
              <TextInput
                value={searchDraft}
                onChangeText={setSearchDraft}
                onSubmitEditing={handleDeployTwin}
                returnKeyType="search"
                placeholder="Investors, founding CTOs, SaaS cash-flow buyers..."
                placeholderTextColor={Colors.inkTertiary}
                style={styles.amplifierInput}
              />
              {searchDraft.length > 0 || customIntentQuery ? (
                <Pressable
                  onPress={handleClearCustomHunt}
                  style={({ pressed }) => [styles.amplifierClearBtn, pressed && styles.pressed]}
                  accessibilityLabel="Clear search"
                >
                  <X color={Colors.inkSecondary} size={13} strokeWidth={2.2} />
                </Pressable>
              ) : null}
              <Pressable
                onPress={handleDeployTwin}
                style={({ pressed }) => [styles.deployTwinBtn, pressed && styles.pressed]}
                accessibilityLabel={`Deploy ${twinName} to scout`}
              >
                <Zap color={Colors.ctaInk} size={12} strokeWidth={2.3} />
                <Text style={styles.deployTwinBtnText}>Deploy Twin</Text>
              </Pressable>
            </View>

            {/* Depth Toggle (1x / 10x / 100x) + Collapsible Deal Intents (15) Pill */}
            <View style={styles.depthAndIntentsRow}>
              <View style={styles.depthSegment}>
                {SWARM_DEPTH_OPTIONS.map(opt => {
                  const active = swarmMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => handleSelectSwarmMode(opt.id)}
                      style={({ pressed }) => [
                        styles.depthPill,
                        active && styles.depthPillActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.depthPillText, active && styles.depthPillTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => setIntentsDrawerOpen(prev => !prev)}
                style={({ pressed }) => [
                  styles.dealIntentsTogglePill,
                  intentsDrawerOpen && styles.dealIntentsTogglePillOpen,
                  pressed && styles.pressed,
                ]}
              >
                <Layers
                  color={intentsDrawerOpen ? Colors.ctaInk : Colors.inkPrimary}
                  size={12}
                  strokeWidth={2}
                />
                <Text
                  style={[
                    styles.dealIntentsToggleText,
                    intentsDrawerOpen && styles.dealIntentsToggleTextOpen,
                  ]}
                >
                  Deal Intents ({MOONSHOT_IDEAS.length})
                </Text>
                {intentsDrawerOpen ? (
                  <ChevronUp color={Colors.ctaInk} size={12.5} strokeWidth={2.2} />
                ) : (
                  <ChevronDown color={Colors.inkSecondary} size={12.5} strokeWidth={2.2} />
                )}
              </Pressable>
            </View>

            {/* 5 Interactive Platform Toggle Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.platformChipsRow}
            >
              <Pressable
                onPress={handleSelectAllPlatforms}
                style={({ pressed }) => [
                  styles.platformChip,
                  enabledPlatforms.length === ALL_PLATFORMS.length && styles.platformChipActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.platformChipText,
                    enabledPlatforms.length === ALL_PLATFORMS.length &&
                      styles.platformChipTextActive,
                  ]}
                >
                  All 5
                </Text>
              </Pressable>

              {PLATFORM_TOGGLE_ITEMS.map(item => {
                const active = enabledPlatforms.includes(item.id);
                const isExclusive = enabledPlatforms.length === 1 && active;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleTogglePlatform(item.id)}
                    style={({ pressed }) => [
                      styles.platformChip,
                      active && styles.platformChipEnabled,
                      isExclusive && styles.platformChipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.platformToggleDot,
                        active ? styles.platformToggleDotOn : styles.platformToggleDotOff,
                      ]}
                    />
                    <Text
                      style={[
                        styles.platformChipText,
                        active && styles.platformChipTextEnabled,
                        isExclusive && styles.platformChipTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* 4 Quick-Scenario Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetsScroll}
            >
              {QUICK_HUNT_PRESETS.map(preset => {
                const active = activePresetId === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => handleSelectPreset(preset)}
                    style={({ pressed }) => [
                      styles.presetChip,
                      active && styles.presetChipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Optional Twin Lens Tune Drawer */}
            {tuneOpen ? (
              <View style={styles.tuneInlineDrawer}>
                <View style={styles.tuneHeader}>
                  <Text style={styles.tuneEyebrow}>
                    TWIN LENS · {twinName.toUpperCase()} ({biasLabelOf(mind.bias).toUpperCase()})
                  </Text>
                  <Text style={styles.tuneHint}>Re-ranks matches</Text>
                </View>
                <View style={styles.tuneChipsRow}>
                  {(['evidence', 'demand', 'owner'] as TwinBias[]).map(b => {
                    const active = mind.bias === b;
                    return (
                      <Pressable
                        key={b}
                        onPress={() => updateProfile({ bias: b })}
                        style={[styles.tuneChip, active && styles.tuneChipActive]}
                      >
                        <Text style={[styles.tuneChipText, active && styles.tuneChipTextActive]}>
                          {biasLabelOf(b)}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {(['Brief', 'Warm', 'Direct'] as TwinTone[]).map(t => {
                    const active = mind.tone === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => updateProfile({ tone: t })}
                        style={[styles.tuneChip, active && styles.tuneChipActive]}
                      >
                        <Text style={[styles.tuneChipText, active && styles.tuneChipTextActive]}>
                          Voice: {t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Collapsible Deal Intents (15) — 2-Lane Slow Porcelain Feed */}
            {intentsDrawerOpen ? (
              <View style={styles.dealIntentsDrawer}>
                <View style={styles.drawerHeaderRow}>
                  <Text style={styles.drawerEyebrow}>
                    LIVE DEAL INTENTS · TAP ANY CARD TO DEPLOY {twinName.toUpperCase()}
                  </Text>
                  <Pressable onPress={() => setIntentsDrawerOpen(false)}>
                    <Text style={styles.drawerCloseText}>Close</Text>
                  </Pressable>
                </View>
                <View style={styles.marqueeStack}>
                  <DanmakuTrack
                    items={intentLanes[0]}
                    selectedId={customIntentQuery ? '' : selectedIdea.id}
                    durationMs={92000}
                    onSelect={handleSelectIdea}
                  />
                  <DanmakuTrack
                    items={intentLanes[1]}
                    selectedId={customIntentQuery ? '' : selectedIdea.id}
                    durationMs={108000}
                    reverse
                    onSelect={handleSelectIdea}
                  />
                </View>
              </View>
            ) : null}
          </View>

          {/* =====================================================================
              ZONE 2 — BISEOTING VIRTUAL TWIN LOUNGE STRIP
             ===================================================================== */}
          <View style={styles.loungeCard}>
            <View style={styles.loungeTopStrip}>
              <Animated.View style={[styles.loungePulseDot, { opacity: pulseAnim }]} />
              <View style={styles.loungeStatusCol}>
                <Text style={styles.loungeEyebrow}>
                  VIRTUAL TWIN LOUNGE · {twinName.toUpperCase()}
                </Text>
                <Text style={styles.loungeStatusText} numberOfLines={2}>
                  {loungeStatusText}
                </Text>
              </View>
            </View>

            {/* Primary Pre-Screen CTA + Collapsible 2x2 4-Platform Matrix Toggle */}
            <View style={styles.loungeActionsRow}>
              <Pressable
                onPress={handleAutoPreScreenTop4}
                disabled={batchPreMatching || scoutingCandidates.length === 0}
                style={({ pressed }) => [
                  styles.preScreenPrimaryBtn,
                  (batchPreMatching || scoutingCandidates.length === 0) && styles.btnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {batchPreMatching ? (
                  <ActivityIndicator size="small" color={Colors.ctaInk} />
                ) : (
                  <Sparkles color={Colors.ctaInk} size={13.5} strokeWidth={2.2} />
                )}
                <Text style={styles.preScreenPrimaryBtnText} numberOfLines={1}>
                  {batchPreMatching && batchProgress
                    ? `Pre-Screening ${batchProgress.done}/${batchProgress.total}…`
                    : 'Auto Pre-Screen Top 4'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setMatrixOpen(prev => !prev)}
                style={({ pressed }) => [styles.matrixToggleBtn, pressed && styles.pressed]}
              >
                <Text style={styles.matrixToggleBtnText}>4-Platform Matrix</Text>
                {matrixOpen ? (
                  <ChevronUp color={Colors.inkSecondary} size={13} strokeWidth={2.1} />
                ) : (
                  <ChevronDown color={Colors.inkSecondary} size={13} strokeWidth={2.1} />
                )}
              </Pressable>
            </View>

            {/* Collapsible 2x2 4-Platform 100x Matrix (X, LinkedIn, Reddit, GitHub) */}
            {matrixOpen ? (
              <View style={styles.matrixGrid}>
                {swarmReport.platformMatrix.map(entry => {
                  const isFocused =
                    enabledPlatforms.length === 1 && enabledPlatforms[0] === entry.id;
                  const isEnabled = enabledPlatforms.includes(entry.id);
                  return (
                    <View
                      key={entry.id}
                      style={[
                        styles.matrixCard,
                        isFocused && styles.matrixCardFocused,
                        !isEnabled && styles.matrixCardMuted,
                      ]}
                    >
                      <View style={styles.matrixCardTop}>
                        <Text style={styles.matrixPlatformTitle} numberOfLines={1}>
                          {entry.label}
                        </Text>
                        <View
                          style={[
                            styles.matrixCountPill,
                            entry.reachableCount > 0 && styles.matrixCountPillLive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.matrixCountText,
                              entry.reachableCount > 0 && styles.matrixCountTextLive,
                            ]}
                          >
                            {entry.reachableCount > 0 ? `${entry.reachableCount}` : 'Live'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.matrixQueryPreview} numberOfLines={2}>
                        {entry.expandedQueryPreview}
                      </Text>

                      <View style={styles.matrixCardActions}>
                        <Pressable
                          onPress={() => handleFocusSinglePlatform(entry.id)}
                          style={({ pressed }) => [
                            styles.matrixFilterBtn,
                            isFocused && styles.matrixFilterBtnActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Filter
                            color={isFocused ? Colors.ctaInk : Colors.inkPrimary}
                            size={10}
                            strokeWidth={2.2}
                          />
                          <Text
                            style={[
                              styles.matrixFilterText,
                              isFocused && styles.matrixFilterTextActive,
                            ]}
                          >
                            {isFocused ? 'All' : 'Filter'}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => Linking.openURL(entry.liveSweepUrl).catch(() => {})}
                          style={({ pressed }) => [styles.matrixSweepBtn, pressed && styles.pressed]}
                        >
                          <Text style={styles.matrixSweepText}>Live Sweep</Text>
                          <ExternalLink color={Colors.inkSecondary} size={10} strokeWidth={2.1} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* =====================================================================
              ZONE 3 — 3-STAGE BISEOTING PIPELINE TABS
              ① Scouting (N) · ② Decide (M) · ③ Matched (K)
             ===================================================================== */}
          <View style={styles.pipelineCard}>
            {/* 3-Stage Segmented Tabs */}
            <View style={styles.stageTabsBar}>
              <Pressable
                onPress={() => setActiveStage('scouting')}
                style={({ pressed }) => [
                  styles.stageTab,
                  activeStage === 'scouting' && styles.stageTabActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.stageTabText,
                    activeStage === 'scouting' && styles.stageTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  ① Scouting ({scoutingCandidates.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveStage('decide')}
                style={({ pressed }) => [
                  styles.stageTab,
                  activeStage === 'decide' && styles.stageTabActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.stageTabText,
                    activeStage === 'decide' && styles.stageTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  ② Decide ({decideItems.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveStage('matched')}
                style={({ pressed }) => [
                  styles.stageTab,
                  activeStage === 'matched' && styles.stageTabActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.stageTabText,
                    activeStage === 'matched' && styles.stageTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  ③ Matched ({matchedItems.length})
                </Text>
              </Pressable>
            </View>

            {/* Active Target Context */}
            <View style={styles.targetContextRow}>
              <Text style={styles.targetContextText} numberOfLines={1}>
                MISSION: {customIntentQuery || selectedIdea.title}
              </Text>
              {activeStage === 'scouting' ? (
                <Pressable
                  onPress={() => Linking.openURL(liveXRay.xLiveUrl).catch(() => {})}
                  style={styles.xrayQuickChip}
                >
                  <Text style={styles.xrayQuickChipText}>X-Ray ↗</Text>
                </Pressable>
              ) : null}
            </View>

            {preMatchBannerError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{preMatchBannerError}</Text>
              </View>
            ) : null}

            {/* ---------------- TAB ①: SCOUTING ---------------- */}
            {activeStage === 'scouting' ? (
              <View style={styles.stageBody}>
                {huntNote ? (
                  <View style={styles.noteBanner}>
                    <Text style={styles.noteBannerText}>{huntNote}</Text>
                  </View>
                ) : null}

                {hunting && scoutingCandidates.length === 0 ? (
                  <View style={styles.matchingSkeleton}>
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                    <Text style={styles.matchingSkeletonText}>
                      {twinName} is scouting {swarmMode} across X, LinkedIn, Reddit, GitHub & Graph…
                    </Text>
                  </View>
                ) : scoutingCandidates.length === 0 ? (
                  <View style={styles.emptyStageCard}>
                    <Text style={styles.emptyStageTitle}>All scouted profiles reviewed</Text>
                    <Text style={styles.emptyStageBody}>
                      Expand your 100x hunt for 8 fresh profiles, or switch to ② Decide / ③ Matched.
                    </Text>
                    <Pressable
                      onPress={handleExpandHunt}
                      style={({ pressed }) => [styles.emptyPrimaryCta, pressed && styles.pressed]}
                    >
                      <Plus color={Colors.ctaInk} size={13} strokeWidth={2.2} />
                      <Text style={styles.emptyPrimaryCtaText}>Expand Hunt (+8 More)</Text>
                    </Pressable>
                  </View>
                ) : (
                  scoutingCandidates.map(person => {
                    const badgeStyle = sourceBadgeColors(person.sourcePlatform);
                    const pm = preMatchesByKey[person.key];
                    const isPreMatching = Boolean(preMatchingKeys[person.key]);
                    const reachOpen = openReachKey === person.key;
                    const reachCopy = reachOpen ? buildReachCopy(person, pm) : null;

                    return (
                      <View key={person.key} style={styles.candidateOrderCard}>
                        <View style={styles.candidateMainRow}>
                          <View style={styles.inlineBuilderLeft}>
                            <View style={[styles.matchAvatar, { overflow: 'hidden' }]}>
                              {person.avatarUrl ? (
                                <Image
                                  source={{ uri: person.avatarUrl }}
                                  style={{ width: '100%', height: '100%' }}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Text style={styles.matchAvatarText}>{person.initials}</Text>
                              )}
                            </View>
                            <View style={styles.inlineBuilderInfo}>
                              <View style={styles.inlineNameRow}>
                                <Text style={styles.matchName} numberOfLines={1}>
                                  {person.name}
                                </Text>
                                <View
                                  style={[
                                    styles.platformBadgePill,
                                    {
                                      backgroundColor: badgeStyle.bg,
                                      borderColor: badgeStyle.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[styles.platformBadgeText, { color: badgeStyle.text }]}
                                  >
                                    {person.sourcePlatform}
                                  </Text>
                                </View>
                                <View style={styles.matchScorePill}>
                                  <Text style={styles.matchScoreText}>{person.matchPct}%</Text>
                                </View>
                              </View>
                              <Text style={styles.matchSub} numberOfLines={1}>
                                {person.role} · {person.organization}
                              </Text>
                              <Text style={styles.candidateBioText} numberOfLines={2}>
                                {person.bio}
                              </Text>
                            </View>
                          </View>
                        </View>

                        {pm?.ok ? (
                          <Pressable
                            onPress={() => setActiveStage('decide')}
                            style={styles.readyToDecideBanner}
                          >
                            <Text style={styles.readyToDecideText}>
                              Chemistry Report Ready ({pm.mutualFitScore}/100) · Review in ② Decide →
                            </Text>
                          </Pressable>
                        ) : null}

                        {/* Actions: Twin Pre-Chat · Quick Reach · Call */}
                        <View style={styles.candidateActionsRow}>
                          <Pressable
                            onPress={() => handleRunSinglePreChat(person)}
                            disabled={isPreMatching}
                            style={({ pressed }) => [
                              styles.candActionBtnSecondary,
                              pressed && styles.pressed,
                            ]}
                          >
                            {isPreMatching ? (
                              <ActivityIndicator size="small" color={Colors.inkPrimary} />
                            ) : (
                              <MessageSquare color={Colors.inkPrimary} size={12} strokeWidth={2} />
                            )}
                            <Text style={styles.candActionTextSecondary} numberOfLines={1}>
                              {isPreMatching
                                ? 'Pre-Chatting…'
                                : pm?.ok
                                  ? 'Re-Screen'
                                  : 'Twin Pre-Chat'}
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() =>
                              setOpenReachKey(prev => (prev === person.key ? null : person.key))
                            }
                            style={({ pressed }) => [
                              styles.candActionBtnSecondary,
                              reachOpen && styles.candActionBtnActive,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Send
                              color={reachOpen ? Colors.ctaInk : Colors.inkPrimary}
                              size={12}
                              strokeWidth={2}
                            />
                            <Text
                              style={[
                                styles.candActionTextSecondary,
                                reachOpen && styles.candActionTextActive,
                              ]}
                              numberOfLines={1}
                            >
                              Quick Reach
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleStartCall(person)}
                            style={({ pressed }) => [styles.candActionBtnCall, pressed && styles.pressed]}
                            accessibilityLabel={`Call ${person.name}`}
                          >
                            <Phone color={Colors.ctaInk} size={12} strokeWidth={2.2} />
                            <Text style={styles.candActionTextCall}>Call</Text>
                          </Pressable>
                        </View>

                        {reachOpen && reachCopy ? (
                          <View style={styles.reachDrawer}>
                            <Text style={styles.reachDrawerLabel}>
                              QUICK REACH · DIRECT OUTREACH COPY
                            </Text>
                            <Text style={styles.reachCopyPreview} numberOfLines={3}>
                              {reachCopy.xDm}
                            </Text>
                            <View style={styles.reachBtnsRow}>
                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'email')}
                                style={({ pressed }) => [styles.reachChipBtn, pressed && styles.pressed]}
                              >
                                <Mail color={Colors.inkPrimary} size={11.5} strokeWidth={2} />
                                <Text style={styles.reachChipText}>Email</Text>
                              </Pressable>

                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'x')}
                                style={({ pressed }) => [styles.reachChipBtn, pressed && styles.pressed]}
                              >
                                <ExternalLink color={Colors.inkPrimary} size={11.5} strokeWidth={2} />
                                <Text style={styles.reachChipText}>
                                  {person.twitterUrl ? 'X Profile' : 'X Search'}
                                </Text>
                              </Pressable>

                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'linkedin')}
                                style={({ pressed }) => [styles.reachChipBtn, pressed && styles.pressed]}
                              >
                                <ExternalLink color={Colors.inkPrimary} size={11.5} strokeWidth={2} />
                                <Text style={styles.reachChipText}>
                                  {person.linkedinUrl ? 'LinkedIn' : 'LI X-Ray'}
                                </Text>
                              </Pressable>

                              {person.githubUrl ? (
                                <Pressable
                                  onPress={() => handleOpenReachChannel(person, 'github')}
                                  style={({ pressed }) => [styles.reachChipBtn, pressed && styles.pressed]}
                                >
                                  <ExternalLink color={Colors.inkPrimary} size={11.5} strokeWidth={2} />
                                  <Text style={styles.reachChipText}>GitHub</Text>
                                </Pressable>
                              ) : null}

                              {person.redditUrl ? (
                                <Pressable
                                  onPress={() => handleOpenReachChannel(person, 'reddit')}
                                  style={({ pressed }) => [styles.reachChipBtn, pressed && styles.pressed]}
                                >
                                  <ExternalLink color={Colors.inkPrimary} size={11.5} strokeWidth={2} />
                                  <Text style={styles.reachChipText}>Reddit</Text>
                                </Pressable>
                              ) : null}

                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'share')}
                                style={({ pressed }) => [styles.reachChipBtnDark, pressed && styles.pressed]}
                              >
                                <Share2 color={Colors.ctaInk} size={11.5} strokeWidth={2} />
                                <Text style={styles.reachChipTextDark}>Share</Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}

                {/* Expand Hunt + Compact Legend AI Voice Advisor */}
                <View style={styles.scoutingFooterRow}>
                  <Pressable
                    onPress={handleExpandHunt}
                    disabled={expandingHunt || hunting || !hasMoreHunt}
                    style={({ pressed }) => [
                      styles.expandFullBtn,
                      (expandingHunt || !hasMoreHunt) && styles.btnDisabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    {expandingHunt ? (
                      <ActivityIndicator size="small" color={Colors.inkPrimary} />
                    ) : (
                      <Plus color={Colors.inkPrimary} size={13.5} strokeWidth={2.2} />
                    )}
                    <Text style={styles.expandFullBtnText}>
                      {hasMoreHunt ? 'Expand Hunt (+8 More)' : 'All Matches Loaded'}
                    </Text>
                  </Pressable>
                </View>

                {topLegend ? (
                  <View style={[styles.inlineBuilderCard, styles.legendCastCard]}>
                    <View style={styles.candidateMainRow}>
                      <View style={styles.inlineBuilderLeft}>
                        <View style={[styles.matchAvatar, styles.legendAvatar, { overflow: 'hidden' }]}>
                          <Image
                            source={topLegend.avatar}
                            style={{ width: '100%', height: '100%' }}
                            resizeMode="cover"
                          />
                        </View>
                        <View style={styles.inlineBuilderInfo}>
                          <View style={styles.inlineNameRow}>
                            <Text style={styles.matchName} numberOfLines={1}>
                              {topLegend.name}
                            </Text>
                            <View style={styles.legendBadgePill}>
                              <Text style={styles.legendBadgeText}>LEGEND AI</Text>
                            </View>
                          </View>
                          <Text style={styles.matchSub} numberOfLines={1}>
                            {topLegend.role} · {topLegend.era}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        onPress={() => handleStartLegendCall(topLegend)}
                        style={({ pressed }) => [styles.inlineCallBtn, pressed && styles.pressed]}
                      >
                        <Phone color={Colors.ctaInk} size={12} strokeWidth={2.2} />
                        <Text style={styles.inlineCallBtnText}>Voice</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                <View style={styles.bpActionsRow}>
                  <Pressable
                    onPress={handleStartLiveVoice}
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  >
                    <Phone color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                    <Text style={styles.primaryBtnText}>Start Live Voice Room</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleShuffleCast}
                    style={({ pressed }) => [styles.shuffleBtn, pressed && styles.pressed]}
                  >
                    <Shuffle color={Colors.inkPrimary} size={14} strokeWidth={2} />
                    <Text style={styles.shuffleBtnText}>Shuffle</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* ---------------- TAB ②: DECIDE (100-POINT CHEMISTRY REPORT CARDS) ---------------- */}
            {activeStage === 'decide' ? (
              <View style={styles.stageBody}>
                {/* Honest Zero-Fake API Key Prompt */}
                {requiresApiKeyPrompt || (!hasModelKeyReady && decideItems.length === 0) ? (
                  <View style={styles.apiKeyAlertCard}>
                    <View style={styles.apiKeyAlertTop}>
                      <KeyRound color={Colors.inkPrimary} size={16} strokeWidth={2} />
                      <Text style={styles.apiKeyAlertTitle}>
                        Connect a Model API Key to Unlock Chemistry Reports
                      </Text>
                    </View>
                    <Text style={styles.apiKeyAlertBody}>
                      {twinName} runs real 4-round Twin-to-Twin pre-screening negotiations and never
                      fabricates fake dialogue or synthetic scores. Add your OpenAI, DeepSeek,
                      OpenRouter, Gemini, or Anthropic key in Twin Hub to generate real 100-Point
                      Chemistry Reports.
                    </Text>
                    <Pressable
                      onPress={() => router.push('/(tabs)/brain')}
                      style={({ pressed }) => [styles.apiKeyAlertCta, pressed && styles.pressed]}
                    >
                      <Text style={styles.apiKeyAlertCtaText}>Open Twin Hub to Add Key →</Text>
                    </Pressable>
                  </View>
                ) : decideItems.length === 0 ? (
                  <View style={styles.emptyStageCard}>
                    <Sparkles color={Colors.inkPrimary} size={18} strokeWidth={2} />
                    <Text style={styles.emptyStageTitle}>No Chemistry Reports waiting</Text>
                    <Text style={styles.emptyStageBody}>
                      Deploy {twinName} to run private 4-round Twin-to-Twin pre-screening on your
                      top 4 scouted matches. Only high-chemistry counterparties surface here for your
                      Double Opt-In approval.
                    </Text>
                    <Pressable
                      onPress={handleAutoPreScreenTop4}
                      disabled={batchPreMatching || scoutingCandidates.length === 0}
                      style={({ pressed }) => [
                        styles.emptyPrimaryCta,
                        (batchPreMatching || scoutingCandidates.length === 0) && styles.btnDisabled,
                        pressed && styles.pressed,
                      ]}
                    >
                      {batchPreMatching ? (
                        <ActivityIndicator size="small" color={Colors.ctaInk} />
                      ) : (
                        <Sparkles color={Colors.ctaInk} size={13} strokeWidth={2.2} />
                      )}
                      <Text style={styles.emptyPrimaryCtaText}>
                        {batchPreMatching && batchProgress
                          ? `Pre-Screening ${batchProgress.done}/${batchProgress.total}…`
                          : 'Auto Pre-Screen Top 4'}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  decideItems.map(({ candidate, preMatch }) => {
                    const chemStyle = chemistryBadgeColors(preMatch.mutualFitScore);
                    const badgeStyle = sourceBadgeColors(candidate.sourcePlatform);
                    const transcriptOpen = Boolean(expandedTranscriptKeys[candidate.key]);
                    const bullets =
                      preMatch.synergyBullets && preMatch.synergyBullets.length > 0
                        ? preMatch.synergyBullets
                        : [preMatch.synergySummary];

                    return (
                      <View key={candidate.key} style={styles.chemistryCard}>
                        {/* Top Header: Avatar + Name + 100-Point Chemistry Badge */}
                        <View style={styles.chemistryHeaderRow}>
                          <View style={styles.inlineBuilderLeft}>
                            <View style={[styles.matchAvatar, { overflow: 'hidden' }]}>
                              {candidate.avatarUrl ? (
                                <Image
                                  source={{ uri: candidate.avatarUrl }}
                                  style={{ width: '100%', height: '100%' }}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Text style={styles.matchAvatarText}>{candidate.initials}</Text>
                              )}
                            </View>
                            <View style={styles.inlineBuilderInfo}>
                              <View style={styles.inlineNameRow}>
                                <Text style={styles.matchName} numberOfLines={1}>
                                  {candidate.name}
                                </Text>
                                <View
                                  style={[
                                    styles.platformBadgePill,
                                    {
                                      backgroundColor: badgeStyle.bg,
                                      borderColor: badgeStyle.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[styles.platformBadgeText, { color: badgeStyle.text }]}
                                  >
                                    {candidate.sourcePlatform}
                                  </Text>
                                </View>
                              </View>
                              <Text style={styles.matchSub} numberOfLines={1}>
                                {candidate.role} · {candidate.organization}
                              </Text>
                            </View>
                          </View>

                          <View
                            style={[
                              styles.chemistryScorePill,
                              {
                                backgroundColor: chemStyle.bg,
                                borderColor: chemStyle.border,
                              },
                            ]}
                          >
                            <Text style={[styles.chemistryScoreNum, { color: chemStyle.text }]}>
                              {preMatch.mutualFitScore} / 100
                            </Text>
                            <Text style={[styles.chemistryScoreLabel, { color: chemStyle.text }]}>
                              Chemistry
                            </Text>
                          </View>
                        </View>

                        {/* 3 Crisp Synergy Bullets */}
                        <View style={styles.synergyBulletsBox}>
                          <Text style={styles.synergyBulletsTitle}>
                            {twinName.toUpperCase()}’S CHEMISTRY BRIEF · BEST CHANNEL:{' '}
                            {preMatch.recommendedChannel.toUpperCase()}
                          </Text>
                          {bullets.slice(0, 3).map((b, idx) => (
                            <View key={`${candidate.key}_b${idx}`} style={styles.synergyBulletRow}>
                              <Text style={styles.synergyBulletDot}>•</Text>
                              <Text style={styles.synergyBulletText}>{b}</Text>
                            </View>
                          ))}
                        </View>

                        {/* Expandable 4-Round Twin-to-Twin Transcript */}
                        <Pressable
                          onPress={() =>
                            setExpandedTranscriptKeys(prev => ({
                              ...prev,
                              [candidate.key]: !prev[candidate.key],
                            }))
                          }
                          style={styles.transcriptToggleBtn}
                        >
                          <Text style={styles.transcriptToggleText}>
                            {transcriptOpen
                              ? 'Hide 4-Round Twin Transcript'
                              : `View ${preMatch.turns.length}-Round Twin-to-Twin Transcript`}
                          </Text>
                          {transcriptOpen ? (
                            <ChevronUp color={Colors.inkSecondary} size={13} strokeWidth={2} />
                          ) : (
                            <ChevronDown color={Colors.inkSecondary} size={13} strokeWidth={2} />
                          )}
                        </Pressable>

                        {transcriptOpen ? (
                          <View style={styles.transcriptList}>
                            {preMatch.turns.map(turn => (
                              <View
                                key={`${candidate.key}_r${turn.round}`}
                                style={[
                                  styles.transcriptBubble,
                                  turn.speaker === 'my_twin'
                                    ? styles.transcriptBubbleMine
                                    : styles.transcriptBubblePeer,
                                ]}
                              >
                                <Text style={styles.transcriptSpeaker}>
                                  R{turn.round} · {turn.speakerName}
                                </Text>
                                <Text style={styles.transcriptBody}>{turn.text}</Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        {/* Big Double Opt-In Buttons: ✕ Pass (silent) & ✓ Approve & Warm Intro */}
                        <View style={styles.doubleOptInRow}>
                          <Pressable
                            onPress={() => handlePassMatch(candidate, preMatch)}
                            style={({ pressed }) => [styles.passDecisionBtn, pressed && styles.pressed]}
                          >
                            <X color={Colors.inkSecondary} size={14} strokeWidth={2.3} />
                            <Text style={styles.passDecisionText}>Pass</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleApproveMatch(candidate, preMatch)}
                            style={({ pressed }) => [
                              styles.approveDecisionBtn,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Check color={Colors.ctaInk} size={14} strokeWidth={2.5} />
                            <Text style={styles.approveDecisionText}>Approve & Warm Intro</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            ) : null}

            {/* ---------------- TAB ③: MATCHED (DOUBLE OPT-IN APPROVED) ---------------- */}
            {activeStage === 'matched' ? (
              <View style={styles.stageBody}>
                {matchedItems.length === 0 ? (
                  <View style={styles.emptyStageCard}>
                    <Check color={Colors.inkPrimary} size={18} strokeWidth={2.2} />
                    <Text style={styles.emptyStageTitle}>No Double Opt-In Matches Yet</Text>
                    <Text style={styles.emptyStageBody}>
                      Review {twinName}’s 100-Point Chemistry Reports in ② Decide and tap{' '}
                      <Text style={{ fontWeight: '700', color: Colors.inkPrimary }}>
                        ✓ Approve & Warm Intro
                      </Text>{' '}
                      to move verified matches here with ready-to-send intros and 1-tap Voice Rooms.
                    </Text>
                    <Pressable
                      onPress={() => setActiveStage('decide')}
                      style={({ pressed }) => [styles.emptyPrimaryCta, pressed && styles.pressed]}
                    >
                      <Text style={styles.emptyPrimaryCtaText}>
                        Go to ② Decide ({decideItems.length})
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  matchedItems.map(({ candidate, preMatch, decision }) => {
                    const copy = buildReachCopy(candidate, preMatch);
                    const isHighlighted = highlightedMatchedKey === candidate.key;
                    const isConnected = decision.decisionStatus === 'connected';
                    const isRinging = ringingKey === candidate.key;

                    return (
                      <View
                        key={candidate.key}
                        style={[
                          styles.matchedCard,
                          isHighlighted && styles.matchedCardHighlighted,
                        ]}
                      >
                        <View style={styles.chemistryHeaderRow}>
                          <View style={styles.inlineBuilderLeft}>
                            <View style={[styles.matchAvatar, { overflow: 'hidden' }]}>
                              {candidate.avatarUrl ? (
                                <Image
                                  source={{ uri: candidate.avatarUrl }}
                                  style={{ width: '100%', height: '100%' }}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Text style={styles.matchAvatarText}>{candidate.initials}</Text>
                              )}
                            </View>
                            <View style={styles.inlineBuilderInfo}>
                              <View style={styles.inlineNameRow}>
                                <Text style={styles.matchName} numberOfLines={1}>
                                  {candidate.name}
                                </Text>
                                <View style={styles.approvedStatusPill}>
                                  <Text style={styles.approvedStatusText}>
                                    {isConnected
                                      ? `Intro Sent · ${(decision.approvedChannel || 'direct').toUpperCase()}`
                                      : 'Double Opt-In ✓'}
                                  </Text>
                                </View>
                              </View>
                              <Text style={styles.matchSub} numberOfLines={1}>
                                {candidate.role} · {candidate.organization}
                              </Text>
                            </View>
                          </View>

                          {preMatch?.ok ? (
                            <View style={styles.matchedScoreChip}>
                              <Text style={styles.matchedScoreText}>
                                {preMatch.mutualFitScore}/100
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Ready-to-Send Warm Intro Tray */}
                        <View style={styles.warmIntroTray}>
                          <Text style={styles.warmIntroTrayLabel}>
                            TWIN-NEGOTIATED WARM INTRO COPY
                          </Text>
                          <Text style={styles.warmIntroSubject} numberOfLines={1}>
                            Subject: {copy.emailSubject}
                          </Text>
                          <Text style={styles.warmIntroPreview} numberOfLines={3}>
                            {copy.emailBody}
                          </Text>
                        </View>

                        {/* 1-Tap Channels: Email · X DM · LinkedIn · Voice Room · Ring Alert */}
                        <View style={styles.matchedActionsGrid}>
                          <Pressable
                            onPress={() => handleOpenReachChannel(candidate, 'email', true)}
                            style={({ pressed }) => [styles.matchedChannelBtn, pressed && styles.pressed]}
                          >
                            <Mail color={Colors.inkPrimary} size={12} strokeWidth={2} />
                            <Text style={styles.matchedChannelText}>Email</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleOpenReachChannel(candidate, 'x', true)}
                            style={({ pressed }) => [styles.matchedChannelBtn, pressed && styles.pressed]}
                          >
                            <ExternalLink color={Colors.inkPrimary} size={12} strokeWidth={2} />
                            <Text style={styles.matchedChannelText}>X DM</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleOpenReachChannel(candidate, 'linkedin', true)}
                            style={({ pressed }) => [styles.matchedChannelBtn, pressed && styles.pressed]}
                          >
                            <ExternalLink color={Colors.inkPrimary} size={12} strokeWidth={2} />
                            <Text style={styles.matchedChannelText}>LinkedIn</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleStartCall(candidate)}
                            style={({ pressed }) => [styles.matchedVoiceBtn, pressed && styles.pressed]}
                          >
                            <Phone color={Colors.ctaInk} size={12} strokeWidth={2.2} />
                            <Text style={styles.matchedVoiceText}>Voice Room</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleSimulateCall(candidate)}
                            disabled={isRinging}
                            style={({ pressed }) => [styles.matchedChannelBtn, pressed && styles.pressed]}
                          >
                            {isRinging ? (
                              <ActivityIndicator size="small" color={Colors.inkPrimary} />
                            ) : (
                              <PhoneCall color={Colors.inkPrimary} size={12} strokeWidth={2} />
                            )}
                            <Text style={styles.matchedChannelText}>Ring Alert</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            ) : null}
          </View>
        </ScrollView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: Colors.bgChassis,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: Colors.inkPrimary,
  },
  twinBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    maxWidth: 112,
    ...Shadows.buttonLight,
  },
  twinBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  liveInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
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
  liveInlineText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonLight,
  },
  iconCircleBtnActive: {
    borderColor: Colors.borderActive,
    backgroundColor: Colors.surfaceActive,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.985 }],
  },
  btnDisabled: {
    opacity: 0.5,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 34,
    gap: 11,
  },

  /* ZONE 1: BOARDY CONCIERGE CARD */
  conciergeCard: {
    marginHorizontal: 14,
    padding: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 10,
    ...Shadows.card,
  },
  conciergeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  conciergeTitleCol: {
    flex: 1,
    gap: 3,
  },
  conciergeHeadline: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.45,
    color: Colors.inkPrimary,
  },
  conciergeSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  amplifierBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 12,
    paddingRight: 4,
    height: 44,
    borderRadius: 13,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  amplifierInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.inkPrimary,
    paddingVertical: 0,
  },
  amplifierClearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deployTwinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 35,
    borderRadius: 10,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  deployTwinBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  depthAndIntentsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  depthSegment: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 2,
  },
  depthPill: {
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
  },
  depthPillActive: {
    backgroundColor: Colors.ctaBg,
    ...Shadows.segmentThumb,
  },
  depthPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  depthPillTextActive: {
    color: Colors.ctaInk,
  },
  dealIntentsTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  dealIntentsTogglePillOpen: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  dealIntentsToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  dealIntentsToggleTextOpen: {
    color: Colors.ctaInk,
  },
  platformChipsRow: {
    gap: 6,
    paddingVertical: 1,
  },
  platformChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  platformChipEnabled: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
  },
  platformChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  platformToggleDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  platformToggleDotOn: {
    backgroundColor: Colors.signalLive,
  },
  platformToggleDotOff: {
    backgroundColor: Colors.inkMuted,
  },
  platformChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  platformChipTextEnabled: {
    color: Colors.inkPrimary,
    fontWeight: '700',
  },
  platformChipTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
  presetsScroll: {
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  presetChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  presetChipTextActive: {
    color: Colors.ctaInk,
  },
  tuneMiniBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tuneBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  tuneInlineDrawer: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 8,
  },
  tuneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tuneEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.85,
    color: Colors.inkPrimary,
  },
  tuneHint: {
    fontSize: 10.5,
    color: Colors.inkTertiary,
  },
  tuneChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tuneChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  tuneChipActive: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderOnAir,
  },
  tuneChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  tuneChipTextActive: {
    color: Colors.inkPrimary,
  },

  /* Collapsible Deal Intents (15) Drawer */
  dealIntentsDrawer: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 8,
    marginHorizontal: -14,
  },
  drawerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  drawerEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.85,
    color: Colors.inkTertiary,
  },
  drawerCloseText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  marqueeStack: {
    gap: 8,
  },
  marqueeRowClip: {
    overflow: 'hidden',
    width: '100%',
  },
  marqueeTrack: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    paddingLeft: 14,
  },
  intentCard: {
    width: 295,
    minHeight: 96,
    borderRadius: 16,
    padding: 12,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    justifyContent: 'space-between',
    gap: 5,
  },
  intentCardActive: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderOnAir,
    borderWidth: 1.5,
  },
  intentCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  intentBadgePill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  intentBadgePillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  intentBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: Colors.inkPrimary,
  },
  intentBadgeTextActive: {
    color: Colors.ctaInk,
  },
  intentDealTarget: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkSecondary,
    flexShrink: 1,
    textAlign: 'right',
  },
  intentCardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: Colors.inkPrimary,
  },
  intentCardLookingFor: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkSecondary,
  },

  /* ZONE 2: BISEOTING VIRTUAL TWIN LOUNGE STRIP */
  loungeCard: {
    marginHorizontal: 14,
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
    ...Shadows.card,
  },
  loungeTopStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  loungePulseDot: {
    width: 9,
    height: 9,
    borderRadius: 99,
    backgroundColor: Colors.signalLive,
    marginTop: 4,
  },
  loungeStatusCol: {
    flex: 1,
    gap: 2,
  },
  loungeEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: Colors.inkTertiary,
  },
  loungeStatusText: {
    fontSize: 11.5,
    lineHeight: 16.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  loungeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  preScreenPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 37,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  preScreenPrimaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  matrixToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 37,
    paddingHorizontal: 11,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  matrixToggleBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  matrixGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  matrixCard: {
    width: '48.6%',
    padding: 10,
    borderRadius: 13,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    justifyContent: 'space-between',
    gap: 5,
  },
  matrixCardFocused: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderOnAir,
    borderWidth: 1.5,
  },
  matrixCardMuted: {
    opacity: 0.56,
  },
  matrixCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  matrixPlatformTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.inkPrimary,
    flexShrink: 1,
  },
  matrixCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  matrixCountPillLive: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  matrixCountText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  matrixCountTextLive: {
    color: Colors.signalLive,
  },
  matrixQueryPreview: {
    fontSize: 10,
    lineHeight: 13.5,
    color: Colors.inkSecondary,
  },
  matrixCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 2,
  },
  matrixFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3.5,
    paddingHorizontal: 8,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  matrixFilterBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  matrixFilterText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  matrixFilterTextActive: {
    color: Colors.ctaInk,
  },
  matrixSweepBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 4.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  matrixSweepText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },

  /* ZONE 3: 3-STAGE BISEOTING PIPELINE CARD */
  pipelineCard: {
    marginHorizontal: 14,
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
    ...Shadows.card,
  },
  stageTabsBar: {
    flexDirection: 'row',
    padding: 3.5,
    borderRadius: 14,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 3,
  },
  stageTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10.5,
  },
  stageTabActive: {
    backgroundColor: Colors.ctaBg,
    ...Shadows.segmentThumb,
  },
  stageTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  stageTabTextActive: {
    color: Colors.ctaInk,
  },
  targetContextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  targetContextText: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.3,
    color: Colors.inkTertiary,
  },
  xrayQuickChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  xrayQuickChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  stageBody: {
    gap: 9,
  },

  /* Empty States & Alerts */
  apiKeyAlertCard: {
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 8,
  },
  apiKeyAlertTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  apiKeyAlertTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: Colors.inkPrimary,
  },
  apiKeyAlertBody: {
    fontSize: 12,
    lineHeight: 17.5,
    color: Colors.inkSecondary,
  },
  apiKeyAlertCta: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  apiKeyAlertCtaText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  emptyStageCard: {
    padding: 18,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    gap: 8,
  },
  emptyStageTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  emptyStageBody: {
    fontSize: 12,
    lineHeight: 17.5,
    color: Colors.inkSecondary,
    textAlign: 'center',
  },
  emptyPrimaryCta: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  emptyPrimaryCtaText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  errorBanner: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  errorBannerText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
  noteBanner: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  noteBannerText: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
  },
  matchingSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 20,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  matchingSkeletonText: {
    fontSize: 12,
    color: Colors.inkSecondary,
  },

  /* Scouting Candidate Cards */
  candidateOrderCard: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 9,
  },
  candidateMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inlineBuilderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  matchAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  legendAvatar: {
    borderColor: Colors.inkPrimary,
    borderWidth: 1.5,
  },
  matchAvatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  inlineBuilderInfo: {
    flex: 1,
    gap: 2.5,
  },
  inlineNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  matchName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    flexShrink: 1,
  },
  platformBadgePill: {
    paddingHorizontal: 6.5,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  platformBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  matchScorePill: {
    paddingHorizontal: 6.5,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  matchScoreText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  matchSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  candidateBioText: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkSecondary,
  },
  readyToDecideBanner: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  readyToDecideText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  candidateActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  candActionBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 33,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  candActionBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  candActionTextSecondary: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  candActionTextActive: {
    color: Colors.ctaInk,
  },
  candActionBtnCall: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 33,
    paddingHorizontal: 13,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  candActionTextCall: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },

  /* Reach Drawer */
  reachDrawer: {
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 7,
  },
  reachDrawerLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: Colors.inkTertiary,
  },
  reachCopyPreview: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkPrimary,
  },
  reachBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reachChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  reachChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  reachChipBtnDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  reachChipTextDark: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  scoutingFooterRow: {
    paddingTop: 2,
  },
  expandFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  expandFullBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  inlineBuilderCard: {
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  legendCastCard: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  legendBadgePill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  legendBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: Colors.inkPrimary,
  },
  inlineCallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  inlineCallBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  bpActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 2,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  shuffleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  shuffleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },

  /* TAB ②: 100-POINT CHEMISTRY REPORT CARDS */
  chemistryCard: {
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 10,
    ...Shadows.buttonLight,
  },
  chemistryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  chemistryScorePill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    minWidth: 74,
  },
  chemistryScoreNum: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  chemistryScoreLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  synergyBulletsBox: {
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 5,
  },
  synergyBulletsTitle: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: Colors.inkTertiary,
    marginBottom: 1,
  },
  synergyBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  synergyBulletDot: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.inkPrimary,
    lineHeight: 17,
  },
  synergyBulletText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkPrimary,
  },
  transcriptToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  transcriptToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  transcriptList: {
    gap: 6,
  },
  transcriptBubble: {
    padding: 8,
    borderRadius: Radii.sm,
    borderWidth: 1,
    gap: 2,
  },
  transcriptBubbleMine: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderSubtle,
  },
  transcriptBubblePeer: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderActive,
  },
  transcriptSpeaker: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  transcriptBody: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkPrimary,
  },
  doubleOptInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  passDecisionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  passDecisionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  approveDecisionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  approveDecisionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },

  /* TAB ③: MATCHED CARDS */
  matchedCard: {
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    gap: 9,
  },
  matchedCardHighlighted: {
    backgroundColor: Colors.bgChassis,
    borderWidth: 1.5,
    ...Shadows.buttonLight,
  },
  approvedStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  approvedStatusText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: Colors.signalLive,
  },
  matchedScoreChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  matchedScoreText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  warmIntroTray: {
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  warmIntroTrayLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: Colors.inkTertiary,
  },
  warmIntroSubject: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  warmIntroPreview: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkSecondary,
  },
  matchedActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  matchedChannelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  matchedChannelText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  matchedVoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  matchedVoiceText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
});
