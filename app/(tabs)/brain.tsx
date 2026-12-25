import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Award,
  Brain,
  CheckCircle2,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  User,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import { useTwin } from '../../src/store/TwinContext';
import { TwinRole, TwinTone } from '../../src/types/twin';

type HubSection = 'profile' | 'passport' | 'authorizations' | 'training';

const TRUST_PASSPORT_STORAGE_KEY = '@lokachat/trust-passport-v1';
const AUTHORIZATIONS_STORAGE_KEY = '@lokachat/twin-authorizations-v1';

interface TrustLadderTier {
  tier: number;
  label: string;
  limitUsd: number;
  note: string;
}

const TRUST_LADDER_TIERS: TrustLadderTier[] = [
  { tier: 0, label: 'Tier 0 · Seed', limitUsd: 100, note: 'Initial baseline entrusted limit' },
  { tier: 1, label: 'Tier 1 · Verified', limitUsd: 300, note: '3x boost after 1st verified fulfillment' },
  { tier: 2, label: 'Tier 2 · Trusted', limitUsd: 600, note: '2x after 5 consecutive on-time orders' },
  { tier: 3, label: 'Tier 3 · High Trust', limitUsd: 1200, note: '2x after 10 consecutive on-time orders' },
  { tier: 4, label: 'Tier 4 · Institutional', limitUsd: 2400, note: '2x after 15 consecutive on-time orders' },
  { tier: 5, label: 'Tier 5 · Sovereign', limitUsd: 5000, note: 'Top autonomous delegation tier' },
];

interface TrustPassportState {
  tierIndex: number;
  fulfilledCount: number;
  consecutiveOnTime: number;
  fulfilledVolumeUsd: number;
  onTimeCount: number;
  disputeCount: number;
  calibrationErrorPct: number;
  defaultCount: number;
  counterpartyCount: number;
  dualSignedCount: number;
  lastFulfillmentAt: number;
}

const DEFAULT_TRUST_PASSPORT: TrustPassportState = {
  tierIndex: 1,
  fulfilledCount: 3,
  consecutiveOnTime: 3,
  fulfilledVolumeUsd: 1450,
  onTimeCount: 3,
  disputeCount: 0,
  calibrationErrorPct: 1.8,
  defaultCount: 0,
  counterpartyCount: 4,
  dualSignedCount: 3,
  lastFulfillmentAt: Date.now() - 86_400_000,
};

interface TwinAuthorizationsState {
  // 5 Read-only behavioral trace switches
  traceDocs: boolean;
  traceCalendar: boolean;
  traceChats: boolean;
  traceEmail: boolean;
  traceContacts: boolean;
  // 4 Twin autonomous action permissions
  actionAutoEmailOutreach: boolean;
  actionAutoTrainTwin: boolean;
  actionNostrAutoSeal: boolean;
  actionIncomingCallRinging: boolean;
}

const DEFAULT_AUTHORIZATIONS: TwinAuthorizationsState = {
  traceDocs: true,
  traceCalendar: true,
  traceChats: true,
  traceEmail: false,
  traceContacts: false,
  actionAutoEmailOutreach: true,
  actionAutoTrainTwin: true,
  actionNostrAutoSeal: true,
  actionIncomingCallRinging: true,
};

const READ_ONLY_TRACE_ITEMS: {
  key: keyof Pick<
    TwinAuthorizationsState,
    'traceDocs' | 'traceCalendar' | 'traceChats' | 'traceEmail' | 'traceContacts'
  >;
  title: string;
  desc: string;
}[] = [
  {
    key: 'traceDocs',
    title: 'Docs',
    desc: 'Read-only specs, working theses, and architectural memos.',
  },
  {
    key: 'traceCalendar',
    title: 'Calendar',
    desc: 'Read-only focus windows and recurring collaboration cadence.',
  },
  {
    key: 'traceChats',
    title: 'Chats',
    desc: 'Read-only conversation threads to sharpen Theory of Mind.',
  },
  {
    key: 'traceEmail',
    title: 'Email',
    desc: 'Read-only response timing and counterpart verification threads.',
  },
  {
    key: 'traceContacts',
    title: 'Contacts',
    desc: 'Read-only direct network graph for warm-intro verification.',
  },
];

const TWIN_ACTION_ITEMS: {
  key: keyof Pick<
    TwinAuthorizationsState,
    | 'actionAutoEmailOutreach'
    | 'actionAutoTrainTwin'
    | 'actionNostrAutoSeal'
    | 'actionIncomingCallRinging'
  >;
  title: string;
  desc: string;
}[] = [
  {
    key: 'actionAutoEmailOutreach',
    title: 'Auto-Email Outreach',
    desc: 'Dispatch 3-channel invitations to matched real builders when opening a room.',
  },
  {
    key: 'actionAutoTrainTwin',
    title: 'Auto-Train Twin',
    desc: 'Automatically distill Your Conclusion & Twin Conclusion from every voice room.',
  },
  {
    key: 'actionNostrAutoSeal',
    title: 'Nostr E2EE Auto-Seal',
    desc: 'Client-side NIP-01 seal every transcript turn before relay sync.',
  },
  {
    key: 'actionIncomingCallRinging',
    title: 'Incoming Call Ringing',
    desc: 'Ring full-screen the moment an invited real builder accepts and joins.',
  },
];

function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

export default function TwinHubScreen() {
  const router = useRouter();
  const {
    mind,
    authSession,
    twinTraining,
    syncTwinTraining,
    saveTwinName,
    signOutAndResetSetup,
    apiBaseUrl,
    apiOnline,
    apiHealth,
    updateApiBaseUrl,
    vaultIdentity,
    vaultEvents,
    sealVaultMessage,
    rotateVaultKey,
    updateProfile,
  } = useTwin();

  const [section, setSection] = useState<HubSection>('profile');
  const [syncingTraining, setSyncingTraining] = useState(false);

  // Profile local state
  const [twinNameDraft, setTwinNameDraft] = useState(mind.twinName);
  const [nameSavedNote, setNameSavedNote] = useState('');
  const [platformUrlDraft, setPlatformUrlDraft] = useState(apiBaseUrl);
  const [testingApi, setTestingApi] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [sealingNote, setSealingNote] = useState(false);

  // Trust Passport & Entrusted Limit Ladder state (AsyncStorage persisted)
  const [passport, setPassport] = useState<TrustPassportState>(DEFAULT_TRUST_PASSPORT);
  const [passportFlash, setPassportFlash] = useState('');

  // Authorizations state (AsyncStorage persisted)
  const [authz, setAuthz] = useState<TwinAuthorizationsState>(DEFAULT_AUTHORIZATIONS);

  useEffect(() => {
    setTwinNameDraft(mind.twinName);
  }, [mind.twinName]);

  useEffect(() => {
    setPlatformUrlDraft(apiBaseUrl);
  }, [apiBaseUrl]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rawPassport, rawAuthz] = await Promise.all([
          AsyncStorage.getItem(TRUST_PASSPORT_STORAGE_KEY),
          AsyncStorage.getItem(AUTHORIZATIONS_STORAGE_KEY),
        ]);
        if (!alive) return;
        if (rawPassport) {
          const parsed = JSON.parse(rawPassport) as Partial<TrustPassportState>;
          if (parsed && typeof parsed.tierIndex === 'number') {
            setPassport({ ...DEFAULT_TRUST_PASSPORT, ...parsed });
          }
        }
        if (rawAuthz) {
          const parsedA = JSON.parse(rawAuthz) as Partial<TwinAuthorizationsState>;
          if (parsedA && typeof parsedA === 'object') {
            setAuthz({ ...DEFAULT_AUTHORIZATIONS, ...parsedA });
          }
        }
      } catch {
        // fallback cleanly to defaults
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const tapHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const handleSaveTwinName = async () => {
    const clean = twinNameDraft.trim();
    if (!clean) return;
    tapHaptic();
    await saveTwinName(clean);
    setNameSavedNote('Saved');
    setTimeout(() => setNameSavedNote(''), 1800);
  };

  const handleSaveAndTestApi = async () => {
    setTestingApi(true);
    try {
      await updateApiBaseUrl(platformUrlDraft);
    } finally {
      setTestingApi(false);
    }
  };

  const handleRotateKey = async () => {
    setRotatingKey(true);
    try {
      await rotateVaultKey();
    } finally {
      setRotatingKey(false);
    }
  };

  const handleSealTestNote = async () => {
    setSealingNote(true);
    try {
      await sealVaultMessage({
        roomId: 'twin_passport_verify',
        roomTitle: 'Trust Passport Dual-Signature Proof',
        senderName: mind.twinName || 'You',
        plaintext: `Dual-signed fulfillment checkpoint under Key Epoch #${vaultIdentity.keyEpoch} at ${new Date().toLocaleTimeString()}.`,
        kind: 4,
      });
    } finally {
      setSealingNote(false);
    }
  };

  const handleLogVerifiedFulfillment = () => {
    tapHaptic();
    setPassport(prev => {
      const nextFulfilled = prev.fulfilledCount + 1;
      const nextConsecutive = prev.consecutiveOnTime + 1;
      const nextOnTime = prev.onTimeCount + 1;
      const dealAmount = Math.min(
        TRUST_LADDER_TIERS[prev.tierIndex].limitUsd,
        Math.max(150, Math.round(prev.fulfilledVolumeUsd * 0.25)),
      );
      const nextVolume = prev.fulfilledVolumeUsd + dealAmount;

      // Exact ladder rules: 3x boost on 1st fulfillment; 2x (next tier) every 5 consecutive on-time
      let nextTierIndex = prev.tierIndex;
      let flashNote = `Logged +$${dealAmount.toLocaleString()} verified fulfillment · Dual-signed`;
      if (nextFulfilled === 1 && nextTierIndex < 1) {
        nextTierIndex = 1;
        flashNote = 'First fulfillment verified · 3x Entrusted Limit unlocked ($300)!';
      } else if (nextConsecutive % 5 === 0 && nextTierIndex < TRUST_LADDER_TIERS.length - 1) {
        nextTierIndex += 1;
        flashNote = `5 consecutive on-time streak · Limit doubled to $${TRUST_LADDER_TIERS[nextTierIndex].limitUsd.toLocaleString()}!`;
      }

      const next: TrustPassportState = {
        ...prev,
        tierIndex: nextTierIndex,
        fulfilledCount: nextFulfilled,
        consecutiveOnTime: nextConsecutive,
        fulfilledVolumeUsd: nextVolume,
        onTimeCount: nextOnTime,
        calibrationErrorPct: Math.max(0.6, Number((prev.calibrationErrorPct - 0.1).toFixed(1))),
        counterpartyCount: prev.counterpartyCount + (nextFulfilled % 2 === 0 ? 1 : 0),
        dualSignedCount: prev.dualSignedCount + 1,
        lastFulfillmentAt: Date.now(),
      };

      AsyncStorage.setItem(TRUST_PASSPORT_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      setPassportFlash(flashNote);
      setTimeout(() => setPassportFlash(''), 3200);
      return next;
    });
  };

  const toggleAuthorization = (key: keyof TwinAuthorizationsState, value: boolean) => {
    tapHaptic();
    setAuthz(prev => {
      const next = { ...prev, [key]: value };
      AsyncStorage.setItem(AUTHORIZATIONS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const handleSyncTraining = async () => {
    setSyncingTraining(true);
    try {
      await syncTwinTraining();
    } finally {
      setSyncingTraining(false);
    }
  };

  const handleSignOutAndRerun = async () => {
    await signOutAndResetSetup();
    router.replace('/onboarding');
  };

  const currentTier = TRUST_LADDER_TIERS[passport.tierIndex] || TRUST_LADDER_TIERS[1];
  const singleDealCapUsd = Math.min(
    currentTier.limitUsd,
    Math.max(100, Math.round(passport.fulfilledVolumeUsd * 0.3)),
  );
  const streakIntoFive = passport.consecutiveOnTime % 5;
  const onTimeRatePct =
    passport.fulfilledCount > 0
      ? ((passport.onTimeCount / passport.fulfilledCount) * 100).toFixed(1)
      : '100.0';
  const disputeRatePct =
    passport.fulfilledCount > 0
      ? ((passport.disputeCount / passport.fulfilledCount) * 100).toFixed(1)
      : '0.0';

  const activeTraceCount = READ_ONLY_TRACE_ITEMS.filter(i => authz[i.key]).length;
  const activeActionCount = TWIN_ACTION_ITEMS.filter(i => authz[i.key]).length;
  const totalAuthzActive = activeTraceCount + activeActionCount;
  const trainingSyncedCount = twinTraining.filter(t => t.syncedToBackend).length;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>{mind.twinName || 'Nora'} · Twin Hub</Text>
            <Text style={styles.subtitle}>
              1:1 AI Twin · Epoch #{vaultIdentity.keyEpoch} · {apiOnline ? 'API Live' : 'Local'}
            </Text>
          </View>
          <View style={styles.simPill}>
            <Text style={styles.simPillText}>{mind.similarityPct}% Twin</Text>
          </View>
        </View>

        {/* Recessed 4-Tab Switcher: Profile | Trust Passport | Authorizations | Training */}
        <View style={styles.segmentOuter}>
          <View style={styles.segmentTrack}>
            {[
              { id: 'profile' as const, label: 'Profile' },
              { id: 'passport' as const, label: 'Trust Passport' },
              { id: 'authorizations' as const, label: 'Authorizations' },
              { id: 'training' as const, label: 'Training' },
            ].map(tab => {
              const active = section === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => {
                    tapHaptic();
                    setSection(tab.id);
                  }}
                  style={({ pressed }) => [
                    styles.segmentBtn,
                    active && styles.segmentBtnActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[styles.segmentText, active && styles.segmentTextActive]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          indicatorStyle="black"
        >
          {/* ==================== TAB 1: PROFILE ==================== */}
          {section === 'profile' ? (
            <View style={styles.stack}>
              {/* Quick Status Overview Strip (Clickable Jump Cards) */}
              <View style={styles.overviewRow}>
                <Pressable
                  onPress={() => setSection('passport')}
                  style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
                >
                  <Text style={styles.overviewValue}>${currentTier.limitUsd.toLocaleString()}</Text>
                  <Text style={styles.overviewLabel}>Entrusted Limit</Text>
                  <Text style={styles.overviewMeta}>Tier {currentTier.tier}</Text>
                </Pressable>

                <Pressable
                  onPress={() => setSection('authorizations')}
                  style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
                >
                  <Text style={styles.overviewValue}>{totalAuthzActive}/9</Text>
                  <Text style={styles.overviewLabel}>Authorizations</Text>
                  <Text style={styles.overviewMeta}>{activeTraceCount} trace · {activeActionCount} act</Text>
                </Pressable>

                <Pressable
                  onPress={() => setSection('training')}
                  style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
                >
                  <Text style={styles.overviewValue}>{twinTraining.length}</Text>
                  <Text style={styles.overviewLabel}>Training</Text>
                  <Text style={styles.overviewMeta}>{trainingSyncedCount} synced</Text>
                </Pressable>
              </View>

              {/* Editable 1:1 Twin Identity */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <User color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>1:1 AI Twin Identity</Text>
                  </View>
                  <View style={styles.epochBadge}>
                    <Text style={styles.epochText}>1:1 TWIN</Text>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>TWIN NAME</Text>
                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={twinNameDraft}
                    onChangeText={setTwinNameDraft}
                    placeholder="Nora"
                    placeholderTextColor={Colors.inkTertiary}
                    maxLength={24}
                    style={styles.textInput}
                  />
                  <Pressable
                    onPress={handleSaveTwinName}
                    style={({ pressed }) => [styles.smallPrimaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.smallPrimaryText}>{nameSavedNote || 'Save'}</Text>
                  </Pressable>
                </View>

                <Text style={styles.fieldLabel}>ROLE</Text>
                <View style={styles.chipWrap}>
                  {(['Founder', 'Investor', 'Operator', 'Researcher'] as TwinRole[]).map(r => {
                    const active = mind.role === r;
                    return (
                      <Pressable
                        key={r}
                        onPress={() => updateProfile({ role: r })}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                      >
                        <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                          {r}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>VOICE TONE</Text>
                <View style={styles.chipWrap}>
                  {(['Brief', 'Warm', 'Direct'] as TwinTone[]).map(t => {
                    const active = mind.tone === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => updateProfile({ tone: t })}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                      >
                        <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                          {t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Account Email, User ID & Sovereign Nostr Public Key */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <ShieldCheck color={Colors.signalLive} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Account &amp; Nostr Keypair</Text>
                  </View>
                  <View style={styles.epochBadge}>
                    <Text style={styles.epochText}>EPOCH #{vaultIdentity.keyEpoch}</Text>
                  </View>
                </View>

                <View style={styles.kvRow}>
                  <View style={styles.monoBoxFlex}>
                    <Text style={styles.monoLabel}>EMAIL</Text>
                    <Text style={styles.monoValue} numberOfLines={1}>
                      {authSession?.email || 'Not signed in'}
                    </Text>
                  </View>
                  <View style={styles.monoBoxFlex}>
                    <Text style={styles.monoLabel}>ACCOUNT ID</Text>
                    <Text style={styles.monoValue} numberOfLines={1}>
                      {authSession?.userId || 'local_usr'}
                    </Text>
                  </View>
                </View>

                <View style={styles.monoBox}>
                  <Text style={styles.monoLabel}>NOSTR PUBLIC KEY (NPUB) · {vaultIdentity.cipherName}</Text>
                  <Text style={styles.monoValue} numberOfLines={2}>
                    {vaultIdentity.npub}
                  </Text>
                </View>

                <View style={styles.btnRow}>
                  <Pressable
                    onPress={handleRotateKey}
                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
                  >
                    <KeyRound color={Colors.inkPrimary} size={14} strokeWidth={2} />
                    <Text style={styles.outlineBtnText}>
                      {rotatingKey ? 'Rotating…' : 'Rotate Key'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleSealTestNote}
                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
                  >
                    <Lock color={Colors.inkPrimary} size={14} strokeWidth={2} />
                    <Text style={styles.outlineBtnText}>
                      {sealingNote ? 'Sealing…' : `Sealed (${vaultEvents.length})`}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Platform Backend Connection & Sign Out */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Server
                      color={apiOnline ? Colors.signalLive : Colors.inkSecondary}
                      size={15}
                      strokeWidth={2}
                    />
                    <Text style={styles.cardTitle}>Platform API &amp; Session</Text>
                  </View>
                  <View
                    style={[
                      styles.healthBadge,
                      apiOnline ? styles.healthBadgeOn : styles.healthBadgeOff,
                    ]}
                  >
                    <Text
                      style={[
                        styles.healthBadgeText,
                        apiOnline && styles.healthBadgeTextOn,
                      ]}
                    >
                      {apiOnline ? 'ONLINE' : 'LOCAL'}
                    </Text>
                  </View>
                </View>

                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={platformUrlDraft}
                    onChangeText={setPlatformUrlDraft}
                    placeholder="http://127.0.0.1:8000"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.textInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Pressable
                    onPress={handleSaveAndTestApi}
                    style={({ pressed }) => [styles.smallPrimaryBtn, pressed && styles.pressed]}
                  >
                    {testingApi ? (
                      <ActivityIndicator size="small" color={Colors.ctaInk} />
                    ) : (
                      <Text style={styles.smallPrimaryText}>Ping</Text>
                    )}
                  </Pressable>
                </View>

                {apiHealth ? (
                  <Text style={styles.helperNote}>
                    {apiHealth.baseUrl} · {apiHealth.statusText}
                  </Text>
                ) : null}

                <Pressable
                  onPress={handleSignOutAndRerun}
                  style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}
                >
                  <LogOut color={Colors.signalDanger} size={15} strokeWidth={2.1} />
                  <Text style={styles.signOutBtnText}>Sign Out &amp; Re-run Setup</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* ==================== TAB 2: TRUST PASSPORT ==================== */}
          {section === 'passport' ? (
            <View style={styles.stack}>
              {/* Entrusted Limit Ladder Card */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Award color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Entrusted Limit Ladder</Text>
                  </View>
                  <View style={styles.tierBadge}>
                    <Text style={styles.tierBadgeText}>{currentTier.label}</Text>
                  </View>
                </View>

                <View style={styles.limitHeroBox}>
                  <View>
                    <Text style={styles.monoLabel}>CURRENT ENTRUSTED LIMIT</Text>
                    <Text style={styles.limitHeroAmount}>
                      ${currentTier.limitUsd.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.capBadgeCol}>
                    <Text style={styles.monoLabel}>SINGLE-DEAL CAP (≤30%)</Text>
                    <Text style={styles.capAmount}>${singleDealCapUsd.toLocaleString()}</Text>
                  </View>
                </View>

                {/* Ladder Progress Steps */}
                <View style={styles.ladderStepsRow}>
                  {TRUST_LADDER_TIERS.map(t => {
                    const reached = passport.tierIndex >= t.tier;
                    const active = passport.tierIndex === t.tier;
                    return (
                      <View
                        key={t.tier}
                        style={[
                          styles.ladderCell,
                          reached && styles.ladderCellReached,
                          active && styles.ladderCellActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.ladderCellTier,
                            reached && styles.ladderCellTextReached,
                            active && styles.ladderCellTextActive,
                          ]}
                        >
                          T{t.tier}
                        </Text>
                        <Text
                          style={[
                            styles.ladderCellVal,
                            reached && styles.ladderCellTextReached,
                            active && styles.ladderCellTextActive,
                          ]}
                        >
                          ${t.limitUsd >= 1000 ? `${(t.limitUsd / 1000).toFixed(1)}k` : t.limitUsd}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {/* Explicit Escalation & Guardrail Rules */}
                <View style={styles.rulesList}>
                  <View style={styles.ruleRow}>
                    <Text style={styles.ruleKey}>First Verified Order</Text>
                    <Text style={styles.ruleVal}>3x boost ($100 → $300)</Text>
                  </View>
                  <View style={styles.ruleRow}>
                    <Text style={styles.ruleKey}>5 Consecutive On-Time</Text>
                    <Text style={styles.ruleVal}>
                      2x limit ({streakIntoFive}/5 streak)
                    </Text>
                  </View>
                  <View style={styles.ruleRow}>
                    <Text style={styles.ruleKey}>1 Default Event</Text>
                    <Text style={styles.ruleVal}>Drop 2 tiers · Immutable</Text>
                  </View>
                  <View style={styles.ruleRow}>
                    <Text style={styles.ruleKey}>Single Transaction Cap</Text>
                    <Text style={styles.ruleVal}>≤ 30% historical volume</Text>
                  </View>
                </View>

                <Pressable
                  onPress={handleLogVerifiedFulfillment}
                  style={({ pressed }) => [styles.primaryBtnFull, pressed && styles.pressed]}
                >
                  <Plus color={Colors.ctaInk} size={15} strokeWidth={2.4} />
                  <Text style={styles.primaryBtnText}>+ Log Verified Fulfillment</Text>
                </Pressable>

                {passportFlash ? (
                  <View style={styles.flashBox}>
                    <CheckCircle2 color={Colors.signalLive} size={14} strokeWidth={2.2} />
                    <Text style={styles.flashText}>{passportFlash}</Text>
                  </View>
                ) : null}
              </View>

              {/* 7-Field Cryptographic Record Passport */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.eyebrow}>RECORD PASSPORT · 7 VERIFIED FIELDS</Text>
                  <Text style={styles.hintText}>Nostr Dual-Signed</Text>
                </View>

                <View style={styles.passportGrid}>
                  <View style={styles.passportField}>
                    <Text style={styles.passportFieldLabel}>FULFILLED VOLUME</Text>
                    <Text style={styles.passportFieldValue}>
                      ${passport.fulfilledVolumeUsd.toLocaleString()}
                    </Text>
                  </View>

                  <View style={styles.passportField}>
                    <Text style={styles.passportFieldLabel}>ON-TIME RATE</Text>
                    <Text style={styles.passportFieldValue}>{onTimeRatePct}%</Text>
                  </View>

                  <View style={styles.passportField}>
                    <Text style={styles.passportFieldLabel}>DISPUTE RATE</Text>
                    <Text style={styles.passportFieldValue}>{disputeRatePct}%</Text>
                  </View>

                  <View style={styles.passportField}>
                    <Text style={styles.passportFieldLabel}>CALIBRATION ERROR</Text>
                    <Text style={styles.passportFieldValue}>
                      ±{passport.calibrationErrorPct.toFixed(1)}%
                    </Text>
                  </View>

                  <View style={[styles.passportField, styles.passportFieldImmutable]}>
                    <Text style={styles.passportFieldLabel}>DEFAULT RECORD</Text>
                    <Text style={styles.passportFieldValueLive}>
                      {passport.defaultCount} · Immutable
                    </Text>
                  </View>

                  <View style={styles.passportField}>
                    <Text style={styles.passportFieldLabel}>COUNTERPARTY DIVERSITY</Text>
                    <Text style={styles.passportFieldValue}>
                      {passport.counterpartyCount} verified peers
                    </Text>
                  </View>
                </View>

                <View style={styles.dualSigBanner}>
                  <ShieldCheck color={Colors.signalLive} size={15} strokeWidth={2.1} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.passportFieldLabel}>DUAL SIGNATURE ATTESTATION</Text>
                    <Text style={styles.dualSigText}>
                      {passport.dualSignedCount}/{passport.fulfilledCount} fulfillments co-signed
                      with counterparty Nostr keys (Epoch #{vaultIdentity.keyEpoch})
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          ) : null}

          {/* ==================== TAB 3: AUTHORIZATIONS ==================== */}
          {section === 'authorizations' ? (
            <View style={styles.stack}>
              {/* 5 Read-Only Behavioral Trace Switches */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <SlidersHorizontal color={Colors.inkPrimary} size={15} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Read-Only Trace Sources</Text>
                  </View>
                  <Text style={styles.hintText}>{activeTraceCount}/5 active</Text>
                </View>
                <Text style={styles.helperNote}>
                  Strictly read-only behavioral signals that help {mind.twinName} learn your taste
                  and long-horizon focus without modifying your source apps.
                </Text>

                {READ_ONLY_TRACE_ITEMS.map(item => (
                  <View key={item.key} style={styles.sourceRow}>
                    <View style={styles.sourceInfo}>
                      <View style={styles.sourceTitleLine}>
                        <Text style={styles.sourceTitle}>{item.title}</Text>
                        <View style={styles.readOnlyPill}>
                          <Text style={styles.readOnlyPillText}>READ-ONLY</Text>
                        </View>
                      </View>
                      <Text style={styles.sourceDesc}>{item.desc}</Text>
                    </View>
                    <Switch
                      value={authz[item.key]}
                      onValueChange={val => toggleAuthorization(item.key, val)}
                      trackColor={{ false: Colors.inkMuted, true: Colors.signalLive }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ))}
              </View>

              {/* 4 Twin Action Authorizations */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <ShieldCheck color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Twin Action Permissions</Text>
                  </View>
                  <Text style={styles.hintText}>{activeActionCount}/4 enabled</Text>
                </View>
                <Text style={styles.helperNote}>
                  Explicitly control what {mind.twinName} may execute autonomously on your behalf.
                </Text>

                {TWIN_ACTION_ITEMS.map(item => (
                  <View key={item.key} style={styles.sourceRow}>
                    <View style={styles.sourceInfo}>
                      <Text style={styles.sourceTitle}>{item.title}</Text>
                      <Text style={styles.sourceDesc}>{item.desc}</Text>
                    </View>
                    <Switch
                      value={authz[item.key]}
                      onValueChange={val => toggleAuthorization(item.key, val)}
                      trackColor={{ false: Colors.inkMuted, true: Colors.signalLive }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* ==================== TAB 4: TRAINING ==================== */}
          {section === 'training' ? (
            <View style={styles.stack}>
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Brain color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>{mind.twinName} · Twin Training</Text>
                  </View>
                  <View style={styles.epochBadge}>
                    <Text style={styles.epochText}>1:1 MEMORY</Text>
                  </View>
                </View>

                <Text style={styles.helperNote}>
                  Every voice roundtable automatically distills your spoken convictions and{' '}
                  {mind.twinName}’s synthesis into durable training pairs—synced to{' '}
                  /api/v1/twin/training and stored on-device.
                </Text>

                <View style={styles.statsRow}>
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{twinTraining.length}</Text>
                    <Text style={styles.statLabel}>Conclusion Pairs</Text>
                  </View>
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{trainingSyncedCount}</Text>
                    <Text style={styles.statLabel}>API Synced</Text>
                  </View>
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{mind.similarityPct}%</Text>
                    <Text style={styles.statLabel}>Twin Fidelity</Text>
                  </View>
                </View>

                <View style={styles.btnRow}>
                  <Pressable
                    onPress={handleSyncTraining}
                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
                  >
                    <RefreshCw color={Colors.inkPrimary} size={14} strokeWidth={2} />
                    <Text style={styles.outlineBtnText}>
                      {syncingTraining ? 'Syncing…' : 'Sync Training'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {twinTraining.length === 0 ? (
                <View style={styles.card}>
                  <View style={styles.emptyTrainingWrap}>
                    <Sparkles color={Colors.inkTertiary} size={22} strokeWidth={1.8} />
                    <Text style={styles.emptyTrainingTitle}>No conclusions captured yet</Text>
                    <Text style={styles.emptyTrainingDesc}>
                      Open any live voice roundtable from Broadcast or Directory and share your
                      conviction—both Your Conclusion and Twin Conclusion appear here automatically.
                    </Text>
                  </View>
                </View>
              ) : (
                twinTraining.map(item => (
                  <View key={item.id} style={styles.card}>
                    <View style={styles.trainingTopRow}>
                      <View style={styles.trainingBadges}>
                        <View style={styles.modeMiniPill}>
                          <Text style={styles.modeMiniText}>
                            {item.mode === 'unified'
                              ? 'AUTO CAST'
                              : item.mode === 'legends'
                                ? 'LEGENDS'
                                : 'REAL BUILDERS'}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.syncTag,
                            item.syncedToBackend ? styles.syncTagOn : styles.syncTagLocal,
                          ]}
                        >
                          <Text
                            style={[
                              styles.syncTagText,
                              item.syncedToBackend && styles.syncTagTextOn,
                            ]}
                          >
                            {item.syncedToBackend ? 'API SYNCED' : 'LOCAL'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.hintText}>{formatShortTime(item.createdAt)}</Text>
                    </View>

                    <Text style={styles.trainingTopic}>{item.topic}</Text>
                    {item.participants.length > 0 ? (
                      <Text style={styles.trainingParticipants}>
                        With {item.participants.join(' & ')}
                      </Text>
                    ) : null}

                    <View style={styles.conclusionBox}>
                      <Text style={styles.conclusionLabel}>YOUR CONCLUSION</Text>
                      <Text style={styles.conclusionBody}>{item.yourConclusion}</Text>
                    </View>

                    <View style={[styles.conclusionBox, styles.twinConclusionBox]}>
                      <Text style={styles.twinConclusionLabel}>
                        TWIN CONCLUSION · {item.twinName.toUpperCase()}
                      </Text>
                      <Text style={styles.conclusionBody}>{item.twinConclusion}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          ) : null}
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
  title: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: Colors.inkPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.inkSecondary,
    marginTop: 2,
  },
  simPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  simPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  segmentOuter: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: '#ECEEF2',
    borderRadius: Radii.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 3,
    borderRadius: Radii.pill,
  },
  segmentBtnActive: {
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    ...Shadows.segmentThumb,
  },
  segmentText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  segmentTextActive: {
    color: Colors.inkPrimary,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 36,
  },
  stack: {
    gap: 14,
  },
  overviewRow: {
    flexDirection: 'row',
    gap: 8,
  },
  overviewCard: {
    flex: 1,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 2,
    ...Shadows.card,
  },
  overviewValue: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  overviewLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  overviewMeta: {
    fontSize: 10,
    color: Colors.inkTertiary,
  },
  card: {
    padding: 16,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 12,
    ...Shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardIconTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  epochBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  epochText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: Colors.inkPrimary,
  },
  tierBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  tierBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  kvRow: {
    flexDirection: 'row',
    gap: 8,
  },
  monoBoxFlex: {
    flex: 1,
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 3,
  },
  monoBox: {
    padding: 12,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  monoLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: Colors.inkTertiary,
  },
  monoValue: {
    fontSize: 11.5,
    lineHeight: 17,
    color: Colors.inkPrimary,
    fontWeight: '600',
  },
  limitHeroBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  limitHeroAmount: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  capBadgeCol: {
    alignItems: 'flex-end',
  },
  capAmount: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  ladderStepsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  ladderCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 2,
  },
  ladderCellReached: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderActive,
  },
  ladderCellActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  ladderCellTier: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.inkTertiary,
  },
  ladderCellVal: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  ladderCellTextReached: {
    color: Colors.inkPrimary,
  },
  ladderCellTextActive: {
    color: Colors.ctaInk,
  },
  rulesList: {
    gap: 7,
    paddingTop: 4,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  ruleKey: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  ruleVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  flashBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  flashText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  passportGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  passportField: {
    width: '48.5%',
    padding: 11,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  passportFieldImmutable: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  passportFieldLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.85,
    color: Colors.inkTertiary,
  },
  passportFieldValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  passportFieldValueLive: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  dualSigBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  dualSigText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCell: {
    flex: 1,
    padding: 10,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 2,
  },
  statValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 10.5,
    color: Colors.inkTertiary,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  outlineBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  primaryBtnFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    marginTop: 2,
    ...Shadows.buttonDark,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.985 }],
  },
  helperNote: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.inkTertiary,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: Colors.inkTertiary,
  },
  hintText: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkTertiary,
    marginTop: 2,
  },
  inlineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    color: Colors.inkPrimary,
    fontSize: 13,
  },
  smallPrimaryBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: Radii.sm,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  smallPrimaryText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  choiceChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  choiceText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  choiceTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
  healthBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  healthBadgeOn: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  healthBadgeOff: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderSubtle,
  },
  healthBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  healthBadgeTextOn: {
    color: Colors.signalLive,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  sourceInfo: {
    flex: 1,
    gap: 3,
  },
  sourceTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sourceTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  readOnlyPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  readOnlyPillText: {
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: Colors.inkTertiary,
  },
  sourceDesc: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkTertiary,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
    ...Shadows.buttonLight,
  },
  signOutBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.signalDanger,
  },
  emptyTrainingWrap: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  emptyTrainingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  emptyTrainingDesc: {
    fontSize: 12.5,
    lineHeight: 19,
    color: Colors.inkSecondary,
    textAlign: 'center',
  },
  trainingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  trainingBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modeMiniPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  modeMiniText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: Colors.inkPrimary,
  },
  syncTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  syncTagOn: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  syncTagLocal: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderSubtle,
  },
  syncTagText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.inkTertiary,
  },
  syncTagTextOn: {
    color: Colors.signalLive,
  },
  trainingTopic: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: Colors.inkPrimary,
  },
  trainingParticipants: {
    fontSize: 11.5,
    color: Colors.inkTertiary,
    marginTop: -6,
  },
  conclusionBox: {
    padding: 12,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  twinConclusionBox: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
    borderLeftWidth: 3,
    borderLeftColor: Colors.inkPrimary,
  },
  conclusionLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkTertiary,
  },
  twinConclusionLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkPrimary,
  },
  conclusionBody: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkPrimary,
  },
});
