import React, { useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import { biasLabelOf, useTwin } from '../../src/store/TwinContext';
import { PEOPLE_CORPUS } from '../../src/data/peopleCorpus';
import { scorePeopleSearch } from '../../src/engine/scoringEngine';
import { DimKey, TwinBias } from '../../src/types/twin';
import { ScoutCandidateCard } from '../../src/components/ScoutCandidateCard';
import { TwinGrowthModal } from '../../src/components/TwinGrowthModal';

const FUTURE_AGENTS = {
  cashflow: {
    name: 'Cashflow Exchange',
    badge: 'Coming next',
    desc: 'Underwrite recurring-revenue cash flows, compare institutional buyer bids, and verify cohort terms using the same 10-question proof engine.',
    reuse: 'Reuses your Twin’s similarity profile and proof-first bias with zero setup.',
  },
  lokaworld: {
    name: 'LokaWorld',
    badge: 'Coming next',
    desc: 'Explore economic scenarios, run live simulations, and open Studio—grounded directly in your Twin’s ongoing thesis and taste.',
    reuse: 'One 1:1 Twin memory · Many specialized worlds & agents · Always Minimal Output.',
  },
};

const BIASES: { id: TwinBias; label: string }[] = [
  { id: 'evidence', label: 'Proof first' },
  { id: 'demand', label: 'Fast signal' },
  { id: 'owner', label: 'Direct owners' },
];

const HOME_SUGGESTIONS = [
  {
    label: 'Compare Pipe founder & KSD Capital buyer underwriting',
    query: 'Find cash-flow and recurring-revenue exchange founders who unlocked institutional bids, with buyer counterparty verification.',
  },
  {
    label: 'Check real cohort terms behind your 2 paused profiles',
    query: 'Find investors who fund customer acquisition with repayment tied to subscription revenue.',
  },
  {
    label: 'Find AI infra engineers who shipped inference at scale',
    query: 'Hiring a founding AI infrastructure engineer who shipped inference systems at scale',
  },
];

export default function TwinHomeScreen() {
  const router = useRouter();
  const {
    mind,
    threads,
    updateProfile,
    setFocusDimension,
    confirmPair,
    refinePair,
    resolveLiveNudge,
    recordSearchEvent,
    recordBatchIterated,
    recordCandidateFeedback,
  } = useTwin();

  const [inputQuery, setInputQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [iterationRound, setIterationRound] = useState(1);
  const [iteratingAuto, setIteratingAuto] = useState(false);
  const [roundTrail, setRoundTrail] = useState<string[]>([]);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'yes' | 'no'>>({});

  const [twinModalOpen, setTwinModalOpen] = useState(false);
  const [tomDrawerOpen, setTomDrawerOpen] = useState(false);
  const [pairOffOpen, setPairOffOpen] = useState(false);
  const [pairCustom, setPairCustom] = useState('');
  const [lensMenuOpen, setLensMenuOpen] = useState(false);
  const [peopleGridOpen, setPeopleGridOpen] = useState(false);
  const [previewAgent, setPreviewAgent] = useState<'cashflow' | 'lokaworld' | null>(null);

  const tapHaptic = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  const sim = mind.similarityPct || 64;

  const scored = useMemo(() => {
    if (!activeQuery) return null;
    return scorePeopleSearch(activeQuery, {
      bias: mind.bias,
      focusDimension: mind.focusDimension,
      iterationRound,
      feedbackMap,
    });
  }, [activeQuery, mind.bias, mind.focusDimension, iterationRound, feedbackMap]);

  const runSearch = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    tapHaptic();
    setPreviewAgent(null);
    setTomDrawerOpen(false);
    setLensMenuOpen(false);
    setInputQuery(clean);
    setActiveQuery(clean);
    setIterationRound(1);
    setIteratingAuto(false);
    const r1 = scorePeopleSearch(clean, { bias: mind.bias, iterationRound: 1, feedbackMap });
    setRoundTrail([`Round 1: ${r1.lowBatchAvgPct}%`]);
    recordSearchEvent(clean);
  };

  const runAutoIterate = async () => {
    if (iteratingAuto || iterationRound >= 3 || !activeQuery) return;
    tapHaptic();
    setIteratingAuto(true);

    await new Promise(r => setTimeout(r, 480));
    const r2 = scorePeopleSearch(activeQuery, { bias: mind.bias, focusDimension: mind.focusDimension, iterationRound: 2, feedbackMap });
    setIterationRound(2);
    setRoundTrail(prev => (prev.length >= 2 ? prev : [...prev, `Round 2: ${r2.lowBatchAvgPct}%`]));

    await new Promise(r => setTimeout(r, 560));
    const r3 = scorePeopleSearch(activeQuery, { bias: mind.bias, focusDimension: mind.focusDimension, iterationRound: 3, feedbackMap });
    setIterationRound(3);
    setIteratingAuto(false);
    setRoundTrail(prev => (prev.length >= 3 ? prev : [...prev, `Round 3: ${r3.lowBatchAvgPct}%`]));
    recordBatchIterated(r3.lowBatchAvgPct);
  };

  const resetIterate = () => {
    if (!activeQuery) return;
    tapHaptic();
    const r1 = scorePeopleSearch(activeQuery, { bias: mind.bias, iterationRound: 1, feedbackMap });
    setIterationRound(1);
    setRoundTrail([`Round 1: ${r1.lowBatchAvgPct}%`]);
  };

  const handleFocusDim = (dim: DimKey) => {
    setFocusDimension(mind.focusDimension === dim ? '' : dim);
  };

  const strong = scored?.candidates.filter(c => c.tier === 'verified') || [];
  const lowBatch = scored?.candidates.filter(c => c.tier !== 'verified') || [];

  return (
    <LinearGradient colors={[Colors.bgStart, Colors.bgMid, Colors.bgEnd]} style={styles.gradient}>
      <SafeAreaView edges={['top']} style={styles.safe}>
        {/* Ultra-clean Sticky Topbar (Zero left sidebar, LokaChat palette) */}
        <View style={styles.topbar}>
          <Pressable
            onPress={() => { tapHaptic(); setTwinModalOpen(true); }}
            style={styles.brandRow}
            accessibilityLabel={`Open ${mind.twinName} similarity and authorizations`}
          >
            <View style={styles.pulseDot} />
            <Text style={styles.brandName}>{mind.twinName}</Text>
            <Text style={styles.brandSub}>· LokaChat</Text>
          </Pressable>
          {activeQuery ? (
            <Pressable
              onPress={() => { tapHaptic(); setActiveQuery(''); setInputQuery(''); }}
              style={styles.newSearchBtn}
            >
              <Text style={styles.newSearchText}>← Home</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => { tapHaptic(); router.push('/(tabs)/brain'); }}
              style={styles.modelPillBtn}
            >
              <Text style={styles.modelPill}>
                {mind.llmConfig.mode === 'custom_llm' ? `LLM · ${mind.llmConfig.model}` : 'On-device'}
              </Text>
            </Pressable>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* WorkBuddy-Inspired Centered Title on Home */}
          {!activeQuery && (
            <View style={styles.titleBlock}>
              <Text style={styles.titleText}>
                {mind.twinName}, <Text style={styles.titleAccent}>I’ve got this</Text>
              </Text>
            </View>
          )}

          {/* WorkBuddy Stage: Capability Pills + Peeking Cartoon Twin on Right Edge + Double-Layer Composer */}
          <View style={styles.stageBox}>
            <View style={styles.topRail}>
              <View style={styles.skillPills}>
                <Pressable
                  onPress={() => { tapHaptic(); setPreviewAgent(null); }}
                  style={[styles.agentPill, styles.agentPillLive]}
                >
                  <View style={styles.agentLiveDot} />
                  <Text style={styles.agentPillLiveText}>Find people</Text>
                </Pressable>

                <Pressable
                  onPress={() => { tapHaptic(); setPreviewAgent(p => (p === 'cashflow' ? null : 'cashflow')); }}
                  style={[styles.agentPill, previewAgent === 'cashflow' && styles.agentPillSelected]}
                >
                  <Text style={styles.agentPillText}>Cashflow Exchange</Text>
                  <Text style={styles.agentNextTag}>Next</Text>
                </Pressable>

                <Pressable
                  onPress={() => { tapHaptic(); setPreviewAgent(p => (p === 'lokaworld' ? null : 'lokaworld')); }}
                  style={[styles.agentPill, previewAgent === 'lokaworld' && styles.agentPillSelected]}
                >
                  <Text style={styles.agentPillText}>LokaWorld</Text>
                  <Text style={styles.agentNextTag}>Next</Text>
                </Pressable>
              </View>

              {/* Peeking Cartoon Twin Mascot perched on top-right edge of composer */}
              <Pressable
                onPress={() => { tapHaptic(); setTwinModalOpen(true); }}
                style={styles.twinPeeker}
                accessibilityLabel={`Open ${mind.twinName} ${sim}% similarity and authorizations`}
                testID="twin-peeker-btn"
              >
                <Image
                  source={require('../../assets/twin-mascot.png')}
                  style={styles.peekerMascot}
                  resizeMode="contain"
                />
                <View style={styles.simBubble}>
                  <Text style={styles.simBubbleText}>{sim}%</Text>
                </View>
              </Pressable>
            </View>

            {/* Double-Layer Rounded Main Composer */}
            <View style={styles.composerShell}>
              <View style={styles.composerMain}>
                <TextInput
                  value={inputQuery}
                  onChangeText={setInputQuery}
                  placeholder={`What are you trying to solve today? Ask ${mind.twinName} to find & verify people…`}
                  placeholderTextColor={Colors.inkTertiary}
                  multiline
                  style={styles.composerInput}
                  onSubmitEditing={() => runSearch(inputQuery)}
                />
                <View style={styles.composerToolbar}>
                  <Pressable
                    onPress={() => { tapHaptic(); setTwinModalOpen(true); }}
                    style={styles.plusBtn}
                    accessibilityLabel="Add links and authorizations"
                  >
                    <Text style={styles.plusText}>+</Text>
                  </Pressable>

                  <View style={styles.toolbarRight}>
                    <Pressable
                      onPress={() => { tapHaptic(); setLensMenuOpen(v => !v); }}
                      style={styles.lensBtn}
                    >
                      <Text style={styles.lensBtnText}>◆ {biasLabelOf(mind.bias)} ▾</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => runSearch(inputQuery)}
                      style={styles.sendCircle}
                      accessibilityLabel="Find people"
                    >
                      <Text style={styles.sendArrow}>↑</Text>
                    </Pressable>
                  </View>
                </View>

                {/* Inline Lens Popover */}
                {lensMenuOpen && (
                  <View style={styles.lensMenu}>
                    {BIASES.map(b => (
                      <Pressable
                        key={b.id}
                        onPress={() => {
                          tapHaptic();
                          updateProfile({ bias: b.id });
                          setLensMenuOpen(false);
                        }}
                        style={[styles.lensOpt, mind.bias === b.id && styles.lensOptActive]}
                      >
                        <Text style={[styles.lensOptText, mind.bias === b.id && styles.lensOptTextActive]}>
                          {b.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              {/* Subtle Integrated Bottom Strip: Similarity % + Persistent Attention toggle */}
              <View style={styles.composerSubbar}>
                <Pressable
                  onPress={() => { tapHaptic(); setTwinModalOpen(true); }}
                  style={styles.subItem}
                >
                  <View style={styles.liveTinyDot} />
                  <Text style={styles.subSimText}>
                    <Text style={styles.subSimStrong}>{mind.twinName}</Text> · {sim}% similar to you ▾
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => { tapHaptic(); setTomDrawerOpen(v => !v); }}
                  style={styles.subItem}
                >
                  <Text style={styles.subAttText}>
                    Watching · {mind.attention.weeks}w · {mind.attention.traces} traces · {mind.attention.silences} silence ▾
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Live Silent-Trigger Theory of Mind Nudge */}
            {mind.liveNudge && (
              <View style={styles.nudgeBox}>
                <Text style={styles.nudgeText}>
                  <Text style={styles.nudgeStrong}>Theory of Mind: </Text>
                  {mind.liveNudge.text}
                </Text>
                <View style={styles.nudgeActions}>
                  <Pressable onPress={() => { tapHaptic(); resolveLiveNudge(true); }}>
                    <Text style={styles.nudgeAccept}>{mind.liveNudge.actionLabel}</Text>
                  </Pressable>
                  <Pressable onPress={() => { tapHaptic(); resolveLiveNudge(false); }}>
                    <Text style={styles.nudgeDismiss}>Not now</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Expandable Persistent Attention × Theory of Mind Super Input Panel */}
            {tomDrawerOpen && (
              <View style={styles.tomCard}>
                <View style={styles.tomLayer}>
                  <Text style={styles.tomObsLabel}>{mind.cognitivePair.observedLabel}</Text>
                  <Text style={styles.tomObsText}>{mind.cognitivePair.observed}</Text>
                </View>
                <View style={[styles.tomLayer, styles.tomLayerBorder]}>
                  <Text style={styles.tomInfLabel}>
                    {mind.cognitivePair.inferredLabel}
                    {mind.cognitivePair.feedbackNote ? ` · ${mind.cognitivePair.feedbackNote}` : ''}
                  </Text>
                  <Text style={styles.tomInfText}>{mind.cognitivePair.inferred}</Text>
                </View>
                <View style={styles.tomFoot}>
                  <Pressable
                    onPress={() => runSearch(mind.cognitivePair.actionQuery)}
                    style={styles.deployBtn}
                  >
                    <Text style={styles.deployBtnText}>{mind.cognitivePair.actionLabel}</Text>
                  </Pressable>
                  <View style={styles.tomCalRow}>
                    <Pressable onPress={() => { tapHaptic(); confirmPair(); setPairOffOpen(false); }}>
                      <Text style={[styles.tomCalText, mind.cognitivePair.status === 'confirmed' && styles.tomCalDone]}>
                        Sharp (+4%)
                      </Text>
                    </Pressable>
                    <Text style={styles.pulseSep}>·</Text>
                    <Pressable onPress={() => { tapHaptic(); setPairOffOpen(v => !v); }}>
                      <Text style={styles.tomCalText}>Off</Text>
                    </Pressable>
                  </View>
                </View>

                {pairOffOpen && (
                  <View style={styles.offPanel}>
                    <View style={styles.pillsWrap}>
                      <Pressable
                        onPress={() => { tapHaptic(); refinePair({ bias: 'demand', note: 'Shifted to faster direct reach' }); setPairOffOpen(false); }}
                        style={styles.chipSm}
                      >
                        <Text style={styles.chipSmText}>Focus on faster direct reach</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => { tapHaptic(); refinePair({ bias: 'owner', note: 'Shifted to hands-on founders' }); setPairOffOpen(false); }}
                        style={styles.chipSm}
                      >
                        <Text style={styles.chipSmText}>Hands-on founders only</Text>
                      </Pressable>
                    </View>
                    <View style={styles.tuneGoalRow}>
                      <TextInput
                        value={pairCustom}
                        onChangeText={setPairCustom}
                        placeholder={`Or tell ${mind.twinName} what’s closer…`}
                        placeholderTextColor={Colors.inkTertiary}
                        style={[styles.tuneInput, { flex: 1 }]}
                      />
                      <Pressable
                        onPress={() => {
                          if (!pairCustom.trim()) return;
                          tapHaptic();
                          refinePair({ customText: pairCustom });
                          setPairCustom('');
                          setPairOffOpen(false);
                        }}
                        style={styles.saveBtn}
                      >
                        <Text style={styles.saveBtnText}>Update</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Next Agent Preview Card (Cashflow Exchange / LokaWorld) */}
            {previewAgent && (
              <View style={styles.previewCard}>
                <View style={styles.previewHead}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.previewTitle}>{FUTURE_AGENTS[previewAgent].name}</Text>
                    <View style={styles.previewBadge}>
                      <Text style={styles.previewBadgeText}>{FUTURE_AGENTS[previewAgent].badge}</Text>
                    </View>
                  </View>
                  <Pressable onPress={() => setPreviewAgent(null)}>
                    <Text style={styles.previewClose}>×</Text>
                  </Pressable>
                </View>
                <Text style={styles.previewDesc}>{FUTURE_AGENTS[previewAgent].desc}</Text>
                <Text style={styles.previewReuse}>{FUTURE_AGENTS[previewAgent].reuse}</Text>
              </View>
            )}
          </View>

          {/* HOME STATE: WorkBuddy-Style Clean Suggestion Pills + Expandable Curated 9 People */}
          {!activeQuery ? (
            <>
              <View style={styles.suggestionsList}>
                {HOME_SUGGESTIONS.map((s, idx) => (
                  <Pressable
                    key={idx}
                    onPress={() => runSearch(s.query)}
                    style={styles.suggestPill}
                  >
                    <Text style={styles.suggestText}>{s.label}</Text>
                    <Text style={styles.suggestArrow}>↗</Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => { tapHaptic(); setPeopleGridOpen(v => !v); }}
                  style={[styles.suggestPill, styles.suggestPillSubtle]}
                >
                  <Text style={styles.suggestTextSubtle}>
                    {peopleGridOpen ? 'Hide curated 9 people' : `Browse 9 people curated by ${mind.twinName}`}
                  </Text>
                  <Text style={styles.suggestArrow}>{peopleGridOpen ? '↑' : '↗'}</Text>
                </Pressable>
              </View>

              {peopleGridOpen && (
                <View style={styles.peopleSection}>
                  <View style={styles.peopleHead}>
                    <Text style={styles.peopleTitle}>People to meet</Text>
                    <Text style={styles.peopleCount}>1–9 curated by {mind.twinName}</Text>
                  </View>
                  <View style={styles.peopleGrid}>
                    {PEOPLE_CORPUS.slice(0, 9).map(p => {
                      const t = threads.find(th => th.candidateKey === p.key && th.messages.length > 0);
                      return (
                        <View key={p.key} style={styles.miniCard}>
                          <View style={styles.miniTop}>
                            <View style={styles.miniAvatar}>
                              <Text style={styles.miniAvatarText}>
                                {p.name.split(' ').map(s => s[0]).slice(0, 2).join('')}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.miniName} numberOfLines={1}>{p.name}</Text>
                              <Text style={styles.miniRole} numberOfLines={1}>{p.role} · {p.organization}</Text>
                            </View>
                          </View>
                          <Text style={styles.miniBio} numberOfLines={3}>{p.bio}</Text>
                          <View style={styles.miniFoot}>
                            <Pressable
                              onPress={() => {
                                tapHaptic();
                                if (t) router.push('/(tabs)/messages');
                                else runSearch(`${p.name} ${p.organization} ${p.topicLabel}`);
                              }}
                            >
                              <Text style={[styles.miniMsgText, t && styles.txtVerified]}>
                                {t ? (t.status === 'replied' ? 'Replied →' : 'Sent →') : 'Inspect & score →'}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}
            </>
          ) : scored ? (
            /* RESULTS STATE: Original SCOUT Spacious Cards + 10-Check Score + 1-Click Auto-Iterate */
            <View style={styles.resultsWrap}>
              <View style={styles.resultsMeta}>
                <Text style={styles.resultsHeading} numberOfLines={2}>{activeQuery}</Text>
                <Text style={styles.resultsSub}>
                  Scored across 10 cross-verification questions · Top match {scored.topMatchPct}%
                </Text>
              </View>

              <Text style={styles.groupLabel}>Strong matches · {strong.length} people (up to {scored.topMatchPct}% match)</Text>
              {strong.map(item => (
                <ScoutCandidateCard
                  key={item.key}
                  item={item}
                  query={activeQuery}
                  iterationRound={iterationRound}
                  focusDimension={mind.focusDimension}
                  thread={threads.find(t => t.candidateKey === item.key)}
                  feedback={feedbackMap[item.key]}
                  onFocusDimension={handleFocusDim}
                  onFeedback={v => {
                    setFeedbackMap(prev => ({ ...prev, [item.key]: v }));
                    recordCandidateFeedback(item.person, v);
                  }}
                />
              ))}

              {lowBatch.length > 0 && (
                <>
                  <View style={[styles.iterBanner, iterationRound >= 3 && styles.iterBannerRaised]}>
                    <View style={{ gap: 5 }}>
                      <View style={styles.iterTitleRow}>
                        <Text style={styles.iterTitle}>
                          {iteratingAuto
                            ? `${mind.twinName} is cross-checking open questions…`
                            : iterationRound === 1
                              ? `Needs deeper verification · ${scored.lowBatchAvgPct}% avg match`
                              : `Auto-iterated to ${scored.lowBatchAvgPct}% avg match`}
                        </Text>
                        <View style={styles.trailPill}>
                          <Text style={styles.trailText}>{roundTrail.join(' → ')}</Text>
                        </View>
                      </View>
                      <Text style={styles.iterDesc}>
                        {iterationRound === 1
                          ? `${lowBatch.length} candidates only passed ~5/10 questions on pass 1. Tap once and ${mind.twinName} auto-iterates across deeper sources to raise their match score.`
                          : `${mind.twinName} completed 3 rounds of cross-verification — all 10 checks verified and ready to message.`}
                      </Text>
                    </View>

                    {iterationRound < 3 ? (
                      <Pressable
                        onPress={runAutoIterate}
                        disabled={iteratingAuto}
                        style={[styles.autoIterBtn, iteratingAuto && { opacity: 0.7 }]}
                      >
                        <Text style={styles.autoIterBtnText}>
                          {iteratingAuto ? 'Iterating…' : `Auto-iterate with ${mind.twinName} →`}
                        </Text>
                      </Pressable>
                    ) : (
                      <Pressable onPress={resetIterate} style={styles.replayBtn}>
                        <Text style={styles.replayBtnText}>↺ Replay from Round 1</Text>
                      </Pressable>
                    )}
                  </View>

                  {lowBatch.map(item => (
                    <ScoutCandidateCard
                      key={item.key}
                      item={item}
                      query={activeQuery}
                      isLowGroup
                      iterationRound={iterationRound}
                      focusDimension={mind.focusDimension}
                      thread={threads.find(t => t.candidateKey === item.key)}
                      feedback={feedbackMap[item.key]}
                      onFocusDimension={handleFocusDim}
                      onFeedback={v => {
                        setFeedbackMap(prev => ({ ...prev, [item.key]: v }));
                        recordCandidateFeedback(item.person, v);
                      }}
                    />
                  ))}
                </>
              )}
            </View>
          ) : null}
        </ScrollView>

        {/* WorkBuddy Fig 2 Inspired 1:1 Twin Growth, Similarity & Authorizations Modal */}
        <TwinGrowthModal visible={twinModalOpen} onClose={() => setTwinModalOpen(false)} />
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safe: { flex: 1 },
  topbar: {
    height: 52,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(242, 247, 252, 0.86)',
    borderBottomWidth: 1,
    borderBottomColor: Colors.hairline,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 4 },
  pulseDot: { width: 8, height: 8, borderRadius: 99, backgroundColor: Colors.verified },
  brandName: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary },
  brandSub: { fontSize: 13.5, color: Colors.inkTertiary },
  modelPillBtn: {
    backgroundColor: Colors.surfacePure,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.hairline,
  },
  modelPill: { fontSize: 11.5, color: Colors.inkSecondary, fontWeight: '500' },
  newSearchBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfacePure,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
  },
  newSearchText: { fontSize: 12.5, fontWeight: '600', color: Colors.inkPrimary },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 44,
    maxWidth: 780,
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  titleBlock: { alignItems: 'center', marginBottom: 2 },
  titleText: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.7,
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  titleAccent: { color: Colors.editorial },
  stageBox: { gap: 10 },
  topRail: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 2,
    marginBottom: -22,
    zIndex: 4,
  },
  skillPills: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingBottom: 22,
  },
  agentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: Colors.hairline,
  },
  agentPillLive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  agentPillSelected: { backgroundColor: Colors.surfacePure, borderColor: Colors.navy },
  agentLiveDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: '#5EEAD4' },
  agentPillLiveText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  agentPillText: { color: Colors.inkSecondary, fontSize: 12, fontWeight: '500' },
  agentNextTag: { fontSize: 10, color: Colors.inkMuted, fontWeight: '600' },
  twinPeeker: {
    position: 'relative',
    width: 72,
    height: 76,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginRight: 4,
  },
  peekerMascot: { width: 68, height: 74 },
  simBubble: {
    position: 'absolute',
    top: -4,
    right: -4,
    zIndex: 10,
    backgroundColor: Colors.verified,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  simBubbleText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  composerShell: {
    zIndex: 5,
    backgroundColor: '#EDF3FA',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(22, 50, 79, 0.11)',
    ...Shadows.composer,
  },
  composerMain: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 23,
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(17, 34, 54, 0.06)',
    gap: 10,
  },
  composerInput: {
    fontSize: 15,
    lineHeight: 22,
    color: Colors.inkPrimary,
    minHeight: 72,
    paddingTop: 2,
    paddingBottom: 6,
    textAlignVertical: 'top',
  },
  composerToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
  },
  plusText: { fontSize: 20, color: Colors.inkSecondary, lineHeight: 22 },
  toolbarRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lensBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  lensBtnText: { fontSize: 12.5, fontWeight: '600', color: Colors.inkSecondary },
  lensMenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.hairline,
  },
  lensOpt: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSubtle,
  },
  lensOptActive: { backgroundColor: Colors.navy },
  lensOptText: { fontSize: 12, fontWeight: '500', color: Colors.inkSecondary },
  lensOptTextActive: { color: '#FFFFFF', fontWeight: '600' },
  sendCircle: {
    width: 36,
    height: 36,
    borderRadius: 99,
    backgroundColor: Colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendArrow: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  composerSubbar: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 5,
  },
  subItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  liveTinyDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: Colors.verified },
  subSimText: { fontSize: 12.5, color: Colors.inkPrimary },
  subSimStrong: { fontWeight: '700', color: Colors.navy },
  subAttText: { fontSize: 12, fontWeight: '600', color: Colors.verified },
  nudgeBox: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 14,
    padding: 12,
    gap: 7,
    borderWidth: 1,
    borderColor: Colors.hairline,
  },
  nudgeText: { fontSize: 12.5, lineHeight: 18, color: Colors.inkPrimary },
  nudgeStrong: { fontWeight: '700', color: Colors.navy },
  nudgeActions: { flexDirection: 'row', gap: 14 },
  nudgeAccept: { fontSize: 12.5, fontWeight: '700', color: Colors.editorial },
  nudgeDismiss: { fontSize: 12.5, color: Colors.inkTertiary },
  tomCard: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 16,
    gap: 11,
    ...Shadows.card,
  },
  tomLayer: { gap: 4 },
  tomLayerBorder: { borderTopWidth: 1, borderTopColor: Colors.hairline, paddingTop: 10 },
  tomObsLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.inkTertiary },
  tomObsText: { fontSize: 13, lineHeight: 19, color: Colors.inkSecondary },
  tomInfLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.editorial },
  tomInfText: { fontSize: 14.5, lineHeight: 21, fontWeight: '500', color: Colors.inkPrimary },
  tomFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 2 },
  deployBtn: { backgroundColor: Colors.navy, paddingHorizontal: 15, paddingVertical: 9, borderRadius: Radii.pill },
  deployBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  tomCalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tomCalText: { fontSize: 12.5, color: Colors.inkSecondary, fontWeight: '500' },
  tomCalDone: { color: Colors.verified, fontWeight: '700' },
  pulseSep: { color: Colors.inkMuted, fontSize: 12 },
  offPanel: { borderTopWidth: 1, borderTopColor: Colors.hairline, paddingTop: 11, gap: 9 },
  pillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipSm: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: Radii.pill, backgroundColor: Colors.surfaceSubtle },
  chipSmText: { fontSize: 12, fontWeight: '500', color: Colors.inkPrimary },
  tuneGoalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tuneInput: {
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: Colors.inkPrimary,
  },
  saveBtn: { backgroundColor: Colors.navy, paddingHorizontal: 14, paddingVertical: 9, borderRadius: Radii.pill },
  saveBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  previewCard: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    padding: 14,
    gap: 6,
    ...Shadows.card,
  },
  previewHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewTitle: { fontSize: 14, fontWeight: '700', color: Colors.inkPrimary },
  previewBadge: { backgroundColor: Colors.surfaceSubtle, paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radii.pill },
  previewBadgeText: { fontSize: 11, fontWeight: '600', color: Colors.editorial },
  previewClose: { fontSize: 20, color: Colors.inkTertiary, paddingHorizontal: 4 },
  previewDesc: { fontSize: 13, lineHeight: 19, color: Colors.inkSecondary },
  previewReuse: { fontSize: 12, fontWeight: '500', color: Colors.verified },
  suggestionsList: { gap: 10 },
  suggestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: Colors.hairline,
    ...Shadows.card,
  },
  suggestPillSubtle: { backgroundColor: 'rgba(255,255,255,0.58)' },
  suggestText: { flex: 1, fontSize: 13.5, lineHeight: 19, fontWeight: '500', color: Colors.inkPrimary },
  suggestTextSubtle: { flex: 1, fontSize: 13.5, lineHeight: 19, fontWeight: '500', color: Colors.inkSecondary },
  suggestArrow: { fontSize: 14, color: Colors.inkTertiary },
  peopleSection: { gap: 12 },
  peopleHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  peopleTitle: { fontSize: 17, fontWeight: '700', color: Colors.inkPrimary },
  peopleCount: { fontSize: 12, color: Colors.inkTertiary },
  peopleGrid: { gap: 12 },
  miniCard: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 15,
    gap: 9,
    ...Shadows.card,
  },
  miniTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniAvatar: {
    width: 36,
    height: 36,
    borderRadius: 99,
    backgroundColor: '#E9F1F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarText: { fontSize: 12.5, fontWeight: '700', color: Colors.navy },
  miniName: { fontSize: 14.5, fontWeight: '700', color: Colors.inkPrimary },
  miniRole: { fontSize: 12, color: Colors.inkSecondary },
  miniBio: { fontSize: 13, lineHeight: 19, color: Colors.inkSecondary },
  miniFoot: { borderTopWidth: 1, borderTopColor: Colors.hairline, paddingTop: 8 },
  miniMsgText: { fontSize: 12.5, fontWeight: '600', color: Colors.editorial },
  txtVerified: { color: Colors.verified },
  resultsWrap: { gap: 14 },
  resultsMeta: { gap: 4 },
  resultsHeading: { fontSize: 20, fontWeight: '700', color: Colors.inkPrimary, letterSpacing: -0.4 },
  resultsSub: { fontSize: 12.5, color: Colors.inkSecondary },
  groupLabel: { fontSize: 13, fontWeight: '700', color: Colors.inkSecondary, marginBottom: -4 },
  iterBanner: {
    backgroundColor: '#FBF7F0',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(148, 96, 36, 0.24)',
    padding: 15,
    gap: 11,
  },
  iterBannerRaised: {
    backgroundColor: '#F2FAF6',
    borderColor: 'rgba(31, 122, 90, 0.26)',
  },
  iterTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  iterTitle: { fontSize: 14, fontWeight: '700', color: Colors.inkPrimary },
  trailPill: {
    backgroundColor: 'rgba(22, 50, 79, 0.06)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  trailText: { fontSize: 11.5, fontWeight: '600', color: Colors.editorial },
  iterDesc: { fontSize: 12.5, lineHeight: 18, color: Colors.inkSecondary },
  autoIterBtn: {
    backgroundColor: Colors.navy,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  autoIterBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  replayBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  replayBtnText: { fontSize: 12.5, fontWeight: '600', color: Colors.editorial },
});
