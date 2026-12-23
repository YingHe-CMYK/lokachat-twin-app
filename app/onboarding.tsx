import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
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
import { Colors, Radii, Shadows } from '../src/theme/tokens';
import { DEFAULT_GOAL, useTwin } from '../src/store/TwinContext';
import { TwinBias, TwinRole, TwinTone } from '../src/types/twin';

const NAME_PRESETS = ['Nora', 'Atlas', 'Lin', 'Milo'];
const ROLES: TwinRole[] = ['Founder', 'Investor', 'Operator', 'Researcher'];
const BIASES: { id: TwinBias; label: string }[] = [
  { id: 'evidence', label: 'Proof first' },
  { id: 'demand', label: 'Fast signal' },
  { id: 'owner', label: 'Direct owners' },
];
const TONES: TwinTone[] = ['Brief', 'Warm', 'Direct'];
const GOAL_PRESETS = [
  { label: 'Cash-flow exchange', value: DEFAULT_GOAL },
  { label: 'AI infra hiring', value: 'Hiring a founding AI infrastructure engineer who shipped inference systems at scale' },
  { label: 'SaaS → API thesis', value: 'Validating whether enterprise buyers are shifting SaaS budgets toward model APIs' },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { mind, completeOnboarding } = useTwin();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [twinName, setTwinName] = useState(mind.twinName || 'Nora');
  const [role, setRole] = useState<TwinRole>(mind.role || 'Founder');
  const [goal, setGoal] = useState(mind.currentGoal || DEFAULT_GOAL);
  const [bias, setBias] = useState<TwinBias>(mind.bias || 'evidence');
  const [tone, setTone] = useState<TwinTone>(mind.tone || 'Brief');

  const displayName = twinName.trim() || 'Nora';

  const tapHaptic = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  const finish = (skipped = false) => {
    tapHaptic();
    completeOnboarding({ twinName: displayName, role, currentGoal: goal, bias, tone, skipped });
    router.replace('/(tabs)');
  };

  return (
    <LinearGradient colors={[Colors.bgStart, Colors.bgMid, Colors.bgEnd]} style={styles.gradient}>
      <SafeAreaView style={styles.safe}>
        {/* Minimal Brand Header */}
        <View style={styles.topbar}>
          <View style={styles.brandRow}>
            <View style={styles.pulseDot} />
            <Text style={styles.brandName}>{displayName}</Text>
            <Text style={styles.brandSub}>· LokaChat</Text>
          </View>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {/* Cartoon 1:1 Twin Mascot */}
            <View style={styles.mascotWrap}>
              <Image source={require('../assets/twin-mascot.png')} style={styles.mascotImg} resizeMode="contain" />
            </View>

            {/* Step Progress */}
            <View style={styles.progressRow}>
              <View style={styles.dotsRow}>
                {[1, 2, 3].map(n => (
                  <View key={n} style={[styles.dot, step >= n && styles.dotDone]} />
                ))}
              </View>
              <Text style={styles.stepLabel}>Step {step} of 3</Text>
            </View>

            {step === 1 && (
              <>
                <Text style={styles.title}>Name your 1:1 Twin</Text>
                <Text style={styles.subtitle}>
                  One personal AI that watches long-horizon signals, understands your intent, and dispatches super agents like Find people.
                </Text>

                <View style={styles.card}>
                  <Text style={styles.label}>Twin’s name</Text>
                  <TextInput
                    value={twinName}
                    onChangeText={setTwinName}
                    placeholder="e.g. Nora, Atlas, Alex…"
                    placeholderTextColor={Colors.inkTertiary}
                    maxLength={24}
                    style={[styles.input, styles.nameInput]}
                  />
                  <View style={styles.pillsWrap}>
                    {NAME_PRESETS.map(preset => {
                      const active = twinName.trim().toLowerCase() === preset.toLowerCase();
                      return (
                        <Pressable
                          key={preset}
                          onPress={() => { tapHaptic(); setTwinName(preset); }}
                          style={[styles.presetBtn, active && styles.presetBtnActive]}
                        >
                          <Text style={[styles.presetText, active && styles.presetTextActive]}>{preset}</Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.cardFoot}>
                    <Pressable onPress={() => finish(true)} style={styles.ghostBtn}>
                      <Text style={styles.ghostBtnText}>Skip · default</Text>
                    </Pressable>
                    <Pressable onPress={() => { tapHaptic(); setStep(2); }} style={styles.primaryBtn}>
                      <Text style={styles.primaryBtnText}>Continue →</Text>
                    </Pressable>
                  </View>
                </View>
              </>
            )}

            {step === 2 && (
              <>
                <Text style={styles.title}>Tell {displayName} what you’re solving</Text>
                <Text style={styles.subtitle}>
                  Share your role and core focus so {displayName}’s Theory of Mind knows what counts as a 95%+ match.
                </Text>

                <View style={styles.card}>
                  <Text style={styles.label}>Your role</Text>
                  <View style={styles.pillsWrap}>
                    {ROLES.map(r => (
                      <Pressable
                        key={r}
                        onPress={() => { tapHaptic(); setRole(r); }}
                        style={[styles.chipBtn, role === r && styles.chipBtnActive]}
                      >
                        <Text style={[styles.chipText, role === r && styles.chipTextActive]}>{r}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={[styles.label, { marginTop: 8 }]}>Main problem you’re trying to crack</Text>
                  <TextInput
                    value={goal}
                    onChangeText={setGoal}
                    placeholder="What are you building or verifying?"
                    placeholderTextColor={Colors.inkTertiary}
                    multiline
                    style={[styles.input, styles.goalInput]}
                  />
                  <View style={styles.pillsWrap}>
                    {GOAL_PRESETS.map(p => (
                      <Pressable
                        key={p.label}
                        onPress={() => { tapHaptic(); setGoal(p.value); }}
                        style={styles.presetBtn}
                      >
                        <Text style={styles.presetText}>{p.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.cardFoot}>
                    <Pressable onPress={() => { tapHaptic(); setStep(1); }} style={styles.ghostBtn}>
                      <Text style={styles.ghostBtnText}>← Back</Text>
                    </Pressable>
                    <Pressable onPress={() => { tapHaptic(); setStep(3); }} style={styles.primaryBtn}>
                      <Text style={styles.primaryBtnText}>Continue →</Text>
                    </Pressable>
                  </View>
                </View>
              </>
            )}

            {step === 3 && (
              <>
                <Text style={styles.title}>How {displayName} judges &amp; writes</Text>
                <Text style={styles.subtitle}>
                  Set your default ranking lens and message voice. {displayName} keeps refining silently as you use it.
                </Text>

                <View style={styles.card}>
                  <Text style={styles.label}>How to weigh evidence</Text>
                  <View style={styles.pillsWrap}>
                    {BIASES.map(b => (
                      <Pressable
                        key={b.id}
                        onPress={() => { tapHaptic(); setBias(b.id); }}
                        style={[styles.chipBtn, bias === b.id && styles.chipBtnActive]}
                      >
                        <Text style={[styles.chipText, bias === b.id && styles.chipTextActive]}>{b.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={[styles.label, { marginTop: 8 }]}>Message voice</Text>
                  <View style={styles.pillsWrap}>
                    {TONES.map(t => (
                      <Pressable
                        key={t}
                        onPress={() => { tapHaptic(); setTone(t); }}
                        style={[styles.chipBtn, tone === t && styles.chipBtnActive]}
                      >
                        <Text style={[styles.chipText, tone === t && styles.chipTextActive]}>{t}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.cardFoot}>
                    <Pressable onPress={() => { tapHaptic(); setStep(2); }} style={styles.ghostBtn}>
                      <Text style={styles.ghostBtnText}>← Back</Text>
                    </Pressable>
                    <Pressable onPress={() => finish(false)} style={styles.primaryBtn}>
                      <Text style={styles.primaryBtnText}>Meet {displayName} →</Text>
                    </Pressable>
                  </View>
                </View>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safe: { flex: 1 },
  topbar: {
    height: 54,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: Colors.verified,
  },
  brandName: { fontSize: 15, fontWeight: '600', color: Colors.inkPrimary },
  brandSub: { fontSize: 14, color: Colors.inkTertiary },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  mascotWrap: { alignItems: 'center', marginBottom: -4 },
  mascotImg: { width: 88, height: 88 },
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dotsRow: { flexDirection: 'row', gap: 6 },
  dot: { width: 28, height: 4, borderRadius: 99, backgroundColor: 'rgba(22, 50, 79, 0.14)' },
  dotDone: { backgroundColor: Colors.navy },
  stepLabel: { fontSize: 12, color: Colors.inkTertiary },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: Colors.inkPrimary,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: Colors.inkSecondary,
    marginBottom: 6,
  },
  card: {
    backgroundColor: Colors.surfacePure,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 20,
    gap: 12,
    ...Shadows.composer,
  },
  label: { fontSize: 13, fontWeight: '600', color: Colors.inkPrimary },
  input: {
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: Colors.inkPrimary,
  },
  nameInput: { fontSize: 17, fontWeight: '600', height: 50 },
  goalInput: { minHeight: 74, textAlignVertical: 'top' },
  pillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surfaceSubtle,
  },
  presetBtnActive: { backgroundColor: Colors.navy },
  presetText: { fontSize: 12.5, fontWeight: '500', color: Colors.inkSecondary },
  presetTextActive: { color: '#FFFFFF' },
  chipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSubtle,
  },
  chipBtnActive: { backgroundColor: Colors.navy },
  chipText: { fontSize: 13, fontWeight: '500', color: Colors.inkPrimary },
  chipTextActive: { color: '#FFFFFF' },
  cardFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.hairline,
  },
  ghostBtn: { paddingVertical: 8, paddingHorizontal: 4 },
  ghostBtnText: { fontSize: 13.5, color: Colors.inkSecondary, fontWeight: '500' },
  primaryBtn: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: Radii.pill,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
