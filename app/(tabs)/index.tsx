import React, { useMemo, useState } from 'react';
import {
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
import { DimKey, TwinBias, TwinRole, TwinTone } from '../../src/types/twin';
import { ScoutCandidateCard } from '../../src/components/ScoutCandidateCard';

const FUTURE_AGENTS = {
  cashflow: {
    name: 'Cashflow Exchange',
    badge: 'Coming next',
    desc: 'Underwrite recurring-revenue cash flows, compare institutional buyer bids, and verify cohort terms using the same 10-question proof engine.',
    reuse: 'Reuses your Twin’s working hypothesis and proof-first bias with zero setup.',
  },
  lokaworld: {
    name: 'LokaWorld',
    badge: 'Coming next',
    desc: 'Explore economic scenarios, run live simulations, and open Studio—grounded directly in your Twin’s ongoing thesis and taste.',
    reuse: 'One 1:1 Twin memory · Many specialized worlds & agents · Always Minimal Output.',
  },
};

const ROLES: TwinRole[] = ['Founder', 'Investor', 'Operator', 'Researcher'];
const BIASES: { id: TwinBias; label: string }[] = [
  { id: 'evidence', label: 'Proof first' },
  { id: 'demand', label: 'Fast signal' },
  { id: 'owner', label: 'Direct owners' },
];
const TONES: TwinTone[] = ['Brief', 'Warm', 'Direct'];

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

  const [tuneOpen, setTuneOpen] = useState(false);
  const [tuneName, setTuneName] = useState(mind.twinName);
  const [tuneRole, setTuneRole] = useState<TwinRole>(mind.role);
  const [tuneBias, setTuneBias] = useState<TwinBias>(mind.bias);
  const [tuneTone, setTuneTone] = useState<TwinTone>(mind.tone);
  const [tuneGoal, setTuneGoal] = useState(mind.currentGoal);

  const [pairOffOpen, setPairOffOpen] = useState(false);
  const [pairCustom, setPairCustom] = useState('');
  const [previewAgent, setPreviewAgent] = useState<'cashflow' | 'lokaworld' | null>(null);

  const tapHaptic = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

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
    setTuneOpen(false);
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

  const openTune = () => {
    tapHaptic();
    if (!tuneOpen) {
      setTuneName(mind.twinName);
      setTuneRole(mind.role);
      setTuneBias(mind.bias);
      setTuneTone(mind.tone);
      setTuneGoal(mind.currentGoal);
    }
    setTuneOpen(v => !v);
  };

  const saveTune = () => {
    tapHaptic();
    updateProfile({ twinName: tuneName, role: tuneRole, bias: tuneBias, tone: tuneTone, currentGoal: tuneGoal });
    setTuneOpen(false);
  };

  const handleFocusDim = (dim: DimKey) => {
    setFocusDimension(mind.focusDimension === dim ? '' : dim);
  };

  const strong = scored?.candidates.filter(c => c.tier === 'verified') || [];
  const lowBatch = scored?.candidates.filter(c => c.tier !== 'verified') || [];

  return (
    <LinearGradient colors={[Colors.bgStart, Colors.bgMid, Colors.bgEnd]} style={styles.gradient}>
      <SafeAreaView edges={['top']} style={styles.safe}>
        {/* Sticky Minimal Header */}
        <View style={styles.topbar}>
          <View style={styles.brandRow}>
            <View style={styles.pulseDot} />
            <Text style={styles.brandName}>{mind.twinName}</Text>
            <Text style={styles.brandSub}>· LokaChat</Text>
          </View>
          {activeQuery ? (
            <Pressable
              onPress={() => { tapHaptic(); setActiveQuery(''); setInputQuery(''); }}
              style={styles.newSearchBtn}
            >
              <Text style={styles.newSearchText}>← Home</Text>
            </Pressable>
          ) : (
            <Text style={styles.modelPill}>
              {mind.llmConfig.mode === 'custom_llm' ? `LLM · ${mind.llmConfig.model}` : 'On-device ready'}
            </Text>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Persistent Top 1:1 Identity + Live Attention Pulse Bar */}
          <View style={styles.pulseCard}>
            <View style={styles.pulseTopRow}>
              <View style={styles.pulseAvatar}>
                <Text style={styles.pulseAvatarText}>{mind.twinName.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.pulseMetaRow}>
                  <Text style={styles.pulseName}>{mind.twinName}</Text>
                  <Text style={styles.pulseSep}>·</Text>
                  <Text style={styles.pulseSub}>{mind.role}</Text>
                  <Text style={styles.pulseSep}>·</Text>
                  <Text style={styles.pulseSub}>{biasLabelOf(mind.bias)}</Text>
                </View>
                <View style={styles.liveTag}>
                  <View style={styles.liveTinyDot} />
                  <Text style={styles.liveTagText} numberOfLines={1}>
                    Watching · {mind.attention.weeks}w · {mind.attention.traces} traces · {mind.attention.silences} silence
                  </Text>
                </View>
                <Text style={styles.pulseGoal} numberOfLines={2}>
                  {mind.attention.lastFlash || mind.currentGoal}
                </Text>
              </View>
              <Pressable onPress={openTune} style={styles.tuneBtn}>
                <Text style={styles.tuneBtnText}>{tuneOpen ? 'Done' : 'Tune'}</Text>
              </Pressable>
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

            {/* Inline Quick Tune Panel */}
            {tuneOpen && (
              <View style={styles.tunePanel}>
                <Text style={styles.tuneLabel}>Twin name &amp; role</Text>
                <TextInput value={tuneName} onChangeText={setTuneName} style={styles.tuneInput} maxLength={24} />
                <View style={styles.pillsWrap}>
                  {ROLES.map(r => (
                    <Pressable key={r} onPress={() => setTuneRole(r)} style={[styles.chipSm, tuneRole === r && styles.chipSmActive]}>
                      <Text style={[styles.chipSmText, tuneRole === r && styles.textWhite]}>{r}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.tuneLabel}>Judgment &amp; tone</Text>
                <View style={styles.pillsWrap}>
                  {BIASES.map(b => (
                    <Pressable key={b.id} onPress={() => setTuneBias(b.id)} style={[styles.chipSm, tuneBias === b.id && styles.chipSmActive]}>
                      <Text style={[styles.chipSmText, tuneBias === b.id && styles.textWhite]}>{b.label}</Text>
                    </Pressable>
                  ))}
                  {TONES.map(t => (
                    <Pressable key={t} onPress={() => setTuneTone(t)} style={[styles.chipSm, tuneTone === t && styles.chipSmActive]}>
                      <Text style={[styles.chipSmText, tuneTone === t && styles.textWhite]}>{t}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.tuneLabel}>Current focus</Text>
                <View style={styles.tuneGoalRow}>
                  <TextInput value={tuneGoal} onChangeText={setTuneGoal} style={[styles.tuneInput, { flex: 1 }]} />
                  <Pressable onPress={saveTune} style={styles.saveBtn}>
                    <Text style={styles.saveBtnText}>Update</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>

          {/* Home Hero (only on Home state) */}
          {!activeQuery && (
            <View style={styles.heroWrap}>
              <Text style={styles.heroTitle}>
                {mind.twinName} finds people who’ve <Text style={styles.heroAccent}>solved this before</Text>
              </Text>
              <Text style={styles.heroSub}>
                Persistent attention watches long-horizon signals; Theory of Mind reads what you’re testing. Your Finder agent scores 10 checks and iterates automatically.
              </Text>
            </View>
          )}

          {/* Persistent Centered SCOUT Composer + 3 Multi-Agent Pills */}
          <View style={styles.composerWrap}>
            <View style={styles.composerCard}>
              <TextInput
                value={inputQuery}
                onChangeText={setInputQuery}
                placeholder="We have sellers on our marketplace, but no buyers yet. Who’s solved this?"
                placeholderTextColor={Colors.inkTertiary}
                multiline
                style={styles.composerInput}
                onSubmitEditing={() => runSearch(inputQuery)}
              />
              <View style={styles.composerFoot}>
                <Text style={styles.composerHint}>10-question cross-verification · {mind.twinName}’s Super Input</Text>
                <Pressable onPress={() => runSearch(inputQuery)} style={styles.findBtn}>
                  <Text style={styles.findBtnText}>Find people ↑</Text>
                </Pressable>
              </View>
            </View>

            {/* 3 Clean Capability Pills: Find people (Live) + Cashflow Exchange (Next) + LokaWorld (Next) */}
            <View style={styles.agentPillsRow}>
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

          {/* HOME STATE: Cognitive Dual Card + Curated People to Meet */}
          {!activeQuery ? (
            <>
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
                        Sharp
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

              {/* Original SCOUT Curated People to Meet */}
              <View style={styles.peopleSection}>
                <View style={styles.peopleHead}>
                  <Text style={styles.peopleTitle}>People to meet</Text>
                  <Text style={styles.peopleCount}>Curated by {mind.twinName}</Text>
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

              {/* Low-Match Group + 1-Click Auto-Iterate Banner */}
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
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  pulseDot: { width: 8, height: 8, borderRadius: 99, backgroundColor: Colors.verified },
  brandName: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary },
  brandSub: { fontSize: 13.5, color: Colors.inkTertiary },
  modelPill: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
    backgroundColor: Colors.surfacePure,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.hairline,
  },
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
    paddingTop: 14,
    paddingBottom: 42,
    maxWidth: 780,
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  pulseCard: {
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 13,
    gap: 10,
    ...Shadows.card,
  },
  pulseTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  pulseAvatar: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: Colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  pulseAvatarText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  pulseMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  pulseName: { fontSize: 13.5, fontWeight: '700', color: Colors.inkPrimary },
  pulseSep: { color: Colors.inkMuted, fontSize: 12 },
  pulseSub: { fontSize: 12.5, color: Colors.inkSecondary },
  liveTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.verifiedBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  liveTinyDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: Colors.verified },
  liveTagText: { fontSize: 11, fontWeight: '600', color: Colors.verified },
  pulseGoal: { fontSize: 12.5, color: Colors.inkTertiary, lineHeight: 17 },
  tuneBtn: { paddingHorizontal: 8, paddingVertical: 5 },
  tuneBtnText: { fontSize: 12.5, fontWeight: '600', color: Colors.editorial },
  nudgeBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 12,
    padding: 11,
    gap: 7,
    borderWidth: 1,
    borderColor: Colors.hairline,
  },
  nudgeText: { fontSize: 12.5, lineHeight: 18, color: Colors.inkPrimary },
  nudgeStrong: { fontWeight: '700', color: Colors.navy },
  nudgeActions: { flexDirection: 'row', gap: 14 },
  nudgeAccept: { fontSize: 12.5, fontWeight: '700', color: Colors.editorial },
  nudgeDismiss: { fontSize: 12.5, color: Colors.inkTertiary },
  tunePanel: { borderTopWidth: 1, borderTopColor: Colors.hairline, paddingTop: 11, gap: 9 },
  tuneLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.inkTertiary },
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
  pillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipSm: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: Radii.pill, backgroundColor: Colors.surfaceSubtle },
  chipSmActive: { backgroundColor: Colors.navy },
  chipSmText: { fontSize: 12, fontWeight: '500', color: Colors.inkPrimary },
  textWhite: { color: '#FFFFFF' },
  tuneGoalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  saveBtn: { backgroundColor: Colors.navy, paddingHorizontal: 14, paddingVertical: 9, borderRadius: Radii.pill },
  saveBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  heroWrap: { alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  heroTitle: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.6,
    lineHeight: 34,
    color: Colors.inkPrimary,
  },
  heroAccent: { color: Colors.editorial },
  heroSub: { fontSize: 13.5, lineHeight: 20, color: Colors.inkSecondary, textAlign: 'center' },
  composerWrap: { gap: 10 },
  composerCard: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    padding: 15,
    gap: 10,
    ...Shadows.composer,
  },
  composerInput: {
    fontSize: 15,
    lineHeight: 22,
    color: Colors.inkPrimary,
    minHeight: 66,
    paddingVertical: 4,
    textAlignVertical: 'top',
  },
  composerFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  composerHint: { fontSize: 11.5, color: Colors.inkTertiary, flex: 1 },
  findBtn: { backgroundColor: Colors.navy, paddingHorizontal: 16, paddingVertical: 9, borderRadius: Radii.pill },
  findBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  agentPillsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  agentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.78)',
    borderWidth: 1,
    borderColor: Colors.hairline,
  },
  agentPillLive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  agentPillSelected: { backgroundColor: Colors.surfacePure, borderColor: Colors.navy },
  agentLiveDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: '#5EEAD4' },
  agentPillLiveText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  agentPillText: { color: Colors.inkSecondary, fontSize: 12.5, fontWeight: '500' },
  agentNextTag: { fontSize: 10.5, color: Colors.inkMuted, fontWeight: '600' },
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
  tomCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 17,
    gap: 12,
    ...Shadows.card,
  },
  tomLayer: { gap: 4 },
  tomLayerBorder: { borderTopWidth: 1, borderTopColor: Colors.hairline, paddingTop: 11 },
  tomObsLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.inkTertiary },
  tomObsText: { fontSize: 13, lineHeight: 19, color: Colors.inkSecondary },
  tomInfLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.editorial },
  tomInfText: { fontSize: 14.5, lineHeight: 21, fontWeight: '500', color: Colors.inkPrimary },
  tomFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 2 },
  deployBtn: { backgroundColor: Colors.navy, paddingHorizontal: 16, paddingVertical: 9, borderRadius: Radii.pill },
  deployBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  tomCalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tomCalText: { fontSize: 13, color: Colors.inkSecondary, fontWeight: '500' },
  tomCalDone: { color: Colors.verified, fontWeight: '700' },
  offPanel: { borderTopWidth: 1, borderTopColor: Colors.hairline, paddingTop: 11, gap: 9 },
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
  resultsHeading: { fontSize: 19, fontWeight: '700', color: Colors.inkPrimary, letterSpacing: -0.3 },
  resultsSub: { fontSize: 12.5, color: Colors.inkSecondary },
  groupLabel: { fontSize: 13, fontWeight: '600', color: Colors.inkSecondary },
  iterBanner: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.cautionBorder,
    padding: 15,
    gap: 11,
    ...Shadows.card,
  },
  iterBannerRaised: { backgroundColor: Colors.verifiedBg, borderColor: Colors.verifiedBorder },
  iterTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  iterTitle: { fontSize: 14, fontWeight: '700', color: Colors.inkPrimary },
  trailPill: { backgroundColor: Colors.verifiedBg, paddingHorizontal: 9, paddingVertical: 3, borderRadius: Radii.pill },
  trailText: { fontSize: 11.5, fontWeight: '600', color: Colors.verified },
  iterDesc: { fontSize: 12.5, lineHeight: 18, color: Colors.inkSecondary },
  autoIterBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.navy,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
  autoIterBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  replayBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  replayBtnText: { fontSize: 12.5, fontWeight: '600', color: Colors.editorial },
});
