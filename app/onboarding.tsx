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
  Check,
  CheckCircle2,
  KeyRound,
  Mail,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../src/theme/tokens';
import { useTwin } from '../src/store/TwinContext';
import { maskPhoneNumber } from '../src/services/platformApi';

const TWIN_NAME_PRESETS = ['Nora', 'Atlas', 'Sora'];

const COUNTRY_CODES: Array<{ code: string; label: string }> = [
  { code: '+1', label: 'US +1' },
  { code: '+86', label: 'CN +86' },
  { code: '+82', label: 'KR +82' },
  { code: '+852', label: 'HK +852' },
  { code: '+65', label: 'SG +65' },
  { code: '+44', label: 'UK +44' },
  { code: '+81', label: 'JP +81' },
];

const FIRST_MEET_CHIPS: Array<{ id: string; label: string; goal: string; query: string }> = [
  {
    id: 'seed_vcs',
    label: 'Seed Investors',
    goal: 'Meeting active seed investors and technical angels backing AI and developer tools',
    query: 'developer tools AI agent seed investor technical angel venture partner',
  },
  {
    id: 'founding_ctos',
    label: 'Founding CTOs',
    goal: 'Connecting with founding CTOs and distributed systems engineers building voice AI',
    query: 'WebRTC real-time voice AI distributed systems founding CTO engineer',
  },
  {
    id: 'design_partners',
    label: 'Design Partners',
    goal: 'Finding enterprise design partners and VP Engineering leaders in fintech and SaaS',
    query: 'fintech risk compliance VP engineering enterprise design partner founder',
  },
  {
    id: 'cashflow_buyers',
    label: 'Cash-Flow Buyers',
    goal: 'Connecting with SaaS cash-flow underwriters, credit founders, and recurring-revenue buyers',
    query: 'recurring revenue exchange cash flow underwriting fintech founder institutional credit',
  },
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
    requestSmsCode,
    verifySmsSession,
    saveTwinName,
    updateProfile,
    recordSearchEvent,
  } = useTwin();

  const hasVerifiedStep1 = Boolean(
    authSession?.verified && authSession?.email?.trim() && authSession?.phoneVerified,
  );

  const [step, setStep] = useState<1 | 2>(() =>
    hasVerifiedStep1 && !authSession?.twinNamed ? 2 : 1,
  );

  // Step 1 — Mandatory Email + Mobile Phone SMS OTP Verification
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

  // Step 2 — Name Your 1:1 Twin + Optional First-Meet Picker
  const [twinName, setTwinName] = useState(authSession?.twinName || mind.twinName || 'Nora');
  const [selectedFirstMeetId, setSelectedFirstMeetId] = useState<string | null>(null);
  const [savingTwin, setSavingTwin] = useState(false);
  const [step2Error, setStep2Error] = useState('');

  useEffect(() => {
    if (hasVerifiedStep1 && !authSession?.twinNamed && step === 1) {
      setEmail(authSession?.email || '');
      if (authSession?.phone) {
        setMaskedPhoneDisplay(maskPhoneNumber(authSession.phone, countryCode));
      }
      setStep(2);
    }
  }, [
    authSession?.email,
    authSession?.phone,
    authSession?.twinNamed,
    countryCode,
    hasVerifiedStep1,
    step,
  ]);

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
      setErrorMsg('Please enter a valid mobile number (6–15 digits).');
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

      const chosen = FIRST_MEET_CHIPS.find(c => c.id === selectedFirstMeetId);
      if (chosen) {
        updateProfile({ currentGoal: chosen.goal });
        recordSearchEvent(chosen.query);
      }

      router.replace('/(tabs)');
    } finally {
      setSavingTwin(false);
    }
  };

  const isLiveCarrierSms = deliveryStatus === 'sent';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe}>
        {/* Minimal Editorial Top Bar */}
        <View style={styles.topbar}>
          <Text style={styles.brandTitle}>LokaChat</Text>
          <Text style={styles.stepCounter}>{step === 1 ? '01 / 02' : '02 / 02'}</Text>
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
            {/* Whisper-Thin 2-Step Progress Hairline */}
            <View style={styles.progressTrackRow}>
              <View style={[styles.progressBar, styles.progressBarActive]} />
              <View style={[styles.progressBar, step === 2 && styles.progressBarActive]} />
            </View>

            {/* ==================== STEP 1: EMAIL + PHONE SMS VERIFICATION ==================== */}
            {step === 1 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.title}>Verify your account</Text>
                  <Text style={styles.subtitle}>
                    Confirm your email and mobile number via SMS to create your private 1:1 AI Twin.
                  </Text>
                </View>

                <View style={styles.card}>
                  {/* Required Email */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Email</Text>
                    <View style={styles.inputRow}>
                      <Mail color={Colors.inkTertiary} size={16} strokeWidth={1.8} />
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
                  </View>

                  {/* Required Mobile Phone */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Mobile phone</Text>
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

                    <View style={styles.inputRow}>
                      <Smartphone color={Colors.inkTertiary} size={16} strokeWidth={1.8} />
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
                  </View>

                  {/* Primary Send SMS CTA */}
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
                      <MessageSquare color={Colors.ctaInk} size={15} strokeWidth={2} />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {sendingCode
                        ? 'Sending code…'
                        : resendCooldown > 0
                          ? `Resend in ${resendCooldown}s`
                          : codeSent
                            ? 'Resend verification code'
                            : 'Send SMS code'}
                    </Text>
                  </Pressable>

                  {/* Honest SMS Delivery Notice (Carrier vs Dev/Preview) */}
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
                              ? 'SMS Sent'
                              : deliveryStatus === 'dev_fallback'
                                ? 'Test Mode · No Carrier SMS'
                                : 'Preview Mode · No Carrier SMS'}
                          </Text>
                        </View>
                        {maskedPhoneDisplay ? (
                          <Text style={styles.maskedPhoneText}>{maskedPhoneDisplay}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.statusNote}>{statusNote}</Text>
                    </View>
                  ) : null}

                  {/* Honest Test / Preview Code Helper with 1-Tap Fill */}
                  {codeSent && devCode ? (
                    <Pressable
                      onPress={handleFillDevCode}
                      style={({ pressed }) => [styles.devCodeBanner, pressed && styles.btnPressed]}
                    >
                      <View style={styles.devCodeLeft}>
                        <Sparkles color={Colors.inkPrimary} size={14} strokeWidth={1.9} />
                        <Text style={styles.devCodeText}>
                          {deliveryStatus === 'dev_fallback' ? 'Test code:' : 'Preview code:'}{' '}
                          <Text style={styles.devCodeStrong}>{devCode}</Text>
                        </Text>
                      </View>
                      <View style={styles.devFillPill}>
                        <Text style={styles.devFillPillText}>Fill</Text>
                      </View>
                    </Pressable>
                  ) : null}

                  {/* 6-Digit SMS Code Input + Verify & Continue */}
                  {codeSent ? (
                    <View style={styles.verifyBlock}>
                      <Text style={styles.fieldLabel}>6-digit verification code</Text>
                      <View style={styles.inputRow}>
                        <KeyRound color={Colors.inkTertiary} size={15} strokeWidth={1.8} />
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
                            <Text style={styles.primaryBtnText}>Verify &amp; continue</Text>
                            <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.1} />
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

                <View style={styles.privacyNote}>
                  <ShieldCheck color={Colors.signalLive} size={14} strokeWidth={2} />
                  <Text style={styles.privacyNoteText}>
                    Private by design · Your contact info is never shared without approval.
                  </Text>
                </View>
              </View>
            ) : null}

            {/* ==================== STEP 2: NAME YOUR 1:1 TWIN ==================== */}
            {step === 2 ? (
              <View style={styles.stepWrap}>
                <View style={styles.headerBlock}>
                  <Text style={styles.title}>Name your 1:1 Twin</Text>
                  <Text style={styles.subtitle}>
                    Your Twin scouts the open web and pre-screens people on your behalf before any
                    introduction.
                  </Text>
                </View>

                {/* Airy Twin Nameplate Preview */}
                <View style={styles.nameplateCard}>
                  <View style={styles.nameplateBody}>
                    <View style={styles.monogramRing}>
                      <Text style={styles.monogramText}>{initialsOf(displayName)}</Text>
                    </View>
                    <View style={styles.nameplateMeta}>
                      <Text style={styles.nameplateName} numberOfLines={1}>
                        {displayName}
                      </Text>
                      <Text style={styles.nameplateEmail} numberOfLines={1}>
                        {verifiedEmailDisplay}
                        {verifiedPhoneDisplay ? ` · ${verifiedPhoneDisplay}` : ''}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.verifiedBadgesRow}>
                    <View style={styles.verifiedPill}>
                      <CheckCircle2 color={Colors.signalLive} size={12} strokeWidth={2.2} />
                      <Text style={styles.verifiedPillText}>Email verified</Text>
                    </View>
                    <View style={styles.verifiedPill}>
                      <CheckCircle2 color={Colors.signalLive} size={12} strokeWidth={2.2} />
                      <Text style={styles.verifiedPillText}>Phone verified</Text>
                    </View>
                  </View>
                </View>

                {/* Twin Name + Optional First-Meet Picker */}
                <View style={styles.card}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Twin name</Text>
                    <View style={styles.inputRow}>
                      <Sparkles color={Colors.inkTertiary} size={16} strokeWidth={1.8} />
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
                  </View>

                  {/* Quiet Optional 4-Chip Picker */}
                  <View style={styles.firstMeetSection}>
                    <View style={styles.firstMeetHeader}>
                      <Text style={styles.fieldLabel}>Who do you want to meet first?</Text>
                      <Text style={styles.optionalTag}>Optional</Text>
                    </View>
                    <View style={styles.firstMeetGrid}>
                      {FIRST_MEET_CHIPS.map(chip => {
                        const active = selectedFirstMeetId === chip.id;
                        return (
                          <Pressable
                            key={chip.id}
                            onPress={() => {
                              tapHaptic();
                              setSelectedFirstMeetId(prev => (prev === chip.id ? null : chip.id));
                            }}
                            style={({ pressed }) => [
                              styles.firstMeetChip,
                              active && styles.firstMeetChipActive,
                              pressed && styles.btnPressed,
                            ]}
                          >
                            {active ? (
                              <Check color={Colors.signalLive} size={13} strokeWidth={2.5} />
                            ) : null}
                            <Text
                              style={[
                                styles.firstMeetChipText,
                                active && styles.firstMeetChipTextActive,
                              ]}
                            >
                              {chip.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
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
                          <ArrowRight color={Colors.ctaInk} size={15} strokeWidth={2.1} />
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

                <Text style={styles.modelsHintText}>
                  You can connect your own AI model key anytime in the Models tab.
                </Text>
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
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 10,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: Colors.inkPrimary,
  },
  stepCounter: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 44,
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
    gap: 20,
  },
  progressTrackRow: {
    flexDirection: 'row',
    gap: 8,
  },
  progressBar: {
    flex: 1,
    height: 3,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
  },
  progressBarActive: {
    backgroundColor: Colors.ctaBg,
  },
  stepWrap: {
    gap: 18,
  },
  headerBlock: {
    gap: 6,
    paddingHorizontal: 2,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.75,
    color: Colors.inkPrimary,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    color: Colors.inkSecondary,
  },
  card: {
    padding: 20,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 16,
    ...Shadows.card,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  countryPillsRow: {
    gap: 6,
    paddingBottom: 2,
  },
  countryPill: {
    paddingHorizontal: 11,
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
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  countryPillTextActive: {
    color: Colors.ctaInk,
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
    borderColor: Colors.borderSubtle,
  },
  ccPrefixText: {
    fontSize: 14.5,
    fontWeight: '600',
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
    fontSize: 15,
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
    fontSize: 14.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  btnPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.985 }],
  },
  btnDisabled: {
    opacity: 0.48,
  },
  deliveryCard: {
    padding: 13,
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
    borderColor: Colors.borderSubtle,
  },
  deliveryStatusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  deliveryStatusBadge: {
    paddingHorizontal: 9,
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
    borderColor: Colors.borderSubtle,
  },
  deliveryStatusBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  deliveryStatusBadgeTextLive: {
    color: Colors.signalLive,
  },
  maskedPhoneText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  statusNote: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  devCodeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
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
    fontSize: 13,
    color: Colors.inkSecondary,
  },
  devCodeStrong: {
    fontWeight: '700',
    color: Colors.inkPrimary,
    letterSpacing: 2,
    fontVariant: ['tabular-nums'],
  },
  devFillPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  devFillPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.ctaInk,
  },
  verifyBlock: {
    gap: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  errorBox: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  errorText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
    color: Colors.signalDanger,
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  privacyNoteText: {
    fontSize: 12,
    color: Colors.inkTertiary,
  },
  nameplateCard: {
    padding: 18,
    borderRadius: Radii.xl,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 14,
    ...Shadows.card,
  },
  nameplateBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  monogramRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: {
    fontSize: 19,
    fontWeight: '700',
    color: Colors.ctaInk,
    letterSpacing: -0.4,
  },
  nameplateMeta: {
    flex: 1,
    gap: 3,
  },
  nameplateName: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: Colors.inkPrimary,
  },
  nameplateEmail: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
  },
  verifiedBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  verifiedPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    flex: 1,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  presetChipText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  presetChipTextActive: {
    color: Colors.ctaInk,
  },
  firstMeetSection: {
    gap: 10,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
  },
  firstMeetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionalTag: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
  },
  firstMeetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  firstMeetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  firstMeetChipActive: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  firstMeetChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.inkSecondary,
  },
  firstMeetChipTextActive: {
    color: Colors.signalLive,
    fontWeight: '600',
  },
  step2Actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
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
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  modelsHintText: {
    textAlign: 'center',
    fontSize: 12,
    color: Colors.inkTertiary,
    paddingHorizontal: 12,
  },
});
