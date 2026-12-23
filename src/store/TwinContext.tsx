import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CognitivePair,
  DimKey,
  LlmConfig,
  MessageThread,
  PersonRecord,
  TwinBias,
  TwinMindState,
  TwinRole,
  TwinTone,
} from '../types/twin';
import { DEFAULT_LLM_CONFIG, synthesizeTheoryOfMindWithModel } from '../services/llmProvider';
import { generateSimulatedReply, recordSilentReply } from '../engine/replyOptimizer';

const MIND_KEY = '@lokachat/twin-mind-v1';
const THREADS_KEY = '@lokachat/twin-threads-v1';
export const DEFAULT_GOAL = 'Building a recurring-revenue exchange and verifying how institutional buyers underwrite bids';

export function biasLabelOf(bias: TwinBias): string {
  return { evidence: 'Proof first', demand: 'Fast signal', owner: 'Direct owners' }[bias] || 'Proof first';
}

function buildCognitivePair(twinName: string, role: TwinRole, goal: string, bias: TwinBias, tone: TwinTone): CognitivePair {
  const isCashflow = /recurring|exchange|underwrit|cash[- ]?flow|receivable|pipe|bid|交易所|现金流/i.test(goal);
  if (isCashflow) {
    return {
      id: 'pair_primary',
      observedLabel: 'Persistent attention · 6w · 14 traces · 1 silence',
      observed: 'Over 6 weeks you kept returning to recurring-revenue underwriting notes, opened 2 acquisition-financing profiles twice, and sent 0 messages.',
      inferredLabel: `Theory of Mind · ${twinName}’s read`,
      inferred: 'You doubt growth pitches—what’s still unproven is why institutional buyers bid on day one, and opaque cohort terms made you pause.',
      actionLabel: 'Deploy Find people →',
      actionQuery: 'Find cash-flow and recurring-revenue exchange founders who unlocked institutional bids, with buyer counterparty verification.',
      status: 'active',
      feedbackNote: '',
    };
  }
  const biasText = bias === 'demand'
    ? 'reachable decision-makers'
    : bias === 'owner'
      ? 'hands-on builders who shipped it themselves'
      : 'firsthand operating proof over credentials';
  return {
    id: 'pair_primary',
    observedLabel: 'Persistent attention · live profile signals',
    observed: `Tracked your ${role.toLowerCase()} focus (“${goal.slice(0, 74)}${goal.length > 74 ? '…' : ''}”) calibrated for ${biasLabelOf(bias).toLowerCase()}.`,
    inferredLabel: `Theory of Mind · ${twinName}’s read`,
    inferred: `You don’t want generic advice—you want ${biasText} who already solved this exact bottleneck, written to in a ${tone.toLowerCase()} voice.`,
    actionLabel: 'Deploy Find people →',
    actionQuery: goal,
    status: 'active',
    feedbackNote: '',
  };
}

function createSeedMind(): TwinMindState {
  const twinName = 'Nora';
  const role: TwinRole = 'Founder';
  const bias: TwinBias = 'evidence';
  const tone: TwinTone = 'Brief';
  return {
    version: 1,
    onboarded: false,
    twinName,
    role,
    currentGoal: DEFAULT_GOAL,
    bias,
    tone,
    focusDimension: '',
    attention: { weeks: 6, traces: 14, silences: 1, lastFlash: '' },
    hesitationInspections: [],
    liveNudge: null,
    hypothesis: 'Institutional buyers only bid on recurring revenue once raw billing data removes adverse selection.',
    cognitivePair: buildCognitivePair(twinName, role, DEFAULT_GOAL, bias, tone),
    remembered: [
      'Weighs firsthand operating proof over job titles',
      'Checks both sides of a transaction before committing',
    ],
    llmConfig: DEFAULT_LLM_CONFIG,
  };
}

interface TwinContextValue {
  hydrated: boolean;
  mind: TwinMindState;
  threads: MessageThread[];
  unreadCount: number;
  completeOnboarding: (payload: { twinName: string; role: TwinRole; currentGoal: string; bias: TwinBias; tone: TwinTone; skipped?: boolean }) => void;
  updateProfile: (patch: Partial<{ twinName: string; role: TwinRole; currentGoal: string; bias: TwinBias; tone: TwinTone }>) => void;
  updateLlmConfig: (patch: Partial<LlmConfig>) => void;
  setFocusDimension: (dim: DimKey | '') => void;
  confirmPair: () => void;
  refinePair: (payload: { bias?: TwinBias; customText?: string; note?: string }) => void;
  recordInspectWithoutMessage: (person: PersonRecord) => void;
  resolveLiveNudge: (accept: boolean) => void;
  recordSearchEvent: (query: string) => void;
  recordBatchIterated: (avgMatch: number) => void;
  recordCandidateFeedback: (person: PersonRecord, verdict: 'yes' | 'no') => void;
  sendMessage: (person: PersonRecord, text: string) => void;
  simulateReply: (person: PersonRecord) => void;
  resetOnboarding: () => void;
}

const TwinContext = createContext<TwinContextValue | null>(null);

export function TwinProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [mind, setMind] = useState<TwinMindState>(createSeedMind);
  const [threads, setThreads] = useState<MessageThread[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rawMind, rawThreads] = await Promise.all([
          AsyncStorage.getItem(MIND_KEY),
          AsyncStorage.getItem(THREADS_KEY),
        ]);
        if (!alive) return;
        if (rawMind) {
          const parsed = JSON.parse(rawMind);
          if (parsed && parsed.version === 1) {
            setMind({ ...createSeedMind(), ...parsed, llmConfig: { ...DEFAULT_LLM_CONFIG, ...(parsed.llmConfig || {}) } });
          }
        }
        if (rawThreads) {
          const parsedT = JSON.parse(rawThreads);
          if (Array.isArray(parsedT)) setThreads(parsedT);
        }
      } catch {}
      if (alive) setHydrated(true);
    })();
    return () => { alive = false; };
  }, []);

  const persistMind = useCallback((updater: (prev: TwinMindState) => TwinMindState) => {
    setMind(prev => {
      const next = updater(prev);
      AsyncStorage.setItem(MIND_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const persistThreads = useCallback((updater: (prev: MessageThread[]) => MessageThread[]) => {
    setThreads(prev => {
      const next = updater(prev);
      AsyncStorage.setItem(THREADS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const completeOnboarding = useCallback(({ twinName, role, currentGoal, bias, tone, skipped }: {
    twinName: string; role: TwinRole; currentGoal: string; bias: TwinBias; tone: TwinTone; skipped?: boolean;
  }) => {
    persistMind(prev => {
      const finalName = skipped ? prev.twinName : (twinName.trim().slice(0, 24) || 'Nora');
      const finalRole = skipped ? prev.role : role;
      const finalGoal = skipped ? prev.currentGoal : (currentGoal.trim() || DEFAULT_GOAL);
      const finalBias = skipped ? prev.bias : bias;
      const finalTone = skipped ? prev.tone : tone;
      return {
        ...prev,
        onboarded: true,
        twinName: finalName,
        role: finalRole,
        currentGoal: finalGoal,
        bias: finalBias,
        tone: finalTone,
        focusDimension: '',
        hypothesis: finalGoal.slice(0, 108),
        cognitivePair: buildCognitivePair(finalName, finalRole, finalGoal, finalBias, finalTone),
        remembered: [`${finalName} profile: ${finalRole} · ${biasLabelOf(finalBias)} · ${finalTone}`, ...prev.remembered].slice(0, 6),
      };
    });
  }, [persistMind]);

  const updateProfile = useCallback((patch: Partial<{ twinName: string; role: TwinRole; currentGoal: string; bias: TwinBias; tone: TwinTone }>) => {
    let snapshotForLlm: TwinMindState | null = null;
    persistMind(prev => {
      const twinName = patch.twinName?.trim().slice(0, 24) || prev.twinName;
      const role = patch.role || prev.role;
      const currentGoal = patch.currentGoal?.trim() || prev.currentGoal;
      const bias = patch.bias || prev.bias;
      const tone = patch.tone || prev.tone;
      const next: TwinMindState = {
        ...prev,
        twinName,
        role,
        currentGoal,
        bias,
        tone,
        focusDimension: patch.bias ? '' : prev.focusDimension,
        hypothesis: currentGoal.slice(0, 108),
        attention: {
          ...prev.attention,
          traces: prev.attention.traces + 1,
          lastFlash: `Model updated → ${biasLabelOf(bias).toLowerCase()}, ${tone.toLowerCase()} voice.`,
        },
        cognitivePair: buildCognitivePair(twinName, role, currentGoal, bias, tone),
        remembered: [`Tuned ${twinName}: ${role} · ${biasLabelOf(bias)} · ${tone}`, ...prev.remembered.filter(l => !l.startsWith(`Tuned ${twinName}:`))].slice(0, 6),
      };
      snapshotForLlm = next;
      return next;
    });

    // If user configured a local/custom LLM, asynchronously enrich Theory of Mind inference
    if (snapshotForLlm) {
      const snap = snapshotForLlm as TwinMindState;
      if (snap.llmConfig.mode === 'custom_llm') {
        synthesizeTheoryOfMindWithModel(snap.llmConfig, snap.twinName, snap.role, snap.currentGoal, snap.attention.traces)
          .then(inferred => {
            if (!inferred) return;
            persistMind(prev => ({
              ...prev,
              cognitivePair: { ...prev.cognitivePair, inferred, feedbackNote: 'Live local LLM inference' },
            }));
          })
          .catch(() => {});
      }
    }
  }, [persistMind]);

  const updateLlmConfig = useCallback((patch: Partial<LlmConfig>) => {
    persistMind(prev => ({
      ...prev,
      llmConfig: { ...prev.llmConfig, ...patch },
    }));
  }, [persistMind]);

  const setFocusDimension = useCallback((dim: DimKey | '') => {
    persistMind(prev => ({ ...prev, focusDimension: dim }));
  }, [persistMind]);

  const confirmPair = useCallback(() => {
    persistMind(prev => ({
      ...prev,
      attention: {
        ...prev.attention,
        traces: prev.attention.traces + 1,
        lastFlash: 'Model updated → locked active Theory of Mind read.',
      },
      cognitivePair: {
        ...prev.cognitivePair,
        status: 'confirmed',
        feedbackNote: 'Noted · Super Input locked',
      },
    }));
  }, [persistMind]);

  const refinePair = useCallback(({ bias, customText, note }: { bias?: TwinBias; customText?: string; note?: string }) => {
    persistMind(prev => {
      const nextBias = bias || prev.bias;
      const nextGoal = customText?.trim() || prev.currentGoal;
      const basePair = buildCognitivePair(prev.twinName, prev.role, nextGoal, nextBias, prev.tone);
      return {
        ...prev,
        bias: nextBias,
        currentGoal: nextGoal,
        focusDimension: bias === 'demand' ? 'contactability' : bias === 'owner' ? 'contribution' : prev.focusDimension,
        attention: {
          ...prev.attention,
          traces: prev.attention.traces + 1,
          lastFlash: note || `Model updated → ${biasLabelOf(nextBias)}.`,
        },
        cognitivePair: {
          ...basePair,
          inferred: customText?.trim()
            ? `Adjusted from you — focusing on “${customText.trim()}” and filtering surface-level profiles.`
            : basePair.inferred,
          actionQuery: customText?.trim() || basePair.actionQuery,
          status: 'revised',
          feedbackNote: note || 'Updated from you',
        },
      };
    });
  }, [persistMind]);

  const recordInspectWithoutMessage = useCallback((person: PersonRecord) => {
    persistMind(prev => {
      const list = prev.hesitationInspections.includes(person.key)
        ? prev.hesitationInspections
        : [...prev.hesitationInspections, person.key].slice(-5);
      const shouldNudge = list.length >= 2 && !prev.liveNudge;
      return {
        ...prev,
        hesitationInspections: list,
        attention: {
          ...prev.attention,
          traces: prev.attention.traces + 1,
          silences: shouldNudge ? prev.attention.silences + 1 : prev.attention.silences,
        },
        liveNudge: shouldNudge
          ? {
              id: 'nudge_' + Date.now(),
              text: `Noticed you checked ${list.length} profiles without writing — prioritize firsthand verified proof?`,
              actionLabel: 'Yes, tighten',
              dimKey: 'crossVerify',
            }
          : prev.liveNudge,
      };
    });
  }, [persistMind]);

  const resolveLiveNudge = useCallback((accept: boolean) => {
    persistMind(prev => ({
      ...prev,
      focusDimension: accept && prev.liveNudge ? prev.liveNudge.dimKey : prev.focusDimension,
      liveNudge: null,
      attention: {
        ...prev.attention,
        lastFlash: accept ? 'Model updated → tightened for multi-source verified proof.' : prev.attention.lastFlash,
      },
      remembered: accept
        ? ['Inferred hesitation: tightened ranking toward multi-source proof', ...prev.remembered].slice(0, 6)
        : prev.remembered,
    }));
  }, [persistMind]);

  const recordSearchEvent = useCallback((query: string) => {
    const clean = query.trim().replace(/\s+/g, ' ');
    const clipped = clean.length <= 92 ? clean : clean.slice(0, 92).replace(/\s+\S*$/, '') + '…';
    persistMind(prev => ({
      ...prev,
      hypothesis: `Exploring: ${clipped}`,
      hesitationInspections: [],
      liveNudge: null,
      attention: { ...prev.attention, traces: prev.attention.traces + 1 },
    }));
  }, [persistMind]);

  const recordBatchIterated = useCallback((avgMatch: number) => {
    persistMind(prev => ({
      ...prev,
      attention: {
        ...prev.attention,
        traces: prev.attention.traces + 1,
        lastFlash: `Auto-iterated low-match group → ${avgMatch}% avg match.`,
      },
      remembered: [`Auto-iterated low-match batch to ${avgMatch}% avg match`, ...prev.remembered].slice(0, 6),
    }));
  }, [persistMind]);

  const recordCandidateFeedback = useCallback((person: PersonRecord, verdict: 'yes' | 'no') => {
    persistMind(prev => ({
      ...prev,
      attention: {
        ...prev.attention,
        traces: prev.attention.traces + 1,
        lastFlash: verdict === 'yes'
          ? `Model updated → favoring profiles like ${person.name}.`
          : `Model updated → deprioritized similar to ${person.name}.`,
      },
      remembered: [
        verdict === 'yes' ? `Useful match: ${person.name} (${person.organization})` : `Marked off-target: ${person.name}`,
        ...prev.remembered,
      ].slice(0, 6),
    }));
  }, [persistMind]);

  const sendMessage = useCallback((person: PersonRecord, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    persistThreads(prev => {
      const idx = prev.findIndex(t => t.candidateKey === person.key);
      const msg = { id: 'm_' + Date.now(), sender: 'you' as const, text: clean, provenance: 'user_sent' as const, createdAt: Date.now() };
      if (idx >= 0) {
        const updated: MessageThread = {
          ...prev[idx],
          status: prev[idx].status === 'replied' ? 'replied' : 'sent',
          updatedAt: Date.now(),
          messages: [...prev[idx].messages, msg],
        };
        return [updated, ...prev.filter((_, i) => i !== idx)];
      }
      return [{ candidateKey: person.key, person, status: 'sent', updatedAt: Date.now(), messages: [msg] }, ...prev];
    });
    persistMind(prev => ({
      ...prev,
      hesitationInspections: [],
      liveNudge: null,
      attention: {
        ...prev.attention,
        traces: prev.attention.traces + 1,
        lastFlash: `Sent to ${person.name} · watching for reply.`,
      },
    }));
  }, [persistThreads, persistMind]);

  const simulateReply = useCallback((person: PersonRecord) => {
    recordSilentReply();
    const replyText = generateSimulatedReply(person);
    persistThreads(prev => {
      const idx = prev.findIndex(t => t.candidateKey === person.key);
      const replyMsg = { id: 'r_' + Date.now(), sender: 'them' as const, text: replyText, provenance: 'demo_simulated' as const, createdAt: Date.now() };
      if (idx >= 0) {
        const updated: MessageThread = {
          ...prev[idx],
          status: 'replied',
          updatedAt: Date.now(),
          messages: [...prev[idx].messages, replyMsg],
        };
        return [updated, ...prev.filter((_, i) => i !== idx)];
      }
      const autoOut = {
        id: 'm_' + (Date.now() - 500),
        sender: 'you' as const,
        text: `Hi ${person.name.split(' ')[0]}, I’ve been following your work at ${person.organization}. ${person.askFirst}`,
        provenance: 'user_sent' as const,
        createdAt: Date.now() - 500,
      };
      return [{ candidateKey: person.key, person, status: 'replied', updatedAt: Date.now(), messages: [autoOut, replyMsg] }, ...prev];
    });
    persistMind(prev => ({
      ...prev,
      remembered: [`${person.name} replied — silently refined future drafts`, ...prev.remembered].slice(0, 6),
    }));
  }, [persistThreads, persistMind]);

  const resetOnboarding = useCallback(() => {
    persistMind(prev => ({ ...prev, onboarded: false }));
  }, [persistMind]);

  const unreadCount = threads.filter(t => t.messages.length > 0).length;

  return (
    <TwinContext.Provider
      value={{
        hydrated,
        mind,
        threads,
        unreadCount,
        completeOnboarding,
        updateProfile,
        updateLlmConfig,
        setFocusDimension,
        confirmPair,
        refinePair,
        recordInspectWithoutMessage,
        resolveLiveNudge,
        recordSearchEvent,
        recordBatchIterated,
        recordCandidateFeedback,
        sendMessage,
        simulateReply,
        resetOnboarding,
      }}
    >
      {children}
    </TwinContext.Provider>
  );
}

export function useTwin() {
  const ctx = useContext(TwinContext);
  if (!ctx) throw new Error('useTwin must be used inside TwinProvider');
  return ctx;
}
