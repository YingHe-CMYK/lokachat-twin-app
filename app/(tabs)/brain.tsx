import React, { useCallback, useEffect, useState } from 'react';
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
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  Award,
  Brain,
  CheckCircle2,
  Cpu,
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
import {
  createCommitmentRemote,
  fetchPassportRemote,
  fetchTwinPermissionsRemote,
  saveTwinPermissionsRemote,
  verifyCommitmentRemote,
} from '../../src/services/platformApi';
import {
  DIRECT_LLM_PRESETS,
  hasDirectLlmConfigured,
  testDirectLlmConnection,
} from '../../src/services/directLlm';
import {
  ByokProvider,
  TrustPassportData,
  TwinPermissionsActions,
  TwinPermissionsData,
  TwinPermissionsScopes,
  TwinRole,
  TwinTone,
  VerificationStatus,
} from '../../src/types/twin';

type HubSection = 'profile' | 'passport' | 'authorizations' | 'training';

const BYOK_PROVIDERS: { id: Exclude<ByokProvider, 'auto'>; label: string }[] = [
  { id: 'openai', label: 'OpenAI' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'huggingface', label: 'HuggingFace' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'ollama', label: 'Ollama' },
  { id: 'openai_compatible', label: 'Custom' },
];

const EMPTY_SCOPES: TwinPermissionsScopes = {
  calendar_readonly: false,
  email_readonly: false,
  notes_readonly: false,
  github_readonly: false,
  social_readonly: false,
};

const EMPTY_ACTIONS: TwinPermissionsActions = {
  auto_find_peers: false,
  auto_send_invites: false,
  auto_join_rooms: false,
  auto_sign_commitments: false,
};

const READ_ONLY_SCOPE_META: {
  key: keyof TwinPermissionsScopes;
  title: string;
  desc: string;
}[] = [
  {
    key: 'calendar_readonly',
    title: 'Calendar (Read-Only)',
    desc: 'Focus windows and recurring collaboration cadence.',
  },
  {
    key: 'email_readonly',
    title: 'Email (Read-Only)',
    desc: 'Response timing and counterparty verification threads.',
  },
  {
    key: 'notes_readonly',
    title: 'Notes & Docs (Read-Only)',
    desc: 'Working theses, specs, and architectural memos.',
  },
  {
    key: 'github_readonly',
    title: 'GitHub (Read-Only)',
    desc: 'Shipped repositories, PR history, and technical depth.',
  },
  {
    key: 'social_readonly',
    title: 'Social & Chats (Read-Only)',
    desc: 'Public writing voice and verified peer social graph.',
  },
];

const ACTION_GRANT_META: {
  key: keyof TwinPermissionsActions;
  title: string;
  desc: string;
}[] = [
  {
    key: 'auto_find_peers',
    title: 'Auto-Find Peers',
    desc: 'Run 10-check empirical builder matching against your active topics.',
  },
  {
    key: 'auto_send_invites',
    title: 'Auto-Send Invites',
    desc: 'Dispatch 3-channel outreach invitations when opening a voice room.',
  },
  {
    key: 'auto_join_rooms',
    title: 'Auto-Join Rooms',
    desc: 'Allow your 1:1 Twin to enter live voice roundtables and distill conclusions.',
  },
  {
    key: 'auto_sign_commitments',
    title: 'Auto-Sign Commitments',
    desc: 'Co-sign verified Trust Passport milestones with your Nostr keypair.',
  },
];

const LADDER_PREVIEW = [
  { tier: 0, label: 'T0', amount: '$5k' },
  { tier: 1, label: 'T1', amount: '$15k' },
  { tier: 2, label: 'T2', amount: '$30k' },
  { tier: 3, label: 'T3', amount: '$60k' },
  { tier: 4, label: 'T4', amount: '$120k' },
];

function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

function defaultDueDateIso(): string {
  const d = new Date(Date.now() + 7 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export default function TwinHubScreen() {
  const router = useRouter();
  const {
    mind,
    authSession,
    byokConfig,
    updateByokConfig,
    integrations,
    refreshIntegrations,
    twinTraining,
    syncTwinTraining,
    saveTwinName,
    signOutAndResetSetup,
    apiBaseUrl,
    apiOnline,
    apiHealth,
    updateApiBaseUrl,
    accountServerUrl,
    accountConfig,
    walletAddress,
    privyUserId,
    updateAccountServerUrl,
    vaultIdentity,
    vaultEvents,
    sealVaultMessage,
    rotateVaultKey,
    updateProfile,
  } = useTwin();

  const accountId = authSession?.accountId || authSession?.userId || 'me';

  const [section, setSection] = useState<HubSection>('profile');
  const [syncingTraining, setSyncingTraining] = useState(false);

  // Profile & BYOK local state
  const [twinNameDraft, setTwinNameDraft] = useState(mind.twinName);
  const [nameSavedNote, setNameSavedNote] = useState('');
  const [platformUrlDraft, setPlatformUrlDraft] = useState(apiBaseUrl);
  const [testingApi, setTestingApi] = useState(false);
  const [accountServerDraft, setAccountServerDraft] = useState(accountServerUrl);
  const [testingAccountServer, setTestingAccountServer] = useState(false);
  const [accountServerMsg, setAccountServerMsg] = useState('');
  const [refreshingInt, setRefreshingInt] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [sealingNote, setSealingNote] = useState(false);

  // BYOK LLM draft state
  const [byokProvider, setByokProvider] = useState<ByokProvider>(
    byokConfig.provider === 'auto' ? 'openai' : byokConfig.provider,
  );
  const [byokApiKey, setByokApiKey] = useState(byokConfig.apiKey);
  const [byokModel, setByokModel] = useState(byokConfig.model);
  const [byokBaseUrl, setByokBaseUrl] = useState(byokConfig.baseUrl);
  const [byokSavedNote, setByokSavedNote] = useState('');
  const [testingByok, setTestingByok] = useState(false);
  const [byokTestResult, setByokTestResult] = useState<{ ok: boolean; detail: string } | null>(null);

  // Real Trust Passport state (SQLite when server online, on-device standalone ledger when offline — zero fabricated defaults)
  const [passport, setPassport] = useState<TrustPassportData | null>(null);
  const [passportSource, setPassportSource] = useState<'api' | 'standalone'>('standalone');
  const [passportLoading, setPassportLoading] = useState(true);
  const [passportError, setPassportError] = useState('');
  const [counterpartyDraft, setCounterpartyDraft] = useState('');
  const [amountDraft, setAmountDraft] = useState('500');
  const [criterionDraft, setCriterionDraft] = useState('');
  const [dueDateDraft, setDueDateDraft] = useState(defaultDueDateIso);
  const [creatingCommitment, setCreatingCommitment] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [passportFlash, setPassportFlash] = useState('');

  // Real Twin Permissions state (SQLite or on-device standalone persistence)
  const [permissions, setPermissions] = useState<TwinPermissionsData | null>(null);
  const [permsSource, setPermsSource] = useState<'api' | 'standalone'>('standalone');
  const [permsLoading, setPermsLoading] = useState(true);
  const [permsSaving, setPermsSaving] = useState(false);
  const [permsError, setPermsError] = useState('');

  useEffect(() => {
    setTwinNameDraft(mind.twinName);
  }, [mind.twinName]);

  useEffect(() => {
    setPlatformUrlDraft(apiBaseUrl);
  }, [apiBaseUrl]);

  useEffect(() => {
    setAccountServerDraft(accountServerUrl);
  }, [accountServerUrl]);

  useEffect(() => {
    setByokProvider(byokConfig.provider === 'auto' ? 'openai' : byokConfig.provider);
    setByokApiKey(byokConfig.apiKey);
    setByokModel(byokConfig.model);
    setByokBaseUrl(byokConfig.baseUrl);
  }, [byokConfig.apiKey, byokConfig.baseUrl, byokConfig.model, byokConfig.provider]);

  const loadPassportFromSqlite = useCallback(async () => {
    setPassportLoading(true);
    setPassportError('');
    try {
      const res = await fetchPassportRemote(accountId);
      if (res.ok && res.passport) {
        setPassport(res.passport);
        setPassportSource(res.source || 'standalone');
      } else {
        setPassport(null);
        setPassportError(res.error || 'Cannot load Trust Passport ledger.');
      }
    } finally {
      setPassportLoading(false);
    }
  }, [accountId]);

  const loadPermissionsFromSqlite = useCallback(async () => {
    setPermsLoading(true);
    setPermsError('');
    try {
      const res = await fetchTwinPermissionsRemote(accountId);
      if (res.ok && res.data) {
        setPermissions(res.data);
        setPermsSource(res.source || 'standalone');
      } else {
        setPermissions(null);
        setPermsError(res.error || 'Cannot load Twin permissions.');
      }
    } finally {
      setPermsLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    loadPassportFromSqlite();
    loadPermissionsFromSqlite();
    refreshIntegrations().catch(() => {});
  }, [loadPassportFromSqlite, loadPermissionsFromSqlite, refreshIntegrations]);

  const tapHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const handleSaveTwinName = async () => {
    const clean = twinNameDraft.trim();
    if (!clean) return;
    tapHaptic();
    const res = await saveTwinName(clean);
    setNameSavedNote(res.ok ? 'Saved' : 'Offline');
    setTimeout(() => setNameSavedNote(''), 2000);
  };

  const handleSelectByokPreset = (presetId: Exclude<ByokProvider, 'auto'>) => {
    tapHaptic();
    const preset = DIRECT_LLM_PRESETS[presetId];
    const allDefaultModels = new Set(Object.values(DIRECT_LLM_PRESETS).map(p => p.defaultModel));
    const allDefaultBases = new Set(Object.values(DIRECT_LLM_PRESETS).map(p => p.baseUrl));
    setByokProvider(presetId);
    if (!byokModel.trim() || allDefaultModels.has(byokModel.trim())) {
      setByokModel(preset.defaultModel);
    }
    if (!byokBaseUrl.trim() || allDefaultBases.has(byokBaseUrl.trim())) {
      setByokBaseUrl(preset.baseUrl);
    }
    setByokTestResult(null);
  };

  const handleTestAndSaveByok = async () => {
    tapHaptic();
    const nextConfig = {
      provider: byokProvider,
      apiKey: byokApiKey.trim(),
      model: byokModel.trim(),
      baseUrl: byokBaseUrl.trim(),
    };
    updateByokConfig(nextConfig);
    setTestingByok(true);
    setByokTestResult(null);
    setByokSavedNote('');
    try {
      const probe = await testDirectLlmConnection(nextConfig);
      setByokTestResult({ ok: probe.ok, detail: probe.detail });
      if (probe.ok) {
        setByokSavedNote(`Verified · ${probe.latencyMs}ms`);
        setTimeout(() => setByokSavedNote(''), 3200);
      }
    } finally {
      setTestingByok(false);
    }
  };

  const handleSaveAndTestApi = async () => {
    setTestingApi(true);
    try {
      const health = await updateApiBaseUrl(platformUrlDraft);
      await Promise.all([
        refreshIntegrations(),
        loadPassportFromSqlite(),
        loadPermissionsFromSqlite(),
      ]);
      if (!health.ok) {
        // Standalone mode active cleanly
      }
    } finally {
      setTestingApi(false);
    }
  };

  const handleClearServerUrl = async () => {
    tapHaptic();
    setPlatformUrlDraft('');
    setTestingApi(true);
    try {
      await updateApiBaseUrl('');
      await Promise.all([
        refreshIntegrations(),
        loadPassportFromSqlite(),
        loadPermissionsFromSqlite(),
      ]);
    } finally {
      setTestingApi(false);
    }
  };

  const handleTestAccountServer = async () => {
    tapHaptic();
    setTestingAccountServer(true);
    setAccountServerMsg('');
    try {
      const res = await updateAccountServerUrl(accountServerDraft);
      if (res.ok && res.config.ready) {
        setAccountServerMsg(
          `Privy Ready · ${res.config.appId ? res.config.appId : 'Connected'}`,
        );
      } else if (res.ok) {
        setAccountServerMsg('Account Server reachable · Privy App ID not configured');
      } else {
        setAccountServerMsg(res.error || 'Not Configured');
      }
    } finally {
      setTestingAccountServer(false);
    }
  };

  const handleRefreshIntegrations = async () => {
    setRefreshingInt(true);
    try {
      await refreshIntegrations();
    } finally {
      setRefreshingInt(false);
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

  const handleCreateCommitment = async () => {
    const counterparty = counterpartyDraft.trim();
    const criterion = criterionDraft.trim();
    const amountNum = Number(amountDraft);
    const dueDate = dueDateDraft.trim() || defaultDueDateIso();
    if (!counterparty || !criterion || !Number.isFinite(amountNum) || amountNum <= 0) {
      setPassportError('Enter counterparty, positive USD amount, and verifiable criterion.');
      return;
    }
    tapHaptic();
    setCreatingCommitment(true);
    setPassportError('');
    try {
      const res = await createCommitmentRemote({
        accountId,
        counterparty,
        amountUsd: amountNum,
        criterion,
        dueDate,
      });
      if (res.ok && res.passport) {
        setPassport(res.passport);
        setCounterpartyDraft('');
        setCriterionDraft('');
        setPassportFlash(
          `Appended SHA-256 commitment #${res.commitment?.commitment_id.slice(0, 10) || ''} to ${apiOnline ? 'SQLite ledger' : 'On-Device Vault (SHA-256)'}.`,
        );
        setTimeout(() => setPassportFlash(''), 3200);
      } else {
        setPassportError(res.error || 'Failed to create commitment.');
      }
    } finally {
      setCreatingCommitment(false);
    }
  };

  const handleVerifyCommitment = async (commitmentId: string, status: VerificationStatus) => {
    tapHaptic();
    setVerifyingId(commitmentId);
    setPassportError('');
    try {
      const res = await verifyCommitmentRemote(commitmentId, status, accountId);
      if (res.ok && res.passport) {
        setPassport(res.passport);
        setPassportFlash(
          `Verified as ${status.replace(/_/g, ' ')} · Limit now $${res.passport.credit_limit_usd.toLocaleString()}.`,
        );
        setTimeout(() => setPassportFlash(''), 3200);
      } else {
        setPassportError(res.error || 'Failed to verify commitment.');
      }
    } finally {
      setVerifyingId(null);
    }
  };

  const handleToggleScope = async (key: keyof TwinPermissionsScopes, value: boolean) => {
    tapHaptic();
    const prev = permissions;
    const optimisticScopes: TwinPermissionsScopes = {
      ...(prev?.scopes || EMPTY_SCOPES),
      [key]: value,
    };
    setPermissions({
      account_id: prev?.account_id || accountId,
      scopes: optimisticScopes,
      actions: prev?.actions || EMPTY_ACTIONS,
      updated_at: prev?.updated_at || null,
    });
    setPermsSaving(true);
    setPermsError('');
    try {
      const res = await saveTwinPermissionsRemote({
        accountId,
        scopes: { [key]: value },
      });
      if (res.ok && res.data) {
        setPermissions(res.data);
      } else {
        setPermissions(prev);
        setPermsError(res.error || 'Failed to save permission.');
      }
    } finally {
      setPermsSaving(false);
    }
  };

  const handleToggleAction = async (key: keyof TwinPermissionsActions, value: boolean) => {
    tapHaptic();
    const prev = permissions;
    const optimisticActions: TwinPermissionsActions = {
      ...(prev?.actions || EMPTY_ACTIONS),
      [key]: value,
    };
    setPermissions({
      account_id: prev?.account_id || accountId,
      scopes: prev?.scopes || EMPTY_SCOPES,
      actions: optimisticActions,
      updated_at: prev?.updated_at || null,
    });
    setPermsSaving(true);
    setPermsError('');
    try {
      const res = await saveTwinPermissionsRemote({
        accountId,
        actions: { [key]: value },
      });
      if (res.ok && res.data) {
        setPermissions(res.data);
      } else {
        setPermissions(prev);
        setPermsError(res.error || 'Failed to save permission.');
      }
    } finally {
      setPermsSaving(false);
    }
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

  const activeScopes = permissions?.scopes || EMPTY_SCOPES;
  const activeActions = permissions?.actions || EMPTY_ACTIONS;
  const activeScopeCount = READ_ONLY_SCOPE_META.filter(i => activeScopes[i.key]).length;
  const activeActionCount = ACTION_GRANT_META.filter(i => activeActions[i.key]).length;
  const totalAuthzActive = activeScopeCount + activeActionCount;
  const trainingSyncedCount = twinTraining.filter(t => t.syncedToBackend).length;

  const resolvedCount = passport
    ? passport.fulfilled_count + passport.disputed_count + passport.defaulted_count
    : 0;
  const onTimeRateLabel =
    passport && resolvedCount > 0
      ? `${((passport.fulfilled_on_time_count / resolvedCount) * 100).toFixed(1)}%`
      : '—';
  const disputeRateLabel =
    passport && resolvedCount > 0
      ? `${((passport.disputed_count / resolvedCount) * 100).toFixed(1)}%`
      : '0.0%';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>{mind.twinName || 'Nora'} · Twin Hub</Text>
            <Text style={styles.subtitle}>
              1:1 AI Twin · Epoch #{vaultIdentity.keyEpoch} ·{' '}
              {apiOnline ? 'Loka Server Live' : 'Standalone Direct Mode'}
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
          {/* ==================== TAB 1: PROFILE & INTEGRATIONS ==================== */}
          {section === 'profile' ? (
            <View style={styles.stack}>
              {/* Quick Status Overview Strip (100% Real SQLite State) */}
              <View style={styles.overviewRow}>
                <Pressable
                  onPress={() => setSection('passport')}
                  style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
                >
                  <Text style={styles.overviewValue}>
                    {passport ? `$${passport.credit_limit_usd.toLocaleString()}` : '—'}
                  </Text>
                  <Text style={styles.overviewLabel}>Entrusted Limit</Text>
                  <Text style={styles.overviewMeta}>
                    {passport
                      ? `Tier ${passport.tier} · ${passport.fulfilled_count} done`
                      : 'Loading'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setSection('authorizations')}
                  style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
                >
                  <Text style={styles.overviewValue}>
                    {permissions ? `${totalAuthzActive}/9` : '—'}
                  </Text>
                  <Text style={styles.overviewLabel}>Authorizations</Text>
                  <Text style={styles.overviewMeta}>
                    {permissions ? `${activeScopeCount} scope · ${activeActionCount} act` : 'Loading'}
                  </Text>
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

              {/* Standalone Direct BYOK LLM Configuration (Works without any backend server!) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Cpu color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>BYOK Live LLM API</Text>
                  </View>
                  <View
                    style={[
                      styles.healthBadge,
                      hasDirectLlmConfigured(byokConfig) ? styles.healthBadgeOn : styles.healthBadgeOff,
                    ]}
                  >
                    <Text
                      style={[
                        styles.healthBadgeText,
                        hasDirectLlmConfigured(byokConfig) && styles.healthBadgeTextOn,
                      ]}
                    >
                      {hasDirectLlmConfigured(byokConfig) ? 'DIRECT READY' : 'NOT SET'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.helperNote}>
                  Runs standalone directly from this device via native HTTPS (no Loka server
                  required). Pick a provider, paste your API key, and tap Test &amp; Save.
                </Text>

                <Text style={styles.fieldLabel}>PROVIDER PRESET</Text>
                <View style={styles.chipWrap}>
                  {BYOK_PROVIDERS.map(p => {
                    const active = byokProvider === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => handleSelectByokPreset(p.id)}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                      >
                        <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                          {p.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>API KEY (STORED ON-DEVICE ONLY)</Text>
                <TextInput
                  value={byokApiKey}
                  onChangeText={val => {
                    setByokApiKey(val);
                    setByokTestResult(null);
                  }}
                  placeholder={
                    byokProvider !== 'auto'
                      ? DIRECT_LLM_PRESETS[byokProvider].keyPlaceholder
                      : 'sk-… / sk-or-… / sk-ant-… / AIza…'
                  }
                  placeholderTextColor={Colors.inkTertiary}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.textInputFull}
                />

                <Text style={styles.fieldLabel}>MODEL</Text>
                <TextInput
                  value={byokModel}
                  onChangeText={setByokModel}
                  placeholder={
                    byokProvider !== 'auto'
                      ? DIRECT_LLM_PRESETS[byokProvider].defaultModel
                      : 'gpt-4o-mini'
                  }
                  placeholderTextColor={Colors.inkTertiary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.textInputFull}
                />

                <Text style={styles.fieldLabel}>BASE URL</Text>
                <TextInput
                  value={byokBaseUrl}
                  onChangeText={setByokBaseUrl}
                  placeholder={
                    byokProvider !== 'auto'
                      ? DIRECT_LLM_PRESETS[byokProvider].baseUrl
                      : 'https://api.openai.com/v1'
                  }
                  placeholderTextColor={Colors.inkTertiary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.textInputFull}
                />

                <Pressable
                  onPress={handleTestAndSaveByok}
                  disabled={testingByok}
                  style={({ pressed }) => [styles.primaryBtnFull, pressed && styles.pressed]}
                >
                  {testingByok ? (
                    <ActivityIndicator size="small" color={Colors.ctaInk} />
                  ) : (
                    <CheckCircle2 color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {testingByok
                      ? 'Testing Live Connection…'
                      : byokSavedNote || 'Test & Save API Key'}
                  </Text>
                </Pressable>

                {byokTestResult ? (
                  <View
                    style={byokTestResult.ok ? styles.flashBox : styles.errorBox}
                  >
                    {byokTestResult.ok ? (
                      <CheckCircle2 color={Colors.signalLive} size={14} strokeWidth={2.2} />
                    ) : (
                      <AlertCircle color={Colors.signalDanger} size={14} strokeWidth={2.2} />
                    )}
                    <Text
                      style={byokTestResult.ok ? styles.flashText : styles.errorText}
                    >
                      {byokTestResult.detail}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Live System Integrations Probe (Standalone-aware) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Server
                      color={integrations?.ok ? Colors.signalLive : Colors.inkSecondary}
                      size={15}
                      strokeWidth={2}
                    />
                    <Text style={styles.cardTitle}>Runtime &amp; Integrations</Text>
                  </View>
                  <Pressable
                    onPress={handleRefreshIntegrations}
                    style={({ pressed }) => [styles.miniRefreshBtn, pressed && styles.pressed]}
                  >
                    <RefreshCw color={Colors.inkPrimary} size={11} strokeWidth={2.2} />
                    <Text style={styles.miniRefreshText}>
                      {refreshingInt ? 'Probing…' : 'Probe'}
                    </Text>
                  </Pressable>
                </View>

                {integrations ? (
                  <View style={styles.rulesList}>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>Runtime Mode</Text>
                      <Text style={styles.ruleValLive}>Loka Server ({integrations.database.engine})</Text>
                    </View>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>World Compiler W(q,t)</Text>
                      <Text style={styles.ruleValLive}>
                        {integrations.world_compiler.backend} · {integrations.world_compiler.ontology_version}
                      </Text>
                    </View>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>Live LLM</Text>
                      <Text
                        style={
                          integrations.llm.configured || hasDirectLlmConfigured(byokConfig)
                            ? styles.ruleValLive
                            : styles.ruleValMuted
                        }
                      >
                        {integrations.llm.configured
                          ? `${integrations.llm.active_provider} (${integrations.llm.available_models[0] || 'ready'})`
                          : hasDirectLlmConfigured(byokConfig)
                            ? `Direct BYOK (${byokConfig.provider})`
                            : 'Not configured'}
                      </Text>
                    </View>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>Email Delivery</Text>
                      <Text
                        style={
                          integrations.email.configured ? styles.ruleValLive : styles.ruleValMuted
                        }
                      >
                        {integrations.email.configured
                          ? integrations.email.provider || 'Configured'
                          : 'Not configured (dev/queued)'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.rulesList}>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>Runtime Mode</Text>
                      <Text style={styles.ruleValLive}>Standalone (On-Device Direct API)</Text>
                    </View>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>Direct LLM API</Text>
                      <Text
                        style={
                          hasDirectLlmConfigured(byokConfig)
                            ? styles.ruleValLive
                            : styles.ruleValMuted
                        }
                      >
                        {hasDirectLlmConfigured(byokConfig)
                          ? `${byokConfig.provider} · ${byokConfig.model || 'default'}`
                          : 'Enter API key above'}
                      </Text>
                    </View>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>Ledger &amp; Permissions</Text>
                      <Text style={styles.ruleValLive}>Local AsyncStorage (SHA-256)</Text>
                    </View>
                    <View style={styles.ruleRow}>
                      <Text style={styles.ruleKey}>Nostr E2EE Vault</Text>
                      <Text style={styles.ruleValLive}>Active · Epoch #{vaultIdentity.keyEpoch}</Text>
                    </View>
                  </View>
                )}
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
                      {accountId}
                    </Text>
                  </View>
                </View>

                <View style={styles.monoBox}>
                  <Text style={styles.monoLabel}>
                    NOSTR PUBLIC KEY (NPUB) · {vaultIdentity.cipherName}
                  </Text>
                  <Text style={styles.monoValue} numberOfLines={2}>
                    {vaultIdentity.npub}
                  </Text>
                </View>

                {walletAddress ? (
                  <View style={styles.monoBox}>
                    <Text style={styles.monoLabel}>
                      PRIVY EMBEDDED WALLET{privyUserId ? ` · ${privyUserId.slice(0, 14)}` : ''}
                    </Text>
                    <Text style={styles.monoValue} numberOfLines={1}>
                      {walletAddress}
                    </Text>
                  </View>
                ) : null}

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

              {/* Optional Loka Server URL & Sign Out */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.eyebrow}>LOKA SERVER URL (OPTIONAL)</Text>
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
                      {apiOnline ? 'SYNCED' : 'STANDALONE'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.helperNote}>
                  Leave empty to run 100% standalone. Connect a Loka Server to sync SQLite WAL
                  ledgers and compile server-side W(q,t) manifests.
                </Text>

                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={platformUrlDraft}
                    onChangeText={setPlatformUrlDraft}
                    placeholder="Optional: http://127.0.0.1:8000"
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
                      <Text style={styles.smallPrimaryText}>Save</Text>
                    )}
                  </Pressable>
                </View>

                {platformUrlDraft.trim() ? (
                  <Pressable
                    onPress={handleClearServerUrl}
                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.outlineBtnText}>Clear URL · Pure Standalone Mode</Text>
                  </Pressable>
                ) : null}

                {apiHealth ? (
                  <Text style={styles.helperNote}>
                    {apiHealth.baseUrl ? `${apiHealth.baseUrl} · ` : ''}
                    {apiHealth.statusText}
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

          {/* ==================== TAB 2: REAL SQLITE TRUST PASSPORT ==================== */}
          {section === 'passport' ? (
            <View style={styles.stack}>
              {passportError ? (
                <View style={styles.errorBox}>
                  <AlertCircle color={Colors.signalDanger} size={14} strokeWidth={2.2} />
                  <Text style={styles.errorText}>{passportError}</Text>
                </View>
              ) : null}

              {/* Entrusted Limit Ladder Card (100% SQLite-Computed) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Award color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Trust Passport Ledger</Text>
                  </View>
                  <Pressable
                    onPress={loadPassportFromSqlite}
                    style={({ pressed }) => [styles.miniRefreshBtn, pressed && styles.pressed]}
                  >
                    <RefreshCw color={Colors.inkPrimary} size={11} strokeWidth={2.2} />
                    <Text style={styles.miniRefreshText}>
                      {passportLoading
                        ? 'Loading…'
                        : apiOnline
                          ? 'Sync SQLite'
                          : 'Refresh Vault'}
                    </Text>
                  </Pressable>
                </View>

                {passportLoading && !passport ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={Colors.inkPrimary} />
                    <Text style={styles.helperNote}>
                      {apiOnline
                        ? 'Loading SQLite ledger (/api/v1/passport/me)…'
                        : 'Loading On-Device Vault (SHA-256)…'}
                    </Text>
                  </View>
                ) : passport ? (
                  <>
                    <View style={styles.limitHeroBox}>
                      <View>
                        <Text style={styles.monoLabel}>
                          TIER {passport.tier} · ENTRUSTED LIMIT
                        </Text>
                        <Text style={styles.limitHeroAmount}>
                          ${passport.credit_limit_usd.toLocaleString()}
                        </Text>
                      </View>
                      <View style={styles.capBadgeCol}>
                        <Text style={styles.monoLabel}>SINGLE-TX CAP (≤30%)</Text>
                        <Text style={styles.capAmount}>
                          ${passport.single_tx_cap_usd.toLocaleString()}
                        </Text>
                      </View>
                    </View>

                    {/* Tier Ladder */}
                    <View style={styles.ladderStepsRow}>
                      {LADDER_PREVIEW.map(t => {
                        const reached = passport.tier >= t.tier;
                        const active = passport.tier === t.tier;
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
                              {t.label}
                            </Text>
                            <Text
                              style={[
                                styles.ladderCellVal,
                                reached && styles.ladderCellTextReached,
                                active && styles.ladderCellTextActive,
                              ]}
                            >
                              {t.amount}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    {/* Real Escalation Rules */}
                    <View style={styles.rulesList}>
                      <View style={styles.ruleRow}>
                        <Text style={styles.ruleKey}>Unverified Baseline</Text>
                        <Text style={styles.ruleVal}>
                          ${passport.base_credit_limit_usd.toLocaleString()} (Tier 0)
                        </Text>
                      </View>
                      <View style={styles.ruleRow}>
                        <Text style={styles.ruleKey}>1st Verified Fulfillment</Text>
                        <Text style={styles.ruleVal}>3x boost → $15,000 (Tier 1)</Text>
                      </View>
                      <View style={styles.ruleRow}>
                        <Text style={styles.ruleKey}>5 Consecutive On-Time</Text>
                        <Text style={styles.ruleVal}>
                          2x limit ({passport.on_time_streak % 5}/5 streak)
                        </Text>
                      </View>
                      <View style={styles.ruleRow}>
                        <Text style={styles.ruleKey}>1 Default Event</Text>
                        <Text style={styles.ruleVal}>Drop 2 tiers · Immutable SHA-256</Text>
                      </View>
                    </View>
                  </>
                ) : null}
              </View>

              {/* 7 Real Record Passport Metrics (Computed Strictly from SQLite) */}
              {passport ? (
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.eyebrow}>
                      RECORD PASSPORT ·{' '}
                      {apiOnline && passportSource === 'api'
                        ? 'SQLITE VERIFIED'
                        : 'ON-DEVICE VAULT (SHA-256)'}
                    </Text>
                    <Text style={styles.hintText}>
                      #{passport.chain_head_hash.slice(0, 10)}
                    </Text>
                  </View>

                  <View style={styles.passportGrid}>
                    <View style={styles.passportField}>
                      <Text style={styles.passportFieldLabel}>VERIFIED VOLUME</Text>
                      <Text style={styles.passportFieldValue}>
                        ${passport.verified_volume_usd.toLocaleString()}
                      </Text>
                    </View>

                    <View style={styles.passportField}>
                      <Text style={styles.passportFieldLabel}>ON-TIME RATE</Text>
                      <Text style={styles.passportFieldValue}>{onTimeRateLabel}</Text>
                    </View>

                    <View style={styles.passportField}>
                      <Text style={styles.passportFieldLabel}>DISPUTE RATE</Text>
                      <Text style={styles.passportFieldValue}>{disputeRateLabel}</Text>
                    </View>

                    <View style={styles.passportField}>
                      <Text style={styles.passportFieldLabel}>BRIER CALIBRATION</Text>
                      <Text style={styles.passportFieldValue}>
                        {passport.brier_score !== null ? passport.brier_score.toFixed(4) : 'N/A'}
                      </Text>
                    </View>

                    <View style={[styles.passportField, styles.passportFieldImmutable]}>
                      <Text style={styles.passportFieldLabel}>DEFAULT RECORD</Text>
                      <Text style={styles.passportFieldValueLive}>
                        {passport.defaulted_count} · Immutable
                      </Text>
                    </View>

                    <View style={styles.passportField}>
                      <Text style={styles.passportFieldLabel}>COUNTERPARTIES</Text>
                      <Text style={styles.passportFieldValue}>
                        {passport.unique_counterparties} verified
                      </Text>
                    </View>
                  </View>

                  <View style={styles.dualSigBanner}>
                    <ShieldCheck color={Colors.signalLive} size={15} strokeWidth={2.1} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.passportFieldLabel}>SHA-256 CHAIN HEAD</Text>
                      <Text style={styles.dualSigText} numberOfLines={1}>
                        {passport.chain_head_hash}
                      </Text>
                    </View>
                  </View>
                </View>
              ) : null}

              {/* Append Real SHA-256 Commitment Form (POST /api/v1/passport/commitments) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.eyebrow}>NEW VERIFIABLE COMMITMENT</Text>
                  <Text style={styles.hintText}>
                    {apiOnline && passportSource === 'api'
                      ? 'SQLite WAL'
                      : 'On-Device Vault (SHA-256)'}
                  </Text>
                </View>

                <TextInput
                  value={counterpartyDraft}
                  onChangeText={setCounterpartyDraft}
                  placeholder="Counterparty (e.g. Pipe, Stripe, Elena Vance)"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.textInputFull}
                />

                <View style={styles.kvRow}>
                  <TextInput
                    value={amountDraft}
                    onChangeText={setAmountDraft}
                    placeholder="Amount USD"
                    placeholderTextColor={Colors.inkTertiary}
                    keyboardType="numeric"
                    style={styles.textInput}
                  />
                  <TextInput
                    value={dueDateDraft}
                    onChangeText={setDueDateDraft}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.textInput}
                  />
                </View>

                <TextInput
                  value={criterionDraft}
                  onChangeText={setCriterionDraft}
                  placeholder="Deliverable & verification criterion…"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.textInputFull}
                />

                <Pressable
                  onPress={handleCreateCommitment}
                  disabled={creatingCommitment}
                  style={({ pressed }) => [styles.primaryBtnFull, pressed && styles.pressed]}
                >
                  {creatingCommitment ? (
                    <ActivityIndicator size="small" color={Colors.ctaInk} />
                  ) : (
                    <Plus color={Colors.ctaInk} size={15} strokeWidth={2.4} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {creatingCommitment
                      ? apiOnline
                        ? 'Writing to SQLite…'
                        : 'Sealing to Local Vault…'
                      : 'Create SHA-256 Commitment'}
                  </Text>
                </Pressable>

                {passportFlash ? (
                  <View style={styles.flashBox}>
                    <CheckCircle2 color={Colors.signalLive} size={14} strokeWidth={2.2} />
                    <Text style={styles.flashText}>{passportFlash}</Text>
                  </View>
                ) : null}
              </View>

              {/* Real Commitments Ledger Rows + Verify Actions */}
              {passport ? (
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.eyebrow}>
                      COMMITMENTS LEDGER ({passport.commitments.length})
                    </Text>
                    <Text style={styles.hintText}>
                      {apiOnline && passportSource === 'api'
                        ? 'SQLite WAL'
                        : 'Local AsyncStorage'}
                    </Text>
                  </View>

                  {passport.commitments.length === 0 ? (
                    <Text style={styles.helperNote}>
                      0 commitments on record. New accounts honestly start at Tier 0 ($5,000 base
                      limit, $0 verified volume) until you log and verify your first commitment.
                    </Text>
                  ) : (
                    passport.commitments.map(c => (
                      <View key={c.commitment_id} style={styles.commitmentCard}>
                        <View style={styles.cardHeaderRow}>
                          <Text style={styles.commitmentTitle} numberOfLines={1}>
                            {c.counterparty} · ${c.amount_usd.toLocaleString()}
                          </Text>
                          <View
                            style={[
                              styles.syncTag,
                              c.status === 'fulfilled_on_time'
                                ? styles.syncTagOn
                                : c.status === 'defaulted' || c.status === 'disputed'
                                  ? styles.syncTagErr
                                  : styles.syncTagLocal,
                            ]}
                          >
                            <Text
                              style={[
                                styles.syncTagText,
                                c.status === 'fulfilled_on_time' && styles.syncTagTextOn,
                                (c.status === 'defaulted' || c.status === 'disputed') &&
                                  styles.syncTagTextErr,
                              ]}
                            >
                              {c.status.toUpperCase()}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.commitmentCriterion}>{c.criterion}</Text>
                        <Text style={styles.commitmentMeta}>
                          Due {c.due_date} · SHA-256 #{c.digest_sha256.slice(0, 14)}
                        </Text>

                        {c.status === 'open' ? (
                          <View style={styles.verifyActionsRow}>
                            <Pressable
                              onPress={() =>
                                handleVerifyCommitment(c.commitment_id, 'fulfilled_on_time')
                              }
                              disabled={verifyingId === c.commitment_id}
                              style={({ pressed }) => [
                                styles.verifyPrimaryBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.verifyPrimaryText}>
                                {verifyingId === c.commitment_id ? 'Verifying…' : 'Fulfilled On-Time'}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() =>
                                handleVerifyCommitment(c.commitment_id, 'fulfilled_late')
                              }
                              disabled={verifyingId === c.commitment_id}
                              style={({ pressed }) => [
                                styles.verifyOutlineBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.verifyOutlineText}>Late</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => handleVerifyCommitment(c.commitment_id, 'disputed')}
                              disabled={verifyingId === c.commitment_id}
                              style={({ pressed }) => [
                                styles.verifyOutlineBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.verifyOutlineText}>Dispute</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    ))
                  )}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* ==================== TAB 3: REAL SQLITE AUTHORIZATIONS ==================== */}
          {section === 'authorizations' ? (
            <View style={styles.stack}>
              {permsError ? (
                <View style={styles.errorBox}>
                  <AlertCircle color={Colors.signalDanger} size={14} strokeWidth={2.2} />
                  <Text style={styles.errorText}>{permsError}</Text>
                </View>
              ) : null}

              {/* 5 Read-Only Data Scopes (SQLite /api/v1/twin/permissions) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <SlidersHorizontal color={Colors.inkPrimary} size={15} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Read-Only Data Scopes</Text>
                  </View>
                  <Text style={styles.hintText}>
                    {permsLoading
                      ? 'Loading…'
                      : permsSaving
                        ? 'Saving…'
                        : `${activeScopeCount}/5 · ${apiOnline && permsSource === 'api' ? 'SQLite' : 'Local AsyncStorage'}`}
                  </Text>
                </View>
                <Text style={styles.helperNote}>
                  {apiOnline && permsSource === 'api'
                    ? 'Persisted directly in SQLite via GET/PUT /api/v1/twin/permissions.'
                    : 'Persisted in Local AsyncStorage (Standalone). Auto-syncs if a Loka Server URL is connected.'}
                  {permissions?.updated_at ? ` Last updated: ${permissions.updated_at.slice(0, 19)}` : ''}
                </Text>

                {READ_ONLY_SCOPE_META.map(item => (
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
                      value={Boolean(activeScopes[item.key])}
                      onValueChange={val => handleToggleScope(item.key, val)}
                      disabled={permsLoading}
                      trackColor={{ false: Colors.inkMuted, true: Colors.signalLive }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ))}
              </View>

              {/* 4 Twin Action Grants (SQLite /api/v1/twin/permissions) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <ShieldCheck color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Twin Action Grants</Text>
                  </View>
                  <Text style={styles.hintText}>{activeActionCount}/4 enabled</Text>
                </View>
                <Text style={styles.helperNote}>
                  Explicitly authorize what {mind.twinName} may execute autonomously.
                </Text>

                {ACTION_GRANT_META.map(item => (
                  <View key={item.key} style={styles.sourceRow}>
                    <View style={styles.sourceInfo}>
                      <Text style={styles.sourceTitle}>{item.title}</Text>
                      <Text style={styles.sourceDesc}>{item.desc}</Text>
                    </View>
                    <Switch
                      value={Boolean(activeActions[item.key])}
                      onValueChange={val => handleToggleAction(item.key, val)}
                      disabled={permsLoading}
                      trackColor={{ false: Colors.inkMuted, true: Colors.signalLive }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ))}
              </View>

              {/* Optional Server Connections: Loka Platform (:8000) & Account Server / Privy (:8780) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Server color={Colors.inkPrimary} size={15} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Server Connections (Optional)</Text>
                  </View>
                  <View
                    style={[
                      styles.healthBadge,
                      apiOnline || accountConfig?.ready ? styles.healthBadgeOn : styles.healthBadgeOff,
                    ]}
                  >
                    <Text
                      style={[
                        styles.healthBadgeText,
                        (apiOnline || accountConfig?.ready) && styles.healthBadgeTextOn,
                      ]}
                    >
                      {apiOnline || accountConfig?.ready ? 'CONNECTED' : 'STANDALONE'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>LOKA PLATFORM SERVER URL (:8000)</Text>
                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={platformUrlDraft}
                    onChangeText={setPlatformUrlDraft}
                    placeholder="Optional: http://127.0.0.1:8000"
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
                      <Text style={styles.smallPrimaryText}>Save</Text>
                    )}
                  </Pressable>
                </View>

                <Text style={styles.fieldLabel}>ACCOUNT SERVER (:8780 / PRIVY)</Text>
                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={accountServerDraft}
                    onChangeText={setAccountServerDraft}
                    placeholder="Optional: http://127.0.0.1:8780"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.textInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Pressable
                    onPress={handleTestAccountServer}
                    style={({ pressed }) => [styles.smallPrimaryBtn, pressed && styles.pressed]}
                  >
                    {testingAccountServer ? (
                      <ActivityIndicator size="small" color={Colors.ctaInk} />
                    ) : (
                      <Text style={styles.smallPrimaryText}>Test /api/config</Text>
                    )}
                  </Pressable>
                </View>

                <View style={styles.ruleRow}>
                  <Text style={styles.ruleKey}>Privy Identity Bridge</Text>
                  <Text
                    style={
                      accountConfig?.ready ? styles.ruleValLive : styles.ruleValMuted
                    }
                    numberOfLines={1}
                  >
                    {accountConfig?.ready
                      ? `Privy Ready · ${accountConfig.appId}`
                      : accountServerMsg || 'Not Configured'}
                  </Text>
                </View>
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
                    <Text style={styles.epochText}>
                      {apiOnline ? 'SQLITE MEMORY' : 'LOCAL VAULT'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.helperNote}>
                  {apiOnline
                    ? 'Real conclusions captured from live exchanges—persisted in SQLite via /api/v1/twin/training and injected into future prompts.'
                    : 'Real conclusions captured from live exchanges—persisted in Local AsyncStorage and injected into future prompts.'}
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
                      Open a live voice room and complete a real LLM turn—both Your Conclusion and
                      the live model response appear here automatically.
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
  miniRefreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  miniRefreshText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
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
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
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
    fontSize: 28,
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
    gap: 6,
    paddingTop: 2,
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
  ruleValLive: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  ruleValMuted: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkTertiary,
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: Colors.signalDanger,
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
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  commitmentCard: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 6,
  },
  commitmentTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    flex: 1,
  },
  commitmentCriterion: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  commitmentMeta: {
    fontSize: 11,
    color: Colors.inkTertiary,
    fontVariant: ['tabular-nums'],
  },
  verifyActionsRow: {
    flexDirection: 'row',
    gap: 7,
    paddingTop: 4,
  },
  verifyPrimaryBtn: {
    flex: 1,
    height: 34,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    ...Shadows.buttonDark,
  },
  verifyPrimaryText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  verifyOutlineBtn: {
    height: 34,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    ...Shadows.buttonLight,
  },
  verifyOutlineText: {
    fontSize: 11.5,
    fontWeight: '700',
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
  textInputFull: {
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
    gap: 7,
  },
  choiceChip: {
    paddingHorizontal: 12,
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
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  healthBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.signalDanger,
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
  syncTagErr: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  syncTagText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.inkTertiary,
  },
  syncTagTextOn: {
    color: Colors.signalLive,
  },
  syncTagTextErr: {
    color: Colors.signalDanger,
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
