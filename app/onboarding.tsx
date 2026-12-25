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
  ChevronDown,
  ChevronUp,
  Cpu,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../src/theme/tokens';
import { useTwin } from '../src/store/TwinContext';
import {
  DIRECT_LLM_PRESETS,
  hasDirectLlmConfigured,
  testDirectLlmConnection,
} from '../src/services/directLlm';
import { ByokProvider } from '../src/types/twin';

const TWIN_NAME_PRESETS = ['Nora', 'Atlas', 'Sora'];

const QUICK_MODEL_PROVIDERS: { id: Exclude<ByokProvider, 'auto'>; label: string }[] = [
  { id: 'openai', label: 'OpenAI' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'huggingface', label: 'HuggingFace' },
];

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
    accountServerUrl,
    accountConfig,
    updateAccountServerUrl,
    byokConfig,
    updateByokConfig,
    vaultIdentity,
    requestEmailCode,
    verifyEmailSession,
    startStandaloneSession,
    saveTwinName,
  } = useTwin();

  const [step, setStep] = useState<1 | 2 | 3>(() =>
    authSession?.verified && !authSession?.twinNamed ? 2 : 1,
  );

  // Step 1 — Standalone-First Local Nostr Identity + Optional Collapsible Server Email OTP & Account Bridge (:8780)
  const [handleOrEmail, setHandleOrEmail] = useState(authSession?.email || '');
  const [serverOtpOpen, setServerOtpOpen] = useState(false);
  const [accountServerDraft, setAccountServerDraft] = useState(accountServerUrl || '');
  const [probingAccountServer, setProbingAccountServer] = useState(false);
  const [accountBridgeStatus, setAccountBridgeStatus] = useState('');
  const [accountBridgeOk, setAccountBridgeOk] = useState(false);
  const [email, setEmail] = useState(authSession?.email || '');
  const [codeSent, setCodeSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState<string>('');
  const [code, setCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Step 2 — Name Your 1:1 Twin
  const [twinName, setTwinName] = useState(authSession?.twinName || mind.twinName || 'Nora');
  const [savingTwin, setSavingTwin] = useState(false);
  const [step2Error, setStep2Error] = useState('');

  // Step 3 — Optional Quick Paste Model API Key
  const [quickProvider, setQuickProvider] = useState<Exclude<ByokProvider, 'auto'>>(
    byokConfig.provider === 'auto' ? 'openai' : byokConfig.provider,
  );
  const [quickApiKey, setQuickApiKey] = useState(byokConfig.apiKey || '');
  const [testingKey, setTestingKey] = useState(false);
  const [keyError, setKeyError] = useState('');

  useEffect(() => {
    if (authSession?.verified && !authSession?.twinNamed) {
      setHandleOrEmail(authSession.email || '');
      setEmail(authSession.email || '');
      setStep(2);
    }
  }, [authSession?.email, authSession?.twinNamed, authSession?.verified]);

  const displayName = twinName.trim() || 'Nora';
  const isStandaloneSession = !authSession || authSession.source === 'standalone';
  const displayIdentity = (authSession?.email || handleOrEmail || email || '').trim();
  const nameplateSubtitle = isStandaloneSession
    ? displayIdentity
      ? `${displayIdentity} · Local Nostr Identity`
      : `Local Nostr Identity · ${vaultIdentity.npub.slice(0, 16)}…`
    : `Paired with ${displayIdentity}`;

  const tapHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  useEffect(() => {
    setAccountServerDraft(accountServerUrl || '');
  }, [accountServerUrl]);

  const handleProbeAccountBridge = async () => {
    tapHaptic();
    setProbingAccountServer(true);
    setAccountBridgeStatus('');
    try {
      const res = await updateAccountServerUrl(accountServerDraft);
      if (res.ok && res.config.ready) {
        setAccountBridgeOk(true);
        setAccountBridgeStatus(
          `Privy Ready · ${res.config.appId ? res.config.appId.slice(0, 14) : 'Connected'}`,
        );
      } else if (res.ok) {
        setAccountBridgeOk(false);
        setAccountBridgeStatus('Reachable · Privy App ID not configured');
      } else {
        setAccountBridgeOk(false);
        setAccountBridgeStatus(res.error || 'Not configured');
      }
    } finally {
      setProbingAccountServer(false);
    }
  };

  const handleStartStandalone = async () => {
    setErrorMsg('');
    setStep2Error('');
    tapHaptic();
    await startStandaloneSession(handleOrEmail.trim());
    setStep(2);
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

  const handleSaveTwin = async () => {
    if (savingTwin) return;
    setStep2Error('');
    tapHaptic();
    setSavingTwin(true);
    try {
      const res = await saveTwinName(displayName);
      if (!res.ok) {
        setStep2Error(res.message || 'Could not save Twin name. Please retry.');
        return;
      }
      if (hasDirectLlmConfigured(byokConfig)) {
        router.replace('/(tabs)');
      } else {
        setStep(3);
      }
    } finally {
      setSavingTwin(false);
    }
  };

  const handleTestKeyAndEnter = async () => {
    setKeyError('');
    const cleanKey = quickApiKey.trim();
    if (!cleanKey && quickProvider !== 'ollama') {
      setKeyError('Paste your API key or tap "Skip for now" to explore first.');
      return;
    }
    tapHaptic();
    const preset = DIRECT_LLM_PRESETS[quickProvider];
    const nextCfg = {
      provider: quickProvider,
      apiKey: cleanKey,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    };
    updateByokConfig(nextCfg);
    setTestingKey(true);
    try {
      const probe = await testDirectLlmConnection(nextCfg);
      if (!probe.ok) {
        setKeyError(probe.detail);
        return;
      }
      router.replace('/(tabs)');
    } finally {
      setTestingKey(false);
    }
  };

  const handleSkipApiKey = () => {
    tapHaptic();
    router.replace('/(tabs)');
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe}>
        {/* Minimal Ceramic Top Bar */}
        <View style={styles.topbar}>
          <View style={styles.brandRow}>
            <Text style={styles.brandTitle}>LokaChat</Text>
            <View style={styles.statusChip}>
              <View style={styles.liveDot} />
              <Text style={styles.statusChipText}>
                {apiOnline ? 'Server Live' : 'Standalone'}
              </Text>
            </View>
          </View>
          <Text style={styles.stepBadge}>Step {step} of 3</Text>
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
            {/* 3-Bar Ceramic Progress Indicator */}
            <View style={styles.progressTrackRow}>
              <View style={[styles.progressBar, styles.progressBarActive]} />
              <View style={[styles.progressBar, step >= 2 && styles.progressBarActive]} />
              <View style={[styles.progressBar, step === 3 && styles.progressBarActive]} />
            </View>

            {/* ==================== STEP 1: STANDALONE-FIRST IDENTITY ==================== */}
            {step === 1 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.eyebrow}>STEP 1 · SOVEREIGN IDENTITY</Text>
                  <Text style={styles.title}>Create your 1:1 Twin</Text>
                  <Text style={styles.subtitle}>
                    Runs 100% standalone on your phone with a real BIP-340 Nostr secp256k1 keypair
                    and direct model APIs—no backend server required.
                  </Text>
                </View>

                {/* Primary Zero-Friction Standalone Card */}
                <View style={styles.card}>
                  <View style={styles.standaloneBadgeRow}>
                    <ShieldCheck color={Colors.signalLive} size={14} strokeWidth={2.2} />
                    <Text style={styles.standaloneBadgeText}>
                      LOCAL NOSTR IDENTITY · {vaultIdentity.npub.slice(0, 18)}…
                    </Text>
                  </View>

                  <Text style={styles.fieldLabel}>DISPLAY NAME OR EMAIL (OPTIONAL)</Text>
                  <View style={styles.inputRow}>
                    <User color={Colors.inkTertiary} size={16} strokeWidth={1.9} />
                    <TextInput
                      value={handleOrEmail}
                      onChangeText={setHandleOrEmail}
                      placeholder="e.g. Alex Chen or you@company.com"
                      placeholderTextColor={Colors.inkTertiary}
                      autoCapitalize="words"
                      autoCorrect={false}
                      returnKeyType="go"
                      onSubmitEditing={handleStartStandalone}
                      style={styles.textInput}
                    />
                  </View>

                  <Pressable
                    onPress={handleStartStandalone}
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
                  >
                    <Text style={styles.primaryBtnText}>Continue · Local Nostr Identity</Text>
                    <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                  </Pressable>
                </View>

                {/* Collapsible Secondary Option: Self-Hosted Loka Server Email OTP */}
                <View style={styles.serverToggleCard}>
                  <Pressable
                    onPress={() => {
                      tapHaptic();
                      setServerOtpOpen(prev => !prev);
                      setErrorMsg('');
                    }}
                    style={styles.serverToggleHeader}
                  >
                    <View style={styles.serverToggleLeft}>
                      <Mail color={Colors.inkSecondary} size={14} strokeWidth={2} />
                      <Text style={styles.serverToggleTitle}>
                        Connect to Loka Server (Email OTP)
                      </Text>
                    </View>
                    {serverOtpOpen ? (
                      <ChevronUp color={Colors.inkTertiary} size={16} strokeWidth={2} />
                    ) : (
                      <ChevronDown color={Colors.inkTertiary} size={16} strokeWidth={2} />
                    )}
                  </Pressable>

                  {serverOtpOpen ? (
                    <View style={styles.serverOtpBody}>
                      <Text style={styles.serverOtpHint}>
                        Only needed if you are syncing with a self-hosted Loka Server (:8000) or
                        Account Server / Privy Bridge (:8780).
                      </Text>

                      <Text style={styles.fieldLabel}>ACCOUNT SERVER (:8780 / PRIVY)</Text>
                      <View style={styles.inputRow}>
                        <KeyRound color={Colors.inkTertiary} size={15} strokeWidth={1.9} />
                        <TextInput
                          value={accountServerDraft}
                          onChangeText={setAccountServerDraft}
                          placeholder="Optional: http://127.0.0.1:8780"
                          placeholderTextColor={Colors.inkTertiary}
                          autoCapitalize="none"
                          autoCorrect={false}
                          style={styles.textInput}
                        />
                      </View>

                      <Pressable
                        onPress={handleProbeAccountBridge}
                        disabled={probingAccountServer}
                        style={({ pressed }) => [styles.ceramicBtn, pressed && styles.btnPressed]}
                      >
                        {probingAccountServer ? (
                          <ActivityIndicator size="small" color={Colors.inkPrimary} />
                        ) : (
                          <ShieldCheck color={Colors.inkPrimary} size={14} strokeWidth={2} />
                        )}
                        <Text style={styles.ceramicBtnText}>
                          {probingAccountServer ? 'Probing /api/config…' : 'Probe /api/config'}
                        </Text>
                      </Pressable>

                      {accountBridgeStatus || accountConfig?.ready ? (
                        <View
                          style={[
                            styles.deliveryStatusBadge,
                            accountBridgeOk || accountConfig?.ready
                              ? styles.deliveryBadgeLive
                              : styles.deliveryBadgeDev,
                          ]}
                        >
                          <Text
                            style={[
                              styles.deliveryStatusBadgeText,
                              (accountBridgeOk || accountConfig?.ready) &&
                                styles.deliveryStatusBadgeTextLive,
                            ]}
                          >
                            {accountBridgeStatus ||
                              (accountConfig?.ready
                                ? `Privy Ready · ${accountConfig.appId.slice(0, 14)}`
                                : 'Not Configured')}
                          </Text>
                        </View>
                      ) : null}

                      <Text style={styles.fieldLabel}>LOKA PLATFORM EMAIL OTP</Text>
                      <View style={styles.inputRow}>
                        <Mail color={Colors.inkTertiary} size={15} strokeWidth={1.9} />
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
                        style={({ pressed }) => [styles.ceramicBtn, pressed && styles.btnPressed]}
                      >
                        {sendingCode ? (
                          <ActivityIndicator size="small" color={Colors.inkPrimary} />
                        ) : (
                          <Mail color={Colors.inkPrimary} size={14} strokeWidth={2} />
                        )}
                        <Text style={styles.ceramicBtnText}>
                          {sendingCode ? 'Sending Code…' : codeSent ? 'Resend Code' : 'Send Code'}
                        </Text>
                      </Pressable>

                      {statusNote ? (
                        <View style={styles.deliveryStatusRow}>
                          <View
                            style={[
                              styles.deliveryStatusBadge,
                              deliveryStatus === 'sent_via_resend' ||
                              deliveryStatus === 'sent_via_smtp'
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

                      {codeSent && devCode ? (
                        <Pressable
                          onPress={handleFillDevCode}
                          style={({ pressed }) => [
                            styles.devCodeBanner,
                            pressed && styles.btnPressed,
                          ]}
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
                          <View style={styles.inputRow}>
                            <KeyRound color={Colors.inkTertiary} size={15} strokeWidth={1.9} />
                            <TextInput
                              value={code}
                              onChangeText={val => {
                                setCode(val.replace(/[^0-9]/g, '').slice(0, 6));
                                setErrorMsg('');
                              }}
                              placeholder="Enter 6-digit code"
                              placeholderTextColor={Colors.inkTertiary}
                              keyboardType="number-pad"
                              returnKeyType="go"
                              onSubmitEditing={handleVerify}
                              style={[styles.textInput, styles.codeInput]}
                            />
                          </View>

                          <Pressable
                            onPress={handleVerify}
                            disabled={verifying}
                            style={({ pressed }) => [
                              styles.primaryBtn,
                              pressed && styles.btnPressed,
                            ]}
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
                    </View>
                  ) : null}
                </View>

                <View style={styles.securityNote}>
                  <ShieldCheck color={Colors.signalLive} size={14} strokeWidth={2} />
                  <Text style={styles.securityNoteText}>
                    BIP-340 Schnorr secp256k1 · Epoch #{vaultIdentity.keyEpoch} ·{' '}
                    {vaultIdentity.cipherName}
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
                          <Text style={styles.primaryBtnText}>Continue with {displayName}</Text>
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

            {/* ==================== STEP 3: QUICK MODEL API KEY (OPTIONAL) ==================== */}
            {step === 3 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.eyebrow}>STEP 3 · CONNECT LIVE MODEL (OPTIONAL)</Text>
                  <Text style={styles.title}>Paste a Model API key</Text>
                  <Text style={styles.subtitle}>
                    Plug in any LLM API key to activate real live voice roundtables with 46 GitHub
                    Agents &amp; Legends immediately—or skip and add it later in Twin Hub.
                  </Text>
                </View>

                <View style={styles.card}>
                  <Text style={styles.fieldLabel}>MODEL PROVIDER</Text>
                  <View style={styles.providerGrid}>
                    {QUICK_MODEL_PROVIDERS.map(p => {
                      const active = quickProvider === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => {
                            tapHaptic();
                            setQuickProvider(p.id);
                            setKeyError('');
                          }}
                          style={[styles.providerChip, active && styles.providerChipActive]}
                        >
                          <Text
                            style={[
                              styles.providerChipText,
                              active && styles.providerChipTextActive,
                            ]}
                          >
                            {p.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.fieldLabel}>API KEY (STORED ON-DEVICE ONLY)</Text>
                  <View style={styles.inputRow}>
                    <Cpu color={Colors.inkTertiary} size={16} strokeWidth={1.9} />
                    <TextInput
                      value={quickApiKey}
                      onChangeText={val => {
                        setQuickApiKey(val);
                        setKeyError('');
                      }}
                      placeholder={DIRECT_LLM_PRESETS[quickProvider].keyPlaceholder}
                      placeholderTextColor={Colors.inkTertiary}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.textInput}
                    />
                  </View>

                  {keyError ? (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorText}>{keyError}</Text>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={handleTestKeyAndEnter}
                    disabled={testingKey}
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
                  >
                    {testingKey ? (
                      <ActivityIndicator size="small" color={Colors.ctaInk} />
                    ) : (
                      <>
                        <Text style={styles.primaryBtnText}>Test &amp; Enter Studio</Text>
                        <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                      </>
                    )}
                  </Pressable>

                  <Pressable
                    onPress={handleSkipApiKey}
                    style={({ pressed }) => [styles.ceramicBtn, pressed && styles.btnPressed]}
                  >
                    <Text style={styles.ceramicBtnText}>Skip for now · Enter Broadcast Studio</Text>
                  </Pressable>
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
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: Colors.inkSecondary,
  },
  card: {
    padding: 18,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 12,
    ...Shadows.card,
  },
  standaloneBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  standaloneBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: Colors.signalLive,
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
    height: 46,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    color: Colors.inkPrimary,
  },
  codeInput: {
    letterSpacing: 3,
    fontWeight: '700',
  },
  twinNameInput: {
    fontSize: 16,
    fontWeight: '600',
  },
  primaryBtn: {
    height: 48,
    paddingHorizontal: 18,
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
    paddingHorizontal: 16,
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
  serverToggleCard: {
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    overflow: 'hidden',
  },
  serverToggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  serverToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  serverToggleTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  serverOtpBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    paddingTop: 12,
  },
  serverOtpHint: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkTertiary,
  },
  deliveryStatusRow: {
    gap: 6,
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
    lineHeight: 17,
    color: Colors.inkSecondary,
  },
  devCodeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  devCodeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  devCodeText: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
  },
  devCodeStrong: {
    fontWeight: '700',
    color: Colors.inkPrimary,
    letterSpacing: 1.5,
  },
  devFillPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  devFillPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  verifyBlock: {
    gap: 10,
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
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
  },
  securityNoteText: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
  },
  nameplateCard: {
    padding: 18,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 14,
    ...Shadows.card,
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
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  nameplateBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: Colors.signalLive,
  },
  nameplateEpoch: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkTertiary,
  },
  nameplateBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  monogramRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  monogramText: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.ctaInk,
    letterSpacing: -0.5,
  },
  nameplateMeta: {
    flex: 1,
    gap: 2,
  },
  nameplateName: {
    fontSize: 20,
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
  providerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  providerChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  providerChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  providerChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  providerChipTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
});
