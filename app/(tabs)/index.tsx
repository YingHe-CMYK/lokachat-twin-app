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
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  KeyRound,
  Layers,
  Mail,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Send,
  Share2,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import { MOONSHOT_IDEAS, MoonshotIdea } from '../../src/data/moonshotIdeas';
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

function sourceBadgeStyle(badge: SourcePlatformBadge) {
  if (badge === 'GitHub Live' || badge === 'Reddit Live') {
    return {
      bg: Colors.signalLiveBg,
      border: Colors.signalLiveBorder,
      text: Colors.signalLive,
    };
  }
  return {
    bg: Colors.bgScreen,
    border: Colors.borderSubtle,
    text: Colors.inkSecondary,
  };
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

function swarmModeShortLabel(mode: SwarmMode): string {
  if (mode === 'standard') return '1x';
  return mode;
}

function nextSwarmMode(mode: SwarmMode): SwarmMode {
  if (mode === 'standard') return '10x';
  if (mode === '10x') return '100x';
  return 'standard';
}

function toApprovedChannel(
  ch?: TwinPreMatchResult['recommendedChannel'],
): PreChatApprovedChannel {
  if (ch === 'x' || ch === 'linkedin' || ch === 'reddit' || ch === 'email') return ch;
  return 'email';
}

/* Slow-gliding intent cards inside collapsible Presets -> Deal Intents drawer */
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
                <Text
                  style={[styles.intentBadgeText, active && styles.intentBadgeTextActive]}
                  numberOfLines={1}
                >
                  {idea.intentBadge}
                </Text>
                <Text style={styles.intentDealTarget} numberOfLines={1}>
                  {idea.dealTarget}
                </Text>
              </View>
              <Text style={styles.intentCardTitle} numberOfLines={2}>
                {idea.title}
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
    triggerSimulatedCall,
    startDirectCall,
    updateProfile,
    recordSearchEvent,
  } = useTwin();

  const twinName = mind.twinName || 'Nora';
  const hasModelKeyReady = apiOnline || hasDirectLlmConfigured(byokConfig);

  // Search & Source Strip state
  const [selectedIdea, setSelectedIdea] = useState<MoonshotIdea>(MOONSHOT_IDEAS[0]);
  const [searchDraft, setSearchDraft] = useState('');
  const [customIntentQuery, setCustomIntentQuery] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [swarmMode, setSwarmMode] = useState<SwarmMode>('100x');
  const [enabledPlatforms, setEnabledPlatforms] = useState<SinglePlatform[]>(ALL_PLATFORMS);

  // Collapsible drawers — MUST default to false so zero visual clutter appears on launch
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [intentsDrawerOpen, setIntentsDrawerOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);

  // Top 3-tab segmented switcher: Discover / Review / Connected
  const [activeStage, setActiveStage] = useState<PipelineStage>('scouting');

  // Infinite Multi-Platform Hunter state
  const [hunting, setHunting] = useState(true);
  const [expandingHunt, setExpandingHunt] = useState(false);
  const [huntPage, setHuntPage] = useState(1);
  const [hasMoreHunt, setHasMoreHunt] = useState(true);
  const [huntNote, setHuntNote] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<HuntedCandidate[]>([]);
  const [, setLiveXRay] = useState<LiveXRayLinks>(() =>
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

  const intentSessionRef = useRef(0);

  const [legendOffset, setLegendOffset] = useState(0);
  const [simulatingCall, setSimulatingCall] = useState(false);
  const [ringingKey, setRingingKey] = useState<string | null>(null);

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
      setPresetsOpen(false);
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
      setPresetsOpen(false);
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

  // Live Multi-Platform People Hunt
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

  // Discover List: active hunted candidates not passed/approved/connected
  const scoutingCandidates = useMemo(() => {
    return candidates.filter(c => {
      const status = getDecisionStatus(c.key);
      return status !== 'passed' && status !== 'approved' && status !== 'connected';
    });
  }, [candidates, getDecisionStatus]);

  // Review List: pre-screened candidates awaiting Double Opt-In decision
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

  // Connected List: Double Opt-In approved or connected matches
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

  // Honest source strip counts derived from swarmReport + current pool
  const sourceStripCounts = useMemo(() => {
    const rc = swarmReport.reachableChannels;
    const graphCount =
      rc.emailDomain ||
      candidates.filter(c => c.platformKey === 'graph' || c.sourcePlatform === 'Graph').length;
    const allCount = Math.max(
      candidates.length,
      swarmReport.candidatesReturned,
      rc.x,
      rc.linkedin,
      rc.github,
      rc.reddit,
    );
    return {
      all: allCount,
      x: rc.x,
      linkedin: rc.linkedin,
      reddit: rc.reddit,
      github: rc.github,
      graph: graphCount,
    };
  }, [candidates, swarmReport]);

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
          setPreMatchBannerError(res.error || 'Twin pre-screen failed.');
          return;
        }

        const withPending: TwinPreMatchResult = { ...res, decisionStatus: 'pending_review' };
        setPreMatchesByKey(prev => ({ ...prev, [candidate.key]: withPending }));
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

      if (
        markConnected &&
        (channel === 'email' || channel === 'x' || channel === 'linkedin' || channel === 'reddit')
      ) {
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
    [
      customIntentQuery,
      ringingKey,
      scoutingCandidates,
      selectedIdea,
      simulatingCall,
      triggerSimulatedCall,
    ],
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
        peerRole: 'Advisor Roundtable',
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

  const isAllPlatforms = enabledPlatforms.length === ALL_PLATFORMS.length;
  const focusedPlatform = enabledPlatforms.length === 1 ? enabledPlatforms[0] : null;

  const sourceStripItems: Array<{
    id: 'all' | SinglePlatform;
    label: string;
    count: number;
  }> = [
    { id: 'all', label: 'All', count: sourceStripCounts.all },
    { id: 'x', label: 'X', count: sourceStripCounts.x },
    { id: 'linkedin', label: 'LinkedIn', count: sourceStripCounts.linkedin },
    { id: 'reddit', label: 'Reddit', count: sourceStripCounts.reddit },
    { id: 'github', label: 'GitHub', count: sourceStripCounts.github },
    { id: 'graph', label: 'Graph', count: sourceStripCounts.graph },
  ];

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Minimal Editorial Top Header */}
        <View style={styles.headerBlock}>
          <View style={styles.headerTopRow}>
            <View style={styles.brandRow}>
              <Text style={styles.brandTitle}>LokaChat</Text>
              <Pressable
                onPress={() => router.push('/(tabs)/brain')}
                style={({ pressed }) => [styles.twinPill, pressed && styles.pressed]}
                accessibilityLabel={`Open ${twinName} Twin Hub`}
              >
                <View style={[styles.liveDot, !apiOnline && styles.liveDotMuted]} />
                <Text style={styles.twinPillText} numberOfLines={1}>
                  {twinName}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => handleSimulateCall()}
              style={({ pressed }) => [
                styles.ghostIconBtn,
                simulatingCall && styles.ghostIconBtnActive,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Simulate incoming call"
            >
              {simulatingCall ? (
                <ActivityIndicator size="small" color={Colors.inkPrimary} />
              ) : (
                <Bell color={Colors.inkSecondary} size={16} strokeWidth={1.8} />
              )}
            </Pressable>
          </View>

          {/* Quiet Top 3-Tab Segmented Switcher: Discover / Review / Connected */}
          <View style={styles.segmentedTrack}>
            <Pressable
              onPress={() => setActiveStage('scouting')}
              style={({ pressed }) => [
                styles.segmentBtn,
                activeStage === 'scouting' && styles.segmentBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  activeStage === 'scouting' && styles.segmentLabelActive,
                ]}
              >
                Discover
              </Text>
              <Text
                style={[
                  styles.segmentCount,
                  activeStage === 'scouting' && styles.segmentCountActive,
                ]}
              >
                {scoutingCandidates.length}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveStage('decide')}
              style={({ pressed }) => [
                styles.segmentBtn,
                activeStage === 'decide' && styles.segmentBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  activeStage === 'decide' && styles.segmentLabelActive,
                ]}
              >
                Review
              </Text>
              <Text
                style={[
                  styles.segmentCount,
                  activeStage === 'decide' && styles.segmentCountActive,
                  decideItems.length > 0 && styles.segmentCountEmerald,
                ]}
              >
                {decideItems.length}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveStage('matched')}
              style={({ pressed }) => [
                styles.segmentBtn,
                activeStage === 'matched' && styles.segmentBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  activeStage === 'matched' && styles.segmentLabelActive,
                ]}
              >
                Connected
              </Text>
              <Text
                style={[
                  styles.segmentCount,
                  activeStage === 'matched' && styles.segmentCountActive,
                ]}
              >
                {matchedItems.length}
              </Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* =================================================================
              DISCOVER TAB: Single Boardy Search Pill + Happenstance Source Strip + Breathable List
             ================================================================= */}
          {activeStage === 'scouting' ? (
            <View style={styles.stageContainer}>
              {/* Single Boardy Pill Search Bar */}
              <View style={styles.searchPill}>
                <Search color={Colors.inkTertiary} size={16} strokeWidth={1.9} />
                <TextInput
                  value={searchDraft}
                  onChangeText={setSearchDraft}
                  onSubmitEditing={handleDeployTwin}
                  returnKeyType="search"
                  placeholder={`Tell ${twinName} who you need to meet…`}
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.searchInput}
                />
                {searchDraft.length > 0 || customIntentQuery ? (
                  <Pressable
                    onPress={handleClearCustomHunt}
                    style={({ pressed }) => [styles.clearInputBtn, pressed && styles.pressed]}
                    accessibilityLabel="Clear search"
                  >
                    <X color={Colors.inkTertiary} size={14} strokeWidth={2} />
                  </Pressable>
                ) : null}

                {/* Subtle 1x / 10x / 100x Depth Selector */}
                <Pressable
                  onPress={() => handleSelectSwarmMode(nextSwarmMode(swarmMode))}
                  style={({ pressed }) => [styles.depthMiniPill, pressed && styles.pressed]}
                  accessibilityLabel={`Search depth ${swarmModeShortLabel(swarmMode)}, tap to cycle`}
                >
                  <Text style={styles.depthMiniText}>{swarmModeShortLabel(swarmMode)}</Text>
                </Pressable>

                {/* Single Crisp Obsidian Search Button */}
                <Pressable
                  onPress={handleDeployTwin}
                  style={({ pressed }) => [styles.searchGoBtn, pressed && styles.pressed]}
                  accessibilityLabel="Search people"
                >
                  <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                </Pressable>
              </View>

              {/* Single Happenstance Source Strip */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sourceStrip}
              >
                {sourceStripItems.map(item => {
                  const active =
                    item.id === 'all' ? isAllPlatforms : focusedPlatform === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() =>
                        item.id === 'all'
                          ? handleSelectAllPlatforms()
                          : handleFocusSinglePlatform(item.id)
                      }
                      style={({ pressed }) => [
                        styles.sourceChip,
                        active && styles.sourceChipActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.sourceChipText,
                          active && styles.sourceChipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                      <Text
                        style={[
                          styles.sourceChipCount,
                          active && styles.sourceChipCountActive,
                        ]}
                      >
                        {item.count}
                      </Text>
                    </Pressable>
                  );
                })}

                <View style={styles.stripDivider} />

                <Pressable
                  onPress={() => {
                    setPresetsOpen(prev => !prev);
                    if (matrixOpen) setMatrixOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.sourceToggleChip,
                    presetsOpen && styles.sourceToggleChipOpen,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.sourceToggleText,
                      presetsOpen && styles.sourceToggleTextOpen,
                    ]}
                  >
                    Presets
                  </Text>
                  {presetsOpen ? (
                    <ChevronUp color={Colors.inkPrimary} size={12} strokeWidth={2} />
                  ) : (
                    <ChevronDown color={Colors.inkSecondary} size={12} strokeWidth={2} />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => {
                    setMatrixOpen(prev => !prev);
                    if (presetsOpen) setPresetsOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.sourceToggleChip,
                    matrixOpen && styles.sourceToggleChipOpen,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.sourceToggleText,
                      matrixOpen && styles.sourceToggleTextOpen,
                    ]}
                  >
                    Sources
                  </Text>
                  {matrixOpen ? (
                    <ChevronUp color={Colors.inkPrimary} size={12} strokeWidth={2} />
                  ) : (
                    <ChevronDown color={Colors.inkSecondary} size={12} strokeWidth={2} />
                  )}
                </Pressable>
              </ScrollView>

              {/* Collapsible Presets Drawer (Closed by Default) */}
              {presetsOpen ? (
                <View style={styles.collapsibleDrawer}>
                  <View style={styles.drawerTopRow}>
                    <Text style={styles.drawerTitle}>Quick scenarios</Text>
                    <Pressable
                      onPress={() => setIntentsDrawerOpen(prev => !prev)}
                      style={({ pressed }) => [styles.drawerLinkBtn, pressed && styles.pressed]}
                    >
                      <Layers color={Colors.inkSecondary} size={12} strokeWidth={1.9} />
                      <Text style={styles.drawerLinkText}>
                        {intentsDrawerOpen
                          ? 'Hide intents'
                          : `Browse ${MOONSHOT_IDEAS.length} intents`}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.presetWrapRow}>
                    {QUICK_HUNT_PRESETS.map(preset => {
                      const active = activePresetId === preset.id;
                      return (
                        <Pressable
                          key={preset.id}
                          onPress={() => handleSelectPreset(preset)}
                          style={({ pressed }) => [
                            styles.presetPill,
                            active && styles.presetPillActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.presetPillText,
                              active && styles.presetPillTextActive,
                            ]}
                          >
                            {preset.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {intentsDrawerOpen ? (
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
                  ) : null}
                </View>
              ) : null}

              {/* Collapsible Sources & Twin Lens Drawer (`matrixOpen` Defaults to FALSE) */}
              {matrixOpen ? (
                <View style={styles.collapsibleDrawer}>
                  <View style={styles.drawerTopRow}>
                    <Text style={styles.drawerTitle}>Search depth &amp; lens</Text>
                    <View style={styles.depthInlineRow}>
                      {SWARM_DEPTH_OPTIONS.map(opt => {
                        const active = swarmMode === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            onPress={() => handleSelectSwarmMode(opt.id)}
                            style={[styles.depthOptBtn, active && styles.depthOptBtnActive]}
                          >
                            <Text
                              style={[styles.depthOptText, active && styles.depthOptTextActive]}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Twin Bias & Tone */}
                  <View style={styles.lensRow}>
                    {(['evidence', 'demand', 'owner'] as TwinBias[]).map(b => {
                      const active = mind.bias === b;
                      return (
                        <Pressable
                          key={b}
                          onPress={() => updateProfile({ bias: b })}
                          style={[styles.lensChip, active && styles.lensChipActive]}
                        >
                          <Text style={[styles.lensChipText, active && styles.lensChipTextActive]}>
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
                          style={[styles.lensChip, active && styles.lensChipActive]}
                        >
                          <Text style={[styles.lensChipText, active && styles.lensChipTextActive]}>
                            {t}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* On-demand Live Source Matrix */}
                  <View style={styles.matrixGrid}>
                    {swarmReport.platformMatrix.map(entry => {
                      const isFocused = focusedPlatform === entry.id;
                      return (
                        <View
                          key={entry.id}
                          style={[styles.matrixCard, isFocused && styles.matrixCardFocused]}
                        >
                          <View style={styles.matrixCardTop}>
                            <Text style={styles.matrixPlatformTitle} numberOfLines={1}>
                              {entry.label}
                            </Text>
                            <Text style={styles.matrixCountNum}>
                              {entry.reachableCount > 0 ? entry.reachableCount : 'Live'}
                            </Text>
                          </View>
                          <Text style={styles.matrixQueryPreview} numberOfLines={2}>
                            {entry.expandedQueryPreview}
                          </Text>
                          <View style={styles.matrixCardActions}>
                            <Pressable
                              onPress={() => handleFocusSinglePlatform(entry.id)}
                              style={({ pressed }) => [
                                styles.matrixMiniBtn,
                                isFocused && styles.matrixMiniBtnActive,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Filter
                                color={isFocused ? Colors.ctaInk : Colors.inkSecondary}
                                size={10}
                                strokeWidth={2}
                              />
                              <Text
                                style={[
                                  styles.matrixMiniBtnText,
                                  isFocused && styles.matrixMiniBtnTextActive,
                                ]}
                              >
                                {isFocused ? 'All' : 'Filter'}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => Linking.openURL(entry.liveSweepUrl).catch(() => {})}
                              style={({ pressed }) => [styles.matrixSweepBtn, pressed && styles.pressed]}
                            >
                              <Text style={styles.matrixSweepText}>Sweep</Text>
                              <ExternalLink color={Colors.inkSecondary} size={10} strokeWidth={2} />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {preMatchBannerError ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{preMatchBannerError}</Text>
                </View>
              ) : null}

              {huntNote ? (
                <View style={styles.noteBanner}>
                  <Text style={styles.noteBannerText}>{huntNote}</Text>
                </View>
              ) : null}

              {/* List Header Bar + Single Subtle Auto Pre-Screen Top 4 Trigger */}
              <View style={styles.listHeaderRow}>
                <View style={styles.listHeaderLeft}>
                  <Animated.View
                    style={[
                      styles.statusDot,
                      (hunting || batchPreMatching) && styles.statusDotActive,
                      { opacity: pulseAnim },
                    ]}
                  />
                  <Text style={styles.listHeaderCaption} numberOfLines={1}>
                    {batchPreMatching && batchProgress
                      ? `${twinName} screening ${batchProgress.done}/${batchProgress.total}…`
                      : hunting
                        ? `${twinName} searching…`
                        : `${scoutingCandidates.length} matches · ${customIntentQuery || selectedIdea.title}`}
                  </Text>
                </View>

                <Pressable
                  onPress={handleAutoPreScreenTop4}
                  disabled={batchPreMatching || scoutingCandidates.length === 0}
                  style={({ pressed }) => [
                    styles.autoScreenTrigger,
                    (batchPreMatching || scoutingCandidates.length === 0) && styles.btnDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  {batchPreMatching ? (
                    <ActivityIndicator size="small" color={Colors.signalLive} />
                  ) : (
                    <Sparkles color={Colors.signalLive} size={12.5} strokeWidth={2.1} />
                  )}
                  <Text style={styles.autoScreenTriggerText}>
                    {batchPreMatching && batchProgress
                      ? `${batchProgress.done}/${batchProgress.total}`
                      : 'Auto Pre-Screen Top 4'}
                  </Text>
                </Pressable>
              </View>

              {/* Breathable Single-Column White People List Card */}
              {hunting && scoutingCandidates.length === 0 ? (
                <View style={styles.emptyCard}>
                  <ActivityIndicator size="small" color={Colors.inkSecondary} />
                  <Text style={styles.emptyCardBody}>
                    {twinName} is finding people across X, LinkedIn, Reddit, GitHub &amp; Graph…
                  </Text>
                </View>
              ) : scoutingCandidates.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardTitle}>All profiles reviewed</Text>
                  <Text style={styles.emptyCardBody}>
                    Load 8 fresh matches or check Review and Connected.
                  </Text>
                  <Pressable
                    onPress={handleExpandHunt}
                    style={({ pressed }) => [styles.primaryPillBtn, pressed && styles.pressed]}
                  >
                    <Plus color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                    <Text style={styles.primaryPillBtnText}>Load 8 more</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.peopleListCard}>
                  {scoutingCandidates.map((person, index) => {
                    const badge = sourceBadgeStyle(person.sourcePlatform);
                    const pm = preMatchesByKey[person.key];
                    const decision = getDecisionStatus(person.key);
                    const isPreMatching = Boolean(preMatchingKeys[person.key]);
                    const reachOpen = openReachKey === person.key;
                    const reachCopy = reachOpen ? buildReachCopy(person, pm) : null;
                    const isConnected = decision === 'connected' || decision === 'approved';

                    return (
                      <View
                        key={person.key}
                        style={[styles.personRow, index > 0 && styles.personRowDivider]}
                      >
                        <View style={styles.personTopLine}>
                          {/* Crisp 44px Avatar */}
                          <View style={styles.avatar44}>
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

                          {/* Name + Subtle Source Badge + Fit % + Role/Org */}
                          <View style={styles.personMetaCol}>
                            <View style={styles.personTitleRow}>
                              <View style={styles.personNameGroup}>
                                <Text style={styles.personName} numberOfLines={1}>
                                  {person.name}
                                </Text>
                                <View
                                  style={[
                                    styles.sourceBadge,
                                    { backgroundColor: badge.bg, borderColor: badge.border },
                                  ]}
                                >
                                  <Text style={[styles.sourceBadgeText, { color: badge.text }]}>
                                    {person.sourcePlatform}
                                  </Text>
                                </View>
                              </View>
                              <Text style={styles.fitPctText}>{person.matchPct}%</Text>
                            </View>

                            <Text style={styles.personRoleText} numberOfLines={1}>
                              {person.role} · {person.organization}
                            </Text>
                          </View>
                        </View>

                        {/* 1–2 Clean Lines of Why They Match */}
                        <Text style={styles.personBioText} numberOfLines={2}>
                          {person.bio}
                        </Text>

                        {/* Lightweight Hairline Action Pill + Quiet Reach & Call Icon Buttons */}
                        <View style={styles.personActionBar}>
                          {isConnected ? (
                            <Pressable
                              onPress={() => setActiveStage('matched')}
                              style={({ pressed }) => [
                                styles.emeraldActionPill,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Check color={Colors.signalLive} size={12.5} strokeWidth={2.4} />
                              <Text style={styles.emeraldActionPillText}>Connected</Text>
                            </Pressable>
                          ) : pm?.ok ? (
                            <Pressable
                              onPress={() => setActiveStage('decide')}
                              style={({ pressed }) => [
                                styles.emeraldActionPill,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.emeraldActionPillText}>
                                {pm.mutualFitScore}/100 →
                              </Text>
                            </Pressable>
                          ) : (
                            <Pressable
                              onPress={() => handleRunSinglePreChat(person)}
                              disabled={isPreMatching}
                              style={({ pressed }) => [
                                styles.hairlineActionPill,
                                pressed && styles.pressed,
                              ]}
                            >
                              {isPreMatching ? (
                                <ActivityIndicator size="small" color={Colors.inkPrimary} />
                              ) : (
                                <MessageSquare
                                  color={Colors.inkPrimary}
                                  size={12.5}
                                  strokeWidth={1.9}
                                />
                              )}
                              <Text style={styles.hairlineActionPillText}>
                                {isPreMatching ? 'Screening…' : 'Send Twin'}
                              </Text>
                            </Pressable>
                          )}

                          <View style={styles.quietIconsRow}>
                            <Pressable
                              onPress={() =>
                                setOpenReachKey(prev => (prev === person.key ? null : person.key))
                              }
                              style={({ pressed }) => [
                                styles.quietIconBtn,
                                reachOpen && styles.quietIconBtnActive,
                                pressed && styles.pressed,
                              ]}
                              accessibilityLabel={`Reach ${person.name}`}
                            >
                              <Send
                                color={reachOpen ? Colors.ctaInk : Colors.inkSecondary}
                                size={13.5}
                                strokeWidth={1.9}
                              />
                            </Pressable>

                            <Pressable
                              onPress={() => handleStartCall(person)}
                              style={({ pressed }) => [
                                styles.quietIconBtn,
                                pressed && styles.pressed,
                              ]}
                              accessibilityLabel={`Call ${person.name}`}
                            >
                              <Phone color={Colors.inkSecondary} size={13.5} strokeWidth={1.9} />
                            </Pressable>
                          </View>
                        </View>

                        {/* Expandable Quick Reach Tray */}
                        {reachOpen && reachCopy ? (
                          <View style={styles.reachTray}>
                            <Text style={styles.reachCopyText} numberOfLines={3}>
                              {reachCopy.xDm}
                            </Text>
                            <View style={styles.reachChipsRow}>
                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'email')}
                                style={({ pressed }) => [styles.reachChip, pressed && styles.pressed]}
                              >
                                <Mail color={Colors.inkPrimary} size={11.5} strokeWidth={1.9} />
                                <Text style={styles.reachChipText}>Email</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'x')}
                                style={({ pressed }) => [styles.reachChip, pressed && styles.pressed]}
                              >
                                <ExternalLink
                                  color={Colors.inkPrimary}
                                  size={11.5}
                                  strokeWidth={1.9}
                                />
                                <Text style={styles.reachChipText}>
                                  {person.twitterUrl ? 'X' : 'X Search'}
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'linkedin')}
                                style={({ pressed }) => [styles.reachChip, pressed && styles.pressed]}
                              >
                                <ExternalLink
                                  color={Colors.inkPrimary}
                                  size={11.5}
                                  strokeWidth={1.9}
                                />
                                <Text style={styles.reachChipText}>LinkedIn</Text>
                              </Pressable>
                              {person.githubUrl ? (
                                <Pressable
                                  onPress={() => handleOpenReachChannel(person, 'github')}
                                  style={({ pressed }) => [
                                    styles.reachChip,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <ExternalLink
                                    color={Colors.inkPrimary}
                                    size={11.5}
                                    strokeWidth={1.9}
                                  />
                                  <Text style={styles.reachChipText}>GitHub</Text>
                                </Pressable>
                              ) : null}
                              {person.redditUrl ? (
                                <Pressable
                                  onPress={() => handleOpenReachChannel(person, 'reddit')}
                                  style={({ pressed }) => [
                                    styles.reachChip,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <ExternalLink
                                    color={Colors.inkPrimary}
                                    size={11.5}
                                    strokeWidth={1.9}
                                  />
                                  <Text style={styles.reachChipText}>Reddit</Text>
                                </Pressable>
                              ) : null}
                              <Pressable
                                onPress={() => handleOpenReachChannel(person, 'share')}
                                style={({ pressed }) => [styles.reachChip, pressed && styles.pressed]}
                              >
                                <Share2 color={Colors.inkPrimary} size={11.5} strokeWidth={1.9} />
                                <Text style={styles.reachChipText}>Share</Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Quiet Load More Footer */}
              {scoutingCandidates.length > 0 ? (
                <Pressable
                  onPress={handleExpandHunt}
                  disabled={expandingHunt || hunting || !hasMoreHunt}
                  style={({ pressed }) => [
                    styles.loadMoreBtn,
                    (expandingHunt || !hasMoreHunt) && styles.btnDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  {expandingHunt ? (
                    <ActivityIndicator size="small" color={Colors.inkPrimary} />
                  ) : (
                    <Plus color={Colors.inkPrimary} size={14} strokeWidth={2} />
                  )}
                  <Text style={styles.loadMoreText}>
                    {hasMoreHunt ? 'Load 8 more people' : 'All matches loaded'}
                  </Text>
                </Pressable>
              ) : null}

              {/* Quiet Compact Advisor Voice Room Strip */}
              {topLegend ? (
                <View style={styles.advisorStrip}>
                  <View style={styles.advisorLeft}>
                    <View style={styles.avatar36}>
                      <Image
                        source={topLegend.avatar}
                        style={styles.avatarImage}
                        resizeMode="cover"
                      />
                    </View>
                    <View style={styles.advisorMeta}>
                      <Text style={styles.advisorName} numberOfLines={1}>
                        {topLegend.name}
                      </Text>
                      <Text style={styles.advisorSub} numberOfLines={1}>
                        Voice Room · {topLegend.role}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.advisorActions}>
                    <Pressable
                      onPress={handleShuffleCast}
                      style={({ pressed }) => [styles.quietIconBtn, pressed && styles.pressed]}
                      accessibilityLabel="Shuffle cast"
                    >
                      <Shuffle color={Colors.inkSecondary} size={13.5} strokeWidth={1.9} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleStartLegendCall(topLegend)}
                      style={({ pressed }) => [
                        styles.hairlineActionPill,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Phone color={Colors.inkPrimary} size={12.5} strokeWidth={1.9} />
                      <Text style={styles.hairlineActionPillText}>Voice Room</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* =================================================================
              REVIEW TAB: Airy 100-Point Chemistry Report Cards
             ================================================================= */}
          {activeStage === 'decide' ? (
            <View style={styles.stageContainer}>
              {preMatchBannerError ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{preMatchBannerError}</Text>
                </View>
              ) : null}

              {/* Honest Zero-Fake API Key Prompt */}
              {requiresApiKeyPrompt || (!hasModelKeyReady && decideItems.length === 0) ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <KeyRound color={Colors.inkPrimary} size={18} strokeWidth={1.9} />
                  </View>
                  <Text style={styles.emptyCardTitle}>Connect a Model API Key</Text>
                  <Text style={styles.emptyCardBody}>
                    {twinName} runs real 4-round Twin-to-Twin pre-screening and never fabricates
                    scores or transcripts. Add an OpenAI, DeepSeek, OpenRouter, Gemini, or Anthropic
                    key in Twin Hub to unlock live 100-Point Chemistry Reports.
                  </Text>
                  <Pressable
                    onPress={() => router.push('/(tabs)/brain')}
                    style={({ pressed }) => [styles.primaryPillBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.primaryPillBtnText}>Open Models &amp; Vault</Text>
                    <ArrowRight color={Colors.ctaInk} size={14} strokeWidth={2.1} />
                  </Pressable>
                </View>
              ) : decideItems.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <Sparkles color={Colors.signalLive} size={18} strokeWidth={1.9} />
                  </View>
                  <Text style={styles.emptyCardTitle}>Nothing to review yet</Text>
                  <Text style={styles.emptyCardBody}>
                    Let {twinName} pre-screen your top 4 matches in private. Only scored
                    counterparties appear here for your Double Opt-In approval.
                  </Text>
                  <Pressable
                    onPress={handleAutoPreScreenTop4}
                    disabled={batchPreMatching || scoutingCandidates.length === 0}
                    style={({ pressed }) => [
                      styles.primaryPillBtn,
                      (batchPreMatching || scoutingCandidates.length === 0) && styles.btnDisabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    {batchPreMatching ? (
                      <ActivityIndicator size="small" color={Colors.ctaInk} />
                    ) : (
                      <Sparkles color={Colors.ctaInk} size={14} strokeWidth={2} />
                    )}
                    <Text style={styles.primaryPillBtnText}>
                      {batchPreMatching && batchProgress
                        ? `Pre-screening ${batchProgress.done}/${batchProgress.total}…`
                        : 'Auto Pre-Screen Top 4'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                decideItems.map(({ candidate, preMatch }) => {
                  const chem = chemistryBadgeStyle(preMatch.mutualFitScore);
                  const badge = sourceBadgeStyle(candidate.sourcePlatform);
                  const transcriptOpen = Boolean(expandedTranscriptKeys[candidate.key]);
                  const bullets =
                    preMatch.synergyBullets && preMatch.synergyBullets.length > 0
                      ? preMatch.synergyBullets
                      : [preMatch.synergySummary];

                  return (
                    <View key={candidate.key} style={styles.editorialCard}>
                      {/* Card Header */}
                      <View style={styles.personTopLine}>
                        <View style={styles.avatar44}>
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
                          <View style={styles.personNameGroup}>
                            <Text style={styles.personName} numberOfLines={1}>
                              {candidate.name}
                            </Text>
                            <View
                              style={[
                                styles.sourceBadge,
                                { backgroundColor: badge.bg, borderColor: badge.border },
                              ]}
                            >
                              <Text style={[styles.sourceBadgeText, { color: badge.text }]}>
                                {candidate.sourcePlatform}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.personRoleText} numberOfLines={1}>
                            {candidate.role} · {candidate.organization}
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
                          <Text style={[styles.chemistryDenom, { color: chem.text }]}>/100</Text>
                        </View>
                      </View>

                      {/* Synergy Highlights */}
                      <View style={styles.synergyPanel}>
                        <Text style={styles.synergyEyebrow}>
                          {twinName}&apos;s chemistry brief · Best via{' '}
                          {preMatch.recommendedChannel.toUpperCase()}
                        </Text>
                        {bullets.slice(0, 3).map((b, idx) => (
                          <View key={`${candidate.key}_b${idx}`} style={styles.bulletRow}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>{b}</Text>
                          </View>
                        ))}
                      </View>

                      {/* Expandable 4-Round Twin Transcript */}
                      <Pressable
                        onPress={() =>
                          setExpandedTranscriptKeys(prev => ({
                            ...prev,
                            [candidate.key]: !prev[candidate.key],
                          }))
                        }
                        style={({ pressed }) => [styles.transcriptToggle, pressed && styles.pressed]}
                      >
                        <Text style={styles.transcriptToggleText}>
                          {transcriptOpen
                            ? 'Hide transcript'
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

                      {/* Double Opt-In Decision Row */}
                      <View style={styles.decisionRow}>
                        <Pressable
                          onPress={() => handlePassMatch(candidate, preMatch)}
                          style={({ pressed }) => [styles.passBtn, pressed && styles.pressed]}
                        >
                          <Text style={styles.passBtnText}>Pass (Silent)</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleApproveMatch(candidate, preMatch)}
                          style={({ pressed }) => [styles.approveBtn, pressed && styles.pressed]}
                        >
                          <Check color={Colors.ctaInk} size={14} strokeWidth={2.4} />
                          <Text style={styles.approveBtnText}>Approve &amp; Warm Intro</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          ) : null}

          {/* =================================================================
              CONNECTED TAB: Double Opt-In Matches + 1-Click Outreach
             ================================================================= */}
          {activeStage === 'matched' ? (
            <View style={styles.stageContainer}>
              {matchedItems.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <Check color={Colors.signalLive} size={18} strokeWidth={2.2} />
                  </View>
                  <Text style={styles.emptyCardTitle}>No connected matches yet</Text>
                  <Text style={styles.emptyCardBody}>
                    Approve a Chemistry Report in Review to unlock personalized warm intros and
                    1-click Email, X, LinkedIn, and Voice Room handoffs.
                  </Text>
                  <Pressable
                    onPress={() => setActiveStage('decide')}
                    style={({ pressed }) => [styles.primaryPillBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.primaryPillBtnText}>
                      Go to Review ({decideItems.length})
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
                        styles.editorialCard,
                        isHighlighted && styles.editorialCardHighlighted,
                      ]}
                    >
                      <View style={styles.personTopLine}>
                        <View style={styles.avatar44}>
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
                          <View style={styles.personNameGroup}>
                            <Text style={styles.personName} numberOfLines={1}>
                              {candidate.name}
                            </Text>
                            <View style={styles.emeraldStatusPill}>
                              <Check color={Colors.signalLive} size={11} strokeWidth={2.4} />
                              <Text style={styles.emeraldStatusText}>
                                {isConnected
                                  ? `Sent · ${(decision.approvedChannel || 'direct').toUpperCase()}`
                                  : 'Approved'}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.personRoleText} numberOfLines={1}>
                            {candidate.role} · {candidate.organization}
                          </Text>
                        </View>

                        {preMatch?.ok ? (
                          <Text style={styles.fitPctText}>{preMatch.mutualFitScore}/100</Text>
                        ) : null}
                      </View>

                      {/* Ready-to-Send Warm Intro Preview */}
                      <View style={styles.warmIntroBox}>
                        <Text style={styles.warmIntroSubject} numberOfLines={1}>
                          {copy.emailSubject}
                        </Text>
                        <Text style={styles.warmIntroBody} numberOfLines={3}>
                          {copy.emailBody}
                        </Text>
                      </View>

                      {/* 1-Click Channels: Email / X / LinkedIn / Voice Room */}
                      <View style={styles.connectedActionsRow}>
                        <Pressable
                          onPress={() => handleOpenReachChannel(candidate, 'email', true)}
                          style={({ pressed }) => [styles.channelPillBtn, pressed && styles.pressed]}
                        >
                          <Mail color={Colors.inkPrimary} size={12.5} strokeWidth={1.9} />
                          <Text style={styles.channelPillText}>Email</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleOpenReachChannel(candidate, 'x', true)}
                          style={({ pressed }) => [styles.channelPillBtn, pressed && styles.pressed]}
                        >
                          <ExternalLink color={Colors.inkPrimary} size={12.5} strokeWidth={1.9} />
                          <Text style={styles.channelPillText}>X</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleOpenReachChannel(candidate, 'linkedin', true)}
                          style={({ pressed }) => [styles.channelPillBtn, pressed && styles.pressed]}
                        >
                          <ExternalLink color={Colors.inkPrimary} size={12.5} strokeWidth={1.9} />
                          <Text style={styles.channelPillText}>LinkedIn</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleStartCall(candidate)}
                          style={({ pressed }) => [styles.voicePillBtn, pressed && styles.pressed]}
                        >
                          <Phone color={Colors.ctaInk} size={12.5} strokeWidth={2.1} />
                          <Text style={styles.voicePillText}>Voice Room</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleSimulateCall(candidate)}
                          disabled={isRinging}
                          style={({ pressed }) => [styles.quietIconBtn, pressed && styles.pressed]}
                          accessibilityLabel={`Ring ${candidate.name}`}
                        >
                          {isRinging ? (
                            <ActivityIndicator size="small" color={Colors.inkPrimary} />
                          ) : (
                            <PhoneCall color={Colors.inkSecondary} size={13.5} strokeWidth={1.9} />
                          )}
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          ) : null}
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
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.985 }],
  },
  btnDisabled: {
    opacity: 0.45,
  },

  /* Minimal Editorial Header + Segmented Switcher */
  headerBlock: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 12,
    backgroundColor: Colors.bgCanvas,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTitle: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: Colors.inkPrimary,
  },
  twinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    maxWidth: 124,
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
    color: Colors.inkPrimary,
  },
  ghostIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostIconBtnActive: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderActive,
  },

  segmentedTrack: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceActive,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: Radii.sm,
  },
  segmentBtnActive: {
    backgroundColor: Colors.bgChassis,
    ...Shadows.segmentThumb,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  segmentLabelActive: {
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  segmentCount: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  segmentCountActive: {
    color: Colors.inkSecondary,
  },
  segmentCountEmerald: {
    color: Colors.signalLive,
  },

  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 36,
  },
  stageContainer: {
    gap: 12,
  },

  /* Single Boardy Pill Search Bar */
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.composer,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: Colors.inkPrimary,
    paddingVertical: 6,
  },
  clearInputBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depthMiniPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgCanvas,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  depthMiniText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  searchGoBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Single Happenstance Source Strip */
  sourceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sourceChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  sourceChipText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  sourceChipTextActive: {
    color: Colors.ctaInk,
    fontWeight: '600',
  },
  sourceChipCount: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  sourceChipCountActive: {
    color: 'rgba(255, 255, 255, 0.72)',
  },
  stripDivider: {
    width: 1,
    height: 16,
    backgroundColor: Colors.borderSubtle,
    marginHorizontal: 2,
  },
  sourceToggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sourceToggleChipOpen: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
  },
  sourceToggleText: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  sourceToggleTextOpen: {
    color: Colors.inkPrimary,
    fontWeight: '600',
  },

  /* Collapsible Drawers (Presets & Sources) */
  collapsibleDrawer: {
    padding: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 12,
    ...Shadows.card,
  },
  drawerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  drawerTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  drawerLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  drawerLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  presetWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  presetPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  presetPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  presetPillText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  presetPillTextActive: {
    color: Colors.ctaInk,
    fontWeight: '600',
  },
  marqueeStack: {
    gap: 8,
    marginTop: 2,
  },
  marqueeRowClip: {
    overflow: 'hidden',
  },
  marqueeTrack: {
    flexDirection: 'row',
    gap: 8,
  },
  intentCard: {
    width: 210,
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 5,
  },
  intentCardActive: {
    borderColor: Colors.ctaBg,
    backgroundColor: Colors.bgChassis,
  },
  intentCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  intentBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  intentBadgeTextActive: {
    color: Colors.inkPrimary,
  },
  intentDealTarget: {
    fontSize: 10.5,
    color: Colors.inkTertiary,
  },
  intentCardTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
    color: Colors.inkPrimary,
  },

  depthInlineRow: {
    flexDirection: 'row',
    gap: 4,
  },
  depthOptBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  depthOptBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  depthOptText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  depthOptTextActive: {
    color: Colors.ctaInk,
  },
  lensRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  lensChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  lensChipActive: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderActive,
  },
  lensChipText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  lensChipTextActive: {
    color: Colors.inkPrimary,
    fontWeight: '600',
  },
  matrixGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  matrixCard: {
    width: '48.5%',
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 6,
  },
  matrixCardFocused: {
    borderColor: Colors.ctaBg,
    backgroundColor: Colors.bgChassis,
  },
  matrixCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  matrixPlatformTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  matrixCountNum: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  matrixQueryPreview: {
    fontSize: 10.5,
    lineHeight: 14.5,
    color: Colors.inkTertiary,
  },
  matrixCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  matrixMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  matrixMiniBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  matrixMiniBtnText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  matrixMiniBtnTextActive: {
    color: Colors.ctaInk,
  },
  matrixSweepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  matrixSweepText: {
    fontSize: 10.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },

  /* Banners */
  errorBanner: {
    paddingHorizontal: 13,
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
  noteBanner: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  noteBannerText: {
    fontSize: 12,
    color: Colors.inkSecondary,
  },

  /* List Header Bar */
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 2,
    marginTop: 2,
  },
  listHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: Colors.inkTertiary,
  },
  statusDotActive: {
    backgroundColor: Colors.signalLive,
  },
  listHeaderCaption: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  autoScreenTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  autoScreenTriggerText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.signalLive,
  },

  /* Breathable Single-Column People List Card */
  peopleListCard: {
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    overflow: 'hidden',
    ...Shadows.card,
  },
  personRow: {
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 10,
  },
  personRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  personTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar44: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatar36: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceActive,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  personMetaCol: {
    flex: 1,
    gap: 2,
  },
  personTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  personNameGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  personName: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: Colors.inkPrimary,
    flexShrink: 1,
  },
  sourceBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  sourceBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  fitPctText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  personRoleText: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
  },
  personBioText: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkSecondary,
  },

  /* Lightweight Hairline Row Actions */
  personActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  hairlineActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  hairlineActionPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  emeraldActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  emeraldActionPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  quietIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quietIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietIconBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },

  /* Expandable Reach Tray */
  reachTray: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
  },
  reachCopyText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  reachChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reachChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  reachChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },

  /* Footer Load More & Compact Advisor Strip */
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
    color: Colors.inkPrimary,
  },
  advisorStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  advisorLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  advisorMeta: {
    flex: 1,
    gap: 1,
  },
  advisorName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  advisorSub: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
  },
  advisorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  /* Empty States */
  emptyCard: {
    padding: 24,
    borderRadius: Radii.lg,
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
  primaryPillBtn: {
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
  primaryPillBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },

  /* Editorial Cards (Review & Connected) */
  editorialCard: {
    padding: 16,
    borderRadius: Radii.lg,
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
  synergyEyebrow: {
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
    marginTop: 7,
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
    paddingVertical: 4,
  },
  transcriptToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  transcriptList: {
    gap: 8,
  },
  transcriptBubble: {
    padding: 11,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 3,
  },
  transcriptBubbleMine: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderSubtle,
  },
  transcriptBubblePeer: {
    backgroundColor: Colors.bgChassis,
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
    gap: 10,
    paddingTop: 4,
  },
  passBtn: {
    paddingHorizontal: 15,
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
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    ...Shadows.buttonDark,
  },
  approveBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },

  /* Connected Tab */
  emeraldStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  emeraldStatusText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.signalLive,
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
  connectedActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  channelPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  channelPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  voicePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  voicePillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
});
