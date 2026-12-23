import React, { useState } from 'react';
import {
  Image,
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
import { SOURCE_CATALOG, TRAINING_CATALOG, useTwin } from '../../src/store/TwinContext';
import { testModelConnection } from '../../src/services/llmProvider';
import { TwinGrowthModal } from '../../src/components/TwinGrowthModal';

export default function BrainScreen() {
  const router = useRouter();
  const { mind, updateLlmConfig, resetOnboarding } = useTwin();

  const [growthOpen, setGrowthOpen] = useState(false);
  const [mode, setMode] = useState<'local_demo' | 'custom_llm'>(mind.llmConfig.mode);
  const [baseUrl, setBaseUrl] = useState(mind.llmConfig.baseUrl);
  const [model, setModel] = useState(mind.llmConfig.model);
  const [apiKey, setApiKey] = useState(mind.llmConfig.apiKey);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const tapHaptic = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  const sim = mind.similarityPct || 64;
  const connectedCount = SOURCE_CATALOG.filter(s => mind.connectedSources?.[s.id]?.connected).length;
  const doneTasksCount = TRAINING_CATALOG.filter(t => mind.completedTasks?.[t.id]).length;

  const handleSaveModel = () => {
    tapHaptic();
    updateLlmConfig({ mode, baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim() });
    setTestResult({ ok: true, message: mode === 'custom_llm' ? `Saved · using ${model.trim() || 'custom model'} with safe fallback.` : 'Switched to On-Device Engine.' });
  };

  const handleTest = async () => {
    tapHaptic();
    setTesting(true);
    setTestResult(null);
    const nextCfg = { mode: 'custom_llm' as const, baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim() };
    updateLlmConfig(nextCfg);
    setMode('custom_llm');
    const res = await testModelConnection(nextCfg);
    setTesting(false);
    setTestResult({ ok: res.ok, message: res.message });
  };

  const handleRebuild = () => {
    tapHaptic();
    resetOnboarding();
    router.replace('/onboarding');
  };

  return (
    <LinearGradient colors={[Colors.bgStart, Colors.bgMid, Colors.bgEnd]} style={styles.gradient}>
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{mind.twinName} · 1:1 Twin &amp; Model</Text>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {/* 1:1 Twin Similarity Summary Card with Cartoon Twin */}
          <Pressable
            onPress={() => { tapHaptic(); setGrowthOpen(true); }}
            style={styles.simCard}
          >
            <View style={styles.simTopRow}>
              <View style={styles.mascotBox}>
                <Image
                  source={require('../../assets/twin-mascot.png')}
                  style={styles.mascotImg}
                  resizeMode="contain"
                />
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={styles.kicker}>1:1 Similarity with you</Text>
                <View style={styles.simScoreRow}>
                  <Text style={styles.bigPct}>{sim}%</Text>
                  <Text style={styles.simMeta}>
                    {connectedCount}/{SOURCE_CATALOG.length} links · {doneTasksCount}/{TRAINING_CATALOG.length} trained
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <LinearGradient
                    colors={[Colors.editorial, Colors.verified]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.barFill, { width: `${sim}%` }]}
                  />
                </View>
              </View>
            </View>
            <Text style={styles.openGrowthText}>Authorize links &amp; train {mind.twinName} to boost similarity →</Text>
          </Pressable>

          {/* Persistent Attention + Theory of Mind Summary */}
          <View style={styles.card}>
            <Text style={styles.kicker}>Persistent real-time intelligent attention</Text>
            <Text style={styles.value}>
              Watching {mind.attention.weeks}w window · {mind.attention.traces} traces · {mind.attention.silences} quiet silence{mind.attention.silences === 1 ? '' : 's'}
            </Text>
            <View style={styles.divider} />
            <Text style={styles.kicker}>Theory of Mind · Working hypothesis</Text>
            <Text style={styles.bodyText}>{mind.hypothesis}</Text>
          </View>

          {/* Local Model / Custom OpenAI-Compatible Endpoint Configuration */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Model Engine (Local / Custom API)</Text>
              <Text style={styles.badge}>OpenAI-compatible</Text>
            </View>
            <Text style={styles.subText}>
              Plug in your own local model (Ollama / vLLM / LM Studio) or internal model gateway. Automatically falls back to the on-device engine if offline.
            </Text>

            <View style={styles.modeRow}>
              <Pressable
                onPress={() => { tapHaptic(); setMode('local_demo'); }}
                style={[styles.modeBtn, mode === 'local_demo' && styles.modeBtnActive]}
              >
                <Text style={[styles.modeText, mode === 'local_demo' && styles.textWhite]}>On-device Engine</Text>
              </Pressable>
              <Pressable
                onPress={() => { tapHaptic(); setMode('custom_llm'); }}
                style={[styles.modeBtn, mode === 'custom_llm' && styles.modeBtnActive]}
              >
                <Text style={[styles.modeText, mode === 'custom_llm' && styles.textWhite]}>Local / Custom LLM</Text>
              </Pressable>
            </View>

            {mode === 'custom_llm' && (
              <View style={styles.formGap}>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Base URL (e.g. http://192.168.x.x:11434/v1)</Text>
                  <TextInput
                    value={baseUrl}
                    onChangeText={setBaseUrl}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="http://127.0.0.1:11434/v1"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.input}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Model name</Text>
                  <TextInput
                    value={model}
                    onChangeText={setModel}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="qwen2.5:14b / deepseek-r1 / llama3.3"
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.input}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>API Key (optional for local server)</Text>
                  <TextInput
                    value={apiKey}
                    onChangeText={setApiKey}
                    secureTextEntry
                    autoCapitalize="none"
                    placeholder="sk-..."
                    placeholderTextColor={Colors.inkTertiary}
                    style={styles.input}
                  />
                </View>
              </View>
            )}

            <View style={styles.btnRow}>
              <Pressable onPress={handleSaveModel} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Save configuration</Text>
              </Pressable>
              {mode === 'custom_llm' && (
                <Pressable onPress={handleTest} disabled={testing} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>{testing ? 'Testing…' : 'Test connection'}</Text>
                </Pressable>
              )}
            </View>

            {testResult && (
              <Text style={[styles.resultNote, testResult.ok ? styles.okNote : styles.errNote]}>
                {testResult.message}
              </Text>
            )}
          </View>

          {/* Remembered Signals */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Remembered by {mind.twinName}</Text>
            <View style={{ gap: 6 }}>
              {mind.remembered.map((line, i) => (
                <Text key={i} style={styles.memLine}>•  {line}</Text>
              ))}
            </View>
          </View>

          <Pressable onPress={handleRebuild} style={styles.rebuildBtn}>
            <Text style={styles.rebuildText}>↺ Rebuild 1:1 Twin setup (3-step naming)</Text>
          </Pressable>
        </ScrollView>

        <TwinGrowthModal visible={growthOpen} onClose={() => setGrowthOpen(false)} />
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safe: { flex: 1 },
  header: {
    height: 52,
    paddingHorizontal: 18,
    justifyContent: 'center',
    backgroundColor: 'rgba(242,247,252,0.86)',
    borderBottomWidth: 1,
    borderBottomColor: Colors.hairline,
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Colors.inkPrimary },
  content: { padding: 16, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  simCard: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 16,
    gap: 12,
    ...Shadows.card,
  },
  simTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  mascotBox: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: '#E9F3FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotImg: { width: 62, height: 62 },
  simScoreRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  bigPct: { fontSize: 28, fontWeight: '800', color: Colors.verified, letterSpacing: -0.6 },
  simMeta: { fontSize: 12, color: Colors.inkSecondary },
  barTrack: { height: 7, borderRadius: 99, backgroundColor: '#E8F0F8', overflow: 'hidden', marginTop: 2 },
  barFill: { height: '100%', borderRadius: 99 },
  openGrowthText: { fontSize: 13, fontWeight: '600', color: Colors.editorial },
  card: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 18,
    gap: 10,
    ...Shadows.card,
  },
  kicker: { fontSize: 11.5, fontWeight: '600', color: Colors.inkTertiary, textTransform: 'uppercase', letterSpacing: 0.4 },
  value: { fontSize: 14, fontWeight: '600', color: Colors.verified },
  divider: { height: 1, backgroundColor: Colors.hairline, marginVertical: 2 },
  bodyText: { fontSize: 14, lineHeight: 20, color: Colors.inkPrimary },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary, flexShrink: 1 },
  badge: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.editorial,
    backgroundColor: Colors.pillBlueBg,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  subText: { fontSize: 13, lineHeight: 19, color: Colors.inkSecondary },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: Colors.navy },
  modeText: { fontSize: 12.5, fontWeight: '600', color: Colors.inkPrimary },
  textWhite: { color: '#FFFFFF' },
  formGap: { gap: 10, marginTop: 4 },
  field: { gap: 5 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: Colors.inkSecondary },
  input: {
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: Colors.inkPrimary,
  },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  primaryBtn: { backgroundColor: Colors.navy, paddingHorizontal: 16, paddingVertical: 10, borderRadius: Radii.pill },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  secondaryBtn: {
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
  secondaryBtnText: { color: Colors.inkPrimary, fontSize: 13, fontWeight: '600' },
  resultNote: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  okNote: { color: Colors.verified, fontWeight: '500' },
  errNote: { color: Colors.caution, fontWeight: '500' },
  memLine: { fontSize: 13.5, lineHeight: 20, color: Colors.inkSecondary },
  rebuildBtn: { alignSelf: 'center', paddingVertical: 10 },
  rebuildText: { fontSize: 13.5, fontWeight: '600', color: Colors.editorial },
});
