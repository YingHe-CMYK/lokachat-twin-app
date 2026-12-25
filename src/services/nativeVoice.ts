/* Real Native iOS / Android Voice Engine for LokaChat Mobile
   - Voice Input (STT): expo-av Audio.Recording -> Whisper API (Direct OpenAI or Backend `/api/v1/voice/stt`)
   - Voice Output (TTS): Real OpenAI Neural TTS MP3 via expo-av Audio.Sound -> seamless fallback to native expo-speech
   - Zero fake transcripts or canned audio. */

import { Platform } from 'react-native';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';
import { ByokLlmConfig } from '../types/twin';

let activeRecording: Audio.Recording | null = null;
let activeSound: Audio.Sound | null = null;
let activeWebAudio: { pause: () => void; src: string } | null = null;

const OPENAI_VOICES = ['onyx', 'echo', 'alloy', 'fable', 'nova', 'shimmer'] as const;

function pickOpenAiVoiceForSpeaker(speakerId?: string): string {
  const id = (speakerId || '').toLowerCase();
  if (id.includes('curie') || id.includes('lovelace') || id.includes('eliza') || id.includes('twin') || id.includes('nora')) {
    return 'nova';
  }
  if (id.includes('einstein') || id.includes('buffett') || id.includes('munger') || id.includes('darwin') || id.includes('freud')) {
    return 'onyx';
  }
  if (id.includes('turing') || id.includes('davinci') || id.includes('kahneman')) {
    return 'fable';
  }
  if (id.includes('feynman') || id.includes('musk') || id.includes('jobs') || id.includes('karpathy') || id.includes('mrbeast')) {
    return 'echo';
  }
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return OPENAI_VOICES[hash % OPENAI_VOICES.length];
}

function resolveOpenAiKey(llmConfig?: Partial<ByokLlmConfig>): string {
  const key = (llmConfig?.apiKey || '').trim();
  if (!key) return '';
  const provider = llmConfig?.provider || 'auto';
  if (provider === 'openai') return key;
  if (provider === 'auto' && key.startsWith('sk-') && !key.startsWith('sk-ant-') && !key.startsWith('sk-or-')) {
    return key;
  }
  return '';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b1 << 16) | (b2 << 8) | b3;
    result += chars[(triplet >> 18) & 63];
    result += chars[(triplet >> 12) & 63];
    result += i + 1 < bytes.length ? chars[(triplet >> 6) & 63] : '=';
    result += i + 2 < bytes.length ? chars[triplet & 63] : '=';
  }
  return result;
}

/* ==================== VOICE INPUT (NATIVE RECORDING -> WHISPER STT) ==================== */

export async function startNativeRecording(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      error: 'Web uses browser SpeechRecognition directly.',
    };
  }

  try {
    // Stop any playback before capturing mic
    await stopNativeVoice();

    if (activeRecording) {
      try {
        await activeRecording.stopAndUnloadAsync();
      } catch {
        // ignore stale recording cleanup
      }
      activeRecording = null;
    }

    const perm = await Audio.requestPermissionsAsync();
    if (!perm.granted) {
      return {
        ok: false,
        error: 'Microphone permission denied. Enable microphone access in system settings.',
      };
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    const { recording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY,
    );
    activeRecording = recording;
    return { ok: true };
  } catch (err: unknown) {
    activeRecording = null;
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to start native audio recording.',
    };
  }
}

export async function cancelNativeRecording(): Promise<void> {
  if (!activeRecording) return;
  try {
    await activeRecording.stopAndUnloadAsync();
  } catch {
    // ignore
  }
  activeRecording = null;
  if (Platform.OS !== 'web') {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    }).catch(() => {});
  }
}

export async function stopAndTranscribeRecording(options: {
  backendBaseUrl?: string;
  llmConfig?: Partial<ByokLlmConfig>;
  bearerToken?: string;
}): Promise<{ ok: boolean; text?: string; provider?: string; error?: string }> {
  const rec = activeRecording;
  activeRecording = null;

  if (!rec) {
    return { ok: false, error: 'No active audio recording to transcribe.' };
  }

  let fileUri = '';
  try {
    await rec.stopAndUnloadAsync();
    fileUri = rec.getURI() || '';
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to finalize recording.',
    };
  } finally {
    if (Platform.OS !== 'web') {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      }).catch(() => {});
    }
  }

  if (!fileUri) {
    return { ok: false, error: 'Recorded audio file URI was empty.' };
  }

  const openaiKey = resolveOpenAiKey(options.llmConfig);
  const backendBase = (options.backendBaseUrl || '').trim().replace(/\/+$/, '');

  // 1. Direct Standalone OpenAI Whisper API (`https://api.openai.com/v1/audio/transcriptions`)
  if (openaiKey) {
    try {
      const form = new FormData();
      form.append('file', {
        uri: fileUri,
        name: 'recording.m4a',
        type: 'audio/m4a',
      } as unknown as Blob);
      form.append('model', 'whisper-1');
      form.append('language', 'en');

      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
        },
        body: form,
      });

      const rawText = await res.text();
      if (!res.ok) {
        return {
          ok: false,
          error: `Whisper API error (${res.status}): ${rawText.slice(0, 180)}`,
        };
      }
      const parsed = JSON.parse(rawText) as { text?: string };
      const transcript = (parsed.text || '').trim();
      if (!transcript) {
        return { ok: false, error: 'Whisper returned an empty transcript. Try speaking louder.' };
      }
      return { ok: true, text: transcript, provider: 'openai-whisper-direct' };
    } catch (err: unknown) {
      return {
        ok: false,
        error: `Direct Whisper upload failed: ${err instanceof Error ? err.message : 'Network error'}`,
      };
    }
  }

  // 2. Backend `/api/v1/voice/stt` multipart endpoint (if Loka Server is configured)
  if (backendBase) {
    try {
      const form = new FormData();
      form.append('file', {
        uri: fileUri,
        name: 'recording.m4a',
        type: 'audio/m4a',
      } as unknown as Blob);

      const headers: Record<string, string> = {};
      if (options.bearerToken) {
        headers.Authorization = `Bearer ${options.bearerToken}`;
      }
      if (options.llmConfig?.apiKey?.trim()) {
        headers['X-OpenAI-API-Key'] = options.llmConfig.apiKey.trim();
      }

      const res = await fetch(`${backendBase}/api/v1/voice/stt`, {
        method: 'POST',
        headers,
        body: form,
      });
      const rawText = await res.text();
      if (res.ok) {
        const parsed = JSON.parse(rawText) as { text?: string; transcript?: string };
        const transcript = (parsed.text || parsed.transcript || '').trim();
        if (transcript) {
          return { ok: true, text: transcript, provider: 'backend-whisper' };
        }
      }
      if (res.status === 503 || res.status === 404) {
        return {
          ok: false,
          error:
            'Add an OpenAI API key in Twin Hub → Models (or configure OPENAI_API_KEY on backend) to transcribe voice recordings.',
        };
      }
      return {
        ok: false,
        error: `Backend STT error (${res.status}): ${rawText.slice(0, 160)}`,
      };
    } catch {
      // fall through to honest unconfigured notice
    }
  }

  // 3. Honest error — zero fake transcripts
  return {
    ok: false,
    error:
      'Add an OpenAI API key in Twin Hub → Models (or configure OPENAI_API_KEY on backend) to transcribe voice recordings.',
  };
}

/* ==================== VOICE OUTPUT (NEURAL OPENAI TTS + NATIVE EXPO-SPEECH) ==================== */

export async function stopNativeVoice(): Promise<void> {
  if (activeSound) {
    const s = activeSound;
    activeSound = null;
    try {
      await s.stopAsync();
      await s.unloadAsync();
    } catch {
      // ignore unload error
    }
  }
  if (activeWebAudio) {
    try {
      activeWebAudio.pause();
    } catch {
      // ignore
    }
    activeWebAudio = null;
  }
  try {
    Speech.stop();
  } catch {
    // ignore
  }
}

async function fetchNeuralTtsMp3Base64(
  text: string,
  options: {
    speakerId?: string;
    backendBaseUrl?: string;
    llmConfig?: Partial<ByokLlmConfig>;
  },
): Promise<string | null> {
  const voice = pickOpenAiVoiceForSpeaker(options.speakerId);
  const openaiKey = resolveOpenAiKey(options.llmConfig);
  const backendBase = (options.backendBaseUrl || '').trim().replace(/\/+$/, '');
  const cleanText = text.trim().slice(0, 1400);
  if (!cleanText) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);

  try {
    if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'tts-1',
          voice,
          input: cleanText,
          response_format: 'mp3',
        }),
        signal: controller.signal,
      });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 128) {
          return arrayBufferToBase64(buf);
        }
      }
    } else if (backendBase) {
      const res = await fetch(`${backendBase}/api/v1/voice/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          voice,
          provider: 'openai',
          api_key: options.llmConfig?.apiKey?.trim() || undefined,
        }),
        signal: controller.signal,
      });
      if (res.ok && (res.headers.get('content-type') || '').includes('audio')) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 128) {
          return arrayBufferToBase64(buf);
        }
      }
    }
  } catch {
    // gracefully fall back to native expo-speech
  } finally {
    clearTimeout(timer);
  }
  return null;
}

export async function speakNativeText(
  text: string,
  options: {
    speakerId?: string;
    voicePitch?: number;
    voiceRate?: number;
    voiceLangHint?: 'en-US' | 'en-GB';
    backendBaseUrl?: string;
    llmConfig?: Partial<ByokLlmConfig>;
    muted?: boolean;
    onStart?: () => void;
    onDone?: () => void;
  } = {},
): Promise<{ engine: 'neural_mp3' | 'expo_speech' | 'muted' }> {
  const cleanText = text.trim();
  if (options.muted || !cleanText) {
    options.onDone?.();
    return { engine: 'muted' };
  }

  await stopNativeVoice();

  // 1. Try real neural OpenAI TTS (MP3 via expo-av Audio.Sound)
  const mp3Base64 = await fetchNeuralTtsMp3Base64(cleanText, options);
  if (mp3Base64) {
    try {
      const dataUri = `data:audio/mpeg;base64,${mp3Base64}`;
      if (Platform.OS === 'web') {
        const AudioCtor = (globalThis as unknown as { Audio?: new (src: string) => {
          play: () => Promise<void>;
          pause: () => void;
          src: string;
          onended: (() => void) | null;
          onerror: (() => void) | null;
        } }).Audio;
        if (AudioCtor) {
          const el = new AudioCtor(dataUri);
          activeWebAudio = el;
          options.onStart?.();
          el.onended = () => {
            if (activeWebAudio === el) activeWebAudio = null;
            options.onDone?.();
          };
          el.onerror = () => {
            if (activeWebAudio === el) activeWebAudio = null;
            options.onDone?.();
          };
          await el.play();
          return { engine: 'neural_mp3' };
        }
      } else {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
        });
        const { sound } = await Audio.Sound.createAsync(
          { uri: dataUri },
          { shouldPlay: true },
        );
        activeSound = sound;
        options.onStart?.();
        sound.setOnPlaybackStatusUpdate(status => {
          if (status.isLoaded && status.didJustFinish) {
            if (activeSound === sound) activeSound = null;
            sound.unloadAsync().catch(() => {});
            options.onDone?.();
          }
        });
        return { engine: 'neural_mp3' };
      }
    } catch {
      // fall through cleanly to native expo-speech
    }
  }

  // 2. Native on-device expo-speech TTS fallback (always audible on iOS & Android)
  const safePitch = Math.max(0.96, Math.min(1.04, options.voicePitch ?? 1.0));
  const safeRate = Math.max(0.94, Math.min(1.03, options.voiceRate ?? 0.98));

  Speech.speak(cleanText, {
    language: options.voiceLangHint || 'en-US',
    pitch: safePitch,
    rate: safeRate,
    onStart: () => {
      options.onStart?.();
    },
    onDone: () => {
      options.onDone?.();
    },
    onStopped: () => {
      options.onDone?.();
    },
    onError: () => {
      options.onDone?.();
    },
  });

  return { engine: 'expo_speech' };
}
