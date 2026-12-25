import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Brain,
  CheckCircle2,
  Code2,
  Cpu,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import { SOURCE_CATALOG, useTwin } from '../../src/store/TwinContext';
import { testModelConnection } from '../../src/services/llmProvider';
import { NostrVaultEvent } from '../../src/services/nostrVault';
import { TwinRole, TwinTone } from '../../src/types/twin';

type VaultSection = 'training' | 'nostr' | 'models' | 'platform';
type ManagedPlan = 'managed_pro' | 'local_demo' | 'custom_llm';

function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

export default function VaultScreen() {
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
    updateRelayUrl,
    decryptVaultEventLocal,
    updateLlmConfig,
    updateProfile,
    connectSource,
    disconnectSource,
  } = useTwin();

  const [section, setSection] = useState<VaultSection>('training');
  const [syncingTraining, setSyncingTraining] = useState(false);

  // Nostr Vault local state
  const [decryptedMap, setDecryptedMap] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [relayDraft, setRelayDraft] = useState(vaultIdentity.relayUrl);
  const [relaySavedNote, setRelaySavedNote] = useState('');
  const [rotating, setRotating] = useState(false);
  const [sealingTest, setSealingTest] = useState(false);

  // Models & BYOK local state
  const [selectedPlan, setSelectedPlan] = useState<ManagedPlan>(
    mind.llmConfig.mode === 'custom_llm' ? 'custom_llm' : 'managed_pro',
  );
  const [baseUrlDraft, setBaseUrlDraft] = useState(mind.llmConfig.baseUrl);
  const [modelDraft, setModelDraft] = useState(mind.llmConfig.model);
  const [apiKeyDraft, setApiKeyDraft] = useState(mind.llmConfig.apiKey);
  const [testingModel, setTestingModel] = useState(false);
  const [modelTestMsg, setModelTestMsg] = useState('');

  // Platform & Sources local state
  const [platformUrlDraft, setPlatformUrlDraft] = useState(apiBaseUrl);
  const [testingApi, setTestingApi] = useState(false);
  const [twinNameDraft, setTwinNameDraft] = useState(mind.twinName);
  const [nameSavedNote, setNameSavedNote] = useState('');

  useEffect(() => {
    setTwinNameDraft(mind.twinName);
  }, [mind.twinName]);

  const handleDecryptToggle = async (ev: NostrVaultEvent) => {
    if (decryptedMap[ev.id]) {
      setDecryptedMap(prev => {
        const next = { ...prev };
        delete next[ev.id];
        return next;
      });
      return;
    }
    const res = await decryptVaultEventLocal(ev);
    setDecryptedMap(prev => ({
      ...prev,
      [ev.id]: {
        ok: res.ok,
        text: res.ok ? res.plaintext || '' : res.error || 'Decryption rejected.',
      },
    }));
  };

  const handleRotateKey = async () => {
    setRotating(true);
    try {
      await rotateVaultKey();
      setDecryptedMap({});
    } finally {
      setRotating(false);
    }
  };

  const handleSealTestNote = async () => {
    setSealingTest(true);
    try {
      await sealVaultMessage({
        roomId: 'vault_verify',
        roomTitle: 'Vault Verification Note',
        senderName: mind.twinName || 'You',
        plaintext: `Verified client-side E2EE seal under Key Epoch #${vaultIdentity.keyEpoch} at ${new Date().toLocaleTimeString()}.`,
        kind: 4,
      });
    } finally {
      setSealingTest(false);
    }
  };

  const handleSaveRelay = async () => {
    await updateRelayUrl(relayDraft);
    setRelaySavedNote('Relay updated');
    setTimeout(() => setRelaySavedNote(''), 2000);
  };

  const handleTestModel = async () => {
    setTestingModel(true);
    setModelTestMsg('');
    const nextCfg = {
      mode: 'custom_llm' as const,
      baseUrl: baseUrlDraft.trim() || 'https://api.openai.com/v1',
      model: modelDraft.trim() || 'gpt-4o-mini',
      apiKey: apiKeyDraft.trim(),
    };
    updateLlmConfig(nextCfg);
    try {
      const res = await testModelConnection(nextCfg);
      setModelTestMsg(res.message);
    } finally {
      setTestingModel(false);
    }
  };

  const handleSaveAndTestApi = async () => {
    setTestingApi(true);
    try {
      await updateApiBaseUrl(platformUrlDraft);
    } finally {
      setTestingApi(false);
    }
  };

  const handleSaveTwinName = async () => {
    const clean = twinNameDraft.trim();
    if (!clean) return;
    await saveTwinName(clean);
    setNameSavedNote('Saved');
    setTimeout(() => setNameSavedNote(''), 1800);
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

  const syncedCount = vaultEvents.filter(e => e.syncedToBackend).length;
  const trainingSyncedCount = twinTraining.filter(t => t.syncedToBackend).length;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Vault</Text>
            <Text style={styles.subtitle}>
              Epoch #{vaultIdentity.keyEpoch} · {vaultIdentity.cipherName} ·{' '}
              {apiOnline ? 'API Live' : 'Local'}
            </Text>
          </View>
          <View style={styles.simPill}>
            <Text style={styles.simPillText}>{mind.similarityPct}% Twin</Text>
          </View>
        </View>

        {/* Recessed 4-Section Segmented Switcher */}
        <View style={styles.segmentOuter}>
          <View style={styles.segmentTrack}>
            {[
              { id: 'training' as const, label: 'Twin Training' },
              { id: 'nostr' as const, label: 'Nostr E2EE' },
              { id: 'models' as const, label: 'Models' },
              { id: 'platform' as const, label: 'Platform' },
            ].map(tab => {
              const active = section === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setSection(tab.id)}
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
          {/* ==================== SECTION 0: TWIN TRAINING ==================== */}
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

                  <Pressable
                    onPress={handleSignOutAndRerun}
                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
                  >
                    <LogOut color={Colors.inkPrimary} size={14} strokeWidth={2} />
                    <Text style={styles.outlineBtnText}>Sign Out &amp; Setup</Text>
                  </Pressable>
                </View>
              </View>

              {twinTraining.length === 0 ? (
                <View style={styles.card}>
                  <View style={styles.emptyTrainingWrap}>
                    <Sparkles color={Colors.inkTertiary} size={22} strokeWidth={1.8} />
                    <Text style={styles.emptyTrainingTitle}>No conclusions captured yet</Text>
                    <Text style={styles.emptyTrainingDesc}>
                      Open any Legends or Real Builders voice roundtable from Broadcast and speak
                      your take—both Your Conclusion and Twin Conclusion appear here automatically.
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
          {/* ==================== SECTION 1: NOSTR E2EE VAULT ==================== */}
          {section === 'nostr' ? (
            <View style={styles.stack}>
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <ShieldCheck color={Colors.signalLive} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Nostr E2EE Identity</Text>
                  </View>
                  <View style={styles.epochBadge}>
                    <Text style={styles.epochText}>EPOCH #{vaultIdentity.keyEpoch}</Text>
                  </View>
                </View>

                <View style={styles.monoBox}>
                  <Text style={styles.monoLabel}>PUBLIC KEY (NPUB)</Text>
                  <Text style={styles.monoValue} numberOfLines={2}>
                    {vaultIdentity.npub}
                  </Text>
                </View>

                <View style={styles.statsRow}>
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{vaultEvents.length}</Text>
                    <Text style={styles.statLabel}>Sealed Events</Text>
                  </View>
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{syncedCount}</Text>
                    <Text style={styles.statLabel}>API Synced</Text>
                  </View>
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{vaultIdentity.cipherName}</Text>
                    <Text style={styles.statLabel}>Active Cipher</Text>
                  </View>
                </View>

                <View style={styles.btnRow}>
                  <Pressable
                    onPress={handleRotateKey}
                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
                  >
                    <RefreshCw color={Colors.inkPrimary} size={14} strokeWidth={2} />
                    <Text style={styles.outlineBtnText}>
                      {rotating ? 'Rotating…' : 'Rotate Key'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleSealTestNote}
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  >
                    <Lock color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                    <Text style={styles.primaryBtnText}>
                      {sealingTest ? 'Sealing…' : 'Seal Test Note'}
                    </Text>
                  </Pressable>
                </View>

                <Text style={styles.helperNote}>
                  Rotate Key generates a new Epoch keypair. Tapping Decrypt on older events proves
                  cryptographic forward secrecy.
                </Text>
              </View>

              {/* Encrypted Ciphertext Stream */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.eyebrow}>ENCRYPTED CIPHERTEXT STREAM</Text>
                  <Text style={styles.hintText}>NIP-01 · Client-Sealed</Text>
                </View>

                {vaultEvents.slice(0, 12).map(ev => {
                  const dec = decryptedMap[ev.id];
                  return (
                    <View key={ev.id} style={styles.eventItem}>
                      <View style={styles.eventTop}>
                        <Text style={styles.eventId}>
                          #{ev.id.slice(0, 10)} · kind:{ev.kind} · Ep.{ev.keyEpoch}
                        </Text>
                        <View
                          style={[
                            styles.syncTag,
                            ev.syncedToBackend ? styles.syncTagOn : styles.syncTagLocal,
                          ]}
                        >
                          <Text
                            style={[
                              styles.syncTagText,
                              ev.syncedToBackend && styles.syncTagTextOn,
                            ]}
                          >
                            {ev.syncedToBackend ? 'SYNCED' : 'LOCAL'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.eventRoom}>
                        {ev.roomTitle} · {ev.senderName}
                      </Text>

                      <Text style={styles.cipherPreview} numberOfLines={2}>
                        {ev.content}
                      </Text>

                      {dec ? (
                        <View
                          style={[
                            styles.decryptBox,
                            dec.ok ? styles.decryptBoxOk : styles.decryptBoxErr,
                          ]}
                        >
                          <Text
                            style={[
                              styles.decryptLabel,
                              dec.ok ? styles.decryptLabelOk : styles.decryptLabelErr,
                            ]}
                          >
                            {dec.ok ? 'DECRYPTED LOCALLY' : 'KEY ROTATION VERIFIED (REJECTED)'}
                          </Text>
                          <Text style={styles.decryptText}>{dec.text}</Text>
                        </View>
                      ) : null}

                      <Pressable
                        onPress={() => handleDecryptToggle(ev)}
                        style={({ pressed }) => [styles.decryptBtn, pressed && styles.pressed]}
                      >
                        {dec ? (
                          <Lock color={Colors.inkSecondary} size={12} strokeWidth={2} />
                        ) : (
                          <Unlock color={Colors.inkPrimary} size={12} strokeWidth={2} />
                        )}
                        <Text style={styles.decryptBtnText}>
                          {dec ? 'Hide Plaintext' : 'Decrypt Locally'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              {/* Developer SDK: Custom Cipher & Relay */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Code2 color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Developer SDK · Cipher & Relay</Text>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>CUSTOM NOSTR RELAY URL</Text>
                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={relayDraft}
                    onChangeText={setRelayDraft}
                    placeholder="wss://relay.loka.chat"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.textInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Pressable
                    onPress={handleSaveRelay}
                    style={({ pressed }) => [styles.smallPrimaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.smallPrimaryText}>
                      {relaySavedNote || 'Save'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.codeBlock}>
                  <Text style={styles.codeText}>
                    {`import { registerCustomCipherAdapter } from './src/services/nostrVault';\n\nregisterCustomCipherAdapter({\n  name: 'NIP-44-XChaCha20',\n  encrypt: async (plain, keyHex) => seal(plain, keyHex),\n  decrypt: async (cipher, keyHex) => open(cipher, keyHex),\n});`}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          {/* ==================== SECTION 2: MODELS & BYOK ==================== */}
          {section === 'models' ? (
            <View style={styles.stack}>
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Cpu color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Managed Intelligence Plans</Text>
                  </View>
                </View>

                {[
                  {
                    id: 'managed_pro' as const,
                    title: 'Loka Managed Pro',
                    badge: 'DEFAULT',
                    desc: 'Zero-config frontier routing for Theory of Mind, empirical matching, and E2EE roundtable synthesis.',
                  },
                  {
                    id: 'local_demo' as const,
                    title: 'On-Device Sovereign Engine',
                    badge: 'OFFLINE',
                    desc: '100% local deterministic scoring & reply synthesis with zero external inference calls.',
                  },
                  {
                    id: 'custom_llm' as const,
                    title: 'Custom BYOK / Local Gateway',
                    badge: 'OPENAI API',
                    desc: 'Connect your own OpenAI, Anthropic-compatible proxy, Ollama, vLLM, or LM Studio endpoint.',
                  },
                ].map(plan => {
                  const active = selectedPlan === plan.id;
                  return (
                    <Pressable
                      key={plan.id}
                      onPress={() => {
                        setSelectedPlan(plan.id);
                        updateLlmConfig({
                          mode: plan.id === 'custom_llm' ? 'custom_llm' : 'local_demo',
                        });
                      }}
                      style={[styles.planRow, active && styles.planRowActive]}
                    >
                      <View style={styles.planTop}>
                        <Text style={styles.planTitle}>{plan.title}</Text>
                        <View style={[styles.planBadge, active && styles.planBadgeActive]}>
                          <Text
                            style={[styles.planBadgeText, active && styles.planBadgeTextActive]}
                          >
                            {active ? 'ACTIVE' : plan.badge}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.planDesc}>{plan.desc}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Custom BYOK Configuration */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <KeyRound color={Colors.inkPrimary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>Custom API Key (BYOK)</Text>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>BASE URL (OPENAI-COMPATIBLE)</Text>
                <TextInput
                  value={baseUrlDraft}
                  onChangeText={setBaseUrlDraft}
                  placeholder="http://127.0.0.1:11434/v1"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.textInputFull}
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Text style={styles.fieldLabel}>MODEL IDENTIFIER</Text>
                <TextInput
                  value={modelDraft}
                  onChangeText={setModelDraft}
                  placeholder="qwen2.5:14b or gpt-4o"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.textInputFull}
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Text style={styles.fieldLabel}>API KEY (STORED ON-DEVICE)</Text>
                <TextInput
                  value={apiKeyDraft}
                  onChangeText={setApiKeyDraft}
                  placeholder="sk-… (leave empty for local Ollama)"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.textInputFull}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Pressable
                  onPress={handleTestModel}
                  style={({ pressed }) => [styles.primaryBtnFull, pressed && styles.pressed]}
                >
                  {testingModel ? (
                    <ActivityIndicator size="small" color={Colors.ctaInk} />
                  ) : (
                    <CheckCircle2 color={Colors.ctaInk} size={15} strokeWidth={2.2} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {testingModel ? 'Testing Endpoint…' : 'Save & Test Model Connection'}
                  </Text>
                </Pressable>

                {modelTestMsg ? <Text style={styles.statusFeedback}>{modelTestMsg}</Text> : null}
              </View>
            </View>
          ) : null}

          {/* ==================== SECTION 3: PLATFORM & SOURCES ==================== */}
          {section === 'platform' ? (
            <View style={styles.stack}>
              {/* Real Backend API URL + /health Tester */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconTitle}>
                    <Server color={apiOnline ? Colors.signalLive : Colors.inkSecondary} size={16} strokeWidth={2} />
                    <Text style={styles.cardTitle}>loka-platform Backend API</Text>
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
                      {apiOnline ? 'ONLINE' : 'LOCAL FALLBACK'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.helperNote}>
                  Defaults to http://127.0.0.1:8000. On physical iOS/Android Expo Go devices, enter
                  your Mac LAN IP (e.g. http://192.168.1.42:8000) to sync people search, Nostr
                  events, and incoming calls live.
                </Text>

                <Text style={styles.fieldLabel}>PLATFORM API BASE URL</Text>
                <TextInput
                  value={platformUrlDraft}
                  onChangeText={setPlatformUrlDraft}
                  placeholder="http://127.0.0.1:8000"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.textInputFull}
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Pressable
                  onPress={handleSaveAndTestApi}
                  style={({ pressed }) => [styles.primaryBtnFull, pressed && styles.pressed]}
                >
                  {testingApi ? (
                    <ActivityIndicator size="small" color={Colors.ctaInk} />
                  ) : (
                    <RefreshCw color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {testingApi ? 'Pinging /health…' : 'Save & Test /health'}
                  </Text>
                </Pressable>

                {apiHealth ? (
                  <Text style={styles.statusFeedback}>
                    {apiHealth.baseUrl} → {apiHealth.statusText}
                  </Text>
                ) : null}
              </View>

              {/* 5 Data Sources Toggles */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.eyebrow}>SUPER INPUT SOURCES (5)</Text>
                  <Text style={styles.hintText}>{mind.similarityPct}% Similarity</Text>
                </View>

                {SOURCE_CATALOG.map(src => {
                  const connected = Boolean(mind.connectedSources[src.id]?.connected);
                  return (
                    <View key={src.id} style={styles.sourceRow}>
                      <View style={styles.sourceInfo}>
                        <View style={styles.sourceTitleLine}>
                          <Text style={styles.sourceTitle}>{src.title}</Text>
                          <Text style={styles.sourceBoost}>+{src.boost}%</Text>
                        </View>
                        <Text style={styles.sourceDesc}>{src.desc}</Text>
                      </View>
                      <Switch
                        value={connected}
                        onValueChange={val => {
                          if (val) connectSource(src.id, src.placeholder);
                          else disconnectSource(src.id);
                        }}
                        trackColor={{ false: Colors.inkMuted, true: Colors.signalLive }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  );
                })}
              </View>

              {/* Twin Identity Rename & Calibration */}
              <View style={styles.card}>
                <Text style={styles.eyebrow}>TWIN IDENTITY</Text>

                <Text style={styles.fieldLabel}>TWIN NAME</Text>
                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={twinNameDraft}
                    onChangeText={setTwinNameDraft}
                    placeholder="Nora"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.textInput}
                  />
                  <Pressable
                    onPress={handleSaveTwinName}
                    style={({ pressed }) => [styles.smallPrimaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.smallPrimaryText}>
                      {nameSavedNote || 'Rename'}
                    </Text>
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

              {/* Account Session & Re-run 2-Step Setup */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.eyebrow}>ACCOUNT &amp; SETUP</Text>
                  <Text style={styles.hintText}>
                    {authSession?.source === 'api' ? 'Verified API' : 'Local Session'}
                  </Text>
                </View>

                <View style={styles.monoBox}>
                  <Text style={styles.monoLabel}>SIGNED IN EMAIL</Text>
                  <Text style={styles.monoValue}>
                    {authSession?.email || 'Not signed in'}
                  </Text>
                </View>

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
    fontSize: 20,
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
    paddingHorizontal: 4,
    borderRadius: Radii.pill,
  },
  segmentBtnActive: {
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    ...Shadows.segmentThumb,
  },
  segmentText: {
    fontSize: 11,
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
    letterSpacing: 1,
    color: Colors.inkTertiary,
  },
  monoValue: {
    fontSize: 11.5,
    lineHeight: 17,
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
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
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
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.985 }],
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
  eventItem: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 6,
  },
  eventTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eventId: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkSecondary,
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
  eventRoom: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  cipherPreview: {
    fontSize: 11,
    lineHeight: 16,
    color: Colors.inkTertiary,
    backgroundColor: Colors.bgScreen,
    padding: 8,
    borderRadius: Radii.xs,
  },
  decryptBox: {
    padding: 10,
    borderRadius: Radii.sm,
    borderWidth: 1,
    gap: 4,
  },
  decryptBoxOk: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  decryptBoxErr: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  decryptLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  decryptLabelOk: {
    color: Colors.signalLive,
  },
  decryptLabelErr: {
    color: Colors.signalDanger,
  },
  decryptText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkPrimary,
  },
  decryptBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  decryptBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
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
  codeBlock: {
    padding: 12,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  codeText: {
    fontSize: 11,
    lineHeight: 16,
    color: Colors.inkSecondary,
  },
  planRow: {
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 5,
  },
  planRowActive: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderOnAir,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  planBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  planBadgeActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  planBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  planBadgeTextActive: {
    color: Colors.ctaInk,
  },
  planDesc: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.inkSecondary,
  },
  statusFeedback: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.inkSecondary,
    backgroundColor: Colors.bgScreen,
    padding: 10,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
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
  sourceBoost: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  sourceDesc: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkTertiary,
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
});
