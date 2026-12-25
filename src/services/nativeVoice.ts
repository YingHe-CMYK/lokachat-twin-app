/* Real Native iOS / Android & Web Voice Engine for LokaChat Mobile
   - Voice Input (STT):
     * iOS/Android: expo-av Audio.Recording -> Whisper API (Direct OpenAI or Backend `/api/v1/voice/stt`)
     * Web fallback (when SpeechRecognition unavailable): MediaRecorder -> Whisper API
   - Voice Output (TTS):
     * Real OpenAI Neural TTS MP3 written to expo-file-system cache temp file (iOS AVPlayer safe!)
       and played via expo-av Audio.Sound, with automatic temp file cleanup
     * Seamless fallback to native expo-speech on iOS & Android
   - Strictly honest: zero fake transcripts, never leaks non-OpenAI BYOK keys to OpenAI voice endpoints. */

import { Platform } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import * as Speech from 'expo-speech';
import { ByokLlmConfig } from '../types/twin';

let activeRecording: Audio.Recording | null = null;
let activeSound: Audio.Sound | null = null;
let activeTempTtsUri: string | null = null;
let activeWebAudio: { pause: () => void; src: string } | null = null;

interface WebMediaRecorderLike {
  state: string;
  mimeType: string;
  ondataavailable: ((ev: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  start: () => void;
  stop: () => void;
}
interface WebMediaStreamLike {
  getTracks: () => Array<{ stop: () => void }>;
}

let activeWebRecorder: WebMediaRecorderLike | null = null;
let activeWebStream: WebMediaStreamLike | null = null;
let activeWebChunks: Blob[] = [];

const OPENAI_VOICES = ['onyx', 'echo', 'alloy', 'fable', 'nova', 'shimmer'] as const;

function pickOpenAiVoiceForSpeaker(speakerId?: string): string {
  const id = (speakerId || '').toLowerCase();
  if (
    id.includes('curie') ||
    id.includes('lovelace') ||
    id.includes('eliza') ||
    id.includes('twin') ||
    id.includes('nora')
  ) {
    return 'nova';
  }
  if (
    id.includes('einstein') ||
    id.includes('buffett') ||
    id.includes('munger') ||
    id.includes('darwin') ||
    id.includes('freud')
  ) {
    return 'onyx';
  }
  if (id.includes('turing') || id.includes('davinci') || id.includes('kahneman')) {
    return 'fable';
  }
  if (
    id.includes('feynman') ||
    id.includes('musk') ||
    id.includes('jobs') ||
    id.includes('karpathy') ||
    id.includes('mrbeast')
  ) {
    return 'echo';
  }
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return OPENAI_VOICES[hash % OPENAI_VOICES.length];
}

/**
 * Returns the user's API key ONLY if it is genuinely an OpenAI key.
 * Never returns Anthropic (`sk-ant-`), OpenRouter (`sk-or-`), Gemini (`AIza`), HuggingFace (`hf_`),
 * DeepSeek, or custom non-OpenAI keys so they are never leaked to OpenAI Whisper/TTS endpoints.
 */
export function resolveOpenAiKey(llmConfig?: Partial<ByokLlmConfig>): string {
  const key = (llmConfig?.apiKey || '').trim();
  if (!key) return '';
  const provider = llmConfig?.provider || 'auto';
  if (provider === 'openai') {
    if (key.startsWith('sk-ant-') || key.startsWith('sk-or-') || key.startsWith('AIza') || key.startsWith('hf_')) {
      return '';
    }
    return key;
  }
  if (
    provider === 'auto' &&
    key.startsWith('sk-') &&
    !key.startsWith('sk-ant-') &&
    !key.startsWith('sk-or-')
  ) {
    const base = (llmConfig?.baseUrl || '').trim().toLowerCase();
    if (!base || base.includes('api.openai.com')) {
      return key;
    }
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

async function cleanupTempTtsFile(uri?: string | null): Promise<void> {
  const target = uri ?? activeTempTtsUri;
  if (!target) return;
  if (target === activeTempTtsUri) {
    activeTempTtsUri = null;
  }
  if (Platform.OS === 'web') return;
  try {
    await FileSystem.deleteAsync(target, { idempotent: true });
  } catch {
    // ignore cleanup errors
  }
}

/* ==================== VOICE INPUT (NATIVE RECORDING -> WHISPER STT) ==================== */

export async function startNativeRecording(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return startWebMediaRecording();
  }

  try {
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

export async function startWebMediaRecording(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS !== 'web') return { ok: false, error: 'Not running on web.' };
  const g = globalThis as unknown as {
    navigator?: { mediaDevices?: { getUserMedia?: (c: { audio: boolean }) => Promise<WebMediaStreamLike> } };
    MediaRecorder?: new (stream: WebMediaStreamLike) => WebMediaRecorderLike;
  };
  const getUserMedia = g.navigator?.mediaDevices?.getUserMedia;
  const MediaRecorderCtor = g.MediaRecorder;
  if (!getUserMedia || !MediaRecorderCtor) {
    return { ok: false, error: 'Browser microphone recording (MediaRecorder) is unavailable.' };
  }
  try {
    await stopNativeVoice();
    cancelWebMediaRecording();
    const stream = await getUserMedia.call(g.navigator!.mediaDevices, { audio: true });
    const recorder = new MediaRecorderCtor(stream);
    activeWebChunks = [];
    recorder.ondataavailable = ev => {
      if (ev.data && ev.data.size > 0) {
        activeWebChunks.push(ev.data);
      }
    };
    activeWebStream = stream;
    activeWebRecorder = recorder;
    recorder.start();
    return { ok: true };
  } catch (err: unknown) {
    cancelWebMediaRecording();
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Microphone access denied in browser.',
    };
  }
}

export function cancelWebMediaRecording(): void {
  if (activeWebRecorder && activeWebRecorder.state !== 'inactive') {
    try {
      activeWebRecorder.stop();
    } catch {
      // ignore
    }
  }
  if (activeWebStream) {
    try {
      activeWebStream.getTracks().forEach(t => t.stop());
    } catch {
      // ignore
    }
  }
  activeWebRecorder = null;
  activeWebStream = null;
  activeWebChunks = [];
}

export async function cancelNativeRecording(): Promise<void> {
  if (Platform.OS === 'web') {
    cancelWebMediaRecording();
    return;
  }
  if (!activeRecording) return;
  try {
    await activeRecording.stopAndUnloadAsync();
  } catch {
    // ignore
  }
  activeRecording = null;
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
  }).catch(() => {});
}

async function transcribeAudioPayload(
  filePart: Blob | { uri: string; name: string; type: string },
  filename: string,
  options: {
    backendBaseUrl?: string;
    llmConfig?: Partial<ByokLlmConfig>;
    bearerToken?: string;
  },
): Promise<{ ok: boolean; text?: string; provider?: string; error?: string }> {
  // P0-5: Strictly verify OpenAI key before sending to OpenAI Whisper or X-OpenAI-API-Key header
  const openaiKey = resolveOpenAiKey(options.llmConfig);
  const backendBase = (options.backendBaseUrl || '').trim().replace(/\/+$/, '');

  // 1. Direct Standalone OpenAI Whisper API (`https://api.openai.com/v1/audio/transcriptions`)
  if (openaiKey) {
    try {
      const form = new FormData();
      if (Platform.OS === 'web' && filePart instanceof Blob) {
        form.append('file', filePart, filename);
      } else {
        form.append('file', filePart as unknown as Blob);
      }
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

  // 2. Backend `/api/v1/voice/stt` multipart endpoint (omit X-OpenAI-API-Key when non-OpenAI BYOK is active!)
  if (backendBase) {
    try {
      const form = new FormData();
      if (Platform.OS === 'web' && filePart instanceof Blob) {
        form.append('file', filePart, filename);
      } else {
        form.append('file', filePart as unknown as Blob);
      }

      const headers: Record<string, string> = {};
      if (options.bearerToken) {
        headers.Authorization = `Bearer ${options.bearerToken}`;
      }
      // Only attach X-OpenAI-API-Key if verified to be an OpenAI key (never Anthropic/Gemini/etc.)
      if (openaiKey) {
        headers['X-OpenAI-API-Key'] = openaiKey;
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

export async function stopAndTranscribeWebRecording(options: {
  backendBaseUrl?: string;
  llmConfig?: Partial<ByokLlmConfig>;
  bearerToken?: string;
}): Promise<{ ok: boolean; text?: string; provider?: string; error?: string }> {
  const rec = activeWebRecorder;
  const stream = activeWebStream;
  if (!rec) {
    return { ok: false, error: 'No active browser audio recording.' };
  }

  const blob = await new Promise<Blob>(resolve => {
    rec.onstop = () => {
      const mime = rec.mimeType || 'audio/webm';
      const out = new Blob(activeWebChunks, { type: mime });
      resolve(out);
    };
    try {
      if (rec.state !== 'inactive') {
        rec.stop();
      } else {
        resolve(new Blob(activeWebChunks, { type: rec.mimeType || 'audio/webm' }));
      }
    } catch {
      resolve(new Blob(activeWebChunks, { type: 'audio/webm' }));
    }
  });

  if (stream) {
    try {
      stream.getTracks().forEach(t => t.stop());
    } catch {
      // ignore
    }
  }
  activeWebRecorder = null;
  activeWebStream = null;
  activeWebChunks = [];

  if (!blob.size) {
    return { ok: false, error: 'Recorded audio was empty.' };
  }
  const ext = (blob.type || '').includes('mp4') ? 'm4a' : 'webm';
  return transcribeAudioPayload(blob, `recording.${ext}`, options);
}

export async function stopAndTranscribeRecording(options: {
  backendBaseUrl?: string;
  llmConfig?: Partial<ByokLlmConfig>;
  bearerToken?: string;
}): Promise<{ ok: boolean; text?: string; provider?: string; error?: string }> {
  if (Platform.OS === 'web') {
    return stopAndTranscribeWebRecording(options);
  }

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
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    }).catch(() => {});
  }

  if (!fileUri) {
    return { ok: false, error: 'Recorded audio file URI was empty.' };
  }

  return transcribeAudioPayload(
    { uri: fileUri, name: 'recording.m4a', type: 'audio/m4a' },
    'recording.m4a',
    options,
  );
}

/* ==================== VOICE OUTPUT (NEURAL OPENAI TTS VIA TEMP FILE + NATIVE EXPO-SPEECH) ==================== */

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
  await cleanupTempTtsFile();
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
  // P0-5: Only pass verified OpenAI keys; never leak Anthropic/Gemini/OpenRouter/DeepSeek keys to TTS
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
          // Omit api_key when non-OpenAI BYOK is active so backend cleanly uses its own OPENAI_API_KEY env var
          api_key: openaiKey || undefined,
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

  // 1. Try real neural OpenAI TTS (MP3 via temp cache file on iOS/Android, data URI on Web)
  const mp3Base64 = await fetchNeuralTtsMp3Base64(cleanText, options);
  if (mp3Base64) {
    try {
      if (Platform.OS === 'web') {
        const dataUri = `data:audio/mpeg;base64,${mp3Base64}`;
        const AudioCtor = (
          globalThis as unknown as {
            Audio?: new (src: string) => {
              play: () => Promise<void>;
              pause: () => void;
              src: string;
              onended: (() => void) | null;
              onerror: (() => void) | null;
            };
          }
        ).Audio;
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
        // P0-2: iOS AVPlayer rejects `data:audio/mpeg;base64,...` — write to FileSystem cache file first!
        const cacheDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
        if (cacheDir) {
          const tmpUri = `${cacheDir}loka_tts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`;
          await FileSystem.writeAsStringAsync(tmpUri, mp3Base64, {
            encoding: FileSystem.EncodingType.Base64,
          });
          activeTempTtsUri = tmpUri;

          await Audio.setAudioModeAsync({
            allowsRecordingIOS: false,
            playsInSilentModeIOS: true,
          });
          const { sound } = await Audio.Sound.createAsync(
            { uri: tmpUri },
            { shouldPlay: true },
          );
          activeSound = sound;
          options.onStart?.();
          sound.setOnPlaybackStatusUpdate(status => {
            if (status.isLoaded && status.didJustFinish) {
              if (activeSound === sound) activeSound = null;
              sound.unloadAsync().catch(() => {});
              cleanupTempTtsFile(tmpUri).catch(() => {});
              options.onDone?.();
            }
          });
          return { engine: 'neural_mp3' };
        }
      }
    } catch {
      await cleanupTempTtsFile();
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
