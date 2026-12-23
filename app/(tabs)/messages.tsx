import React, { useState } from 'react';
import {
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
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import { useTwin } from '../../src/store/TwinContext';

export default function MessagesScreen() {
  const { mind, threads, sendMessage, simulateReply } = useTwin();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const activeThreads = threads.filter(t => t.messages.length > 0);
  const current = activeKey ? activeThreads.find(t => t.candidateKey === activeKey) || null : null;

  const tapHaptic = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  const handleSend = () => {
    if (!current || !draft.trim()) return;
    tapHaptic();
    sendMessage(current.person, draft.trim());
    setDraft('');
  };

  return (
    <LinearGradient colors={[Colors.bgStart, Colors.bgMid, Colors.bgEnd]} style={styles.gradient}>
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.header}>
          {current ? (
            <Pressable onPress={() => { tapHaptic(); setActiveKey(null); }} style={styles.backBtn}>
              <Text style={styles.backText}>← Inbox</Text>
            </Pressable>
          ) : (
            <Text style={styles.headerTitle}>Messages</Text>
          )}
          {current && <Text style={styles.headerName}>{current.person.name}</Text>}
          <View style={{ width: 54 }} />
        </View>

        {!current ? (
          <ScrollView contentContainerStyle={styles.listContent}>
            {activeThreads.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No conversations yet</Text>
                <Text style={styles.emptySub}>
                  Send a message from any {mind.twinName} match card. Reply-rate learning runs silently in the background.
                </Text>
              </View>
            ) : (
              activeThreads.map(t => {
                const last = t.messages[t.messages.length - 1];
                return (
                  <Pressable
                    key={t.candidateKey}
                    onPress={() => { tapHaptic(); setActiveKey(t.candidateKey); }}
                    style={styles.threadCard}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {t.person.name.split(' ').map(s => s[0]).slice(0, 2).join('')}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.rowTop}>
                        <Text style={styles.personName}>{t.person.name}</Text>
                        <Text style={[styles.statusTag, t.status === 'replied' && styles.statusReplied]}>
                          {t.status === 'replied' ? 'Replied' : 'Sent'}
                        </Text>
                      </View>
                      <Text style={styles.orgText}>{t.person.role} · {t.person.organization}</Text>
                      <Text style={styles.previewText} numberOfLines={2}>{last?.text || ''}</Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        ) : (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={styles.chatContent}>
              {current.messages.map(m => (
                <View key={m.id} style={[styles.bubble, m.sender === 'you' ? styles.bubbleMe : styles.bubbleThem]}>
                  <Text style={[styles.bubbleText, m.sender === 'you' && styles.textWhite]}>{m.text}</Text>
                  <Text style={[styles.bubbleMeta, m.sender === 'you' && styles.textWhiteSoft]}>
                    {m.provenance === 'demo_simulated' ? 'Simulated reply preview' : 'Sent'}
                  </Text>
                </View>
              ))}
            </ScrollView>

            <View style={styles.composerBar}>
              {!current.messages.some(m => m.sender === 'them') && (
                <Pressable onPress={() => { tapHaptic(); simulateReply(current.person); }}>
                  <Text style={styles.simText}>Preview if they reply →</Text>
                </Pressable>
              )}
              <View style={styles.inputRow}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={`Write to ${current.person.name.split(' ')[0]}…`}
                  placeholderTextColor={Colors.inkTertiary}
                  multiline
                  style={styles.chatInput}
                />
                <Pressable onPress={handleSend} style={styles.sendBtn}>
                  <Text style={styles.sendBtnText}>Send</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        )}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(242,247,252,0.86)',
    borderBottomWidth: 1,
    borderBottomColor: Colors.hairline,
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Colors.inkPrimary },
  headerName: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary },
  backBtn: { paddingVertical: 6 },
  backText: { fontSize: 14, fontWeight: '600', color: Colors.editorial },
  listContent: { padding: 16, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' },
  emptyCard: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 24,
    gap: 8,
    alignItems: 'center',
    ...Shadows.card,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.inkPrimary },
  emptySub: { fontSize: 13.5, lineHeight: 20, color: Colors.inkSecondary, textAlign: 'center' },
  threadCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: Colors.surfacePure,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 15,
    ...Shadows.card,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 99,
    backgroundColor: '#E9F1F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '700', color: Colors.navy },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  personName: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary },
  statusTag: { fontSize: 11.5, fontWeight: '600', color: Colors.inkTertiary },
  statusReplied: { color: Colors.verified },
  orgText: { fontSize: 12, color: Colors.inkSecondary },
  previewText: { fontSize: 13, lineHeight: 18, color: Colors.inkTertiary, marginTop: 2 },
  chatContent: { padding: 16, gap: 10, maxWidth: 760, width: '100%', alignSelf: 'center' },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, maxWidth: '86%' },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: Colors.navy },
  bubbleThem: { alignSelf: 'flex-start', backgroundColor: Colors.surfacePure, borderWidth: 1, borderColor: Colors.hairline },
  bubbleText: { fontSize: 14, lineHeight: 20, color: Colors.inkPrimary },
  bubbleMeta: { fontSize: 10.5, color: Colors.inkTertiary, marginTop: 4 },
  textWhite: { color: '#FFFFFF' },
  textWhiteSoft: { color: 'rgba(255,255,255,0.75)' },
  composerBar: {
    backgroundColor: Colors.surfacePure,
    borderTopWidth: 1,
    borderTopColor: Colors.hairline,
    padding: 12,
    gap: 8,
  },
  simText: { fontSize: 12.5, fontWeight: '600', color: Colors.editorial },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  chatInput: {
    flex: 1,
    backgroundColor: Colors.surfaceSoft,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 14,
    color: Colors.inkPrimary,
  },
  sendBtn: { backgroundColor: Colors.navy, paddingHorizontal: 16, paddingVertical: 10, borderRadius: Radii.pill },
  sendBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
});
