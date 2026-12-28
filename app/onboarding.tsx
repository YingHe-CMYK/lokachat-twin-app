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
  Cpu,
  KeyRound,
  Mail,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../src/theme/tokens';
import { useTwin } from '../src/store/TwinContext';
import {
  DIRECT_LLM_PRESETS,
  hasDirectLlmConfigured,
  testDirectLlmConnection,
} from '../src/services/directLlm';
import { maskPhoneNumber } from '../src/services/platformApi';
import { ByokProvider } from '../src/types/twin';

const TWIN_NAME_PRESETS = ['Nora', 'Atlas', 'Sora'];

const COUNTRY_CODES: Array<{ code: string; label: string }> = [
  { code: '+1', label: 'US/CA +1' },
  { code: '+86', label: 'CN +86' },
  { code: '+82', label: 'KR +82' },
  { code: '+852', label: 'HK +852' },
  { code: '+65', label: 'SG +65' },
  { code: '+44', label: 'UK +44' },
  { code: '+81', label: 'JP +81' },
];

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
    byokConfig,
    updateByokConfig,
    vaultIdentity,
    requestSmsCode,
    verifySmsSession,
    saveTwinName,
  } = useTwin();

  const hasVerifiedStep1 = Boolean(
    authSession?.verified && authSession?.email?.trim() && authSession?.phoneVerified,
  );

  const [step, setStep] = useState<1 | 2 | 3>(() =>
    hasVerifiedStep1 && !authSession?.twinNamed ? 2 : 1,
  );

  // Step 1 — Mandatory Email + Mobile Phone SMS Verification
  const [email, setEmail] = useState(authSession?.email || '');
  const [countryCode, setCountryCode] = useState('+1');
  const [phoneDigits, setPhoneDigits] = useState(() => {
    const existing = authSession?.phone || '';
    return existing.replace(/^\+\d{1,3}/, '').replace(/[^0-9]/g, '');
  });
  const [codeSent, setCodeSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devCode, setDevCode] = useState('');
  const [maskedPhoneDisplay, setMaskedPhoneDisplay] = useState('');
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

  // Step 3 — Optional Model API Key
  const [quickProvider, setQuickProvider] = useState<Exclude<ByokProvider, 'auto'>>(
    byokConfig.provider === 'auto' ? 'openai' : byokConfig.provider,
  );
  const [quickApiKey, setQuickApiKey] = useState(byokConfig.apiKey || '');
  const [testingKey, setTestingKey] = useState(false);
  const [keyError, setKeyError] = useState('');

  useEffect(() => {
    if (hasVerifiedStep1 && !authSession?.twinNamed && step === 1) {
      setEmail(authSession?.email || '');
      if (authSession?.phone) {
        setMaskedPhoneDisplay(maskPhoneNumber(authSession.phone, countryCode));
      }
      setStep(2);
    }
  }, [authSession?.email, authSession?.phone, authSession?.twinNamed, countryCode, hasVerifiedStep1, step]);

  // 60-second SMS resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const displayName = twinName.trim() || 'Nora';
  const verifiedEmailDisplay = (authSession?.email || email || '').trim();
  const verifiedPhoneDisplay =
    maskedPhoneDisplay ||
    (authSession?.phone ? maskPhoneNumber(authSession.phone, countryCode) : '');

  const tapHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const handleSendSmsCode = async () => {
    if (sendingCode || resendCooldown > 0) return;
    setErrorMsg('');
    setStatusNote('');
    setDeliveryStatus('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address (e.g. you@company.com).');
      return;
    }

    const digits = phoneDigits.replace(/[^0-9]/g, '');
    if (digits.length < 6 || digits.length > 15) {
      setErrorMsg('Please enter a valid mobile phone number (6–15 digits).');
      return;
    }

    tapHaptic();
    setSendingCode(true);
    try {
      const res = await requestSmsCode(trimmedEmail, digits, countryCode);
      setDeliveryStatus(res.deliveryStatus);
      setMaskedPhoneDisplay(res.maskedPhone);

      if (!res.ok) {
        setCodeSent(false);
        setDevCode('');
        setErrorMsg(res.message);
        return;
      }

      setCodeSent(true);
      setDevCode(res.devCode || '');
      setStatusNote(res.message);
      setResendCooldown(res.cooldownSec || 60);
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

  const handleVerifySms = async () => {
    if (verifying) return;
    setErrorMsg('');

    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('Enter the 6-digit SMS verification code.');
      return;
    }

    tapHaptic();
    setVerifying(true);
    try {
      const res = await verifySmsSession(email.trim(), phoneDigits.trim(), cleanCode, countryCode);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      if (res.session?.twinName) {
        setTwinName(res.session.twinName);
      }
      if (res.session?.phone) {
        setMaskedPhoneDisplay(maskPhoneNumber(res.session.phone, countryCode));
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

  const isLiveCarrierSms = deliveryStatus === 'sent';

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

            {/* ==================== STEP 1: MANDATORY EMAIL + PHONE SMS VERIFICATION ==================== */}
            {step === 1 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.eyebrow}>STEP 1 · EMAIL &amp; SMS REGISTRATION</Text>
                  <Text style={styles.title}>Verify your account</Text>
                  <Text style={styles.subtitle}>
                    Submit your email and verify your mobile phone via SMS to activate your 1:1 AI
                    Twin and 100x Open-Web Superconnector.
                  </Text>
                </View>

                <View style={styles.card}>
                  {/* Required Email Field */}
                  <Text style={styles.fieldLabel}>WORK OR PERSONAL EMAIL *</Text>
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
                      textContentType="emailAddress"
                      returnKeyType="next"
                      style={styles.textInput}
                    />
                  </View>

                  {/* Country Code Selector Pills */}
                  <Text style={styles.fieldLabel}>MOBILE PHONE (SMS VERIFICATION) *</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.countryPillsRow}
                  >
                    {COUNTRY_CODES.map(item => {
                      const active = countryCode === item.code;
                      return (
                        <Pressable
                          key={item.code}
                          onPress={() => {
                            tapHaptic();
                            setCountryCode(item.code);
                            setErrorMsg('');
                          }}
                          style={({ pressed }) => [
                            styles.countryPill,
                            active && styles.countryPillActive,
                            pressed && styles.btnPressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.countryPillText,
                              active && styles.countryPillTextActive,
                            ]}
                          >
                            {item.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* Mobile Phone Input */}
                  <View style={styles.inputRow}>
                    <Smartphone color={Colors.inkTertiary} size={16} strokeWidth={1.9} />
                    <Text style={styles.ccPrefixText}>{countryCode}</Text>
                    <View style={styles.ccDivider} />
                    <TextInput
                      value={phoneDigits}
                      onChangeText={val => {
                        setPhoneDigits(val.replace(/[^0-9\s-]/g, '').slice(0, 18));
                        setErrorMsg('');
                      }}
                      placeholder={countryCode === '+86' ? '138 0013 8000' : '415 555 0199'}
                      placeholderTextColor={Colors.inkTertiary}
                      keyboardType="phone-pad"
                      textContentType="telephoneNumber"
                      returnKeyType="done"
                      onSubmitEditing={handleSendSmsCode}
                      style={styles.textInput}
                    />
                  </View>

                  {/* Primary Obsidian Send SMS Verification Code CTA */}
                  <Pressable
                    onPress={handleSendSmsCode}
                    disabled={sendingCode || resendCooldown > 0}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      (sendingCode || resendCooldown > 0) && styles.btnDisabled,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    {sendingCode ? (
                      <ActivityIndicator size="small" color={Colors.ctaInk} />
                    ) : (
                      <MessageSquare color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {sendingCode
                        ? 'Sending SMS Code…'
                        : resendCooldown > 0
                          ? `Resend SMS in ${resendCooldown}s`
                          : codeSent
                            ? 'Resend SMS Verification Code'
                            : 'Send SMS Verification Code'}
                    </Text>
                  </Pressable>

                  {/* Honest SMS Delivery Status Card */}
                  {statusNote ? (
                    <View
                      style={[
                        styles.deliveryCard,
                        isLiveCarrierSms ? styles.deliveryCardLive : styles.deliveryCardDev,
                      ]}
                    >
                      <View style={styles.deliveryStatusHeader}>
                        <View
                          style={[
                            styles.deliveryStatusBadge,
                            isLiveCarrierSms ? styles.deliveryBadgeLive : styles.deliveryBadgeDev,
                          ]}
                        >
                          <Text
                            style={[
                              styles.deliveryStatusBadgeText,
                              isLiveCarrierSms && styles.deliveryStatusBadgeTextLive,
                            ]}
                          >
                            {isLiveCarrierSms
                              ? 'LIVE SMS SENT'
                              : deliveryStatus === 'dev_fallback'
                                ? 'DEV SMS FALLBACK · NO CARRIER'
                                : 'STANDALONE PREVIEW · NO CARRIER'}
                          </Text>
                        </View>
                        {maskedPhoneDisplay ? (
                          <Text style={styles.maskedPhoneText}>{maskedPhoneDisplay}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.statusNote}>{statusNote}</Text>
                    </View>
                  ) : null}

                  {/* Honest Dev / Preview Code Banner with 1-Tap Fill Code */}
                  {codeSent && devCode ? (
                    <Pressable
                      onPress={handleFillDevCode}
                      style={({ pressed }) => [styles.devCodeBanner, pressed && styles.btnPressed]}
                    >
                      <View style={styles.devCodeLeft}>
                        <Sparkles color={Colors.inkPrimary} size={14} strokeWidth={2} />
                        <Text style={styles.devCodeText}>
                          {deliveryStatus === 'dev_fallback' ? 'Test SMS code:' : 'Preview code:'}{' '}
                          <Text style={styles.devCodeStrong}>{devCode}</Text>
                        </Text>
                      </View>
                      <View style={styles.devFillPill}>
                        <Text style={styles.devFillPillText}>Fill Code</Text>
                      </View>
                    </Pressable>
                  ) : null}

                  {/* 6-Digit SMS Code Input + Verify SMS & Continue */}
                  {codeSent ? (
                    <View style={styles.verifyBlock}>
                      <Text style={styles.fieldLabel}>6-DIGIT SMS VERIFICATION CODE</Text>
                      <View style={styles.inputRow}>
                        <KeyRound color={Colors.inkTertiary} size={15} strokeWidth={1.9} />
                        <TextInput
                          value={code}
                          onChangeText={val => {
                            setCode(val.replace(/[^0-9]/g, '').slice(0, 6));
                            setErrorMsg('');
                          }}
                          placeholder="000000"
                          placeholderTextColor={Colors.inkTertiary}
                          keyboardType="number-pad"
                          textContentType="oneTimeCode"
                          returnKeyType="go"
                          onSubmitEditing={handleVerifySms}
                          style={[styles.textInput, styles.codeInput]}
                        />
                      </View>

                      <Pressable
                        onPress={handleVerifySms}
                        disabled={verifying || code.trim().length !== 6}
                        style={({ pressed }) => [
                          styles.primaryBtn,
                          (verifying || code.trim().length !== 6) && styles.btnDisabled,
                          pressed && styles.btnPressed,
                        ]}
                      >
                        {verifying ? (
                          <ActivityIndicator size="small" color={Colors.ctaInk} />
                        ) : (
                          <>
                            <Text style={styles.primaryBtnText}>Verify SMS &amp; Continue</Text>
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

                <View style={styles.securityNote}>
                  <ShieldCheck color={Colors.signalLive} size={14} strokeWidth={2} />
                  <Text style={styles.securityNoteText}>
                    E2EE Nostr Keypair · {vaultIdentity.npub.slice(0, 16)}… · Epoch #
                    {vaultIdentity.keyEpoch}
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
                    Your verified 1:1 AI Twin scouts across X, LinkedIn, Reddit, GitHub &amp; 2,174
                    founders and pre-screens matches before Double Opt-In intros.
                  </Text>
                </View>

                {/* Pure White Ceramic Twin Nameplate Preview with Email ✓ + Phone SMS ✓ Badges */}
                <View style={styles.nameplateCard}>
                  <View style={styles.nameplateTop}>
                    <View style={styles.verifiedBadgesRow}>
                      <View style={styles.verifiedPill}>
                        <CheckCircle2 color={Colors.signalLive} size={11.5} strokeWidth={2.3} />
                        <Text style={styles.verifiedPillText}>Email ✓</Text>
                      </View>
                      <View style={styles.verifiedPill}>
                        <CheckCircle2 color={Colors.signalLive} size={11.5} strokeWidth={2.3} />
                        <Text style={styles.verifiedPillText}>Phone SMS ✓</Text>
                      </View>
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
                      <Text style={styles.nameplateTagline}>1:1 AI Superconnector Twin</Text>
                      <Text style={styles.nameplateEmail} numberOfLines={1}>
                        {verifiedEmailDisplay}
                        {verifiedPhoneDisplay ? ` · ${verifiedPhoneDisplay}` : ''}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.nameplateFooter}>
                    <ShieldCheck color={Colors.signalLive} size={13} strokeWidth={2} />
                    <Text style={styles.nameplateFooterText}>
                      Verified account bound to your local BIP-340 Nostr identity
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

            {/* ==================== STEP 3: OPTIONAL MODEL API KEY ==================== */}
            {step === 3 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.eyebrow}>STEP 3 · CONNECT LIVE MODEL (OPTIONAL)</Text>
                  <Text style={styles.title}>Paste a Model API key</Text>
                  <Text style={styles.subtitle}>
                    Add an LLM API key to unlock live 4-round Twin-to-Twin pre-screening &amp;
                    100-Point Chemistry Reports right away—or skip and add it later in Twin Hub.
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
                        <Text style={styles.primaryBtnText}>Test &amp; Enter LokaChat 2.0</Text>
                        <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                      </>
                    )}
                  </Pressable>

                  <Pressable
                    onPress={handleSkipApiKey}
                    style={({ pressed }) => [styles.ceramicBtn, pressed && styles.btnPressed]}
                  >
                    <Text style={styles.ceramicBtnText}>Skip for now · Enter LokaChat 2.0</Text>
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
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: -0.7,
    color: Colors.inkPrimary,
  },
  subtitle: {
    fontSize: 13.5,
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
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.05,
    color: Colors.inkTertiary,
  },
  countryPillsRow: {
    gap: 6,
    paddingVertical: 1,
  },
  countryPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  countryPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  countryPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  countryPillTextActive: {
    color: Colors.ctaInk,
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
  ccPrefixText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  ccDivider: {
    width: 1,
    height: 18,
    backgroundColor: Colors.borderActive,
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    color: Colors.inkPrimary,
  },
  codeInput: {
    letterSpacing: 4,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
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
  btnDisabled: {
    opacity: 0.5,
  },
  deliveryCard: {
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 6,
  },
  deliveryCardLive: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  deliveryCardDev: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderActive,
  },
  deliveryStatusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  deliveryStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  deliveryBadgeLive: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.signalLiveBorder,
  },
  deliveryBadgeDev: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
  },
  deliveryStatusBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: Colors.inkSecondary,
  },
  deliveryStatusBadgeTextLive: {
    color: Colors.signalLive,
  },
  maskedPhoneText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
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
    fontWeight: '800',
    color: Colors.inkPrimary,
    letterSpacing: 2,
    fontVariant: ['tabular-nums'],
  },
  devFillPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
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
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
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
    gap: 8,
  },
  verifiedBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  verifiedPillText: {
    fontSize: 10,
    fontWeight: '800',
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
    fontSize: 11.5,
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
