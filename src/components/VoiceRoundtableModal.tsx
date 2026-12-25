import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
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
  AlertCircle,
  Brain,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  KeyRound,
  Lock,
  Mail,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../theme/tokens';
import { getLegendById, LEGEND_PORTRAITS } from '../data/legends';
import { hasDirectLlmConfigured } from '../services/directLlm';
import { buildMailtoUrl } from '../services/standaloneOutreach';
import {
  cancelNativeRecording,
  resolveOpenAiKey,
  speakNativeText,
  startNativeRecording,
  startWebMediaRecording,
  stopAndTranscribeRecording,
  stopAndTranscribeWebRecording,
  stopNativeVoice,
} from '../services/nativeVoice';
import { getSessionBearerToken } from '../services/platformApi';
import { RoundtableTurn, useTwin } from '../store/TwinContext';
import { EmailInviteRecipient } from '../types/twin';

interface WebSpeechVoice {
  lang: string;
  name: string;
}

interface WebSpeechUtterance {
  text: string;
  lang: string;
  pitch: number;
  rate: number;
  voice?: WebSpeechVoice;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
}

interface WebSpeechSynthesis {
  speak: (utterance: WebSpeechUtterance) => void;
  cancel: () => void;
  getVoices: () => WebSpeechVoice[];
}

interface WebSpeechRecognitionEvent {
  results?: {
    [index: number]: {
      [index: number]: {
        transcript?: string;
      };
    };
  };
}

interface WebSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult?: (ev: WebSpeechRecognitionEvent) => void;
  onend?: () => void;
  onerror?: () => void;
  start: () => void;
  stop: () => void;
}

function getWebSpeechSynthesis(): WebSpeechSynthesis | null {
  if (Platform.OS !== 'web') return null;
  const g = globalThis as unknown as {
    window?: { speechSynthesis?: WebSpeechSynthesis };
    speechSynthesis?: WebSpeechSynthesis;
  };
  return g.window?.speechSynthesis || g.speechSynthesis || null;
}

function getWebSpeechUtteranceCtor(): (new (text: string) => WebSpeechUtterance) | null {
  if (Platform.OS !== 'web') return null;
  const g = globalThis as unknown as {
    window?: { SpeechSynthesisUtterance?: new (text: string) => WebSpeechUtterance };
    SpeechSynthesisUtterance?: new (text: string) => WebSpeechUtterance;
  };
  return g.window?.SpeechSynthesisUtterance || g.SpeechSynthesisUtterance || null;
}

function getWebSpeechRecognitionCtor(): (new () => WebSpeechRecognition) | null {
  if (Platform.OS !== 'web') return null;
  const g = globalThis as unknown as {
    window?: {
      SpeechRecognition?: new () => WebSpeechRecognition;
      webkitSpeechRecognition?: new () => WebSpeechRecognition;
    };
  };
  return g.window?.SpeechRecognition || g.window?.webkitSpeechRecognition || null;
}

const NATURAL_VOICE_WHITELIST = ['google us english', 'samantha', 'daniel', 'karen'];
const MECHANICAL_VOICE_BLACKLIST_RE =
  /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|eddy|flo|good news|grandma|grandpa|hysterical|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox|espeak|robot|novelty|compact/i;

function pickNaturalEnglishVoice(
  allVoices: WebSpeechVoice[],
  speakerName: string,
): WebSpeechVoice | undefined {
  const cleanEnglish = allVoices.filter(
    v => /^en[-_]/i.test(v.lang) && !MECHANICAL_VOICE_BLACKLIST_RE.test(v.name),
  );
  if (cleanEnglish.length === 0) return undefined;

  const whitelisted: WebSpeechVoice[] = [];
  for (const preferred of NATURAL_VOICE_WHITELIST) {
    const match = cleanEnglish.find(v => v.name.toLowerCase().includes(preferred));
    if (match && !whitelisted.some(w => w.name === match.name)) {
      whitelisted.push(match);
    }
  }

  const pool = whitelisted.length > 0 ? whitelisted : cleanEnglish;
  return pool[hashSpeaker(speakerName) % pool.length];
}

function clampPitch(raw?: number): number {
  const val = typeof raw === 'number' && Number.isFinite(raw) ? raw : 1.0;
  return Math.max(0.97, Math.min(1.04, val));
}

function clampRate(raw?: number): number {
  const val = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0.99;
  return Math.max(0.96, Math.min(1.02, val));
}

function hashSpeaker(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return h;
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatInviteSummaryNames(names: string[]): string {
  if (names.length === 0) return 'matched builders';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} +${names.length - 2}`;
}

function VoiceWaveformBars({ active }: { active: boolean }) {
  const b1 = useRef(new Animated.Value(0.35)).current;
  const b2 = useRef(new Animated.Value(0.7)).current;
  const b3 = useRef(new Animated.Value(0.45)).current;
  const b4 = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (!active) {
      b1.setValue(0.25);
      b2.setValue(0.25);
      b3.setValue(0.25);
      b4.setValue(0.25);
      return;
    }
    const anims = [
      Animated.loop(
        Animated.sequence([
          Animated.timing(b1, { toValue: 1, duration: 280, useNativeDriver: true }),
          Animated.timing(b1, { toValue: 0.3, duration: 310, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(b2, { toValue: 0.35, duration: 230, useNativeDriver: true }),
          Animated.timing(b2, { toValue: 1, duration: 260, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(b3, { toValue: 0.95, duration: 320, useNativeDriver: true }),
          Animated.timing(b3, { toValue: 0.28, duration: 250, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(b4, { toValue: 0.4, duration: 210, useNativeDriver: true }),
          Animated.timing(b4, { toValue: 0.9, duration: 290, useNativeDriver: true }),
        ]),
      ),
    ];
    anims.forEach(a => a.start());
    return () => anims.forEach(a => a.stop());
  }, [active, b1, b2, b3, b4]);

  return (
    <View style={styles.waveBars}>
      {[b1, b2, b3, b4].map((val, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.waveBar,
            active && styles.waveBarActive,
            { transform: [{ scaleY: val }] },
          ]}
        />
      ))}
    </View>
  );
}

export function VoiceRoundtableModal() {
  const router = useRouter();
  const {
    activeCall,
    endActiveCall,
    sendRoundtableUtterance,
    retryLastRoundtableTurn,
    setAddressedParticipant,
    setRelayAllMode,
    resendRoomEmailInvites,
    evolveRoomOutreachRecipient,
    confirmInviteJoinAndRing,
    vaultIdentity,
    apiBaseUrl,
    byokConfig,
    integrations,
    mind,
  } = useTwin();

  const [draft, setDraft] = useState('');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [activeSpeakerLabel, setActiveSpeakerLabel] = useState<string>('');
  const [inviteDetailsOpen, setInviteDetailsOpen] = useState(false);
  const [resendingInvite, setResendingInvite] = useState(false);
  const [evolvingIdx, setEvolvingIdx] = useState<number | null>(null);
  const [simulatingJoinRing, setSimulatingJoinRing] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const spokenTurnIdsRef = useRef<Set<string>>(new Set());
  const speechQueueRef = useRef<RoundtableTurn[]>([]);
  const isSpeakingQueueRef = useRef<boolean>(false);
  const usingWebMediaRecorderRef = useRef<boolean>(false);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recognitionRef = useRef<WebSpeechRecognition | null>(null);
  const speakerMutedRef = useRef(speakerMuted);
  speakerMutedRef.current = speakerMuted;
  const apiBaseUrlRef = useRef(apiBaseUrl);
  apiBaseUrlRef.current = apiBaseUrl;
  const byokConfigRef = useRef(byokConfig);
  byokConfigRef.current = byokConfig;

  const stopSpeechAndTimers = useCallback(() => {
    speechQueueRef.current = [];
    isSpeakingQueueRef.current = false;
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    stopNativeVoice().catch(() => {});
    const synth = getWebSpeechSynthesis();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // ignore synthesis cancel error
      }
    }
    setActiveSpeakerId(null);
    setActiveSpeakerLabel('');
  }, []);

  const drainSpeechQueue = useCallback(() => {
    if (isSpeakingQueueRef.current) return;
    if (speakerMutedRef.current) {
      speechQueueRef.current = [];
      setActiveSpeakerId(null);
      setActiveSpeakerLabel('');
      return;
    }

    const nextTurn = speechQueueRef.current.shift();
    if (!nextTurn) {
      setActiveSpeakerId(null);
      setActiveSpeakerLabel('');
      return;
    }

    isSpeakingQueueRef.current = true;
    const speakerKey = nextTurn.speakerId || nextTurn.senderName;
    setActiveSpeakerId(speakerKey);
    setActiveSpeakerLabel(nextTurn.senderName);

    let settled = false;
    const advanceNext = (delayMs = 240) => {
      if (settled) return;
      settled = true;
      if (nextTimerRef.current) {
        clearTimeout(nextTimerRef.current);
        nextTimerRef.current = null;
      }
      nextTimerRef.current = setTimeout(() => {
        isSpeakingQueueRef.current = false;
        drainSpeechQueue();
      }, delayMs);
    };

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      speakNativeText(nextTurn.text, {
        speakerId: nextTurn.speakerId || nextTurn.senderName,
        voicePitch: clampPitch(nextTurn.voicePitch),
        voiceRate: clampRate(nextTurn.voiceRate),
        voiceLangHint: nextTurn.voiceLangHint || 'en-US',
        backendBaseUrl: apiBaseUrlRef.current,
        llmConfig: byokConfigRef.current,
        muted: speakerMutedRef.current,
        onDone: () => advanceNext(240),
      }).catch(() => advanceNext(400));
      return;
    }

    // Web: try Neural OpenAI MP3 first if verified OpenAI key exists; otherwise natural Web Speech whitelist
    const hasOpenAiTts = Boolean(resolveOpenAiKey(byokConfigRef.current));
    if (hasOpenAiTts) {
      speakNativeText(nextTurn.text, {
        speakerId: nextTurn.speakerId || nextTurn.senderName,
        voicePitch: clampPitch(nextTurn.voicePitch),
        voiceRate: clampRate(nextTurn.voiceRate),
        voiceLangHint: nextTurn.voiceLangHint || 'en-US',
        backendBaseUrl: apiBaseUrlRef.current,
        llmConfig: byokConfigRef.current,
        muted: speakerMutedRef.current,
        onDone: () => advanceNext(240),
      }).catch(() => advanceNext(400));
      return;
    }

    const synth = getWebSpeechSynthesis();
    const UtteranceCtor = getWebSpeechUtteranceCtor();
    if (!synth || !UtteranceCtor) {
      advanceNext(900);
      return;
    }

    try {
      synth.cancel();
      const utterance = new UtteranceCtor(nextTurn.text);
      utterance.lang = nextTurn.voiceLangHint || 'en-US';
      utterance.pitch = clampPitch(nextTurn.voicePitch);
      utterance.rate = clampRate(nextTurn.voiceRate);

      const allVoices = synth.getVoices ? synth.getVoices() : [];
      const chosenVoice = pickNaturalEnglishVoice(allVoices, nextTurn.senderName);
      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang || utterance.lang;
      }

      utterance.onend = () => advanceNext(260);
      utterance.onerror = () => advanceNext(260);
      synth.speak(utterance);

      const safetyMs = Math.max(4200, Math.min(14000, nextTurn.text.length * 75));
      nextTimerRef.current = setTimeout(() => {
        advanceNext(200);
      }, safetyMs);
    } catch {
      advanceNext(400);
    }
  }, []);

  // Reset per-call state
  useEffect(() => {
    if (!activeCall) {
      stopSpeechAndTimers();
      cancelNativeRecording().catch(() => {});
      usingWebMediaRecorderRef.current = false;
      spokenTurnIdsRef.current.clear();
      setElapsed(0);
      setMicMuted(false);
      setListeningVoice(false);
      setTranscribingVoice(false);
      setVoiceNotice('');
      setInviteDetailsOpen(false);
      return;
    }
    spokenTurnIdsRef.current.clear();
    usingWebMediaRecorderRef.current = false;
    setElapsed(0);
    setVoiceNotice('');
    setInviteDetailsOpen(false);
    const timer = setInterval(() => {
      setElapsed(prev => prev + 1);
    }, 1000);
    return () => {
      clearInterval(timer);
      stopSpeechAndTimers();
      cancelNativeRecording().catch(() => {});
      usingWebMediaRecorderRef.current = false;
    };
  }, [activeCall?.callId, stopSpeechAndTimers]);

  // Pulse halo animation
  useEffect(() => {
    if (!activeCall) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.14, duration: 850, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 850, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [activeCall, pulseAnim]);

  // Auto-scroll transcript as turns arrive
  useEffect(() => {
    if (activeCall?.turns.length) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    }
  }, [activeCall?.turns.length]);

  // FIFO Speech Queue Enqueue — prevents Agent #2 from cutting off Agent #1 mid-sentence during Relay All
  useEffect(() => {
    if (!activeCall || activeCall.turns.length === 0) return;

    let enqueuedAny = false;
    for (const turn of activeCall.turns) {
      if (turn.sender === 'you') continue;
      if (spokenTurnIdsRef.current.has(turn.id)) continue;
      spokenTurnIdsRef.current.add(turn.id);
      speechQueueRef.current.push(turn);
      enqueuedAny = true;
    }

    if (enqueuedAny) {
      drainSpeechQueue();
    }
  }, [activeCall?.turns, drainSpeechQueue]);

  // Independent one-tap Sound On/Off toggle
  const handleToggleSpeakerMute = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setSpeakerMuted(prev => {
      const next = !prev;
      speakerMutedRef.current = next;
      if (next) {
        stopSpeechAndTimers();
      }
      return next;
    });
  };

  // Independent one-tap Mic On/Off toggle
  const handleToggleMic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setMicMuted(prev => {
      const next = !prev;
      if (next && listeningVoice) {
        if (Platform.OS !== 'web' || usingWebMediaRecorderRef.current) {
          cancelNativeRecording().catch(() => {});
          usingWebMediaRecorderRef.current = false;
        } else if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // ignore
          }
        }
        setListeningVoice(false);
      }
      return next;
    });
  };

  if (!activeCall) return null;

  const handleSend = async (textOverride?: string) => {
    const payload = (textOverride ?? draft).trim();
    if (!payload) return;
    // Immediately interrupt ongoing speech when user interjects
    stopSpeechAndTimers();
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    if (!textOverride) setDraft('');
    await sendRoundtableUtterance(payload);
  };

  const handleVoiceInterject = async () => {
    setVoiceNotice('');
    if (micMuted) {
      setMicMuted(false);
    }
    stopSpeechAndTimers();
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }

    // Native iOS / Android: Real expo-av Audio Recording -> Whisper STT
    if (Platform.OS !== 'web') {
      if (transcribingVoice) return;
      if (listeningVoice) {
        setListeningVoice(false);
        setTranscribingVoice(true);
        try {
          const stt = await stopAndTranscribeRecording({
            backendBaseUrl: apiBaseUrl,
            llmConfig: byokConfig,
            bearerToken: getSessionBearerToken(),
          });
          if (stt.ok && stt.text) {
            await handleSend(stt.text);
          } else {
            setVoiceNotice(
              stt.error ||
                'Add an OpenAI API key in Twin Hub → Models to transcribe voice recordings.',
            );
          }
        } finally {
          setTranscribingVoice(false);
        }
        return;
      }

      const started = await startNativeRecording();
      if (started.ok) {
        setListeningVoice(true);
      } else {
        setVoiceNotice(started.error || 'Could not start microphone recording.');
      }
      return;
    }

    // Web: Browser SpeechRecognition -> clean MediaRecorder + Whisper STT fallback when unavailable
    if (transcribingVoice) return;
    if (usingWebMediaRecorderRef.current && listeningVoice) {
      usingWebMediaRecorderRef.current = false;
      setListeningVoice(false);
      setTranscribingVoice(true);
      try {
        const stt = await stopAndTranscribeWebRecording({
          backendBaseUrl: apiBaseUrl,
          llmConfig: byokConfig,
          bearerToken: getSessionBearerToken(),
        });
        if (stt.ok && stt.text) {
          await handleSend(stt.text);
        } else {
          setVoiceNotice(
            stt.error ||
              'Add an OpenAI API key in Twin Hub → Models (or configure OPENAI_API_KEY on backend) to transcribe voice recordings.',
          );
        }
      } finally {
        setTranscribingVoice(false);
      }
      return;
    }

    const RecCtor = getWebSpeechRecognitionCtor();
    if (RecCtor) {
      if (listeningVoice && recognitionRef.current) {
        recognitionRef.current.stop();
        setListeningVoice(false);
        return;
      }
      try {
        const rec = new RecCtor();
        rec.lang = 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = ev => {
          const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
          setListeningVoice(false);
          if (spoken) {
            handleSend(spoken).catch(() => {});
          }
        };
        rec.onerror = () => {
          setListeningVoice(false);
          inputRef.current?.focus();
        };
        rec.onend = () => {
          setListeningVoice(false);
        };
        recognitionRef.current = rec;
        setListeningVoice(true);
        rec.start();
        return;
      } catch {
        setListeningVoice(false);
      }
    }

    // Fallback when SpeechRecognition is unavailable on Web (e.g. Safari/Firefox): MediaRecorder -> Whisper STT
    const webStarted = await startWebMediaRecording();
    if (webStarted.ok) {
      usingWebMediaRecorderRef.current = true;
      setListeningVoice(true);
      return;
    }

    setVoiceNotice(webStarted.error || 'Voice input unavailable in this browser. Type below.');
    inputRef.current?.focus();
  };

  const handleEvolveOutreach = async (idx: number) => {
    if (evolvingIdx !== null) return;
    setEvolvingIdx(idx);
    try {
      const res = await evolveRoomOutreachRecipient(idx);
      if (!res.ok && res.error) {
        setVoiceNotice(res.error);
      }
    } finally {
      setEvolvingIdx(null);
    }
  };

  const handleResendInvites = async () => {
    if (resendingInvite) return;
    setResendingInvite(true);
    try {
      await resendRoomEmailInvites();
    } finally {
      setResendingInvite(false);
    }
  };

  const handleSimulateAcceptedRing = async (recipient?: EmailInviteRecipient) => {
    if (simulatingJoinRing) return;
    stopSpeechAndTimers();
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setSimulatingJoinRing(true);
    try {
      await confirmInviteJoinAndRing(recipient);
    } finally {
      setSimulatingJoinRing(false);
    }
  };

  const handleEndCall = async () => {
    stopSpeechAndTimers();
    await cancelNativeRecording().catch(() => {});
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    await endActiveCall();
  };

  const handleOpenApiKeySetup = async () => {
    stopSpeechAndTimers();
    await endActiveCall();
    router.push('/(tabs)/brain');
  };

  const hasExternalParticipant = activeCall.participants.some(p =>
    Boolean(p.externalEndpointUrl),
  );
  const hasLiveLlmReady =
    hasExternalParticipant ||
    hasDirectLlmConfigured(byokConfig) ||
    Boolean(integrations?.llm?.configured);

  const builderParticipants = activeCall.participants.filter(p => p.kind === 'builder');
  const hasBuilderOutreach =
    activeCall.invitingEmail || Boolean(activeCall.emailInviteReceipt);
  const inviteNames = activeCall.emailInviteReceipt
    ? activeCall.emailInviteReceipt.recipients.map(r => r.name)
    : builderParticipants.map(p => p.name);
  const deliveryStatus = activeCall.emailInviteReceipt?.deliveryStatus || '';
  const isEmailActuallySent =
    deliveryStatus === 'sent_via_resend' || deliveryStatus === 'sent_via_smtp';
  const isStandaloneOutreach = deliveryStatus === 'standalone_ready';
  const inviteSummaryLine = activeCall.invitingEmail
    ? `Scoring outreach channels for ${formatInviteSummaryNames(inviteNames)}…`
    : isEmailActuallySent
      ? `Email sent to ${formatInviteSummaryNames(inviteNames)} · Waiting to join`
      : isStandaloneOutreach
        ? `Outreach ready for ${formatInviteSummaryNames(inviteNames)} · Send Email or DM`
        : deliveryStatus === 'backend_offline'
          ? `Outreach ready · Tap to send via Mail or X`
          : deliveryStatus === 'queued_provider_error'
            ? `Queued · Tap Send Email or Open X below`
            : `Outreach ready (${formatInviteSummaryNames(inviteNames)}) · Send Email or DM`;
  const deliveryBadgeLabel =
    deliveryStatus === 'sent_via_resend'
      ? 'SENT · RESEND'
      : deliveryStatus === 'sent_via_smtp'
        ? 'SENT · SMTP'
        : isStandaloneOutreach
          ? 'READY · MAIL + SOCIAL'
          : deliveryStatus === 'backend_offline'
            ? 'STANDALONE READY'
            : deliveryStatus === 'queued_provider_error'
              ? 'PROVIDER ERROR'
              : 'READY · MAILTO + SOCIAL';

  return (
    <Modal visible animationType="slide" transparent={false} statusBarTranslucent>
      <View style={styles.root}>
        <SafeAreaView style={styles.safe}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {/* Header Bar with Independent Mic On/Off & Sound On/Off One-Tap Controls */}
            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={styles.onAirPill}>
                  <View style={styles.liveDot} />
                  <Text style={styles.onAirText}>ON AIR</Text>
                </View>
                <Text style={styles.timerText}>{formatElapsed(elapsed)}</Text>
              </View>

              <View style={styles.headerRight}>
                <Pressable
                  onPress={handleToggleMic}
                  style={({ pressed }) => [
                    styles.headerTogglePill,
                    micMuted && styles.headerTogglePillOff,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel={micMuted ? 'Turn microphone on' : 'Turn microphone off'}
                >
                  {micMuted ? (
                    <MicOff color={Colors.signalDanger} size={13} strokeWidth={2.2} />
                  ) : (
                    <Mic color={Colors.inkPrimary} size={13} strokeWidth={2.2} />
                  )}
                  <Text
                    style={[
                      styles.headerToggleText,
                      micMuted && styles.headerToggleTextOff,
                    ]}
                  >
                    {micMuted ? 'Mic Off' : 'Mic On'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleToggleSpeakerMute}
                  style={({ pressed }) => [
                    styles.headerTogglePill,
                    speakerMuted && styles.headerTogglePillOff,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel={speakerMuted ? 'Turn sound on' : 'Turn sound off'}
                >
                  {speakerMuted ? (
                    <VolumeX color={Colors.signalDanger} size={13} strokeWidth={2.2} />
                  ) : (
                    <Volume2 color={Colors.inkPrimary} size={13} strokeWidth={2.2} />
                  )}
                  <Text
                    style={[
                      styles.headerToggleText,
                      speakerMuted && styles.headerToggleTextOff,
                    ]}
                  >
                    {speakerMuted ? 'Sound Off' : 'Sound On'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleEndCall}
                  style={({ pressed }) => [styles.endBtn, pressed && styles.pressed]}
                  accessibilityLabel="End voice call"
                >
                  <PhoneOff color="#FFFFFF" size={14} strokeWidth={2.2} />
                  <Text style={styles.endBtnText}>End</Text>
                </Pressable>
              </View>
            </View>

            {/* Real Builders Auto-Invite & Continuous Outreach Pure White Ceramic Capsule */}
            {hasBuilderOutreach ? (
              <View style={styles.inviteCapsuleWrap}>
                <Pressable
                  onPress={() => setInviteDetailsOpen(prev => !prev)}
                  style={({ pressed }) => [styles.inviteCapsule, pressed && styles.pressed]}
                >
                  <View style={styles.inviteCapsuleLeft}>
                    {activeCall.invitingEmail ? (
                      <ActivityIndicator size="small" color={Colors.inkPrimary} />
                    ) : (
                      <Mail
                        color={isEmailActuallySent ? Colors.signalLive : Colors.inkSecondary}
                        size={14}
                        strokeWidth={2}
                      />
                    )}
                    <Text style={styles.inviteCapsuleText} numberOfLines={1}>
                      {inviteSummaryLine}
                    </Text>
                  </View>
                  {inviteDetailsOpen ? (
                    <ChevronUp color={Colors.inkSecondary} size={15} strokeWidth={2} />
                  ) : (
                    <ChevronDown color={Colors.inkSecondary} size={15} strokeWidth={2} />
                  )}
                </Pressable>

                {inviteDetailsOpen && activeCall.emailInviteReceipt ? (
                  <View style={styles.inviteDetailCard}>
                    <View style={styles.inviteDetailHeader}>
                      <Text style={styles.inviteDetailEyebrow}>
                        3-CHANNEL REACH &amp; DELIVERY STATUS
                      </Text>
                      <View
                        style={[
                          styles.inviteSourceBadge,
                          !isEmailActuallySent && styles.inviteSourceBadgeQueued,
                        ]}
                      >
                        <Text
                          style={[
                            styles.inviteSourceText,
                            !isEmailActuallySent && styles.inviteSourceTextQueued,
                          ]}
                        >
                          {deliveryBadgeLabel}
                        </Text>
                      </View>
                    </View>

                    {/* Honest Delivery Status Banner */}
                    <View
                      style={[
                        styles.outreachStatusBanner,
                        !isEmailActuallySent && styles.outreachStatusBannerQueued,
                      ]}
                    >
                      <View
                        style={[
                          styles.liveDot,
                          !isEmailActuallySent && styles.queuedDot,
                        ]}
                      />
                      <Text style={styles.outreachStatusText}>
                        {isEmailActuallySent
                          ? 'Email sent · Auto follow-up in 4h · We will call you the moment they join'
                          : activeCall.emailInviteReceipt.note ||
                            'Queued · No email key configured on backend (use X/LinkedIn direct links below or set RESEND_API_KEY / SMTP_HOST).'}
                      </Text>
                    </View>

                    <ScrollView
                      style={styles.inviteDetailScroll}
                      contentContainerStyle={styles.inviteDetailScrollContent}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      {activeCall.emailInviteReceipt.recipients.map((rec, idx) => {
                        const channels = rec.channels || [];
                        const bestChannelObj =
                          channels.find(c => c.channel === rec.best_channel) || channels[0];
                        const rationaleText = bestChannelObj?.rationale || '';
                        const xTarget =
                          rec.x_url ||
                          channels.find(c => c.channel === 'x' && c.available)?.target ||
                          '';
                        const linkedinTarget =
                          rec.linkedin_url ||
                          channels.find(c => c.channel === 'linkedin' && c.available)?.target ||
                          '';
                        const showDmPreview =
                          (rec.best_channel === 'x' && Boolean(rec.x_dm)) ||
                          (rec.best_channel === 'linkedin' && Boolean(rec.linkedin_dm));
                        const dmCopy =
                          rec.best_channel === 'x'
                            ? rec.x_dm
                            : rec.best_channel === 'linkedin'
                              ? rec.linkedin_dm
                              : '';

                        return (
                          <View key={`${rec.email}_${idx}`} style={styles.inviteRecipientBlock}>
                            <View style={styles.inviteRecipientTop}>
                              <View style={styles.inviteRecipientInfo}>
                                <Text style={styles.inviteRecipientName}>
                                  {rec.name} · {rec.organization}
                                </Text>
                                <Text style={styles.inviteRecipientEmail}>{rec.email}</Text>
                              </View>
                              <Text style={styles.inviteRecipientStatus}>
                                {rec.status === 'sent'
                                  ? 'Email sent'
                                  : rec.status === 'failed'
                                    ? 'Offline'
                                    : 'Queued'}
                              </Text>
                            </View>

                            {/* 3-Channel Reach Rate Comparison (Email vs X vs LinkedIn) */}
                            {channels.length > 0 ? (
                              <View style={styles.reachPillsRow}>
                                {channels.map(ch => {
                                  const isBest = ch.channel === rec.best_channel;
                                  const isAutoEmail =
                                    ch.channel === 'email' && Boolean(rec.dual_send_email_fallback);
                                  const shortName =
                                    ch.channel === 'x'
                                      ? 'X DM'
                                      : ch.channel === 'linkedin'
                                        ? 'LinkedIn'
                                        : 'Email';
                                  const suffix = isBest
                                    ? ' · Best'
                                    : isAutoEmail
                                      ? isEmailActuallySent
                                        ? ' · Email sent'
                                        : ' · Queued'
                                      : '';
                                  return (
                                    <View
                                      key={`${rec.name}_${ch.channel}`}
                                      style={[
                                        styles.reachPill,
                                        isBest && styles.reachPillBest,
                                        !ch.available && styles.reachPillMuted,
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.reachPillText,
                                          isBest && styles.reachPillTextBest,
                                        ]}
                                      >
                                        {shortName} {ch.reach_rate_pct}%{suffix}
                                      </Text>
                                    </View>
                                  );
                                })}
                              </View>
                            ) : null}

                            {/* 1-Sentence Rationale */}
                            {rationaleText ? (
                              <Text style={styles.reachRationale} numberOfLines={2}>
                                {rationaleText}
                              </Text>
                            ) : null}

                            {/* High-Conversion English Email / DM Preview */}
                            {rec.subject || rec.body_preview || dmCopy ? (
                              <View style={styles.copyPreviewBox}>
                                {rec.subject ? (
                                  <Text style={styles.copyPreviewSubject} numberOfLines={1}>
                                    Subject: {rec.subject}
                                  </Text>
                                ) : null}
                                <Text style={styles.copyPreviewBody} numberOfLines={3}>
                                  {showDmPreview && dmCopy ? dmCopy : rec.body_preview || dmCopy}
                                </Text>
                              </View>
                            ) : null}

                            {/* Direct Outreach Buttons: Send Email (Apple Mail/Gmail) + AI Evolve + Open X + Open LinkedIn */}
                            <View style={styles.channelActionsRow}>
                              <Pressable
                                onPress={() => {
                                  const mailto =
                                    rec.mailto_url ||
                                    buildMailtoUrl(
                                      rec.email,
                                      rec.subject || `Live voice roundtable: ${activeCall.topic}`,
                                      rec.body_preview || `Join our live room: ${activeCall.emailInviteReceipt?.inviteUrl || ''}`,
                                    );
                                  Linking.openURL(mailto).catch(() => {});
                                }}
                                style={({ pressed }) => [
                                  styles.channelLinkBtn,
                                  styles.channelLinkBtnPrimary,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Mail color={Colors.ctaInk} size={11} strokeWidth={2.2} />
                                <Text style={[styles.channelLinkText, styles.channelLinkTextPrimary]}>
                                  Send Email
                                </Text>
                              </Pressable>

                              {hasDirectLlmConfigured(byokConfig) ? (
                                <Pressable
                                  onPress={() => handleEvolveOutreach(idx)}
                                  disabled={evolvingIdx === idx}
                                  style={({ pressed }) => [
                                    styles.channelLinkBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  {evolvingIdx === idx ? (
                                    <ActivityIndicator size="small" color={Colors.inkPrimary} />
                                  ) : (
                                    <Sparkles color={Colors.inkPrimary} size={11} strokeWidth={2.2} />
                                  )}
                                  <Text style={styles.channelLinkText}>
                                    {evolvingIdx === idx ? 'Evolving…' : 'AI Evolve'}
                                  </Text>
                                </Pressable>
                              ) : null}

                              {xTarget ? (
                                <Pressable
                                  onPress={() => {
                                    Linking.openURL(xTarget).catch(() => {});
                                  }}
                                  style={({ pressed }) => [
                                    styles.channelLinkBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <ExternalLink color={Colors.inkPrimary} size={11} strokeWidth={2.2} />
                                  <Text style={styles.channelLinkText}>Open X</Text>
                                </Pressable>
                              ) : null}

                              {linkedinTarget ? (
                                <Pressable
                                  onPress={() => {
                                    Linking.openURL(linkedinTarget).catch(() => {});
                                  }}
                                  style={({ pressed }) => [
                                    styles.channelLinkBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <ExternalLink color={Colors.inkPrimary} size={11} strokeWidth={2.2} />
                                  <Text style={styles.channelLinkText}>Open LinkedIn</Text>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </ScrollView>

                    <View style={styles.inviteDetailFooter}>
                      <Pressable
                        onPress={() =>
                          handleSimulateAcceptedRing(activeCall.emailInviteReceipt?.recipients[0])
                        }
                        disabled={simulatingJoinRing}
                        style={({ pressed }) => [
                          styles.simulateRingBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        {simulatingJoinRing ? (
                          <ActivityIndicator size="small" color={Colors.ctaInk} />
                        ) : (
                          <Phone color={Colors.ctaInk} size={12} strokeWidth={2.2} />
                        )}
                        <Text style={styles.simulateRingBtnText}>
                          {simulatingJoinRing
                            ? 'Triggering Call…'
                            : 'Simulate Accepted → Ring Now'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={handleResendInvites}
                        style={({ pressed }) => [styles.resendMiniBtn, pressed && styles.pressed]}
                      >
                        <RefreshCw color={Colors.inkPrimary} size={11} strokeWidth={2.2} />
                        <Text style={styles.resendMiniText}>
                          {resendingInvite ? 'Sending…' : 'Resend'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Gravity Orbital Voice Stage — Unified Auto-Composed Optimal Cast */}
            <View style={styles.stageCard}>
              <View style={styles.stageTopRow}>
                <View style={styles.e2eeMiniRow}>
                  <ShieldCheck color={Colors.signalLive} size={12} strokeWidth={2} />
                  <Text style={styles.stageEyebrow}>
                    {activeCall.worldManifestHash
                      ? `W(q,t) · #${activeCall.worldManifestHash.slice(0, 10)}`
                      : `NIP-01 · ${vaultIdentity.cipherName}`}
                  </Text>
                </View>

                <View style={styles.stageBadgesRight}>
                  {activeCall.worldModelSummary ? (
                    <View style={styles.wqtPill}>
                      <Text style={styles.wqtPillText}>
                        {activeCall.worldModelSummary.entity_count}E ·{' '}
                        {activeCall.worldModelSummary.relation_count}R
                      </Text>
                    </View>
                  ) : null}
                  {activeCall.capturedTrainingCount > 0 ? (
                    <View style={styles.trainingPill}>
                      <Brain color={Colors.signalLive} size={11} strokeWidth={2.2} />
                      <Text style={styles.trainingPillText}>
                        Training +{activeCall.capturedTrainingCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <Text style={styles.stageTitle} numberOfLines={2}>
                {activeCall.topic}
              </Text>

              {/* Multi-Speaker Orbital Stage — Tap any avatar to Address directly */}
              <View style={styles.orbitRow}>
                {activeCall.participants.slice(0, 3).map(p => {
                  const speaking = activeSpeakerId === p.id;
                  const addressed = activeCall.addressedParticipantId === p.id;
                  const cleanId = p.id.replace(/^legend:/, '');
                  const portrait = LEGEND_PORTRAITS[cleanId];
                  const mindMeta = getLegendById(cleanId);
                  const idleRoleLabel = addressed
                    ? 'Addressed'
                    : mindMeta?.tier === 'github_agent'
                      ? 'GitHub AI'
                      : mindMeta?.tier === 'titan'
                        ? 'Top Icon'
                        : p.kind === 'legend'
                          ? 'Legend AI'
                          : 'Outreach';
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                        setAddressedParticipant(p.id);
                      }}
                      style={({ pressed }) => [styles.nodeCol, pressed && styles.pressed]}
                      accessibilityLabel={`Address ${p.name}`}
                    >
                      <View style={styles.orbitRingWrap}>
                        {speaking ? (
                          <Animated.View
                            style={[
                              styles.speakingHalo,
                              { transform: [{ scale: pulseAnim }] },
                            ]}
                          />
                        ) : null}
                        <View
                          style={[
                            styles.nodeCircle,
                            p.kind === 'legend' && styles.nodeCircleLegend,
                            (speaking || addressed) && styles.nodeCircleActive,
                            { overflow: 'hidden' },
                          ]}
                        >
                          {portrait ? (
                            <Image
                              source={portrait}
                              style={{ width: '100%', height: '100%' }}
                              resizeMode="cover"
                            />
                          ) : (
                            <Text style={styles.nodeInitials}>{p.initials}</Text>
                          )}
                        </View>
                      </View>
                      <Text style={styles.nodeName} numberOfLines={1}>
                        {p.name.split(' ')[0]}
                      </Text>
                      <Text
                        style={[styles.nodeRole, addressed && styles.nodeRoleAddressed]}
                        numberOfLines={1}
                      >
                        {speaking ? 'Speaking…' : idleRoleLabel}
                      </Text>
                    </Pressable>
                  );
                })}

                {/* User + 1:1 Twin Node */}
                <View style={styles.nodeCol}>
                  <View style={styles.orbitRingWrap}>
                    {activeSpeakerId === 'twin' || listeningVoice ? (
                      <Animated.View
                        style={[
                          styles.speakingHalo,
                          { transform: [{ scale: pulseAnim }] },
                        ]}
                      />
                    ) : null}
                    <View
                      style={[
                        styles.nodeCircle,
                        (activeSpeakerId === 'twin' || listeningVoice) && styles.nodeCircleActive,
                        micMuted && styles.nodeCircleMuted,
                      ]}
                    >
                      <Text style={styles.nodeInitials}>
                        {(mind.twinName || 'NO').slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.nodeName} numberOfLines={1}>
                    {mind.twinName || 'Nora'}
                  </Text>
                  <Text style={styles.nodeRole} numberOfLines={1}>
                    {transcribingVoice
                      ? 'Whisper…'
                      : listeningVoice
                        ? 'Recording…'
                        : activeSpeakerId === 'twin'
                          ? 'Speaking'
                          : micMuted
                            ? 'Mic Off'
                            : 'You · Twin'}
                  </Text>
                </View>
              </View>

              {/* Click-to-Address Indicator + Multi-Agent Debate Relay ("Relay All") Toolbar */}
              <View style={styles.routingToolbar}>
                {activeCall.addressedParticipantId ? (
                  <Pressable
                    onPress={() => setAddressedParticipant(null)}
                    style={({ pressed }) => [styles.addressPillActive, pressed && styles.pressed]}
                  >
                    <Text style={styles.addressPillActiveText} numberOfLines={1}>
                      Addressing:{' '}
                      {activeCall.participants.find(
                        p => p.id === activeCall.addressedParticipantId,
                      )?.name || 'Selected'}{' '}
                      ×
                    </Text>
                  </Pressable>
                ) : (
                  <View style={styles.addressPillIdle}>
                    <Text style={styles.addressPillIdleText} numberOfLines={1}>
                      {activeCall.relayAll
                        ? 'Debate Relay · All participants reply'
                        : 'Auto-Rotate · Tap avatar to address'}
                    </Text>
                  </View>
                )}

                {activeCall.participants.length > 1 ? (
                  <Pressable
                    onPress={() => {
                      if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                      setRelayAllMode(!activeCall.relayAll);
                    }}
                    style={({ pressed }) => [
                      styles.relayPill,
                      activeCall.relayAll && styles.relayPillActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.relayPillText,
                        activeCall.relayAll && styles.relayPillTextActive,
                      ]}
                    >
                      Relay All
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Live Voice Floor Indicator + Acoustic Waveform */}
              <View style={styles.floorBar}>
                <VoiceWaveformBars
                  active={(Boolean(activeSpeakerId) && !speakerMuted) || listeningVoice}
                />
                <Text style={styles.floorText} numberOfLines={1}>
                  {transcribingVoice
                    ? 'Transcribing recording via Whisper STT…'
                    : listeningVoice
                      ? 'Recording… Tap mic button to send'
                      : activeCall.awaitingReply
                        ? activeCall.relayAll
                          ? 'Running Multi-Agent Debate Relay…'
                          : 'Querying live LLM…'
                        : activeSpeakerLabel
                          ? `${activeSpeakerLabel} is speaking · Interject anytime`
                          : activeCall.worldManifestHash
                            ? 'W(q,t) compiled · Ask or speak for a live LLM turn'
                            : hasLiveLlmReady
                              ? 'Standalone Direct API ready · Ask or speak anytime'
                              : 'Connect an LLM API key in Twin Hub to start talking'}
                </Text>
              </View>

              {voiceNotice ? (
                <View style={styles.voiceNoticeBanner}>
                  <AlertCircle color={Colors.signalDanger} size={13} strokeWidth={2.2} />
                  <Text style={styles.voiceNoticeText}>{voiceNotice}</Text>
                </View>
              ) : null}
            </View>

            {/* Live Encrypted Transcript Feed (Zero Fabricated Lines) */}
            <ScrollView
              ref={scrollRef}
              style={styles.transcript}
              contentContainerStyle={styles.transcriptContent}
              showsVerticalScrollIndicator={false}
              indicatorStyle="black"
            >
              {activeCall.turns.length === 0 && !activeCall.awaitingReply && !activeCall.llmError ? (
                <View style={styles.emptyRoomCard}>
                  <Cpu color={Colors.inkSecondary} size={18} strokeWidth={1.8} />
                  <Text style={styles.emptyRoomTitle}>
                    {hasLiveLlmReady
                      ? 'Live Room Ready · Speak or Ask Below'
                      : 'Connect an API Key to Activate Live Voices'}
                  </Text>
                  <Text style={styles.emptyRoomDesc}>
                    {activeCall.worldManifestHash
                      ? `Scenario World Model W(q,t) manifest #${activeCall.worldManifestHash.slice(0, 12)} persisted in SQLite. Tap a prompt below or speak to invoke the live LLM.`
                      : hasLiveLlmReady
                        ? `Running standalone directly via ${byokConfig.provider} (${byokConfig.model || 'default'}). Tap a prompt below or speak to start the live voice roundtable.`
                        : 'Works 100% standalone with your own OpenAI, OpenRouter, DeepSeek, Anthropic, Gemini, or Ollama API key. Zero scripted replies.'}
                  </Text>
                  {!hasLiveLlmReady ? (
                    <Pressable
                      onPress={handleOpenApiKeySetup}
                      style={({ pressed }) => [styles.connectKeyBtn, pressed && styles.pressed]}
                    >
                      <KeyRound color={Colors.ctaInk} size={13} strokeWidth={2.2} />
                      <Text style={styles.retryLlmBtnText}>Connect API Key</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {activeCall.turns.map(turn => {
                const isYou = turn.sender === 'you';
                const isTwin = turn.sender === 'ai';
                return (
                  <View
                    key={turn.id}
                    style={[
                      styles.turnBubble,
                      isYou ? styles.turnYou : isTwin ? styles.turnTwin : styles.turnPeer,
                    ]}
                  >
                    <View style={styles.turnMeta}>
                      <View style={styles.turnSenderRow}>
                        <Text style={styles.turnSender}>{turn.senderName}</Text>
                        {turn.agentSourceLabel ? (
                          <View
                            style={[
                              styles.sourceProvenancePill,
                              (turn.agentSourceLabel.startsWith('GitHub') ||
                                turn.agentSourceLabel.startsWith('External') ||
                                turn.agentSourceLabel.startsWith('ElizaOS') ||
                                turn.agentSourceLabel.startsWith('HF Weights')) &&
                                styles.sourceProvenancePillLive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.sourceProvenanceText,
                                (turn.agentSourceLabel.startsWith('GitHub') ||
                                  turn.agentSourceLabel.startsWith('External') ||
                                  turn.agentSourceLabel.startsWith('ElizaOS') ||
                                  turn.agentSourceLabel.startsWith('HF Weights')) &&
                                  styles.sourceProvenanceTextLive,
                              ]}
                              numberOfLines={1}
                            >
                              {turn.agentSourceLabel}
                            </Text>
                          </View>
                        ) : null}
                        {turn.provider && turn.model ? (
                          <View style={styles.providerPill}>
                            <Text style={styles.providerPillText} numberOfLines={1}>
                              {turn.provider} · {turn.model}
                            </Text>
                          </View>
                        ) : isYou && turn.savedToTraining ? (
                          <View style={styles.savedMiniBadge}>
                            <Text style={styles.savedMiniText}>YOUR TURN</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.sealBadge}>
                        <Lock color={Colors.inkTertiary} size={10} strokeWidth={2} />
                        <Text style={styles.sealText}>
                          {turn.nostrEventId ? `#${turn.nostrEventId.slice(0, 7)}` : 'SEALED'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.turnText}>{turn.text}</Text>
                  </View>
                );
              })}

              {activeCall.awaitingReply ? (
                <View style={styles.awaitingBubble}>
                  <ActivityIndicator size="small" color={Colors.inkPrimary} />
                  <Text style={styles.awaitingText}>
                    Waiting for live model response…
                  </Text>
                </View>
              ) : null}

              {activeCall.llmError ? (
                <View style={styles.llmErrorCard}>
                  <View style={styles.llmErrorTop}>
                    <AlertCircle color={Colors.signalDanger} size={15} strokeWidth={2.2} />
                    <Text style={styles.llmErrorCode}>
                      {activeCall.llmError.code === 'LLM_NOT_CONFIGURED'
                        ? 'NO LIVE LLM CONNECTED'
                        : activeCall.llmError.code}
                    </Text>
                  </View>
                  <Text style={styles.llmErrorBody}>
                    {activeCall.llmError.code === 'LLM_NOT_CONFIGURED'
                      ? 'No live LLM connected — configure API key in Twin Hub or start Ollama.'
                      : activeCall.llmError.detail}
                  </Text>
                  <View style={styles.llmErrorActions}>
                    <Pressable
                      onPress={handleOpenApiKeySetup}
                      style={({ pressed }) => [styles.retryLlmBtn, pressed && styles.pressed]}
                    >
                      <KeyRound color={Colors.ctaInk} size={12} strokeWidth={2.2} />
                      <Text style={styles.retryLlmBtnText}>Connect API Key</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => retryLastRoundtableTurn()}
                      style={({ pressed }) => [styles.retryOutlineBtn, pressed && styles.pressed]}
                    >
                      <RefreshCw color={Colors.inkPrimary} size={12} strokeWidth={2.2} />
                      <Text style={styles.retryOutlineBtnText}>Retry</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </ScrollView>

            {/* Contextual Quick Prompts (Tap to Interrupt & Ask Immediately) */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.promptRail}
              contentContainerStyle={styles.promptRailContent}
            >
              {activeCall.suggestedQuestions.map((q, idx) => (
                <Pressable
                  key={`sq_${idx}`}
                  onPress={() => handleSend(q)}
                  style={({ pressed }) => [styles.promptChip, pressed && styles.pressed]}
                >
                  <Text style={styles.promptChipText} numberOfLines={1}>
                    {q}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Bottom Independent Audio Toggles + Instant Interrupt Composer */}
            <View style={styles.composerWrap}>
              <View style={styles.bottomAudioRow}>
                <Pressable
                  onPress={handleToggleMic}
                  style={({ pressed }) => [
                    styles.audioControlBtn,
                    micMuted && styles.audioControlBtnOff,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel={micMuted ? 'Turn microphone on' : 'Turn microphone off'}
                >
                  {micMuted ? (
                    <MicOff color={Colors.signalDanger} size={14} strokeWidth={2.2} />
                  ) : (
                    <Mic color={Colors.inkPrimary} size={14} strokeWidth={2.2} />
                  )}
                  <Text
                    style={[
                      styles.audioControlText,
                      micMuted && styles.audioControlTextOff,
                    ]}
                  >
                    {micMuted ? 'Mic Off' : 'Mic On'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleToggleSpeakerMute}
                  style={({ pressed }) => [
                    styles.audioControlBtn,
                    speakerMuted && styles.audioControlBtnOff,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel={speakerMuted ? 'Turn sound on' : 'Turn sound off'}
                >
                  {speakerMuted ? (
                    <VolumeX color={Colors.signalDanger} size={14} strokeWidth={2.2} />
                  ) : (
                    <Volume2 color={Colors.inkPrimary} size={14} strokeWidth={2.2} />
                  )}
                  <Text
                    style={[
                      styles.audioControlText,
                      speakerMuted && styles.audioControlTextOff,
                    ]}
                  >
                    {speakerMuted ? 'Sound Off' : 'Sound On'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.composerRow}>
                <Pressable
                  onPress={handleVoiceInterject}
                  style={({ pressed }) => [
                    styles.micBtn,
                    listeningVoice && styles.micBtnListening,
                    micMuted && !listeningVoice && styles.micBtnMuted,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel="Interrupt and speak"
                >
                  {transcribingVoice ? (
                    <ActivityIndicator size="small" color={Colors.inkPrimary} />
                  ) : micMuted && !listeningVoice ? (
                    <MicOff color={Colors.signalDanger} size={18} strokeWidth={2} />
                  ) : (
                    <Mic
                      color={listeningVoice ? Colors.ctaInk : Colors.inkPrimary}
                      size={18}
                      strokeWidth={2}
                    />
                  )}
                </Pressable>

                <TextInput
                  ref={inputRef}
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Interrupt with your conclusion or question…"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.input}
                  returnKeyType="send"
                  onSubmitEditing={() => handleSend()}
                />

                <Pressable
                  onPress={() => handleSend()}
                  style={({ pressed }) => [styles.sendBtn, pressed && styles.pressed]}
                  accessibilityLabel="Send roundtable interjection"
                >
                  <Send color={Colors.ctaInk} size={16} strokeWidth={2.2} />
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    </Modal>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: Colors.bgChassis,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  onAirPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: Colors.signalLive,
  },
  onAirText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.signalLive,
  },
  timerText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: Colors.inkSecondary,
  },
  headerTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  headerTogglePillOff: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  headerToggleText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  headerToggleTextOff: {
    color: Colors.signalDanger,
  },
  endBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    height: 34,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalDanger,
    ...Shadows.buttonDark,
  },
  endBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.985 }],
  },
  inviteCapsuleWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
  },
  inviteCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  inviteCapsuleLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inviteCapsuleText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  inviteDetailCard: {
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 9,
    ...Shadows.card,
  },
  inviteDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inviteDetailEyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkTertiary,
  },
  inviteSourceBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  inviteSourceBadgeQueued: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderActive,
  },
  inviteSourceText: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  inviteSourceTextQueued: {
    color: Colors.inkSecondary,
  },
  outreachStatusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  outreachStatusBannerQueued: {
    backgroundColor: Colors.bgScreen,
    borderColor: Colors.borderSubtle,
  },
  queuedDot: {
    backgroundColor: Colors.inkTertiary,
  },
  outreachStatusText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  inviteDetailScroll: {
    maxHeight: 280,
  },
  inviteDetailScrollContent: {
    gap: 10,
  },
  inviteRecipientBlock: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 7,
  },
  inviteRecipientTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inviteRecipientInfo: {
    flex: 1,
    gap: 1,
  },
  inviteRecipientName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  inviteRecipientEmail: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  inviteRecipientStatus: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  reachPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reachPill: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  reachPillBest: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  reachPillMuted: {
    opacity: 0.55,
  },
  reachPillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  reachPillTextBest: {
    color: Colors.signalLive,
    fontWeight: '700',
  },
  reachRationale: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.inkSecondary,
  },
  copyPreviewBox: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 3,
  },
  copyPreviewSubject: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  copyPreviewBody: {
    fontSize: 11.5,
    lineHeight: 16.5,
    color: Colors.inkSecondary,
  },
  channelActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 2,
  },
  channelLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  channelLinkBtnPrimary: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  channelLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  channelLinkTextPrimary: {
    color: Colors.ctaInk,
  },
  inviteDetailFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  inviteUrlText: {
    flex: 1,
    fontSize: 10.5,
    color: Colors.inkTertiary,
  },
  simulateRingBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  simulateRingBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  resendMiniBtn: {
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
  resendMiniText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  stageCard: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 15,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
    ...Shadows.card,
  },
  stageTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  e2eeMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stageEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkTertiary,
  },
  stageBadgesRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wqtPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
  },
  wqtPillText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  emptyRoomCard: {
    padding: 16,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    gap: 6,
  },
  emptyRoomTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  emptyRoomDesc: {
    fontSize: 12,
    lineHeight: 17.5,
    color: Colors.inkSecondary,
    textAlign: 'center',
  },
  providerPill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    maxWidth: 165,
  },
  providerPillText: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  awaitingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  awaitingText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  llmErrorCard: {
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
    gap: 7,
  },
  llmErrorTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  llmErrorCode: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: Colors.signalDanger,
  },
  llmErrorBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkPrimary,
    fontWeight: '500',
  },
  llmErrorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  retryLlmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  retryLlmBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  trainingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  trainingPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.signalLive,
  },
  stageTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: Colors.inkPrimary,
  },
  recessedTrack: {
    flexDirection: 'row',
    backgroundColor: '#ECEEF2',
    borderRadius: Radii.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
  },
  recessedOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 32,
    borderRadius: Radii.pill,
  },
  recessedOptionActive: {
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    ...Shadows.segmentThumb,
  },
  recessedText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  recessedTextActive: {
    color: Colors.inkPrimary,
    fontWeight: '700',
  },
  orbitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 2,
  },
  nodeCol: {
    alignItems: 'center',
    flex: 1,
    gap: 3,
  },
  orbitRingWrap: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  speakingHalo: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: Colors.signalLive,
    backgroundColor: Colors.signalLiveBg,
  },
  nodeCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeCircleLegend: {
    borderColor: Colors.inkPrimary,
    borderWidth: 1.4,
    backgroundColor: Colors.bgChassis,
  },
  nodeCircleActive: {
    backgroundColor: Colors.bgChassis,
    borderWidth: 1.6,
    borderColor: Colors.inkPrimary,
    ...Shadows.buttonLight,
  },
  nodeCircleMuted: {
    borderColor: Colors.signalDangerBorder,
    opacity: 0.65,
  },
  nodeInitials: {
    fontSize: 15.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  nodeName: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
    maxWidth: 102,
  },
  nodeRole: {
    fontSize: 10.5,
    color: Colors.inkTertiary,
  },
  floorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  waveBars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 16,
  },
  waveBar: {
    width: 3,
    height: 14,
    borderRadius: 2,
    backgroundColor: Colors.inkMuted,
  },
  waveBarActive: {
    backgroundColor: Colors.signalLive,
  },
  floorText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  transcript: {
    flex: 1,
    marginTop: 8,
  },
  transcriptContent: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 9,
  },
  turnBubble: {
    padding: 13,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 6,
  },
  turnPeer: {
    backgroundColor: Colors.surfaceGlass,
    borderColor: Colors.borderSubtle,
    marginRight: 16,
  },
  turnTwin: {
    backgroundColor: Colors.bgChassis,
    borderColor: Colors.borderActive,
    marginRight: 10,
    ...Shadows.buttonLight,
  },
  turnYou: {
    backgroundColor: Colors.surfaceActive,
    borderColor: Colors.borderActive,
    marginLeft: 20,
  },
  turnMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  turnSenderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    flex: 1,
  },
  sourceProvenancePill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    maxWidth: 180,
  },
  sourceProvenancePillLive: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  sourceProvenanceText: {
    fontSize: 8.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  sourceProvenanceTextLive: {
    color: Colors.signalLive,
  },
  turnSender: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  savedMiniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  savedMiniText: {
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: Colors.signalLive,
  },
  sealBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  sealText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  turnText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: Colors.inkPrimary,
  },
  promptRail: {
    maxHeight: 44,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  promptRailContent: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    gap: 8,
    alignItems: 'center',
  },
  promptChip: {
    maxWidth: 260,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  promptChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  composerWrap: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    backgroundColor: Colors.bgChassis,
    paddingHorizontal: 16,
    paddingTop: 9,
    paddingBottom: 12,
    gap: 8,
  },
  bottomAudioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  audioControlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 34,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  audioControlBtnOff: {
    backgroundColor: Colors.signalDangerBg,
    borderColor: Colors.signalDangerBorder,
  },
  audioControlText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  audioControlTextOff: {
    color: Colors.signalDanger,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  micBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonLight,
  },
  micBtnListening: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  micBtnMuted: {
    borderColor: Colors.signalDangerBorder,
    backgroundColor: Colors.signalDangerBg,
  },
  input: {
    flex: 1,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    color: Colors.inkPrimary,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonDark,
  },
  connectKeyBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  retryOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  retryOutlineBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  nodeRoleAddressed: {
    color: Colors.inkPrimary,
    fontWeight: '700',
  },
  routingToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addressPillIdle: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  addressPillIdleText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  addressPillActive: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  addressPillActiveText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  relayPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  relayPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  relayPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  relayPillTextActive: {
    color: Colors.ctaInk,
  },
  voiceNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    backgroundColor: Colors.signalDangerBg,
    borderWidth: 1,
    borderColor: Colors.signalDangerBorder,
  },
  voiceNoticeText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
});
