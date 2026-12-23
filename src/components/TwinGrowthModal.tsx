import React, { useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Colors, Radii, Shadows } from '../theme/tokens';
import { biasLabelOf, SOURCE_CATALOG, TRAINING_CATALOG, useTwin } from '../store/TwinContext';
import { TwinBias, TwinRole, TwinTone } from '../types/twin';

const ROLES: TwinRole[] = ['Founder', 'Investor', 'Operator', 'Researcher'];
const BIASES: { id: TwinBias; label: string }[] = [
  { id: 'evidence', label: 'Proof first' },
  { id: 'demand', label: 'Fast signal' },
  { id: 'owner', label: 'Direct owners' },
];
const TONES: TwinTone[] = ['Brief', 'Warm', 'Direct'];

interface Props {
  visible: boolean;
  onClose: () => void;
}

export function TwinGrowthModal({ visible, onClose }: Props) {
  const router = useRouter();
  const {
    mind,
    updateProfile,
    connectSource,
    disconnectSource,
    completeTrainingTask,
    resetOnboarding,
  } = useTwin();

  const [tuneOpen, setTuneOpen] = useState(false);
  const [tuneName, setTuneName] = useState(mind.twinName);
  const [tuneRole, setTuneRole] = useState<TwinRole>(mind.role);
  const [tuneBias, setTuneBias] = useState<TwinBias>(mind.bias);
  const [tuneTone, setTuneTone] = useState<TwinTone>(mind.tone);
  const [tuneGoal, setTuneGoal] = useState(mind.currentGoal);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const tapHaptic = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  const sim = mind.similarityPct || 64;
  const connectedCount = SOURCE_CATALOG.filter(s => mind.connectedSources?.[s.id]?.connected).length;
  const doneTasksCount = TRAINING_CATALOG.filter(t => mind.completedTasks?.[t.id]).length;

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

  const handleReplay = () => {
    tapHaptic();
    onClose();
    resetOnboarding();
    router.replace('/onboarding');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <LinearGradient colors={['#EFF6FD', '#F9FBFE', '#FFFFFF']} style={styles.sheetGrad}>
            <View style={styles.handle} />

            {/* Modal Header */}
            <View style={styles.header}>
              <View style={styles.brandRow}>
                <View style={styles.pulseDot} />
                <Text style={styles.headerTitle}>{mind.twinName} · 1:1 Twin Growth</Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close">
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
              {/* Hero Similarity Card (WorkBuddy Fig 2 layout in LokaChat palette) */}
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <View style={styles.mascotGlow}>
                    <Image
                      source={require('../../assets/twin-mascot.png')}
                      style={styles.heroMascot}
                      resizeMode="contain"
                    />
                  </View>

                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.twinName}>{mind.twinName}</Text>
                      <View style={styles.roleTag}>
                        <Text style={styles.roleTagText}>{mind.role} · {biasLabelOf(mind.bias)}</Text>
                      </View>
                    </View>

                    <View style={styles.scoreRow}>
                      <Text style={styles.bigPct}>{sim}%</Text>
                      <Text style={styles.bigLabel}>1:1 similarity</Text>
                    </View>

                    {!!mind.lastSimilarityGain && (
                      <View style={styles.gainPill}>
                        <Text style={styles.gainText}>{mind.lastSimilarityGain}</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Similarity Progress Bar */}
                <View style={styles.barTrack}>
                  <LinearGradient
                    colors={[Colors.editorial, Colors.verified]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.barFill, { width: `${sim}%` }]}
                  />
                </View>

                <Text style={styles.heroSub}>
                  Every authorized link, data collection, and training step raises {mind.twinName}’s 1:1 similarity and sharpens every super agent.
                </Text>

                <View style={styles.statsRow}>
                  <Text style={styles.statItem}>
                    <Text style={styles.statStrong}>{connectedCount}/{SOURCE_CATALOG.length}</Text> sources linked
                  </Text>
                  <Text style={styles.statDot}>·</Text>
                  <Text style={styles.statItem}>
                    <Text style={styles.statStrong}>{doneTasksCount}/{TRAINING_CATALOG.length}</Text> training steps
                  </Text>
                  <Text style={styles.statDot}>·</Text>
                  <Text style={styles.statItem}>
                    <Text style={styles.statStrong}>{mind.attention.traces}</Text> traces
                  </Text>
                </View>

                <View style={styles.heroActions}>
                  <Pressable onPress={openTune} style={styles.softBtn}>
                    <Text style={styles.softBtnText}>{tuneOpen ? 'Hide profile edit' : 'Edit name & voice'}</Text>
                  </Pressable>
                  <Pressable onPress={handleReplay} style={styles.linkBtn}>
                    <Text style={styles.linkBtnText}>↺ Replay 3-step setup</Text>
                  </Pressable>
                </View>
              </View>

              {/* Inline Name & Voice Editor */}
              {tuneOpen && (
                <View style={styles.tuneCard}>
                  <Text style={styles.tuneLabel}>Twin name &amp; role</Text>
                  <TextInput value={tuneName} onChangeText={setTuneName} style={styles.input} maxLength={24} />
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
                  <View style={styles.rowGap}>
                    <TextInput value={tuneGoal} onChangeText={setTuneGoal} style={[styles.input, { flex: 1 }]} />
                    <Pressable onPress={saveTune} style={styles.navyBtn}>
                      <Text style={styles.navyBtnText}>Save</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Authorizations & Connected Links */}
              <View style={styles.section}>
                <View style={styles.secHead}>
                  <Text style={styles.secTitle}>Authorizations &amp; Connected Links</Text>
                  <Text style={styles.secSub}>Demo local collection · boosts 1:1 similarity</Text>
                </View>

                <View style={styles.sourcesList}>
                  {SOURCE_CATALOG.map(src => {
                    const rec = mind.connectedSources?.[src.id];
                    const isConn = Boolean(rec?.connected);
                    const val = drafts[src.id] ?? rec?.value ?? '';
                    return (
                      <View key={src.id} style={[styles.sourceCard, isConn && styles.sourceCardConnected]}>
                        <View style={styles.sourceTop}>
                          <Text style={styles.sourceTitle}>{src.title}</Text>
                          <View style={[styles.boostBadge, isConn && styles.boostBadgeDone]}>
                            <Text style={[styles.boostText, isConn && styles.boostTextDone]}>
                              {isConn ? `✓ +${src.boost}%` : `+${src.boost}%`}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.sourceDesc}>{src.desc}</Text>
                        <View style={styles.rowGap}>
                          <TextInput
                            value={val}
                            onChangeText={t => setDrafts(prev => ({ ...prev, [src.id]: t }))}
                            placeholder={src.placeholder}
                            placeholderTextColor={Colors.inkTertiary}
                            autoCapitalize="none"
                            autoCorrect={false}
                            style={[styles.input, { flex: 1 }]}
                          />
                          {isConn ? (
                            <Pressable
                              onPress={() => { tapHaptic(); disconnectSource(src.id); }}
                              style={styles.disconnectBtn}
                            >
                              <Text style={styles.disconnectText}>Disconnect</Text>
                            </Pressable>
                          ) : (
                            <Pressable
                              onPress={() => { tapHaptic(); connectSource(src.id, val); }}
                              style={styles.navyBtn}
                            >
                              <Text style={styles.navyBtnText}>Authorize</Text>
                            </Pressable>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Training Tasks */}
              <View style={styles.section}>
                <View style={styles.secHead}>
                  <Text style={styles.secTitle}>Training Tasks</Text>
                  <Text style={styles.secSub}>Each calibration trains {mind.twinName}’s Theory of Mind</Text>
                </View>

                <View style={styles.tasksList}>
                  {TRAINING_CATALOG.map(task => {
                    const done = Boolean(mind.completedTasks?.[task.id]);
                    return (
                      <View key={task.id} style={[styles.taskRow, done && styles.taskRowDone]}>
                        <View style={[styles.checkDot, done && styles.checkDotDone]}>
                          <Text style={[styles.checkMark, done && styles.checkMarkDone]}>{done ? '✓' : '○'}</Text>
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.taskTitle}>{task.title}</Text>
                          <Text style={styles.taskDesc}>{task.desc}</Text>
                        </View>
                        <View style={styles.taskRight}>
                          <View style={[styles.boostBadge, done && styles.boostBadgeDone]}>
                            <Text style={[styles.boostText, done && styles.boostTextDone]}>+{task.boost}%</Text>
                          </View>
                          {done ? (
                            <Text style={styles.doneLabel}>Done</Text>
                          ) : (
                            <Pressable
                              onPress={() => { tapHaptic(); completeTrainingTask(task.id); }}
                              style={styles.trainBtn}
                            >
                              <Text style={styles.trainBtnText}>Train →</Text>
                            </Pressable>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Quick shortcut to Local/Custom LLM settings */}
              <Pressable
                onPress={() => {
                  tapHaptic();
                  onClose();
                  router.push('/(tabs)/brain');
                }}
                style={styles.llmShortcut}
              >
                <Text style={styles.llmShortcutText}>
                  Configure Local / Custom Model Engine ({mind.llmConfig.mode === 'custom_llm' ? mind.llmConfig.model : 'On-device ready'}) →
                </Text>
              </Pressable>
            </ScrollView>
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 34, 54, 0.36)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    ...Shadows.composer,
  },
  sheetGrad: { flexShrink: 1 },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(17, 34, 54, 0.16)',
    alignSelf: 'center',
    marginTop: 9,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.hairline,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pulseDot: { width: 8, height: 8, borderRadius: 99, backgroundColor: Colors.verified },
  headerTitle: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 99,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 20, color: Colors.inkSecondary, lineHeight: 22 },
  scrollContent: { padding: 16, gap: 18, paddingBottom: 38 },
  heroCard: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 16,
    gap: 11,
    ...Shadows.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  mascotGlow: {
    width: 96,
    height: 96,
    borderRadius: 22,
    backgroundColor: '#E8F3FD',
    borderWidth: 1,
    borderColor: 'rgba(43, 91, 132, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroMascot: { width: 84, height: 84 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  twinName: { fontSize: 21, fontWeight: '700', color: Colors.inkPrimary, letterSpacing: -0.4 },
  roleTag: { backgroundColor: Colors.pillBlueBg, paddingHorizontal: 9, paddingVertical: 3, borderRadius: Radii.pill },
  roleTagText: { fontSize: 11, fontWeight: '600', color: Colors.editorial },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  bigPct: { fontSize: 32, fontWeight: '800', color: Colors.verified, letterSpacing: -0.8 },
  bigLabel: { fontSize: 13.5, fontWeight: '500', color: Colors.inkSecondary },
  gainPill: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.verifiedBg,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  gainText: { fontSize: 11.5, fontWeight: '600', color: Colors.verified },
  barTrack: { height: 8, borderRadius: 99, backgroundColor: '#E8F0F8', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 99 },
  heroSub: { fontSize: 12.5, lineHeight: 18, color: Colors.inkSecondary },
  statsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  statItem: { fontSize: 12, color: Colors.inkTertiary },
  statStrong: { color: Colors.inkPrimary, fontWeight: '700' },
  statDot: { color: Colors.inkMuted, fontSize: 12 },
  heroActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 2 },
  softBtn: {
    backgroundColor: Colors.surfaceSubtle,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  softBtnText: { fontSize: 12.5, fontWeight: '600', color: Colors.inkPrimary },
  linkBtn: { paddingVertical: 6 },
  linkBtnText: { fontSize: 12.5, fontWeight: '600', color: Colors.editorial },
  tuneCard: {
    backgroundColor: '#F5F9FD',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 14,
    gap: 9,
  },
  tuneLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.inkTertiary },
  pillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipSm: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: Radii.pill, backgroundColor: Colors.surfaceSubtle },
  chipSmActive: { backgroundColor: Colors.navy },
  chipSmText: { fontSize: 12, fontWeight: '500', color: Colors.inkPrimary },
  textWhite: { color: '#FFFFFF' },
  section: { gap: 10 },
  secHead: { gap: 2 },
  secTitle: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary },
  secSub: { fontSize: 12, color: Colors.inkTertiary },
  sourcesList: { gap: 10 },
  sourceCard: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 13,
    gap: 7,
  },
  sourceCardConnected: {
    backgroundColor: '#F4FBF8',
    borderColor: 'rgba(31, 122, 90, 0.25)',
  },
  sourceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sourceTitle: { fontSize: 13.5, fontWeight: '700', color: Colors.inkPrimary },
  sourceDesc: { fontSize: 12, lineHeight: 17, color: Colors.inkSecondary },
  boostBadge: {
    backgroundColor: Colors.pillBlueBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  boostBadgeDone: { backgroundColor: Colors.verifiedBg },
  boostText: { fontSize: 11, fontWeight: '700', color: Colors.editorial },
  boostTextDone: { color: Colors.verified },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  input: {
    backgroundColor: Colors.surfacePure,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12.5,
    color: Colors.inkPrimary,
  },
  navyBtn: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  navyBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  disconnectBtn: { paddingHorizontal: 8, paddingVertical: 8 },
  disconnectText: { fontSize: 12.5, fontWeight: '600', color: Colors.inkSecondary },
  tasksList: { gap: 8 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surfacePure,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 12,
  },
  taskRowDone: {
    backgroundColor: '#F6FBF8',
    borderColor: 'rgba(31, 122, 90, 0.18)',
  },
  checkDot: {
    width: 22,
    height: 22,
    borderRadius: 99,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDotDone: { backgroundColor: Colors.verifiedBg },
  checkMark: { fontSize: 11, fontWeight: '700', color: Colors.inkTertiary },
  checkMarkDone: { color: Colors.verified },
  taskTitle: { fontSize: 13, fontWeight: '600', color: Colors.inkPrimary },
  taskDesc: { fontSize: 11.5, lineHeight: 16, color: Colors.inkSecondary },
  taskRight: { alignItems: 'flex-end', gap: 5 },
  doneLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.verified },
  trainBtn: {
    backgroundColor: Colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  trainBtnText: { fontSize: 11.5, fontWeight: '600', color: Colors.navy },
  llmShortcut: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(22, 50, 79, 0.04)',
    alignItems: 'center',
  },
  llmShortcutText: { fontSize: 12.5, fontWeight: '600', color: Colors.editorial },
});
