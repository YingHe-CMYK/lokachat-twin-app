import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Shadows } from '../theme/tokens';
import { DimKey, MessageThread, ScoredCandidate } from '../types/twin';
import { useTwin } from '../store/TwinContext';
import { draftOpenerWithModel } from '../services/llmProvider';

interface Props {
  item: ScoredCandidate;
  query: string;
  isLowGroup?: boolean;
  iterationRound: number;
  focusDimension: DimKey | '';
  thread?: MessageThread;
  feedback?: 'yes' | 'no';
  onFocusDimension: (dim: DimKey) => void;
  onFeedback: (verdict: 'yes' | 'no') => void;
}

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map(p => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

export function ScoutCandidateCard({
  item,
  query,
  isLowGroup,
  iterationRound,
  focusDimension,
  thread,
  feedback,
  onFocusDimension,
  onFeedback,
}: Props) {
  const { mind, recordInspectWithoutMessage, sendMessage, simulateReply } = useTwin();
  const { person, rank, matchPct, passedCount, tenChecks, failedChecks, iteratedDelta, dimensions } = item;

  const [openChecks, setOpenChecks] = useState(false);
  const [openBuyer, setOpenBuyer] = useState(false);
  const [openSources, setOpenSources] = useState(false);
  const [openComposer, setOpenComposer] = useState(false);
  const [draft, setDraft] = useState('');
  const [drafting, setDrafting] = useState(false);

  const isHigh = matchPct >= 85;
  const isLow = matchPct < 70;
  const first = person.name.split(' ')[0];

  const tapHaptic = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  useEffect(() => {
    if (!openComposer || draft) return;
    let alive = true;
    setDrafting(true);
    draftOpenerWithModel(mind.llmConfig, person, query, mind.tone)
      .then(text => { if (alive) setDraft(text); })
      .finally(() => { if (alive) setDrafting(false); });
    return () => { alive = false; };
  }, [openComposer, draft, mind.llmConfig, mind.tone, person, query]);

  const toggleSection = (kind: 'checks' | 'buyer' | 'sources') => {
    tapHaptic();
    if (kind === 'checks') {
      const next = !openChecks;
      setOpenChecks(next);
      if (next) recordInspectWithoutMessage(person);
    } else if (kind === 'buyer') {
      const next = !openBuyer;
      setOpenBuyer(next);
      if (next) recordInspectWithoutMessage(person);
    } else {
      const next = !openSources;
      setOpenSources(next);
      if (next) recordInspectWithoutMessage(person);
    }
  };

  const handleSend = () => {
    const clean = draft.trim();
    if (!clean) return;
    tapHaptic();
    sendMessage(person, clean);
    setDraft('');
  };

  const handleSimReply = () => {
    tapHaptic();
    simulateReply(person);
    setDraft(`Thanks ${first} — Thursday works well. I’ll send a 2-bullet note beforehand.`);
  };

  return (
    <View style={[styles.card, isLow && styles.cardLow]}>
      {/* Row 1: Identity + Prominent XX% Match Score + Rank 01 */}
      <View style={styles.headRow}>
        <View style={styles.idWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initialsOf(person.name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{person.name}</Text>
            <Text style={styles.role} numberOfLines={2}>
              {person.organization} · {person.role}
            </Text>
          </View>
        </View>

        <View style={styles.scoreRow}>
          <View style={[styles.scorePill, isHigh ? styles.pillHigh : isLow ? styles.pillLow : styles.pillMid]}>
            <View style={styles.pctLine}>
              <Text style={[styles.pctNum, isHigh ? styles.txtHigh : isLow ? styles.txtLow : styles.txtMid]}>
                {matchPct}%
              </Text>
              <Text style={styles.pctWord}>match</Text>
              {iteratedDelta > 0 && <Text style={styles.liftText}>+{iteratedDelta}%</Text>}
            </View>
            <Text style={styles.checksSmall}>{passedCount}/10 checks</Text>
          </View>
          <Text style={styles.rankText}>{String(rank).padStart(2, '0')}</Text>
        </View>
      </View>

      {/* Row 2: Topic Pill */}
      <View style={styles.topicPill}>
        <Text style={styles.topicText}>{person.topicLabel}</Text>
      </View>

      {/* Row 3: Clean 5-Dimension Grid (Click any cell to re-rank) */}
      <View style={styles.dimBox}>
        {dimensions.map(d => {
          const active = focusDimension === d.key;
          return (
            <Pressable
              key={d.key}
              onPress={() => { tapHaptic(); onFocusDimension(d.key); }}
              style={[styles.dimCell, active && styles.dimCellActive]}
            >
              <Text style={[styles.dimScore, active && styles.textWhite]}>{d.score}%</Text>
              <Text style={[styles.dimLabel, active && styles.textWhiteSoft]} numberOfLines={1}>
                {d.shortLabel}
              </Text>
              <View style={[styles.barTrack, active && styles.barTrackActive]}>
                <View style={[styles.barFill, active && styles.barFillActive, { width: `${d.score}%` }]} />
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Row 4: Full Evidence Narrative + Primary Source */}
      <View style={styles.summaryWrap}>
        <Text style={styles.bio}>{person.bio}</Text>
        {isLowGroup && iterationRound < 3 && failedChecks.length > 0 && (
          <Text style={styles.gapLine}>
            Open on pass {iterationRound}: {failedChecks.slice(0, 3).map(f => `${f.id} ${f.dimLabel}`).join(' · ')}
          </Text>
        )}
        {person.sources[0] && (
          <Pressable onPress={() => Linking.openURL(person.sources[0].url).catch(() => {})}>
            <Text style={styles.sourceLink}>{person.sources[0].label} ↗</Text>
          </Pressable>
        )}
      </View>

      {/* Row 5: Ask First */}
      <Text style={styles.askLine}>
        <Text style={styles.askStrong}>Ask first  </Text>
        {person.askFirst}
      </Text>

      {/* Row 6: Original SCOUT Inline Accordions (Zero Heavy Drawer!) */}
      <View style={styles.accordions}>
        {/* 10 Verification Checks */}
        <View style={styles.accItem}>
          <Pressable onPress={() => toggleSection('checks')} style={styles.accTrigger}>
            <Text style={styles.accText}>
              10 verification checks · <Text style={styles.accBold}>{passedCount}/10 passed</Text> ({matchPct}%)
            </Text>
            <Text style={styles.accPlus}>{openChecks ? '−' : '+'}</Text>
          </Pressable>
          {openChecks && (
            <View style={styles.checksList}>
              {tenChecks.map(chk => (
                <View
                  key={chk.id}
                  style={[
                    styles.checkRow,
                    !chk.passed && styles.checkRowFail,
                    chk.newlyPassed && styles.checkRowNew,
                  ]}
                >
                  <View style={[styles.checkMark, chk.passed ? styles.markPass : styles.markFail]}>
                    <Text style={[styles.markChar, chk.passed ? styles.txtHigh : styles.txtLow]}>
                      {chk.passed ? '✓' : '✕'}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.checkTopRow}>
                      <Text style={styles.checkId}>{chk.id} · {chk.dimLabel}</Text>
                      {chk.newlyPassed && <Text style={styles.newTag}>Verified in iteration</Text>}
                    </View>
                    <Text style={styles.checkQ}>{chk.question}</Text>
                    <Text style={styles.checkEv}>{chk.evidence}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Buyer Counterparty Cross-Check */}
        {person.counterparty && (
          <View style={[styles.accItem, styles.accBuyer]}>
            <Pressable onPress={() => toggleSection('buyer')} style={styles.accTrigger}>
              <Text style={styles.accText}>
                Cross-check with a buyer · <Text style={styles.accBold}>{person.counterparty.name} / {person.counterparty.org}</Text>
              </Text>
              <Text style={styles.accPlus}>{openBuyer ? '−' : '+'}</Text>
            </Pressable>
            {openBuyer && (
              <View style={styles.accBody}>
                <Text style={styles.accPara}>{person.counterparty.why}</Text>
                <Text style={styles.accBuyerAsk}>
                  <Text style={styles.accBold}>Ask {person.counterparty.name.split(' ')[0]}: </Text>
                  {person.counterparty.ask}
                </Text>
                {person.counterparty.proofUrl && (
                  <Pressable onPress={() => Linking.openURL(person.counterparty!.proofUrl!).catch(() => {})}>
                    <Text style={styles.sourceLink}>Read buyer interview ↗</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}

        {/* Sources & 4-Step Contact Waterfall */}
        <View style={styles.accItem}>
          <Pressable onPress={() => toggleSection('sources')} style={styles.accTrigger}>
            <Text style={styles.accText}>
              Why this match · {person.sources.length} source{person.sources.length === 1 ? '' : 's'} &amp; contact route
            </Text>
            <Text style={styles.accPlus}>{openSources ? '−' : '+'}</Text>
          </Pressable>
          {openSources && (
            <View style={styles.accBody}>
              <View style={styles.refLinks}>
                {person.sources.map(src => (
                  <Pressable key={src.label} onPress={() => Linking.openURL(src.url).catch(() => {})}>
                    <Text style={styles.sourceLink}>{src.label} ↗</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.waterfallList}>
                {person.contactWaterfall.steps.map(st => (
                  <View key={st.label} style={styles.wfRow}>
                    <View style={[styles.wfDot, st.status === 'verified' ? styles.wfDotOk : styles.wfDotPending]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.wfLabel}>{st.label}</Text>
                      <Text style={styles.wfDetail}>{st.detail}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Row 7: Useful Feedback & Inline Message Button */}
      <View style={styles.actionsRow}>
        <View style={styles.usefulRow}>
          <Text style={styles.usefulLabel}>Useful?</Text>
          <Pressable
            onPress={() => { tapHaptic(); onFeedback('yes'); }}
            style={[styles.ynBtn, feedback === 'yes' && styles.ynBtnActive]}
          >
            <Text style={[styles.ynText, feedback === 'yes' && styles.textWhite]}>Yes</Text>
          </Pressable>
          <Pressable
            onPress={() => { tapHaptic(); onFeedback('no'); }}
            style={[styles.ynBtn, feedback === 'no' && styles.ynBtnActive]}
          >
            <Text style={[styles.ynText, feedback === 'no' && styles.textWhite]}>No</Text>
          </Pressable>
        </View>

        <View style={styles.rightActions}>
          {thread && thread.messages.length > 0 && (
            <Text style={styles.sentTag}>
              {thread.status === 'replied' ? 'Replied' : `Sent · ${mind.twinName} watching`}
            </Text>
          )}
          <Pressable
            onPress={() => { tapHaptic(); setOpenComposer(v => !v); }}
            style={styles.msgBtn}
          >
            <Text style={styles.msgBtnText}>{openComposer ? 'Close' : thread?.messages.length ? 'Thread' : 'Message'}</Text>
          </Pressable>
        </View>
      </View>

      {/* Row 8: Inline SCOUT Message Composer */}
      {openComposer && (
        <View style={styles.inlineMsgBox}>
          <View style={styles.inlineMsgHead}>
            <Text style={styles.inlineMsgTo}>To {person.name}</Text>
            <Text style={styles.inlineMsgMeta}>
              Drafted by {mind.twinName} ({mind.llmConfig.mode === 'custom_llm' ? mind.llmConfig.model : mind.tone})
            </Text>
          </View>

          {thread && thread.messages.length > 0 && (
            <View style={styles.historyWrap}>
              {thread.messages.slice(-3).map(m => (
                <View key={m.id} style={[styles.bubble, m.sender === 'you' ? styles.bubbleMe : styles.bubbleThem]}>
                  <Text style={[styles.bubbleText, m.sender === 'you' && styles.textWhite]}>{m.text}</Text>
                  <Text style={[styles.bubbleMeta, m.sender === 'you' && styles.textWhiteSoft]}>
                    {m.provenance === 'demo_simulated' ? 'Simulated reply preview' : 'Sent'}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={drafting ? `${mind.twinName} is drafting…` : `Write to ${first}…`}
            placeholderTextColor={Colors.inkTertiary}
            multiline
            style={styles.inlineInput}
          />
          <View style={styles.inlineFoot}>
            <Pressable onPress={handleSimReply}>
              <Text style={styles.simLink}>Preview if they reply →</Text>
            </Pressable>
            <Pressable onPress={handleSend} style={styles.sendBtn}>
              <Text style={styles.sendBtnText}>Send</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surfacePure,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 18,
    gap: 13,
    ...Shadows.card,
  },
  cardLow: { borderColor: Colors.cautionBorder },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  idWrap: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 99,
    backgroundColor: '#E9F1F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '700', color: Colors.navy },
  name: { fontSize: 17, fontWeight: '700', color: Colors.inkPrimary, letterSpacing: -0.3 },
  role: { fontSize: 12.5, color: Colors.inkSecondary, marginTop: 1 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scorePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'flex-end',
  },
  pillHigh: { backgroundColor: Colors.verifiedBg, borderColor: Colors.verifiedBorder },
  pillMid: { backgroundColor: Colors.surfaceSubtle, borderColor: Colors.hairlineStrong },
  pillLow: { backgroundColor: Colors.cautionBg, borderColor: Colors.cautionBorder },
  pctLine: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  pctNum: { fontSize: 15, fontWeight: '700' },
  txtHigh: { color: Colors.verified },
  txtMid: { color: Colors.navy },
  txtLow: { color: Colors.caution },
  pctWord: { fontSize: 11, color: Colors.inkSecondary },
  liftText: { fontSize: 10.5, fontWeight: '700', color: Colors.verified, marginLeft: 2 },
  checksSmall: { fontSize: 10.5, color: Colors.inkTertiary, marginTop: 1 },
  rankText: { fontSize: 15, fontWeight: '500', color: Colors.inkMuted },
  topicPill: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.pillBlueBg,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  topicText: { fontSize: 12, fontWeight: '500', color: Colors.editorial },
  dimBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: 8,
    borderRadius: 15,
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.hairline,
  },
  dimCell: {
    minWidth: '30%',
    flexGrow: 1,
    backgroundColor: Colors.surfacePure,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 8,
    gap: 2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dimCellActive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  dimScore: { fontSize: 14.5, fontWeight: '700', color: Colors.inkPrimary },
  dimLabel: { fontSize: 11, color: Colors.inkSecondary },
  barTrack: {
    height: 2.5,
    borderRadius: 99,
    backgroundColor: 'rgba(17, 34, 54, 0.12)',
    marginTop: 4,
    overflow: 'hidden',
  },
  barTrackActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  barFill: { height: '100%', backgroundColor: Colors.navy, borderRadius: 99 },
  barFillActive: { backgroundColor: '#FFFFFF' },
  textWhite: { color: '#FFFFFF' },
  textWhiteSoft: { color: 'rgba(255,255,255,0.78)' },
  summaryWrap: { gap: 6 },
  bio: { fontSize: 14, lineHeight: 21, color: Colors.inkPrimary },
  gapLine: { fontSize: 12, fontWeight: '600', color: Colors.caution },
  sourceLink: { fontSize: 12.5, color: Colors.editorial, textDecorationLine: 'underline' },
  askLine: { fontSize: 13.5, lineHeight: 20, color: Colors.inkPrimary },
  askStrong: { fontWeight: '700', color: Colors.navy },
  accordions: { borderTopWidth: 1, borderTopColor: Colors.hairline },
  accItem: { borderBottomWidth: 1, borderBottomColor: Colors.hairline },
  accBuyer: { borderLeftWidth: 2, borderLeftColor: Colors.editorial, paddingLeft: 10 },
  accTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    gap: 10,
  },
  accText: { fontSize: 13, color: Colors.inkSecondary, flex: 1 },
  accBold: { fontWeight: '600', color: Colors.inkPrimary },
  accPlus: { fontSize: 17, color: Colors.inkTertiary },
  checksList: { gap: 7, paddingBottom: 12 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    padding: 9,
    borderRadius: 11,
    backgroundColor: Colors.surfaceSoft,
  },
  checkRowFail: { backgroundColor: Colors.cautionBg },
  checkRowNew: { backgroundColor: Colors.verifiedBg },
  checkMark: {
    width: 20,
    height: 20,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  markPass: { backgroundColor: 'rgba(31,122,90,0.16)' },
  markFail: { backgroundColor: 'rgba(148,96,36,0.16)' },
  markChar: { fontSize: 11, fontWeight: '700' },
  checkTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkId: { fontSize: 11, fontWeight: '600', color: Colors.inkTertiary },
  newTag: { fontSize: 10.5, fontWeight: '700', color: Colors.verified },
  checkQ: { fontSize: 12.5, fontWeight: '600', color: Colors.inkPrimary },
  checkEv: { fontSize: 12, color: Colors.inkSecondary, lineHeight: 17 },
  accBody: { gap: 8, paddingBottom: 12 },
  accPara: { fontSize: 13, lineHeight: 19, color: Colors.inkSecondary },
  accBuyerAsk: { fontSize: 13, lineHeight: 19, color: Colors.inkPrimary },
  refLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  waterfallList: { gap: 7, marginTop: 4 },
  wfRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  wfDot: { width: 7, height: 7, borderRadius: 99, marginTop: 6 },
  wfDotOk: { backgroundColor: Colors.verified },
  wfDotPending: { backgroundColor: Colors.caution },
  wfLabel: { fontSize: 12.5, fontWeight: '600', color: Colors.inkPrimary },
  wfDetail: { fontSize: 12, color: Colors.inkSecondary },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  usefulRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  usefulLabel: { fontSize: 12.5, color: Colors.inkTertiary },
  ynBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    backgroundColor: Colors.surfacePure,
  },
  ynBtnActive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  ynText: { fontSize: 12, color: Colors.inkSecondary, fontWeight: '500' },
  rightActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sentTag: { fontSize: 12, fontWeight: '600', color: Colors.verified },
  msgBtn: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  msgBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  inlineMsgBox: {
    backgroundColor: Colors.surfaceSoft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: 13,
    gap: 10,
  },
  inlineMsgHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  inlineMsgTo: { fontSize: 13.5, fontWeight: '700', color: Colors.inkPrimary },
  inlineMsgMeta: { fontSize: 11.5, color: Colors.inkTertiary },
  historyWrap: { gap: 7 },
  bubble: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, maxWidth: '88%' },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: Colors.navy },
  bubbleThem: { alignSelf: 'flex-start', backgroundColor: Colors.surfacePure, borderWidth: 1, borderColor: Colors.hairline },
  bubbleText: { fontSize: 13, lineHeight: 18, color: Colors.inkPrimary },
  bubbleMeta: { fontSize: 10.5, color: Colors.inkTertiary, marginTop: 4 },
  inlineInput: {
    backgroundColor: Colors.surfacePure,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.hairlineStrong,
    padding: 11,
    minHeight: 74,
    fontSize: 13.5,
    color: Colors.inkPrimary,
    textAlignVertical: 'top',
  },
  inlineFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  simLink: { fontSize: 12.5, color: Colors.editorial, fontWeight: '500' },
  sendBtn: { backgroundColor: Colors.navy, paddingHorizontal: 16, paddingVertical: 8, borderRadius: Radii.pill },
  sendBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
