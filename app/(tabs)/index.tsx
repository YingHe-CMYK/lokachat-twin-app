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
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Phone,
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
import { buildMailtoUrl } from '../../src/services/standaloneOutreach';
import {
  buildLiveXRayLinks,
  buildSwarmReport,
  HuntedCandidate,
  HuntPlatform,
  huntPeopleInfiniteMobile,
  LiveXRayLinks,
  runBatchTwinPreMatchMobile,
  runTwinPreChatMobile,
  SourcePlatformBadge,
  SwarmMode,
  SwarmReport,
  TwinPreMatchResult,
  verdictSortRank,
} from '../../src/services/twinMatchmaker';
import { biasLabelOf, RoundtableParticipant, useTwin } from '../../src/store/TwinContext';
import { TwinBias, TwinTone } from '../../src/types/twin';

type SinglePlatform = Exclude<HuntPlatform, 'all'>;

const ALL_PLATFORMS: SinglePlatform[] = ['x', 'linkedin', 'reddit', 'github', 'graph'];

const PLATFORM_TOGGLE_ITEMS: Array<{ id: SinglePlatform; label: string }> = [
  { id: 'x', label: 'X' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'reddit', label: 'Reddit' },
  { id: 'github', label: 'GitHub' },
  { id: 'graph', label: 'Graph' },
];

const SWARM_DEPTH_OPTIONS: Array<{ id: SwarmMode; label: string; ctaLabel: string }> = [
  { id: 'standard', label: '1x', ctaLabel: 'Hunt 1x' },
  { id: '10x', label: '10x', ctaLabel: 'Hunt 10x' },
  { id: '100x', label: '100x Swarm', ctaLabel: 'Hunt 100x' },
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

function verdictMeta(res: TwinPreMatchResult) {
  if (res.verdict === 'strong_match') {
    return {
      label: `🔥 ${res.mutualFitScore}% Mutual Fit · Strong Match`,
      bg: Colors.signalLiveBg,
      border: Colors.signalLiveBorder,
      text: Colors.signalLive,
    };
  }
  if (res.verdict === 'worth_exploring') {
    return {
      label: `${res.mutualFitScore}% Mutual Fit · Worth Exploring`,
      bg: Colors.surfaceActive,
      border: Colors.borderActive,
      text: Colors.inkPrimary,
    };
  }
  return {
    label: `${res.mutualFitScore}% Fit · Pass`,
    bg: Colors.bgScreen,
    border: Colors.borderSubtle,
    text: Colors.inkTertiary,
  };
}

/* Spacious, slow-gliding multi-line porcelain intent card track */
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

  const [selectedIdea, setSelectedIdea] = useState<MoonshotIdea>(MOONSHOT_IDEAS[0]);
  const [tuneOpen, setTuneOpen] = useState(false);

  // 100x People Finder Command state
  const [searchDraft, setSearchDraft] = useState('');
  const [customIntentQuery, setCustomIntentQuery] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [swarmMode, setSwarmMode] = useState<SwarmMode>('100x');
  const [enabledPlatforms, setEnabledPlatforms] = useState<SinglePlatform[]>(ALL_PLATFORMS);

  // Infinite Multi-Platform Hunter state
  const [hunting, setHunting] = useState(true);
  const [expandingHunt, setExpandingHunt] = useState(false);
  const [huntPage, setHuntPage] = useState(1);
  const [hasMoreHunt, setHasMoreHunt] = useState(true);
  const [huntSource, setHuntSource] = useState<'api' | 'hybrid' | 'local'>('local');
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
      queriesExecuted: 14,
      candidatesScanned: 2174,
      platformQueries: { x: 3, linkedin: 3, reddit: 2, github: 3 },
    }),
  );

  // Twin-to-Twin Pre-Qualification Orderbook state
  const [preMatchesByKey, setPreMatchesByKey] = useState<Record<string, TwinPreMatchResult>>({});
  const [preMatchingKeys, setPreMatchingKeys] = useState<Record<string, boolean>>({});
  const [batchPreMatching, setBatchPreMatching] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [requiresApiKeyPrompt, setRequiresApiKeyPrompt] = useState(false);
  const [preMatchBannerError, setPreMatchBannerError] = useState<string | null>(null);
  const [expandedTranscriptKeys, setExpandedTranscriptKeys] = useState<Record<string, boolean>>({});
  const [openReachKey, setOpenReachKey] = useState<string | null>(null);

  // Async session guard: increments whenever intent, platform set, or swarm depth changes
  const intentSessionRef = useRef(0);

  const [legendOffset, setLegendOffset] = useState(0);
  const [simulatingCall, setSimulatingCall] = useState(false);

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

  const currentSwarmCta = useMemo(
    () => SWARM_DEPTH_OPTIONS.find(o => o.id === swarmMode)?.ctaLabel || 'Hunt 100x',
    [swarmMode],
  );

  // Split all 15 high-value intents into 2 spacious slow-gliding porcelain lanes below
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
      setPreMatchesByKey({});
      setExpandedTranscriptKeys({});
      setOpenReachKey(null);
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    },
    [bumpIntentSession],
  );

  const handleAmplifyHunt = useCallback(() => {
    const clean = searchDraft.trim();
    if (!clean) return;
    bumpIntentSession();
    setCustomIntentQuery(clean);
    setActivePresetId(null);
    setPreMatchesByKey({});
    setExpandedTranscriptKeys({});
    setOpenReachKey(null);
    setRequiresApiKeyPrompt(false);
    setPreMatchBannerError(null);
    recordSearchEvent(clean);
  }, [bumpIntentSession, recordSearchEvent, searchDraft]);

  const handleSelectPreset = useCallback(
    (preset: { id: string; label: string; query: string }) => {
      bumpIntentSession();
      setSearchDraft(preset.label === 'Cash-Flow' ? 'SaaS ARR cash-flow underwriters & exchange founders' : preset.query);
      setCustomIntentQuery(preset.query);
      setActivePresetId(preset.id);
      setPreMatchesByKey({});
      setExpandedTranscriptKeys({});
      setOpenReachKey(null);
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
      recordSearchEvent(preset.query);
    },
    [bumpIntentSession, recordSearchEvent],
  );

  const handleClearCustomHunt = useCallback(() => {
    bumpIntentSession();
    setSearchDraft('');
    setCustomIntentQuery(null);
    setActivePresetId(null);
    setPreMatchesByKey({});
    setExpandedTranscriptKeys({});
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

  // Automatically hunt live across X, LinkedIn, Reddit, GitHub & 2,174 Founders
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
        setHuntSource(res.source);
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
      setHuntSource(res.source);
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

  // Sort candidates into Automated Deal Orderbook whenever Twin pre-match verdicts arrive
  const orderedCandidates = useMemo(() => {
    return [...candidates].sort((a, b) => {
      const pmA = preMatchesByKey[a.key];
      const pmB = preMatchesByKey[b.key];
      const rankDiff = verdictSortRank(pmB?.verdict) - verdictSortRank(pmA?.verdict);
      if (rankDiff !== 0) return rankDiff;
      const scoreA = pmA?.ok ? pmA.mutualFitScore : a.matchPct;
      const scoreB = pmB?.ok ? pmB.mutualFitScore : b.matchPct;
      return scoreB - scoreA;
    });
  }, [candidates, preMatchesByKey]);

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
            twinName: mind.twinName,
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
          setPreMatchBannerError(res.error || 'Twin Pre-Chat failed.');
          return;
        }

        setPreMatchesByKey(prev => ({ ...prev, [candidate.key]: res }));
        setExpandedTranscriptKeys(prev => ({ ...prev, [candidate.key]: true }));
      } finally {
        if (intentSessionRef.current === sid) {
          setPreMatchingKeys(prev => ({ ...prev, [candidate.key]: false }));
        }
      }
    },
    [activeIntentText, byokConfig, inviterDisplayName, mind, preMatchingKeys],
  );

  const handleAutoPreMatchBatch = useCallback(async () => {
    if (batchPreMatching || orderedCandidates.length === 0) return;
    const sid = intentSessionRef.current;
    setRequiresApiKeyPrompt(false);
    setPreMatchBannerError(null);
    setBatchPreMatching(true);
    const targets = orderedCandidates.slice(0, 5);
    setBatchProgress({ done: 0, total: targets.length });

    try {
      const batch = await runBatchTwinPreMatchMobile({
        intent: activeIntentText,
        myTwin: {
          twinName: mind.twinName,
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
        maxCandidates: 5,
        concurrency: 2,
        onUpdate: (result, done, total) => {
          if (intentSessionRef.current !== sid) return;
          setBatchProgress({ done, total });
          if (result.ok) {
            setPreMatchesByKey(prev => ({ ...prev, [result.candidateKey]: result }));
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
  }, [activeIntentText, batchPreMatching, byokConfig, inviterDisplayName, mind, orderedCandidates]);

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
    ) => {
      const pm = preMatchesByKey[person.key];
      const copy = buildReachCopy(person, pm);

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
    [buildReachCopy, preMatchesByKey],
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
  const topTwoBuilders = useMemo(() => orderedCandidates.slice(0, 2), [orderedCandidates]);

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

  const handleSimulateCall = useCallback(async () => {
    if (simulatingCall) return;
    setSimulatingCall(true);
    try {
      await triggerSimulatedCall({
        callerName: orderedCandidates[0]?.name || selectedIdea.suggestedCaller.name,
        callerRole: orderedCandidates[0]?.role || selectedIdea.suggestedCaller.role,
        callerOrg: orderedCandidates[0]?.organization || selectedIdea.suggestedCaller.org,
        topic: customIntentQuery || selectedIdea.title,
        ideaId: selectedIdea.id,
        ideaSubtitle: customIntentQuery || selectedIdea.lookingFor,
      });
    } finally {
      setSimulatingCall(false);
    }
  }, [customIntentQuery, orderedCandidates, selectedIdea, simulatingCall, triggerSimulatedCall]);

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
        peerRole: 'Dealmaking Voice Roundtable',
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

  const preMatchedCount = useMemo(
    () => Object.values(preMatchesByKey).filter(r => r.ok).length,
    [preMatchesByKey],
  );

  const totalReachableChannels = useMemo(() => {
    const rc = swarmReport.reachableChannels;
    return rc.x + rc.linkedin + rc.github + rc.reddit;
  }, [swarmReport.reachableChannels]);

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Compact Top Bar */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Text style={styles.brandTitle}>LokaChat</Text>
            <Pressable
              onPress={() => router.push('/(tabs)/brain')}
              style={({ pressed }) => [styles.twinBadgeBtn, pressed && styles.pressed]}
              accessibilityLabel={`Open ${mind.twinName || 'Nora'} Twin Hub`}
            >
              <View style={[styles.liveDot, !apiOnline && styles.liveDotMuted]} />
              <Text style={styles.twinBadgeText} numberOfLines={1}>
                {mind.twinName || 'Nora'}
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
              onPress={handleSimulateCall}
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
              SECTION 1 (TOP OF SCREEN): 100x PEOPLE FINDER COMMAND CARD
             ===================================================================== */}
          <View style={styles.finderCommandCard}>
            <View style={styles.finderHeaderRow}>
              <View style={styles.finderTitleCol}>
                <View style={styles.finderTitleLine}>
                  <Text style={styles.finderTitle}>100x People Finder</Text>
                  <View style={styles.swarmLiveBadge}>
                    <View style={styles.sourceDotLive} />
                    <Text style={styles.swarmLiveBadgeText}>{swarmMode.toUpperCase()}</Text>
                  </View>
                </View>
                <Text style={styles.finderSubtitle}>
                  X · LinkedIn · Reddit · GitHub · {totalIndexed.toLocaleString()} Graph → Twin ↔ Twin Pre-Match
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
                <Text style={[styles.tuneMiniText, tuneOpen && styles.tuneTextActive]}>Tune</Text>
              </Pressable>
            </View>

            {/* Input Box + Hunt 100x CTA */}
            <View style={styles.amplifierBar}>
              <Search color={Colors.inkTertiary} size={15} strokeWidth={2} />
              <TextInput
                value={searchDraft}
                onChangeText={setSearchDraft}
                onSubmitEditing={handleAmplifyHunt}
                returnKeyType="search"
                placeholder="Who do you need to find? (investors, CTOs, buyers...)"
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
                onPress={handleAmplifyHunt}
                style={({ pressed }) => [styles.huntCtaBtn, pressed && styles.pressed]}
                accessibilityLabel="Launch 100x multi-platform people hunt"
              >
                <Zap color={Colors.ctaInk} size={12.5} strokeWidth={2.2} />
                <Text style={styles.huntCtaText}>{currentSwarmCta}</Text>
              </Pressable>
            </View>

            {/* Swarm Depth Toggle: 1x · 10x · 100x Swarm */}
            <View style={styles.controlRow}>
              <Text style={styles.controlRowLabel}>DEPTH</Text>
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
            </View>

            {/* Interactive Platform Toggle Chips: All · X · LinkedIn · Reddit · GitHub · Graph */}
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
                        isExclusive && styles.platformToggleDotInverse,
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

            {/* Quick-Hunt Preset Chips: Cash-Flow · Seed VCs · Founding CTO · Enterprise */}
            <View style={styles.presetsRow}>
              <Text style={styles.controlRowLabel}>QUICK</Text>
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
                      <Text
                        style={[styles.presetChipText, active && styles.presetChipTextActive]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Optional Twin Lens Tune Drawer */}
            {tuneOpen ? (
              <View style={styles.tuneInlineDrawer}>
                <View style={styles.tuneHeader}>
                  <Text style={styles.tuneEyebrow}>
                    TWIN LENS · {mind.twinName.toUpperCase()} ({biasLabelOf(mind.bias).toUpperCase()})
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
          </View>

          {/* =====================================================================
              SECTION 2 (DIRECTLY BELOW SEARCH): 4-PLATFORM 100x SOURCING MATRIX
              + SWARM TELEMETRY + LIVE MATCHED PEOPLE ORDERBOOK
             ===================================================================== */}
          <View style={styles.sourcingSectionCard}>
            <View style={styles.matrixHeaderRow}>
              <Text style={styles.sectionEyebrowInline}>4-PLATFORM 100X SOURCING MATRIX</Text>
              <Text style={styles.matrixSubMeta}>
                {hunting ? 'Sweeping…' : `${swarmReport.queriesExecuted} parallel queries`}
              </Text>
            </View>

            {/* 2x2 Compact Ceramic Matrix: X/Twitter, LinkedIn, Reddit, GitHub */}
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
                          {entry.reachableCount > 0 ? `${entry.reachableCount} hit` : 'Live'}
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

            {/* Live Swarm Telemetry Strip */}
            <View style={styles.telemetryStrip}>
              <Zap color={Colors.signalLive} size={13} strokeWidth={2.3} />
              <Text style={styles.telemetryText} numberOfLines={2}>
                <Text style={styles.telemetryStrong}>
                  {swarmReport.queriesExecuted} Parallel Queries
                </Text>
                {' · '}
                <Text style={styles.telemetryStrong}>
                  {swarmReport.candidatesScanned.toLocaleString()}+ Scanned
                </Text>
                {' · '}
                <Text style={styles.telemetryStrong}>
                  {Math.max(orderedCandidates.length, totalReachableChannels)} Reachable
                </Text>
                {` (X ${swarmReport.reachableChannels.x} · LI ${swarmReport.reachableChannels.linkedin} · GH ${swarmReport.reachableChannels.github} · RD ${swarmReport.reachableChannels.reddit})`}
              </Text>
            </View>

            {/* Active Intent Context Pill */}
            <View style={styles.activeIntentContextRow}>
              <Text style={styles.activeIntentLabel} numberOfLines={1}>
                TARGET: {customIntentQuery || selectedIdea.title}
              </Text>
              <View style={styles.sourcePill}>
                <View
                  style={[
                    styles.sourceDot,
                    huntSource !== 'local' ? styles.sourceDotLive : styles.sourceDotLocal,
                  ]}
                />
                <Text style={styles.sourcePillText}>
                  {preMatchedCount > 0
                    ? `${preMatchedCount} Pre-Matched`
                    : `${orderedCandidates.length} Shown`}
                </Text>
              </View>
            </View>

            {/* Primary Twin-to-Twin Orderbook Action Row */}
            <View style={styles.orderbookActionsRow}>
              <Pressable
                onPress={handleAutoPreMatchBatch}
                disabled={batchPreMatching || orderedCandidates.length === 0}
                style={({ pressed }) => [
                  styles.preMatchPrimaryBtn,
                  (batchPreMatching || orderedCandidates.length === 0) && styles.btnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {batchPreMatching ? (
                  <ActivityIndicator size="small" color={Colors.ctaInk} />
                ) : (
                  <Sparkles color={Colors.ctaInk} size={13.5} strokeWidth={2.2} />
                )}
                <Text style={styles.preMatchPrimaryBtnText} numberOfLines={1}>
                  {batchPreMatching && batchProgress
                    ? `Pre-Matching ${batchProgress.done}/${batchProgress.total}…`
                    : 'Auto Pre-Match (Twin ↔ Twin)'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleExpandHunt}
                disabled={expandingHunt || hunting || !hasMoreHunt}
                style={({ pressed }) => [
                  styles.expandHuntBtn,
                  (expandingHunt || !hasMoreHunt) && styles.btnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {expandingHunt ? (
                  <ActivityIndicator size="small" color={Colors.inkPrimary} />
                ) : (
                  <Plus color={Colors.inkPrimary} size={13} strokeWidth={2.2} />
                )}
                <Text style={styles.expandHuntBtnText}>
                  {hasMoreHunt ? 'Expand (+8)' : 'All Loaded'}
                </Text>
              </Pressable>
            </View>

            {/* Strict Zero-Fake Inline API Key Prompt */}
            {requiresApiKeyPrompt ? (
              <View style={styles.apiKeyAlertCard}>
                <View style={styles.apiKeyAlertTop}>
                  <KeyRound color={Colors.inkPrimary} size={15} strokeWidth={2} />
                  <Text style={styles.apiKeyAlertTitle}>Model API Key Required</Text>
                </View>
                <Text style={styles.apiKeyAlertBody}>
                  Twin-to-Twin pre-qualification runs real 4-round Agent-to-Agent negotiations and
                  never fakes dialogue. Add your OpenAI, DeepSeek, OpenRouter, Gemini, or Anthropic
                  key in Twin Hub to unlock Auto Pre-Match.
                </Text>
                <Pressable
                  onPress={() => router.push('/(tabs)/brain')}
                  style={({ pressed }) => [styles.apiKeyAlertCta, pressed && styles.pressed]}
                >
                  <Text style={styles.apiKeyAlertCtaText}>Open Twin Hub to Add Key →</Text>
                </Pressable>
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

            {/* Live Matched Candidate Cards (People FIRST!) */}
            <View style={styles.inlineCardsStack}>
              {hunting && orderedCandidates.length === 0 ? (
                <View style={styles.matchingSkeleton}>
                  <ActivityIndicator size="small" color={Colors.inkSecondary} />
                  <Text style={styles.matchingSkeletonText}>
                    Running {swarmMode} hunt across X, LinkedIn, Reddit, GitHub & 2,174 Graph…
                  </Text>
                </View>
              ) : (
                orderedCandidates.map(person => {
                  const badgeStyle = sourceBadgeColors(person.sourcePlatform);
                  const pm = preMatchesByKey[person.key];
                  const isPreMatching = Boolean(preMatchingKeys[person.key]);
                  const transcriptOpen = Boolean(expandedTranscriptKeys[person.key]);
                  const reachOpen = openReachKey === person.key;
                  const vMeta = pm?.ok ? verdictMeta(pm) : null;
                  const reachCopy = reachOpen ? buildReachCopy(person, pm) : null;

                  return (
                    <View
                      key={person.key}
                      style={[
                        styles.candidateOrderCard,
                        pm?.ok && pm.verdict === 'strong_match' && styles.candidateOrderCardStrong,
                      ]}
                    >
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

                      {/* Twin-to-Twin Pre-Match Verdict + Synergy + Expandable Transcript */}
                      {pm?.ok && vMeta ? (
                        <View style={styles.preMatchBox}>
                          <View style={styles.preMatchTopRow}>
                            <View
                              style={[
                                styles.verdictPill,
                                {
                                  backgroundColor: vMeta.bg,
                                  borderColor: vMeta.border,
                                },
                              ]}
                            >
                              <Text style={[styles.verdictPillText, { color: vMeta.text }]}>
                                {vMeta.label}
                              </Text>
                            </View>
                            <Text style={styles.recChannelText}>
                              Best: {pm.recommendedChannel.toUpperCase()}
                            </Text>
                          </View>

                          <Text style={styles.synergyText}>{pm.synergySummary}</Text>

                          <Pressable
                            onPress={() =>
                              setExpandedTranscriptKeys(prev => ({
                                ...prev,
                                [person.key]: !prev[person.key],
                              }))
                            }
                            style={styles.transcriptToggleBtn}
                          >
                            <Text style={styles.transcriptToggleText}>
                              {transcriptOpen
                                ? 'Hide Twin-to-Twin Transcript'
                                : `View ${pm.turns.length}-Round Twin Transcript`}
                            </Text>
                            {transcriptOpen ? (
                              <ChevronUp color={Colors.inkSecondary} size={13} strokeWidth={2} />
                            ) : (
                              <ChevronDown color={Colors.inkSecondary} size={13} strokeWidth={2} />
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
                                    R{turn.round} · {turn.speakerName}
                                  </Text>
                                  <Text style={styles.transcriptBody}>{turn.text}</Text>
                                </View>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      ) : null}

                      {/* Candidate Actions: Twin Pre-Chat · Reach (Email / X / LI) · Call */}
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
                              ? 'Negotiating…'
                              : pm?.ok
                                ? 'Re-Match'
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
                            Reach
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

                      {/* Inline Reach Drawer */}
                      {reachOpen && reachCopy ? (
                        <View style={styles.reachDrawer}>
                          <Text style={styles.reachDrawerLabel}>
                            {pm?.ok
                              ? 'TWIN-NEGOTIATED INTRO COPY (READY TO LAUNCH)'
                              : 'DIRECT OUTREACH COPY (RUN TWIN PRE-CHAT TO PERSONALIZE)'}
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
                              <Text style={styles.reachChipTextDark}>Share Copy</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}

              {/* Compact Legend Advisor + 1-Tap Live Voice Roundtable */}
              {topLegend ? (
                <View key={topLegend.id} style={[styles.inlineBuilderCard, styles.legendCastCard]}>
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
                      accessibilityLabel={`Start live voice with ${topLegend.name}`}
                    >
                      <Phone color={Colors.ctaInk} size={12} strokeWidth={2.2} />
                      <Text style={styles.inlineCallBtnText}>Voice</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Voice Roundtable Primary Footer */}
            <View style={styles.bpActionsRow}>
              <Pressable
                onPress={handleStartLiveVoice}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              >
                <Phone color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                <Text style={styles.primaryBtnText}>Start Live Voice</Text>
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

          {/* =====================================================================
              SECTION 3 (BELOW PEOPLE FINDER): COMPACT 2-LANE SLOW INTENT FEED
             ===================================================================== */}
          <View style={styles.danmakuSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionEyebrow}>
                LIVE DEAL & PEOPLE INTENTS · TAP TO LAUNCH 100X HUNT
              </Text>
              <Sparkles color={Colors.inkTertiary} size={13} strokeWidth={1.8} />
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

          {/* Browse Directory of All 15 Live Intents */}
          <View style={styles.indexSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionEyebrow}>
                ALL {MOONSHOT_IDEAS.length} DEALMAKING INTENTS
              </Text>
              <Pressable
                onPress={() => Linking.openURL(liveXRay.githubLiveUrl).catch(() => {})}
                style={({ pressed }) => [styles.xrayMiniLink, pressed && styles.pressed]}
              >
                <Text style={styles.xrayMiniLinkText}>GitHub X-Ray</Text>
                <ExternalLink color={Colors.inkTertiary} size={10.5} strokeWidth={2} />
              </Pressable>
            </View>
            <View style={styles.indexList}>
              {MOONSHOT_IDEAS.map(idea => {
                const active = !customIntentQuery && idea.id === selectedIdea.id;
                return (
                  <Pressable
                    key={idea.id}
                    onPress={() => handleSelectIdea(idea)}
                    style={({ pressed }) => [
                      styles.indexRow,
                      active && styles.indexRowActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.indexNum, active && styles.indexNumActive]}>
                      {idea.indexLabel}
                    </Text>
                    <View style={styles.indexTextCol}>
                      <View style={styles.indexMetaRow}>
                        <Text style={styles.indexBadgeInline}>{idea.intentBadge}</Text>
                        <Text style={styles.indexDealInline}>{idea.dealTarget}</Text>
                      </View>
                      <Text style={styles.indexTitle} numberOfLines={1}>
                        {idea.title}
                      </Text>
                      <Text style={styles.indexSub} numberOfLines={1}>
                        {idea.lookingFor}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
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
    gap: 12,
  },

  /* SECTION 1: 100x People Finder Command Card */
  finderCommandCard: {
    marginHorizontal: 14,
    padding: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 10,
    ...Shadows.card,
  },
  finderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  finderTitleCol: {
    flex: 1,
    gap: 3,
  },
  finderTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  finderTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.45,
    color: Colors.inkPrimary,
  },
  swarmLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  swarmLiveBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: Colors.signalLive,
  },
  finderSubtitle: {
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
  huntCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 35,
    borderRadius: 10,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  huntCtaText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  controlRowLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.85,
    color: Colors.inkTertiary,
    width: 40,
  },
  depthSegment: {
    flex: 1,
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 3,
  },
  depthPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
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
  platformChipsRow: {
    gap: 6,
    paddingVertical: 1,
  },
  platformChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5.5,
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
  platformToggleDotInverse: {
    backgroundColor: Colors.signalLive,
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
  presetsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  tuneBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  tuneMiniText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  tuneTextActive: {
    color: Colors.ctaInk,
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

  /* SECTION 2: 4-Platform Sourcing Matrix + Telemetry + Orderbook */
  sourcingSectionCard: {
    marginHorizontal: 14,
    padding: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
    ...Shadows.card,
  },
  matrixHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionEyebrowInline: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.95,
    color: Colors.inkTertiary,
  },
  matrixSubMeta: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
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
    borderRadius: 14,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    justifyContent: 'space-between',
    gap: 6,
  },
  matrixCardFocused: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderOnAir,
    borderWidth: 1.5,
  },
  matrixCardMuted: {
    opacity: 0.58,
  },
  matrixCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  matrixPlatformTitle: {
    fontSize: 12.5,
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
    lineHeight: 14,
    color: Colors.inkSecondary,
    fontWeight: '500',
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
  telemetryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  telemetryText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15.5,
    color: Colors.inkSecondary,
  },
  telemetryStrong: {
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  activeIntentContextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  activeIntentLabel: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sourceDot: {
    width: 5,
    height: 5,
    borderRadius: 99,
  },
  sourceDotLive: {
    width: 5,
    height: 5,
    borderRadius: 99,
    backgroundColor: Colors.signalLive,
  },
  sourceDotLocal: {
    backgroundColor: Colors.inkTertiary,
  },
  sourcePillText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  orderbookActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  preMatchPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  preMatchPrimaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  expandHuntBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  expandHuntBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  apiKeyAlertCard: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 7,
  },
  apiKeyAlertTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  apiKeyAlertTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  apiKeyAlertBody: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkSecondary,
  },
  apiKeyAlertCta: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  apiKeyAlertCtaText: {
    fontSize: 11.5,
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
    paddingVertical: 18,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  matchingSkeletonText: {
    fontSize: 12,
    color: Colors.inkSecondary,
  },
  inlineCardsStack: {
    gap: 9,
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
  candidateOrderCard: {
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 9,
  },
  candidateOrderCardStrong: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.signalLiveBorder,
    ...Shadows.buttonLight,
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

  /* Twin-to-Twin Pre-Match Result Box */
  preMatchBox: {
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 6,
  },
  preMatchTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  verdictPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexShrink: 1,
  },
  verdictPillText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  recChannelText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: Colors.inkTertiary,
  },
  synergyText: {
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
    paddingTop: 4,
  },
  transcriptBubble: {
    padding: 8,
    borderRadius: Radii.sm,
    borderWidth: 1,
    gap: 2,
  },
  transcriptBubbleMine: {
    backgroundColor: Colors.bgScreen,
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

  /* Candidate Actions */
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
    height: 32,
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
    height: 32,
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

  bpActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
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

  /* SECTION 3: Compact 2-Lane Slow-Gliding Intent Feed */
  danmakuSection: {
    paddingTop: 4,
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  sectionEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: Colors.inkTertiary,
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
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    justifyContent: 'space-between',
    gap: 5,
    ...Shadows.buttonLight,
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
    backgroundColor: Colors.bgScreen,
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

  /* Directory Index */
  indexSection: {
    paddingTop: 4,
    gap: 8,
  },
  xrayMiniLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  xrayMiniLinkText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  indexList: {
    marginHorizontal: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    overflow: 'hidden',
  },
  indexRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  indexRowActive: {
    backgroundColor: Colors.surfaceActive,
  },
  indexNum: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
    width: 22,
    marginTop: 2,
  },
  indexNumActive: {
    color: Colors.inkPrimary,
  },
  indexTextCol: {
    flex: 1,
    gap: 2.5,
  },
  indexMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  indexBadgeInline: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: Colors.inkPrimary,
  },
  indexDealInline: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  indexTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  indexSub: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
  },
});
