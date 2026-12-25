import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../src/theme/tokens';
import { useTwin } from '../src/store/TwinContext';

const TWIN_NAME_PRESETS = ['Nora', 'Atlas', 'Sora'];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NO';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function OnboardingScreen() {
  const router = useRouter();
  const {
    authSession,
    mind,
    apiOnline,
    vaultIdentity,
    requestEmailCode,
    verifyEmailSession,
    startStandaloneSession,
    saveTwinName,
  } = useTwin();

  const [step, setStep] = useState<1 | 2>(() =>
    authSession?.verified && !authSession?.twinNamed ? 2 : 1,
  );

  // Step 1 — Email Verification State (100% real backend OTP — zero fake offline sessions)
  const [email, setEmail] = useState(authSession?.email || '');
  const [codeSent, setCodeSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState<string>('');
  const [code, setCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Step 2 — Name Your 1:1 Twin State
  const [twinName, setTwinName] = useState(authSession?.twinName || mind.twinName || 'Nora');
  const [savingTwin, setSavingTwin] = useState(false);
  const [step2Error, setStep2Error] = useState('');

  useEffect(() => {
    if (authSession?.verified && !authSession?.twinNamed) {
      setEmail(authSession.email);
      setStep(2);
    }
  }, [authSession?.email, authSession?.twinNamed, authSession?.verified]);

  const displayName = twinName.trim() || 'Nora';
  const isStandaloneSession = authSession?.source === 'standalone';
  const displayEmail = (authSession?.email || email || '').trim().toLowerCase();
  const nameplateSubtitle = isStandaloneSession
    ? `Local Nostr Identity · Standalone (${vaultIdentity.npub.slice(0, 14)}…)`
    : displayEmail
      ? `Paired with ${displayEmail}`
      : 'Local Nostr Identity · Standalone';

  const tapHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const handleSendCode = async () => {
    setErrorMsg('');
    setStatusNote('');
    setDeliveryStatus('');
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    tapHaptic();
    setSendingCode(true);
    try {
      const res = await requestEmailCode(trimmed);
      setDeliveryStatus(res.deliveryStatus);
      if (!res.ok) {
        setCodeSent(false);
        setDevCode('');
        setErrorMsg(res.message);
        return;
      }
      setCodeSent(true);
      setDevCode(res.devCode || '');
      setStatusNote(res.message);
    } finally {
      setSendingCode(false);
    }
  };

  const handleFillDevCode = () => {
    if (!devCode) return;
    tapHaptic();
    setCode(devCode);
    setErrorMsg('');
  };

  const handleVerify = async () => {
    setErrorMsg('');
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('Enter the 6-digit verification code.');
      return;
    }
    tapHaptic();
    setVerifying(true);
    try {
      const res = await verifyEmailSession(email, cleanCode);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      if (res.session?.twinName) {
        setTwinName(res.session.twinName);
      }
      setStep(2);
    } finally {
      setVerifying(false);
    }
  };

  const handleStartStandalone = async () => {
    setErrorMsg('');
    setStep2Error('');
    tapHaptic();
    await startStandaloneSession(email);
    setStep(2);
  };

  const handleSaveTwin = async () => {
    if (savingTwin) return;
    setStep2Error('');
    tapHaptic();
    setSavingTwin(true);
    try {
      const res = await saveTwinName(displayName);
      if (!res.ok) {
        setStep2Error(res.message || 'Could not save Twin name to backend. Please retry.');
        return;
      }
      router.replace('/(tabs)');
    } finally {
      setSavingTwin(false);
    }
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe}>
        {/* Minimal Ceramic Top Bar */}
        <View style={styles.topbar}>
          <View style={styles.brandRow}>
            <Text style={styles.brandTitle}>LokaChat</Text>
            <View style={styles.statusChip}>
              <View style={[styles.liveDot, !apiOnline && styles.liveDotMuted]} />
              <Text style={styles.statusChipText}>
                {apiOnline ? 'API Live' : 'Standalone Ready'}
              </Text>
            </View>
          </View>
          <Text style={styles.stepBadge}>Step {step} of 2</Text>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* 2-Bar Ceramic Progress Indicator */}
            <View style={styles.progressTrackRow}>
              <View style={[styles.progressBar, styles.progressBarActive]} />
              <View style={[styles.progressBar, step === 2 && styles.progressBarActive]} />
            </View>

            {/* ==================== STEP 1: SIGN IN / REGISTER ==================== */}
            {step === 1 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.eyebrow}>STEP 1 · SIGN IN / REGISTER</Text>
                  <Text style={styles.title}>Verify your email</Text>
                  <Text style={styles.subtitle}>
                    Sign in or create your LokaChat identity. Your sovereign Nostr keypair is
                    generated on-device.
                  </Text>
                </View>

                <View style={styles.card}>
                  <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
                  <View style={styles.inputRow}>
                    <Mail color={Colors.inkTertiary} size={16} strokeWidth={1.9} />
                    <TextInput
                      value={email}
                      onChangeText={val => {
                        setEmail(val);
                        setErrorMsg('');
                      }}
                      placeholder="you@company.com"
                      placeholderTextColor={Colors.inkTertiary}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={handleSendCode}
                      style={styles.textInput}
                    />
                  </View>

                  <Pressable
                    onPress={handleSendCode}
                    disabled={sendingCode}
                    style={({ pressed }) => [
                      codeSent ? styles.ceramicBtn : styles.primaryBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    {sendingCode ? (
                      <ActivityIndicator
                        size="small"
                        color={codeSent ? Colors.inkPrimary : Colors.ctaInk}
                      />
                    ) : (
                      <Mail
                        color={codeSent ? Colors.inkPrimary : Colors.ctaInk}
                        size={15}
                        strokeWidth={2}
                      />
                    )}
                    <Text style={codeSent ? styles.ceramicBtnText : styles.primaryBtnText}>
                      {sendingCode
                        ? 'Sending Code…'
                        : codeSent
                          ? 'Resend Code'
                          : 'Send Code'}
                    </Text>
                  </Pressable>

                  {statusNote ? (
                    <View style={styles.deliveryStatusRow}>
                      <View
                        style={[
                          styles.deliveryStatusBadge,
                          deliveryStatus === 'sent_via_resend' || deliveryStatus === 'sent_via_smtp'
                            ? styles.deliveryBadgeLive
                            : styles.deliveryBadgeDev,
                        ]}
                      >
                        <Text
                          style={[
                            styles.deliveryStatusBadgeText,
                            (deliveryStatus === 'sent_via_resend' ||
                              deliveryStatus === 'sent_via_smtp') &&
                              styles.deliveryStatusBadgeTextLive,
                          ]}
                        >
                          {deliveryStatus === 'sent_via_resend'
                            ? 'SENT VIA RESEND'
                            : deliveryStatus === 'sent_via_smtp'
                              ? 'SENT VIA SMTP'
                              : 'DEV MODE · NO EMAIL PROVIDER'}
                        </Text>
                      </View>
                      <Text style={styles.statusNote}>{statusNote}</Text>
                    </View>
                  ) : null}

                  {/* One-Tap Dev Code Helper Pill (only when backend honestly returns dev_code) */}
                  {codeSent && devCode ? (
                    <Pressable
                      onPress={handleFillDevCode}
                      style={({ pressed }) => [styles.devCodeBanner, pressed && styles.btnPressed]}
                    >
                      <View style={styles.devCodeLeft}>
                        <Sparkles color={Colors.inkPrimary} size={14} strokeWidth={2} />
                        <Text style={styles.devCodeText}>
                          Dev code: <Text style={styles.devCodeStrong}>{devCode}</Text>
                        </Text>
                      </View>
                      <View style={styles.devFillPill}>
                        <Text style={styles.devFillPillText}>Tap to fill</Text>
                      </View>
                    </Pressable>
                  ) : null}

                  {codeSent ? (
                    <View style={styles.verifyBlock}>
                      <View style={styles.divider} />
                      <Text style={styles.fieldLabel}>6-DIGIT VERIFICATION CODE</Text>
                      <View style={styles.inputRow}>
                        <KeyRound color={Colors.inkTertiary} size={16} strokeWidth={1.9} />
                        <TextInput
                          value={code}
                          onChangeText={val => {
                            setCode(val.replace(/[^0-9a-zA-Z]/g, '').slice(0, 8));
                            setErrorMsg('');
                          }}
                          placeholder="Enter 6-digit code"
                          placeholderTextColor={Colors.inkTertiary}
                          keyboardType="number-pad"
                          autoCapitalize="none"
                          autoCorrect={false}
                          returnKeyType="go"
                          onSubmitEditing={handleVerify}
                          style={[styles.textInput, styles.codeInput]}
                        />
                      </View>

                      <Pressable
                        onPress={handleVerify}
                        disabled={verifying}
                        style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
                      >
                        {verifying ? (
                          <ActivityIndicator size="small" color={Colors.ctaInk} />
                        ) : (
                          <>
                            <Text style={styles.primaryBtnText}>Verify &amp; Continue</Text>
                            <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                          </>
                        )}
                      </Pressable>
                    </View>
                  ) : null}

                  {errorMsg ? (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorText}>{errorMsg}</Text>
                    </View>
                  ) : null}

                  {/* Zero-Block Standalone Entry (Local Nostr Identity — never fabricates OTP) */}
                  <View style={styles.standaloneBlock}>
                    <View style={styles.orRow}>
                      <View style={styles.orLine} />
                      <Text style={styles.orLabel}>OR RUN WITHOUT SERVER</Text>
                      <View style={styles.orLine} />
                    </View>

                    <Pressable
                      onPress={handleStartStandalone}
                      style={({ pressed }) => [styles.ceramicBtn, pressed && styles.btnPressed]}
                    >
                      <ShieldCheck color={Colors.inkPrimary} size={15} strokeWidth={2.1} />
                      <Text style={styles.ceramicBtnText}>
                        Start Standalone (Local Nostr Identity)
                      </Text>
                    </Pressable>

                    <Text style={styles.standaloneHint}>
                      Generates your on-device Nostr keypair immediately. Connect your own LLM API
                      key (OpenAI, OpenRouter, DeepSeek, Anthropic, Gemini, or Ollama) in Twin Hub.
                    </Text>
                  </View>
                </View>

                {/* Sovereign Key Footnote */}
                <View style={styles.securityNote}>
                  <ShieldCheck color={Colors.signalLive} size={14} strokeWidth={2} />
                  <Text style={styles.securityNoteText}>
                    E2EE Identity ready · Epoch #{vaultIdentity.keyEpoch} · {vaultIdentity.cipherName}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* ==================== STEP 2: NAME YOUR 1:1 TWIN ==================== */}
            {step === 2 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.eyebrow}>STEP 2 · NAME YOUR 1:1 TWIN</Text>
                  <Text style={styles.title}>Name your 1:1 Twin</Text>
                  <Text style={styles.subtitle}>
                    This is your 1:1 AI Twin—your personal cognitive counterpart that joins voice
                    roundtables with you and distills your conclusions into permanent memory.
                  </Text>
                </View>

                {/* Pure White Ceramic Twin Nameplate Preview */}
                <View style={styles.nameplateCard}>
                  <View style={styles.nameplateTop}>
                    <View style={styles.nameplateBadge}>
                      <View style={styles.liveDot} />
                      <Text style={styles.nameplateBadgeText}>1:1 AI TWIN · ACTIVE</Text>
                    </View>
                    <Text style={styles.nameplateEpoch}>EPOCH #{vaultIdentity.keyEpoch}</Text>
                  </View>

                  <View style={styles.nameplateBody}>
                    <View style={styles.monogramRing}>
                      <Text style={styles.monogramText}>{initialsOf(displayName)}</Text>
                    </View>
                    <View style={styles.nameplateMeta}>
                      <Text style={styles.nameplateName} numberOfLines={1}>
                        {displayName}
                      </Text>
                      <Text style={styles.nameplateTagline}>This is your 1:1 AI Twin</Text>
                      <Text style={styles.nameplateEmail} numberOfLines={1}>
                        {nameplateSubtitle}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.nameplateFooter}>
                    <CheckCircle2 color={Colors.signalLive} size={13} strokeWidth={2} />
                    <Text style={styles.nameplateFooterText}>
                      Auto-captures your conclusions &amp; twin synthesis from every voice room
                    </Text>
                  </View>
                </View>

                {/* Name Input + Quick Select Presets */}
                <View style={styles.card}>
                  <Text style={styles.fieldLabel}>TWIN NAME</Text>
                  <View style={styles.inputRow}>
                    <Sparkles color={Colors.inkTertiary} size={16} strokeWidth={1.9} />
                    <TextInput
                      value={twinName}
                      onChangeText={setTwinName}
                      placeholder="Nora, Atlas, Sora…"
                      placeholderTextColor={Colors.inkTertiary}
                      maxLength={24}
                      returnKeyType="done"
                      onSubmitEditing={handleSaveTwin}
                      style={[styles.textInput, styles.twinNameInput]}
                    />
                  </View>

                  <View style={styles.presetsRow}>
                    {TWIN_NAME_PRESETS.map(preset => {
                      const active = displayName.toLowerCase() === preset.toLowerCase();
                      return (
                        <Pressable
                          key={preset}
                          onPress={() => {
                            tapHaptic();
                            setTwinName(preset);
                          }}
                          style={({ pressed }) => [
                            styles.presetChip,
                            active && styles.presetChipActive,
                            pressed && styles.btnPressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.presetChipText,
                              active && styles.presetChipTextActive,
                            ]}
                          >
                            {preset}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.step2Actions}>
                    <Pressable
                      onPress={() => {
                        tapHaptic();
                        setStep(1);
                      }}
                      style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
                    >
                      <ArrowLeft color={Colors.inkPrimary} size={15} strokeWidth={2} />
                      <Text style={styles.backBtnText}>Back</Text>
                    </Pressable>

                    <Pressable
                      onPress={handleSaveTwin}
                      disabled={savingTwin}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        styles.flex,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      {savingTwin ? (
                        <ActivityIndicator size="small" color={Colors.ctaInk} />
                      ) : (
                        <>
                          <Text style={styles.primaryBtnText}>Enter with {displayName}</Text>
                          <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                        </>
                      )}
                    </Pressable>
                  </View>
                  {step2Error ? (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorText}>{step2Error}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}
          </ScrollView>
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
  flex: {
    flex: 1,
  },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: Colors.bgChassis,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: Colors.inkPrimary,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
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
  statusChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  stepBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 42,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  progressTrackRow: {
    flexDirection: 'row',
    gap: 8,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(15, 23, 42, 0.10)',
  },
  progressBarActive: {
    backgroundColor: Colors.ctaBg,
  },
  stepWrap: {
    gap: 16,
  },
  headerBlock: {
    gap: 6,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: Colors.inkTertiary,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.7,
    color: Colors.inkPrimary,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: Colors.inkSecondary,
  },
  card: {
    backgroundColor: Colors.bgChassis,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: 20,
    gap: 12,
    ...Shadows.composer,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: Colors.inkTertiary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.inkPrimary,
  },
  codeInput: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 3,
    fontVariant: ['tabular-nums'],
  },
  twinNameInput: {
    fontSize: 17,
    fontWeight: '700',
  },
  primaryBtn: {
    height: 48,
    paddingHorizontal: 20,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.buttonDark,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  ceramicBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.buttonLight,
  },
  ceramicBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  btnPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.985 }],
  },
  deliveryStatusRow: {
    gap: 5,
  },
  deliveryStatusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  deliveryBadgeLive: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  deliveryBadgeDev: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderActive,
  },
  deliveryStatusBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: Colors.inkSecondary,
  },
  deliveryStatusBadgeTextLive: {
    color: Colors.signalLive,
  },
  statusNote: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  devCodeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
    ...Shadows.buttonLight,
  },
  devCodeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  devCodeText: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
    fontWeight: '500',
  },
  devCodeStrong: {
    color: Colors.inkPrimary,
    fontWeight: '700',
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
  },
  devFillPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  devFillPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  verifyBlock: {
    gap: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderSubtle,
    marginVertical: 2,
  },
  errorBox: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  securityNoteText: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
    fontWeight: '500',
  },
  nameplateCard: {
    backgroundColor: Colors.bgChassis,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    padding: 18,
    gap: 14,
    ...Shadows.composer,
  },
  nameplateTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nameplateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  nameplateBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: Colors.signalLive,
  },
  nameplateEpoch: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: Colors.inkTertiary,
  },
  nameplateBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  monogramRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1.5,
    borderColor: Colors.inkPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonLight,
  },
  monogramText: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: Colors.inkPrimary,
  },
  nameplateMeta: {
    flex: 1,
    gap: 2,
  },
  nameplateName: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: Colors.inkPrimary,
  },
  nameplateTagline: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  nameplateEmail: {
    fontSize: 12,
    color: Colors.inkTertiary,
  },
  nameplateFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  nameplateFooterText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkSecondary,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    flex: 1,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonLight,
  },
  presetChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  presetChipText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  presetChipTextActive: {
    color: Colors.ctaInk,
  },
  step2Actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  backBtn: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...Shadows.buttonLight,
  },
  backBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  standaloneBlock: {
    marginTop: 6,
    gap: 10,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.borderSubtle,
  },
  orLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkTertiary,
  },
  standaloneHint: {
    fontSize: 11.5,
    lineHeight: 16.5,
    color: Colors.inkSecondary,
    textAlign: 'center',
  },
});
