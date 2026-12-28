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
  ArrowLeftRight,
  Bell,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Share2,
  ShieldCheck,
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
  HuntedCandidate,
  HuntPlatform,
  huntPeopleInfiniteMobile,
  LiveXRayLinks,
  runBatchTwinPreMatchMobile,
  runTwinPreChatMobile,
  SourcePlatformBadge,
  TwinPreMatchResult,
  verdictSortRank,
} from '../../src/services/twinMatchmaker';
import { biasLabelOf, RoundtableParticipant, useTwin } from '../../src/store/TwinContext';
import { TwinBias, TwinTone } from '../../src/types/twin';

const PLATFORM_CHIPS: Array<{ id: HuntPlatform; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'x', label: 'X' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'reddit', label: 'Reddit' },
  { id: 'github', label: 'GitHub' },
  { id: 'graph', label: 'Graph' },
];

async function copyTextBestEffort(text: string): Promise<boolean> {
  try {
    const nav = (globalThis as unknown as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } })
      .navigator;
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

  // 100x Intent Amplifier Input Bar state
  const [amplifierDraft, setAmplifierDraft] = useState('');
  const [customIntentQuery, setCustomIntentQuery] = useState<string | null>(null);

  // Infinite Multi-Platform Hunter state
  const [activePlatform, setActivePlatform] = useState<HuntPlatform>('all');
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

  // Twin-to-Twin Pre-Qualification Orderbook state
  const [preMatchesByKey, setPreMatchesByKey] = useState<Record<string, TwinPreMatchResult>>({});
  const [preMatchingKeys, setPreMatchingKeys] = useState<Record<string, boolean>>({});
  const [batchPreMatching, setBatchPreMatching] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [requiresApiKeyPrompt, setRequiresApiKeyPrompt] = useState(false);
  const [preMatchBannerError, setPreMatchBannerError] = useState<string | null>(null);
  const [expandedTranscriptKeys, setExpandedTranscriptKeys] = useState<Record<string, boolean>>({});
  const [openReachKey, setOpenReachKey] = useState<string | null>(null);

  // Async session guard: increments whenever intent or platform filter changes
  const intentSessionRef = useRef(0);

  const [legendOffset, setLegendOffset] = useState(0);
  const [simulatingCall, setSimulatingCall] = useState(false);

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

  // Split all 15 high-value intents across 3 spacious slow-gliding tracks (5 cards per track)
  const tracks = useMemo(() => {
    const t0: MoonshotIdea[] = [];
    const t1: MoonshotIdea[] = [];
    const t2: MoonshotIdea[] = [];
    MOONSHOT_IDEAS.forEach((item, idx) => {
      if (idx % 3 === 0) t0.push(item);
      else if (idx % 3 === 1) t1.push(item);
      else t2.push(item);
    });
    return [t0, t1, t2];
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
      setLegendOffset(0);
      setPreMatchesByKey({});
      setExpandedTranscriptKeys({});
      setOpenReachKey(null);
      setRequiresApiKeyPrompt(false);
      setPreMatchBannerError(null);
    },
    [bumpIntentSession],
  );

  const handleAmplifyHunt = useCallback(() => {
    const clean = amplifierDraft.trim();
    if (!clean) return;
    bumpIntentSession();
    setCustomIntentQuery(clean);
    setPreMatchesByKey({});
    setExpandedTranscriptKeys({});
    setOpenReachKey(null);
    setRequiresApiKeyPrompt(false);
    setPreMatchBannerError(null);
    recordSearchEvent(clean);
  }, [amplifierDraft, bumpIntentSession, recordSearchEvent]);

  const handleClearCustomHunt = useCallback(() => {
    bumpIntentSession();
    setAmplifierDraft('');
    setCustomIntentQuery(null);
    setPreMatchesByKey({});
    setExpandedTranscriptKeys({});
    setOpenReachKey(null);
  }, [bumpIntentSession]);

  const handleSelectPlatform = useCallback(
    (platform: HuntPlatform) => {
      if (platform === activePlatform) return;
      bumpIntentSession();
      setActivePlatform(platform);
      setOpenReachKey(null);
    },
    [activePlatform, bumpIntentSession],
  );

  // Automatically hunt live across X, LinkedIn, Reddit, GitHub & 2,174 Founders whenever intent, platform filter, or Twin lens changes
  useEffect(() => {
    let alive = true;
    const sid = intentSessionRef.current + 1;
    intentSessionRef.current = sid;
    setHunting(true);
    setHuntPage(1);
    setHuntNote(null);
    setLiveXRay(buildLiveXRayLinks(activeHuntQuery));

    huntPeopleInfiniteMobile({
      query: activeHuntQuery,
      platforms: activePlatform,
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
        setHuntNote(res.note || null);
      })
      .finally(() => {
        if (alive && intentSessionRef.current === sid) setHunting(false);
      });

    return () => {
      alive = false;
    };
  }, [activeHuntQuery, activePlatform, mind.bias, mind.focusDimension]);

  const handleExpandHunt = useCallback(async () => {
    if (expandingHunt || hunting) return;
    const sid = intentSessionRef.current;
    setExpandingHunt(true);
    setHuntNote(null);
    const nextPage = huntPage + 1;
    try {
      const res = await huntPeopleInfiniteMobile({
        query: activeHuntQuery,
        platforms: activePlatform,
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
      if (res.note) setHuntNote(res.note);
    } finally {
      if (intentSessionRef.current === sid) {
        setExpandingHunt(false);
      }
    }
  }, [
    activeHuntQuery,
    activePlatform,
    candidates,
    expandingHunt,
    huntPage,
    hunting,
    mind.bias,
    mind.focusDimension,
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
          Share.share({ title: copy.emailSubject, message: `${copy.emailSubject}\n\n${copy.emailBody}` }).catch(
            () => {},
          );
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
          topLegend?.askFirst || `How should ${selectedIdea.relLeft} and ${selectedIdea.relRight} structure week one?`,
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

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Top Bar — Clean Architectural Brand + Clickable Twin Badge + Minimal Circular Actions */}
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

        {/* 100x Intent Amplifier Input Bar right below Broadcast Header */}
        <View style={styles.amplifierWrap}>
          <View style={styles.amplifierBar}>
            <Search color={Colors.inkTertiary} size={15} strokeWidth={2} />
            <TextInput
              value={amplifierDraft}
              onChangeText={setAmplifierDraft}
              onSubmitEditing={handleAmplifyHunt}
              returnKeyType="search"
              placeholder="Who do you need to find? (investors, founders, CTOs...)"
              placeholderTextColor={Colors.inkTertiary}
              style={styles.amplifierInput}
            />
            {amplifierDraft.length > 0 || customIntentQuery ? (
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
              accessibilityLabel="Hunt live across X, LinkedIn, Reddit, GitHub and 2,174 Founders"
            >
              <Zap color={Colors.ctaInk} size={12.5} strokeWidth={2.2} />
              <Text style={styles.huntCtaText}>Hunt</Text>
            </Pressable>
          </View>

          {customIntentQuery ? (
            <View style={styles.customHuntBanner}>
              <Text style={styles.customHuntText} numberOfLines={1}>
                100x Hunt Active: “{customIntentQuery}” · X, LI, Reddit, GitHub & Graph
              </Text>
              <Pressable onPress={handleClearCustomHunt}>
                <Text style={styles.customHuntReset}>Reset</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          indicatorStyle="black"
          keyboardShouldPersistTaps="handled"
        >
          {/* Optional Twin Lens Tune Drawer */}
          {tuneOpen ? (
            <View style={styles.tunePanel}>
              <View style={styles.tuneHeader}>
                <Text style={styles.tuneEyebrow}>
                  TWIN LENS · {mind.twinName.toUpperCase()} ({biasLabelOf(mind.bias).toUpperCase()})
                </Text>
                <Text style={styles.tuneHint}>Re-ranks matched people</Text>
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
              </View>
              <View style={styles.tuneChipsRow}>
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

          {/* 3 Spacious, Slow-Gliding Porcelain Intent Card Tracks */}
          <View style={styles.danmakuSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionEyebrow}>LIVE DEAL & PEOPLE INTENTS · 15 ACTIVE</Text>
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
                  size={11.5}
                  strokeWidth={2}
                />
                <Text style={[styles.tuneMiniText, tuneOpen && styles.tuneTextActive]}>Tune</Text>
              </Pressable>
            </View>

            <View style={styles.marqueeStack}>
              <DanmakuTrack
                items={tracks[0]}
                selectedId={customIntentQuery ? '' : selectedIdea.id}
                durationMs={88000}
                onSelect={handleSelectIdea}
              />
              <DanmakuTrack
                items={tracks[1]}
                selectedId={customIntentQuery ? '' : selectedIdea.id}
                durationMs={102000}
                reverse
                onSelect={handleSelectIdea}
              />
              <DanmakuTrack
                items={tracks[2]}
                selectedId={customIntentQuery ? '' : selectedIdea.id}
                durationMs={114000}
                onSelect={handleSelectIdea}
              />
            </View>
          </View>

          {/* Architectural Active Intent Card + Multi-Platform Hunter & Twin-to-Twin Orderbook */}
          <View style={styles.blueprintCard}>
            <View style={styles.bpTopRow}>
              <View style={styles.bpTagsRow}>
                <View style={styles.bpPrimaryBadge}>
                  <Text style={styles.bpPrimaryBadgeText}>
                    {customIntentQuery ? 'CUSTOM HUNT' : selectedIdea.intentBadge}
                  </Text>
                </View>
                <View style={styles.bpTagPill}>
                  <Text style={styles.bpTagText}>
                    {customIntentQuery ? 'MULTI-PLATFORM' : selectedIdea.dealTarget}
                  </Text>
                </View>
                {!customIntentQuery ? (
                  <Text style={styles.bpTimestamp}>{selectedIdea.timestampLabel}</Text>
                ) : null}
              </View>
              <ShieldCheck color={Colors.inkTertiary} size={15} strokeWidth={1.8} />
            </View>

            <Text style={styles.bpTitle}>
              {customIntentQuery || selectedIdea.title}
            </Text>
            <Text style={styles.bpHook}>
              {customIntentQuery
                ? `Hunting verified operators, founders, and live profiles across X, LinkedIn, Reddit, GitHub & ${totalIndexed.toLocaleString()} indexed builders.`
                : selectedIdea.lookingFor}
            </Text>

            {!customIntentQuery ? (
              <View style={styles.bridgeBox}>
                <Text style={styles.bridgeNode} numberOfLines={1}>
                  {selectedIdea.relLeft}
                </Text>
                <ArrowLeftRight color={Colors.inkTertiary} size={13} strokeWidth={2} />
                <Text style={styles.bridgeNode} numberOfLines={1}>
                  {selectedIdea.relRight}
                </Text>
              </View>
            ) : null}

            {/* Upgraded Multi-Platform Hunter + Twin-to-Twin Pre-Qualification Orderbook */}
            <View style={styles.inlineMatchesBlock}>
              <View style={styles.inlineMatchesHeader}>
                <View style={styles.matchesTitleRow}>
                  <Sparkles color={Colors.inkPrimary} size={14} strokeWidth={2} />
                  <Text style={styles.matchesTitle}>
                    {preMatchedCount > 0
                      ? `Deal Orderbook · ${preMatchedCount} Pre-Matched`
                      : 'Multi-Platform Hunter'}
                  </Text>
                </View>
                <View style={styles.matchesHeaderRight}>
                  {hunting ? (
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                  ) : (
                    <View style={styles.sourcePill}>
                      <View
                        style={[
                          styles.sourceDot,
                          huntSource !== 'local' ? styles.sourceDotLive : styles.sourceDotLocal,
                        ]}
                      />
                      <Text style={styles.sourcePillText}>
                        {orderedCandidates.length} shown · {totalIndexed.toLocaleString()} Graph
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              {/* Platform Filter Chips: All · X · LinkedIn · Reddit · GitHub · Graph */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.platformChipsRow}
              >
                {PLATFORM_CHIPS.map(chip => {
                  const active = activePlatform === chip.id;
                  return (
                    <Pressable
                      key={chip.id}
                      onPress={() => handleSelectPlatform(chip.id)}
                      style={({ pressed }) => [
                        styles.platformChip,
                        active && styles.platformChipActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.platformChipText,
                          active && styles.platformChipTextActive,
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Live X-Ray Direct Launch Row */}
              <View style={styles.xrayRow}>
                <Text style={styles.xrayLabel}>LIVE X-RAY:</Text>
                <Pressable
                  onPress={() => Linking.openURL(liveXRay.xLiveUrl).catch(() => {})}
                  style={({ pressed }) => [styles.xrayBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.xrayBtnText}>X Live</Text>
                  <ExternalLink color={Colors.inkSecondary} size={10.5} strokeWidth={2} />
                </Pressable>
                <Pressable
                  onPress={() => Linking.openURL(liveXRay.linkedinLiveUrl).catch(() => {})}
                  style={({ pressed }) => [styles.xrayBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.xrayBtnText}>LinkedIn Live</Text>
                  <ExternalLink color={Colors.inkSecondary} size={10.5} strokeWidth={2} />
                </Pressable>
                <Pressable
                  onPress={() => Linking.openURL(liveXRay.redditLiveUrl).catch(() => {})}
                  style={({ pressed }) => [styles.xrayBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.xrayBtnText}>Reddit Live</Text>
                  <ExternalLink color={Colors.inkSecondary} size={10.5} strokeWidth={2} />
                </Pressable>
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

              <View style={styles.inlineCardsStack}>
                {/* 1 Top Smart-Matched Legend Advisor */}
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
                          <Text style={styles.matchChecks} numberOfLines={1}>
                            First-principles deal advisor · {topLegend.domain}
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

                {/* Multi-Platform Hunted Candidates & Twin-to-Twin Orderbook */}
                {hunting && orderedCandidates.length === 0 ? (
                  <View style={styles.matchingSkeleton}>
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                    <Text style={styles.matchingSkeletonText}>
                      Hunting across X, LinkedIn, Reddit, GitHub & 2,174 Founders…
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
                                    style={[
                                      styles.platformBadgeText,
                                      { color: badgeStyle.text },
                                    ]}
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

                        {/* Inline Reach Drawer (Email / X / LinkedIn / GitHub / Reddit / Share Copy) */}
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
              </View>
            </View>

            {/* Primary Actions — One-Tap Start Live Voice + Shuffle Cast */}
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

            {/* Concise Architectural Thesis Breakdown (when viewing a feed intent) */}
            {!customIntentQuery ? (
              <View style={styles.thesisBreakdown}>
                <View style={styles.stepBlock}>
                  <Text style={styles.stepLabel}>01 WHY IT MATTERS</Text>
                  <Text style={styles.stepBody}>{selectedIdea.impossibleBefore}</Text>
                </View>
                <View style={styles.stepBlock}>
                  <Text style={styles.stepLabel}>02 THE TWIN UNLOCK</Text>
                  <Text style={styles.stepBody}>{selectedIdea.aiUnlock}</Text>
                </View>
                <View style={styles.stepBlock}>
                  <Text style={styles.stepLabel}>03 NEXT CONCRETE MOVE</Text>
                  <Text style={styles.stepBody}>{selectedIdea.firstStep}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Browse Index for All 15 Live Intents */}
          <View style={styles.indexSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionEyebrow}>
                LIVE INTENT DIRECTORY · {MOONSHOT_IDEAS.length} SIGNALS
              </Text>
              <Sparkles color={Colors.inkTertiary} size={13} strokeWidth={1.8} />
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
    paddingVertical: 11,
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

  /* 100x Intent Amplifier Bar */
  amplifierWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: Colors.bgCanvas,
    gap: 6,
  },
  amplifierBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 13,
    paddingRight: 5,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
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
    paddingHorizontal: 13,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  huntCtaText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  customHuntBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  customHuntText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  customHuntReset: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },

  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 34,
  },
  tunePanel: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 10,
  },
  tuneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tuneEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: Colors.inkPrimary,
  },
  tuneHint: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  tuneChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  tuneChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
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
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  tuneChipTextActive: {
    color: Colors.inkPrimary,
  },
  tuneBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  tuneTextActive: {
    color: Colors.ctaInk,
  },
  tuneMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  tuneMiniText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },

  /* 3 Spacious Slow-Gliding Porcelain Intent Cards */
  danmakuSection: {
    paddingTop: 2,
    paddingBottom: 12,
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.05,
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
    paddingLeft: 12,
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

  /* Blueprint + Matchmaker Card */
  blueprintCard: {
    marginHorizontal: 16,
    padding: 16,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 12,
    ...Shadows.card,
  },
  bpTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bpTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  bpPrimaryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  bpPrimaryBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: Colors.ctaInk,
  },
  bpTagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  bpTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  bpTimestamp: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  bpTitle: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
    letterSpacing: -0.4,
    color: Colors.inkPrimary,
  },
  bpHook: {
    fontSize: 13.5,
    lineHeight: 19.5,
    color: Colors.inkSecondary,
  },
  bridgeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  bridgeNode: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
    textAlign: 'center',
  },

  /* Match Panel & Orderbook */
  inlineMatchesBlock: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 10,
  },
  inlineMatchesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  matchesTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  matchesTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: Colors.inkPrimary,
  },
  matchesHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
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
    backgroundColor: Colors.signalLive,
  },
  sourceDotLocal: {
    backgroundColor: Colors.inkTertiary,
  },
  sourcePillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  platformChipsRow: {
    gap: 6,
    paddingVertical: 1,
  },
  platformChip: {
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  platformChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  platformChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  platformChipTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
  xrayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  xrayLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: Colors.inkTertiary,
  },
  xrayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  xrayBtnText: {
    fontSize: 11,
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
  matchChecks: {
    fontSize: 10.5,
    fontWeight: '500',
    color: Colors.inkTertiary,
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

  /* Candidate Action Row */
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
    height: 44,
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
    height: 44,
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
  thesisBreakdown: {
    gap: 10,
    paddingTop: 2,
  },
  stepBlock: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 4,
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.05,
    color: Colors.inkTertiary,
  },
  stepBody: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkPrimary,
  },

  /* Directory Index */
  indexSection: {
    marginTop: 18,
    gap: 10,
  },
  indexList: {
    marginHorizontal: 16,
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
    paddingVertical: 12,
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
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  indexSub: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
  },
});
