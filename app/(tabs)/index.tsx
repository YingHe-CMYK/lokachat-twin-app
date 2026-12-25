import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  Bell,
  Lock,
  Phone,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import {
  MOONSHOT_IDEAS,
  MoonshotIdea,
} from '../../src/data/moonshotIdeas';
import { PlatformPersonMatch, searchPeopleRemote } from '../../src/services/platformApi';
import { LegendProfile, matchLegendsForIdea } from '../../src/data/legends';
import { biasLabelOf, RoundtableParticipant, useTwin } from '../../src/store/TwinContext';
import { TwinBias, TwinTone } from '../../src/types/twin';

/* Smooth continuous horizontal marquee rail for Broadcast Danmaku */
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
                styles.danmakuPill,
                active && styles.danmakuPillActive,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.danmakuIndex, active && styles.danmakuIndexActive]}>
                {idea.indexLabel}
              </Text>
              <Text style={[styles.danmakuTitle, active && styles.danmakuTitleActive]}>
                {idea.title}
              </Text>
              <Text style={styles.danmakuSep}>·</Text>
              <Text style={styles.danmakuLine} numberOfLines={1}>
                {idea.broadcastLine}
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
    apiOnline,
    pingPlatformApi,
    triggerSimulatedCall,
    startDirectCall,
    updateProfile,
    recordSearchEvent,
  } = useTwin();

  const [selectedIdea, setSelectedIdea] = useState<MoonshotIdea>(MOONSHOT_IDEAS[0]);
  const [tuneOpen, setTuneOpen] = useState(false);

  const [matching, setMatching] = useState(true);
  const [matchedSource, setMatchedSource] = useState<'api' | 'local' | null>(null);
  const [totalIndexed, setTotalIndexed] = useState<number>(2180);
  const [matches, setMatches] = useState<PlatformPersonMatch[]>([]);
  const [batchOffset, setBatchOffset] = useState(0);
  const [legendOffset, setLegendOffset] = useState(0);
  const [simulatingCall, setSimulatingCall] = useState(false);

  const filteredIdeas = MOONSHOT_IDEAS;

  // Split all 15 moonshots across 4 dense staggered danmaku tracks
  const tracks = useMemo(() => {
    const source = filteredIdeas.length >= 4 ? filteredIdeas : MOONSHOT_IDEAS;
    const t0: MoonshotIdea[] = [];
    const t1: MoonshotIdea[] = [];
    const t2: MoonshotIdea[] = [];
    const t3: MoonshotIdea[] = [];
    source.forEach((item, idx) => {
      if (idx % 4 === 0) t0.push(item);
      else if (idx % 4 === 1) t1.push(item);
      else if (idx % 4 === 2) t2.push(item);
      else t3.push(item);
    });
    return [
      t0.length ? t0 : source.slice(0, 3),
      t1.length ? t1 : source.slice(0, 3),
      t2.length ? t2 : source.slice(0, 3),
      t3.length ? t3 : source.slice(0, 3),
    ];
  }, [filteredIdeas]);

  const handleSelectIdea = useCallback((idea: MoonshotIdea) => {
    setSelectedIdea(idea);
    setBatchOffset(0);
    setLegendOffset(0);
  }, []);

  // Automatically fetch empirical Matched Builders via POST /api/v1/people/search whenever topic or Twin lens changes
  useEffect(() => {
    let alive = true;
    setMatching(true);
    setBatchOffset(0);
    searchPeopleRemote(selectedIdea.query, {
      limit: 12,
      bias: mind.bias,
      focusDimension: mind.focusDimension,
    })
      .then(res => {
        if (!alive) return;
        setMatches(res.results);
        setMatchedSource(res.source);
        if (res.totalIndexed) setTotalIndexed(res.totalIndexed);
      })
      .finally(() => {
        if (alive) setMatching(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedIdea.id, selectedIdea.query, mind.bias, mind.focusDimension]);

  const visibleMatches = useMemo(() => {
    if (matches.length <= 3) return matches;
    const out: PlatformPersonMatch[] = [];
    for (let i = 0; i < 3; i += 1) {
      out.push(matches[(batchOffset + i) % matches.length]);
    }
    return out;
  }, [matches, batchOffset]);

  const matchedLegends = useMemo(
    () => matchLegendsForIdea(selectedIdea, 2, legendOffset),
    [selectedIdea, legendOffset],
  );
  const topLegend = matchedLegends[0];
  const topTwoBuilders = useMemo(() => visibleMatches.slice(0, 2), [visibleMatches]);

  const builderParticipantsBackup = useMemo<RoundtableParticipant[]>(
    () =>
      topTwoBuilders.map((p, idx) => ({
        id: p.key,
        name: p.name,
        initials: p.initials,
        role: p.role,
        organization: p.organization,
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

  const handleShuffleCast = useCallback(async () => {
    setLegendOffset(prev => (prev + 1) % 6);
    if (matches.length > 2) {
      setBatchOffset(prev => (prev + 2) % matches.length);
      return;
    }
    setMatching(true);
    recordSearchEvent(selectedIdea.query);
    try {
      const res = await searchPeopleRemote(selectedIdea.query, {
        limit: 12,
        bias: mind.bias,
        focusDimension: mind.focusDimension,
      });
      setMatches(res.results);
      setMatchedSource(res.source);
      if (res.totalIndexed) setTotalIndexed(res.totalIndexed);
      setBatchOffset(prev => (res.results.length > 2 ? (prev + 2) % res.results.length : 0));
    } finally {
      setMatching(false);
    }
  }, [matches.length, mind.bias, mind.focusDimension, recordSearchEvent, selectedIdea.query]);

  const handleSimulateCall = useCallback(async () => {
    if (simulatingCall) return;
    setSimulatingCall(true);
    try {
      await triggerSimulatedCall({
        callerName: selectedIdea.suggestedCaller.name,
        callerRole: selectedIdea.suggestedCaller.role,
        callerOrg: selectedIdea.suggestedCaller.org,
        topic: selectedIdea.title,
        ideaId: selectedIdea.id,
        ideaSubtitle: selectedIdea.broadcastLine,
      });
    } finally {
      setSimulatingCall(false);
    }
  }, [selectedIdea, simulatingCall, triggerSimulatedCall]);

  const handleStartCall = useCallback(
    async (overrideBuilder?: PlatformPersonMatch) => {
      const top = overrideBuilder || topTwoBuilders[0];
      const chosenBuilder: RoundtableParticipant[] = top
        ? [
            {
              id: top.key,
              name: top.name,
              initials: top.initials,
              role: top.role,
              organization: top.organization,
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
        peerRole: 'Optimal Cast Roundtable',
        peerOrg: top ? top.organization : selectedIdea.suggestedCaller.org,
        topic: selectedIdea.title,
        ideaSubtitle: selectedIdea.broadcastLine,
        query: selectedIdea.query,
        category: selectedIdea.category,
        mode: 'unified',
        participants: unifiedCast,
        buildersBackup: builderParticipantsBackup,
        legendsBackup: legendParticipantsBackup,
        suggestedQuestions: [
          selectedIdea.firstStep,
          top ? top.askFirst : `What made "${selectedIdea.title}" impossible before AI?`,
          topLegend?.askFirst || `How should ${selectedIdea.relLeft} and ${selectedIdea.relRight} split week-one execution?`,
        ],
      });
    },
    [
      builderParticipantsBackup,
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
        topic: selectedIdea.title,
        ideaSubtitle: selectedIdea.broadcastLine,
        query: selectedIdea.query,
        category: selectedIdea.category,
        mode: 'unified',
        participants: unifiedCast,
        buildersBackup: builderParticipantsBackup,
        legendsBackup: legPart ? [legPart, ...legendParticipantsBackup.filter(l => l.id !== legPart.id)] : legendParticipantsBackup,
        suggestedQuestions: [
          selectedIdea.firstStep,
          leg?.askFirst || `What first-principles invariant governs "${selectedIdea.title}"?`,
          topTwoBuilders[0]?.askFirst || `What smallest proof falsifies this in 7 days?`,
        ],
      });
    },
    [
      builderParticipantsBackup,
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
      peerRole: 'Optimal Cast · 1 Legend + 2 Builders',
      peerOrg:
        topTwoBuilders.length >= 2
          ? `${topTwoBuilders[0].organization} × ${topTwoBuilders[1].organization}`
          : topTwoBuilders[0]?.organization || selectedIdea.suggestedCaller.org,
      topic: selectedIdea.title,
      ideaSubtitle: selectedIdea.broadcastLine,
      query: selectedIdea.query,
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
    builderParticipantsBackup,
    legendParticipantsBackup,
    selectedIdea,
    startDirectCall,
    topLegend,
    topTwoBuilders,
  ]);

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Top Bar — Clean Sans-Serif Brand + Clickable Twin Badge + Minimal Circular Actions */}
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
              <Text style={styles.liveInlineText}>{apiOnline ? 'Live' : 'Local'}</Text>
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
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          indicatorStyle="black"
        >
          {/* Optional Twin Lens Tune Drawer */}
          {tuneOpen ? (
            <View style={styles.tunePanel}>
              <View style={styles.tuneHeader}>
                <Text style={styles.tuneEyebrow}>
                  TWIN LENS · {mind.twinName.toUpperCase()} ({biasLabelOf(mind.bias).toUpperCase()})
                </Text>
                <Text style={styles.tuneHint}>Re-ranks matched builders</Text>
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

          {/* Dense 4-Track Horizontal Danmaku Signal Stream Tight Against Broadcast Stage */}
          <View style={styles.danmakuSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionEyebrow}>LIVE SIGNAL STREAM · 15 MOONSHOTS</Text>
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
                selectedId={selectedIdea.id}
                durationMs={32000}
                onSelect={handleSelectIdea}
              />
              <DanmakuTrack
                items={tracks[1]}
                selectedId={selectedIdea.id}
                durationMs={39000}
                reverse
                onSelect={handleSelectIdea}
              />
              <DanmakuTrack
                items={tracks[2]}
                selectedId={selectedIdea.id}
                durationMs={35000}
                onSelect={handleSelectIdea}
              />
              <DanmakuTrack
                items={tracks[3]}
                selectedId={selectedIdea.id}
                durationMs={43000}
                reverse
                onSelect={handleSelectIdea}
              />
            </View>
          </View>

          {/* 3-Part Architectural Blueprint Card */}
          <View style={styles.blueprintCard}>
            <View style={styles.bpTopRow}>
              <View style={styles.bpTagsRow}>
                <Text style={styles.bpIndex}>#{selectedIdea.indexLabel}</Text>
                <View style={styles.bpTagPill}>
                  <Text style={styles.bpTagText}>{selectedIdea.category.toUpperCase()}</Text>
                </View>
                <View style={styles.bpTagPill}>
                  <Text style={styles.bpTagText}>{selectedIdea.tag}</Text>
                </View>
              </View>
              <ShieldCheck color={Colors.inkTertiary} size={15} strokeWidth={1.8} />
            </View>

            <Text style={styles.bpTitle}>{selectedIdea.title}</Text>
            <Text style={styles.bpHook}>{selectedIdea.broadcastLine}</Text>

            {/* Cross-Domain Bridge */}
            <View style={styles.bridgeBox}>
              <Text style={styles.bridgeNode} numberOfLines={1}>
                {selectedIdea.relLeft}
              </Text>
              <ArrowLeftRight color={Colors.inkTertiary} size={13} strokeWidth={2} />
              <Text style={styles.bridgeNode} numberOfLines={1}>
                {selectedIdea.relRight}
              </Text>
            </View>

            {/* 3-Step Breakdown */}
            <View style={styles.stepBlock}>
              <Text style={styles.stepLabel}>01 WHY IT WAS IMPOSSIBLE</Text>
              <Text style={styles.stepBody}>{selectedIdea.impossibleBefore}</Text>
            </View>

            <View style={styles.stepBlock}>
              <Text style={styles.stepLabel}>02 THE AI UNLOCK</Text>
              <Text style={styles.stepBody}>{selectedIdea.aiUnlock}</Text>
            </View>

            <View style={styles.stepBlock}>
              <Text style={styles.stepLabel}>03 FIRST STEP TODAY</Text>
              <Text style={styles.stepBody}>{selectedIdea.firstStep}</Text>
            </View>

            {/* Unified Auto-Composed Optimal Cast: 1 Top Domain Legend + 2 Empirically-Matched Real Builders */}
            <View style={styles.inlineMatchesBlock}>
              <View style={styles.inlineMatchesHeader}>
                <View style={styles.matchesTitleRow}>
                  <Sparkles color={Colors.inkPrimary} size={14} strokeWidth={2} />
                  <Text style={styles.matchesTitle}>Auto-Composed Cast</Text>
                </View>
                <View style={styles.matchesHeaderRight}>
                  {matching ? (
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                  ) : (
                    <View style={styles.sourcePill}>
                      <View
                        style={[
                          styles.sourceDot,
                          matchedSource === 'api' ? styles.sourceDotLive : styles.sourceDotLocal,
                        ]}
                      />
                      <Text style={styles.sourcePillText}>
                        1 Legend + 2 Builders ·{' '}
                        {matchedSource === 'api'
                          ? `${totalIndexed.toLocaleString()} live`
                          : 'Local'}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.inlineCardsStack}>
                {/* 1 Top Smart-Matched Legend Agent */}
                {topLegend ? (
                  <View key={topLegend.id} style={[styles.inlineBuilderCard, styles.legendCastCard]}>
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
                          Instant first-principles voice · {topLegend.domain}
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
                ) : null}

                {/* 2 Empirically-Scored Real Builders (peopleCorpus + scoringEngine + /api/v1/people/search) */}
                {matching && topTwoBuilders.length === 0 ? (
                  <View style={styles.matchingSkeleton}>
                    <ActivityIndicator size="small" color={Colors.inkSecondary} />
                    <Text style={styles.matchingSkeletonText}>
                      Scoring empirical builder matches…
                    </Text>
                  </View>
                ) : (
                  topTwoBuilders.map(person => (
                    <View key={person.key} style={styles.inlineBuilderCard}>
                      <View style={styles.inlineBuilderLeft}>
                        <View style={styles.matchAvatar}>
                          <Text style={styles.matchAvatarText}>{person.initials}</Text>
                        </View>
                        <View style={styles.inlineBuilderInfo}>
                          <View style={styles.inlineNameRow}>
                            <Text style={styles.matchName} numberOfLines={1}>
                              {person.name}
                            </Text>
                            <View style={styles.matchScorePill}>
                              <Text style={styles.matchScoreText}>{person.matchPct}%</Text>
                            </View>
                          </View>
                          <Text style={styles.matchSub} numberOfLines={1}>
                            {person.role} · {person.organization}
                          </Text>
                          <Text style={styles.matchChecks}>
                            {person.passedCount}/10 checks verified · Auto-outreach
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        onPress={() => handleStartCall(person)}
                        style={({ pressed }) => [styles.inlineCallBtn, pressed && styles.pressed]}
                        accessibilityLabel={`Call ${person.name}`}
                      >
                        <Phone color={Colors.ctaInk} size={12} strokeWidth={2.2} />
                        <Text style={styles.inlineCallBtnText}>Call</Text>
                      </Pressable>
                    </View>
                  ))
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
          </View>

          {/* Compact Browse Index for Current Channel */}
          <View style={styles.indexSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionEyebrow}>
                CHANNEL INDEX · {filteredIdeas.length} SIGNALS
              </Text>
              <Sparkles color={Colors.inkTertiary} size={13} strokeWidth={1.8} />
            </View>
            <View style={styles.indexList}>
              {filteredIdeas.map(idea => {
                const active = idea.id === selectedIdea.id;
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
                      <Text style={styles.indexTitle}>{idea.title}</Text>
                      <Text style={styles.indexSub} numberOfLines={1}>
                        {idea.relLeft} ↔ {idea.relRight}
                      </Text>
                    </View>
                    <Text style={styles.indexCat}>{idea.category}</Text>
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
    paddingVertical: 12,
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
    fontSize: 11,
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
    opacity: 0.76,
    transform: [{ scale: 0.985 }],
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  channelPills: {
    gap: 7,
    alignItems: 'center',
  },
  channelPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  channelPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  channelText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  channelTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
  tuneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  tuneBtnActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  tuneText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  tuneTextActive: {
    color: Colors.ctaInk,
  },
  tunePanel: {
    marginHorizontal: 16,
    marginBottom: 12,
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
  danmakuSection: {
    paddingTop: 0,
    paddingBottom: 6,
    gap: 4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: Colors.inkTertiary,
  },
  sectionHint: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  marqueeStack: {
    gap: 4,
  },
  marqueeRowClip: {
    overflow: 'hidden',
    width: '100%',
  },
  marqueeTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 10,
  },
  danmakuPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 1,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    maxWidth: 285,
  },
  danmakuPillActive: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderOnAir,
  },
  danmakuIndex: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  danmakuIndexActive: {
    color: Colors.inkPrimary,
  },
  danmakuTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  danmakuTitleActive: {
    color: Colors.inkPrimary,
  },
  danmakuSep: {
    color: Colors.inkMuted,
    fontSize: 12,
  },
  danmakuLine: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
    maxWidth: 160,
  },
  blueprintCard: {
    marginHorizontal: 16,
    padding: 18,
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
  },
  bpTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bpIndex: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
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
    letterSpacing: 0.8,
    color: Colors.inkSecondary,
  },
  bpTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: Colors.inkPrimary,
  },
  bpHook: {
    fontSize: 13.5,
    lineHeight: 20,
    color: Colors.inkSecondary,
  },
  bridgeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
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
  stepBlock: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 4,
  },
  stepLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: Colors.inkTertiary,
  },
  stepBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: Colors.inkPrimary,
  },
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
    fontSize: 12.5,
    color: Colors.inkSecondary,
  },
  inlineCardsStack: {
    gap: 8,
  },
  inlineBuilderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  inlineBuilderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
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
  },
  matchAvatarText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  inlineBuilderInfo: {
    flex: 1,
    gap: 2,
  },
  inlineNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  matchName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    flexShrink: 1,
  },
  matchScorePill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  matchScoreText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  matchSub: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
  },
  matchChecks: {
    fontSize: 10.5,
    fontWeight: '500',
    color: Colors.inkTertiary,
  },
  legendCastCard: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  legendAvatar: {
    borderColor: Colors.inkPrimary,
    borderWidth: 1.5,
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
    alignItems: 'center',
    gap: 12,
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
  },
  indexNumActive: {
    color: Colors.inkPrimary,
  },
  indexTextCol: {
    flex: 1,
    gap: 2,
  },
  indexTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  indexSub: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
  },
  indexCat: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
});
