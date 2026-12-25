/* Standalone Direct LLM Engine for LokaChat Mobile
   - Calls real provider APIs directly from the device using native `fetch` (zero backend required):
     * OpenAI / OpenRouter / DeepSeek / Custom OpenAI-Compatible -> POST {baseUrl}/chat/completions
     * Anthropic Claude -> POST https://api.anthropic.com/v1/messages
     * Google Gemini -> POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}
     * Ollama -> POST {baseUrl}/api/chat
   - Strictly honest: never fabricates replies when unconfigured or when an upstream call fails. */

import { ByokLlmConfig, ByokProvider } from '../types/twin';
import {
  callExternalAgentEndpoint,
  ExternalEndpointProtocol,
  fetchUpstreamAgentSkill,
  UpstreamSkillDoc,
} from './agentRuntime';

export interface DirectLlmPreset {
  id: Exclude<ByokProvider, 'auto'>;
  label: string;
  baseUrl: string;
  defaultModel: string;
  keyPlaceholder: string;
  requiresKey: boolean;
}

export const DIRECT_LLM_PRESETS: Record<Exclude<ByokProvider, 'auto'>, DirectLlmPreset> = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    keyPlaceholder: 'sk-proj-…',
    requiresKey: true,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    keyPlaceholder: 'sk-or-v1-…',
    requiresKey: true,
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    keyPlaceholder: 'sk-…',
    requiresKey: true,
  },
  huggingface: {
    id: 'huggingface',
    label: 'HuggingFace',
    baseUrl: 'https://router.huggingface.co/v1',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct',
    keyPlaceholder: 'hf_…',
    requiresKey: true,
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-3-5-sonnet-latest',
    keyPlaceholder: 'sk-ant-…',
    requiresKey: true,
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    keyPlaceholder: 'AIza…',
    requiresKey: true,
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama',
    baseUrl: 'http://127.0.0.1:11434',
    defaultModel: 'llama3.2',
    keyPlaceholder: '(no API key required for local Ollama)',
    requiresKey: false,
  },
  openai_compatible: {
    id: 'openai_compatible',
    label: 'Custom',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    keyPlaceholder: 'sk-…',
    requiresKey: true,
  },
};

export interface DirectHistoryMessage {
  role: 'user' | 'assistant';
  speakerName?: string;
  content: string;
}

export interface DirectTrainingMemory {
  topic: string;
  yourConclusion: string;
  twinConclusion: string;
}

export interface CallDirectLlmInput {
  byok?: Partial<ByokLlmConfig>;
  roomId?: string;
  speakerName: string;
  speakerRole?: string;
  speakerBio?: string;
  speakerKey?: string;
  twinName?: string;
  topic: string;
  userName?: string;
  userMessage: string;
  history?: DirectHistoryMessage[];
  trainingMemories?: DirectTrainingMemory[];
  maxTokens?: number;
  externalEndpointUrl?: string;
  externalProtocol?: ExternalEndpointProtocol;
  externalApiKey?: string;
  externalModel?: string;
  upstreamSkillUrl?: string;
  hfModelId?: string;
}

export interface CallDirectLlmResult {
  ok: boolean;
  code?: 'LLM_NOT_CONFIGURED' | 'LLM_UPSTREAM_ERROR' | string;
  detail?: string;
  replyText?: string;
  provider?: string;
  model?: string;
  agentSourceLabel?: string;
  latencyMs: number;
}

export interface TestDirectLlmResult {
  ok: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  detail: string;
}

export function resolveDirectProvider(
  byok?: Partial<ByokLlmConfig>,
): Exclude<ByokProvider, 'auto'> | null {
  const apiKey = (byok?.apiKey || '').trim();
  const baseUrl = (byok?.baseUrl || '').trim().toLowerCase();
  const explicit = byok?.provider;

  if (explicit && explicit !== 'auto') {
    if (explicit === 'ollama') return 'ollama';
    if (!apiKey) return null;
    return explicit;
  }

  if (apiKey) {
    if (apiKey.startsWith('sk-ant-')) return 'anthropic';
    if (apiKey.startsWith('AIza')) return 'gemini';
    if (apiKey.startsWith('sk-or-')) return 'openrouter';
    if (apiKey.startsWith('hf_')) return 'huggingface';
    if (baseUrl.includes('huggingface.co')) return 'huggingface';
    if (baseUrl.includes('deepseek')) return 'deepseek';
    if (baseUrl.includes('openrouter')) return 'openrouter';
    if (baseUrl.includes('anthropic')) return 'anthropic';
    if (baseUrl.includes('generativelanguage.googleapis.com')) return 'gemini';
    if (baseUrl && !baseUrl.includes('api.openai.com')) return 'openai_compatible';
    return 'openai';
  }

  if (baseUrl.includes('11434') || baseUrl.includes('ollama')) {
    return 'ollama';
  }

  return null;
}

export function hasDirectLlmConfigured(byok?: Partial<ByokLlmConfig>): boolean {
  return resolveDirectProvider(byok) !== null;
}

function buildPersonaGuidance(speakerName: string, speakerRole?: string, speakerBio?: string): string {
  const cleanName = speakerName.trim() || 'Advisor';
  const lower = cleanName.toLowerCase();

  if (lower.includes('einstein')) {
    return 'Speak as Albert Einstein: probe first-principles invariants, strip away surface noise with clear thought experiments, and challenge hidden assumptions calmly and sharply.';
  }
  if (lower.includes('turing')) {
    return 'Speak as Alan Turing: focus on formal decidability, computational limits, concrete falsifiable tests, and algorithmic precision.';
  }
  if (lower.includes('curie')) {
    return 'Speak as Marie Curie: emphasize empirical measurement, disciplined lab-grade proof, and isolating causal variables before scaling.';
  }
  if (lower.includes('feynman')) {
    return 'Speak as Richard Feynman: cut through jargon with vivid physical intuition, ask what breaks in reality, and insist on honest experimental verification.';
  }
  if (lower.includes('musk')) {
    return 'Speak as Elon Musk: apply physics-first cost equations, question every requirement, compress iteration loops, and focus on manufacturing/scaling bottlenecks.';
  }
  if (lower.includes('buffett')) {
    return 'Speak as Warren Buffett: focus on durable moats, unit economics, capital allocation discipline, downside protection, and counterparty trustworthiness.';
  }
  if (lower.includes('munger')) {
    return 'Speak as Charlie Munger: invert the problem ("tell me where I will die so I never go there"), watch incentives relentlessly, and apply multidisciplinary mental models.';
  }
  if (lower.includes('jobs')) {
    return 'Speak as Steve Jobs: demand ruthless simplicity, end-to-end product taste, and a single undeniable user experience instead of feature bloat.';
  }
  if (lower.includes('karpathy')) {
    return 'Speak as Andrej Karpathy: focus on data quality, tight evaluation loops, clean architecture, and practical systems-level engineering.';
  }
  if (lower.includes('openclaw') || lower.includes('hermes') || lower.includes('openhands') || lower.includes('browser-use')) {
    return `Speak as ${cleanName} (${speakerRole || 'Open-Source AI Agent'}): think in concrete agent execution loops, tool verification, latency/failure modes, and deterministic guardrails.`;
  }

  const roleDesc = speakerRole ? ` (${speakerRole})` : '';
  const bioDesc = speakerBio ? ` Background: ${speakerBio}.` : '';
  return `Speak directly in character as ${cleanName}${roleDesc}.${bioDesc} Give concrete, firsthand, evidence-oriented perspective rather than generic platitudes.`;
}

export function buildGroundedSystemPrompt(
  input: CallDirectLlmInput,
  upstreamDoc?: UpstreamSkillDoc | null,
): string {
  const recentTraining = (input.trainingMemories || [])
    .filter(m => m.yourConclusion?.trim() || m.twinConclusion?.trim())
    .slice(0, 6);

  const memoryBlock =
    recentTraining.length > 0
      ? [
          `User's real Twin Training conclusions (${input.twinName || 'Twin'} memory):`,
          ...recentTraining.map(
            (m, i) =>
              `${i + 1}. [${m.topic}] User: "${m.yourConclusion.slice(0, 180)}" | Twin: "${m.twinConclusion.slice(0, 180)}"`,
          ),
        ].join('\n')
      : 'No prior Twin Training entries recorded yet.';

  if (upstreamDoc && upstreamDoc.content.trim()) {
    const cappedSpec =
      upstreamDoc.content.length > 14000
        ? `${upstreamDoc.content.slice(0, 14000)}\n\n[Truncated at 14,000 chars of ${upstreamDoc.charCount} total chars from ${upstreamDoc.sourceRepo}]`
        : upstreamDoc.content;

    return [
      `You are executing the real upstream community agent specification loaded live from ${upstreamDoc.url} (${upstreamDoc.label}).`,
      `=== UPSTREAM AGENT SPECIFICATION (${upstreamDoc.sourceRepo}) ===\n${cappedSpec}\n=== END SPECIFICATION ===`,
      `Live LokaChat voice roundtable topic: "${input.topic}".`,
      memoryBlock,
      'Voice roundtable output constraints:',
      '- Stay strictly faithful to the upstream specification above.',
      '- Reply in natural spoken English suitable for voice playback (2 to 4 crisp, high-signal sentences, under 105 words).',
      '- Avoid markdown tables or meta-commentary about prompts.',
    ].join('\n\n');
  }

  const persona = buildPersonaGuidance(input.speakerName, input.speakerRole, input.speakerBio);
  return [
    `You are participating in a live LokaChat voice roundtable on the topic: "${input.topic}".`,
    persona,
    memoryBlock,
    'Response rules:',
    '- Reply in natural spoken English suitable for voice playback (2 to 4 crisp, high-signal sentences, under 95 words).',
    '- Address the user directly, build on the exact conversation history, and end with one sharp falsifiable question or next concrete experiment when helpful.',
    '- Never use markdown tables, bullet lists, or meta-commentary about being an AI language model.',
  ].join('\n\n');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 45000,
): Promise<{ ok: boolean; status: number; text: string; latencyMs: number; networkError?: string }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      text,
      latencyMs: Date.now() - start,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 0,
      text: '',
      latencyMs: Date.now() - start,
      networkError: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractErrorDetail(rawText: string, fallback: string): string {
  if (!rawText) return fallback;
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error && typeof parsed.error === 'object') {
      const e = parsed.error as Record<string, unknown>;
      if (typeof e.message === 'string') return e.message;
    }
    if (typeof parsed.message === 'string') return parsed.message;
    if (typeof parsed.detail === 'string') return parsed.detail;
  } catch {
    // ignore JSON parse failure
  }
  return rawText.slice(0, 220) || fallback;
}

export async function callDirectLlm(input: CallDirectLlmInput): Promise<CallDirectLlmResult> {
  // 0. Priority 1: Live External Running Agent HTTP Endpoint (OpenClaw / ElizaOS / OpenAI-Compatible)
  if (input.externalEndpointUrl && input.externalEndpointUrl.trim()) {
    const extRes = await callExternalAgentEndpoint({
      endpointUrl: input.externalEndpointUrl,
      protocol: input.externalProtocol,
      apiKey: input.externalApiKey,
      model: input.externalModel,
      agentName: input.speakerName,
      topic: input.topic,
      roomId: input.roomId || 'room_direct',
      userName: input.userName,
      userMessage: input.userMessage,
      history: input.history,
    });
    return {
      ok: extRes.ok,
      code: extRes.code,
      detail: extRes.detail,
      replyText: extRes.replyText,
      provider: extRes.provider,
      model: extRes.model,
      agentSourceLabel: extRes.agentSourceLabel,
      latencyMs: extRes.latencyMs,
    };
  }

  const provider = resolveDirectProvider(input.byok);
  if (!provider) {
    return {
      ok: false,
      code: 'LLM_NOT_CONFIGURED',
      detail: 'No live LLM API key configured. Add an API key in Twin Hub (OpenAI, OpenRouter, DeepSeek, HuggingFace, Anthropic, Gemini, or Ollama).',
      latencyMs: 0,
    };
  }

  const preset = DIRECT_LLM_PRESETS[provider];
  const apiKey = (input.byok?.apiKey || '').trim();
  const baseUrl = ((input.byok?.baseUrl || '').trim() || preset.baseUrl).replace(/\/+$/, '');
  const userModel = (input.byok?.model || '').trim();
  // When running on HuggingFace Router and the persona has trained HF weights (non-GGUF hosted model), target it if user kept default
  const useHfTrainedWeights =
    provider === 'huggingface' &&
    Boolean(input.hfModelId?.trim()) &&
    (!userModel || userModel === preset.defaultModel);
  const model = useHfTrainedWeights
    ? input.hfModelId!.trim()
    : userModel || preset.defaultModel;
  const maxTokens = input.maxTokens ?? 260;

  if (preset.requiresKey && !apiKey) {
    return {
      ok: false,
      code: 'LLM_NOT_CONFIGURED',
      detail: `${preset.label} requires an API key. Enter it in Twin Hub -> BYOK Live LLM API.`,
      provider,
      model,
      latencyMs: 0,
    };
  }

  // Priority 2: Fetch live upstream GitHub SKILL.md / AGENT.md / ElizaOS character.json
  let upstreamDoc: UpstreamSkillDoc | null = null;
  if (input.upstreamSkillUrl && input.upstreamSkillUrl.trim()) {
    const fetched = await fetchUpstreamAgentSkill(input.upstreamSkillUrl);
    if (fetched.ok && fetched.doc) {
      upstreamDoc = fetched.doc;
    }
  }

  const agentSourceLabel = upstreamDoc
    ? useHfTrainedWeights
      ? `${upstreamDoc.label} + HF Weights`
      : upstreamDoc.label
    : useHfTrainedWeights
      ? `HF Weights · ${input.hfModelId!.split('/').pop()}`
      : input.hfModelId
        ? 'Profile Prompt (HF GGUF Ref)'
        : 'Profile Prompt';

  const systemPrompt = buildGroundedSystemPrompt(input, upstreamDoc);
  const recentHistory = (input.history || []).slice(-12);

  // 1. Anthropic Claude Messages API
  if (provider === 'anthropic') {
    const endpoint = baseUrl.endsWith('/v1/messages')
      ? baseUrl
      : baseUrl.endsWith('/v1')
        ? `${baseUrl}/messages`
        : `${baseUrl}/v1/messages`;

    const anthropicMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (const h of recentHistory) {
      const text = h.speakerName && h.role === 'assistant' ? `[${h.speakerName}]: ${h.content}` : h.content;
      if (!text.trim()) continue;
      const last = anthropicMessages[anthropicMessages.length - 1];
      if (last && last.role === h.role) {
        last.content = `${last.content}\n${text}`;
      } else {
        anthropicMessages.push({ role: h.role, content: text });
      }
    }
    const lastMsg = anthropicMessages[anthropicMessages.length - 1];
    if (lastMsg && lastMsg.role === 'user') {
      lastMsg.content = `${lastMsg.content}\n${input.userMessage}`;
    } else {
      anthropicMessages.push({ role: 'user', content: input.userMessage });
    }

    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: anthropicMessages,
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        code: 'LLM_UPSTREAM_ERROR',
        detail: `Anthropic (${res.status || 'network'}): ${extractErrorDetail(res.text, res.networkError || 'Request failed')}`,
        provider,
        model,
        latencyMs: res.latencyMs,
      };
    }

    try {
      const parsed = JSON.parse(res.text) as { content?: Array<{ type?: string; text?: string }> };
      const replyText = (parsed.content || [])
        .filter(b => b.type === 'text' && typeof b.text === 'string')
        .map(b => b.text!.trim())
        .join('\n')
        .trim();
      if (!replyText) {
        return {
          ok: false,
          code: 'LLM_UPSTREAM_ERROR',
          detail: 'Anthropic returned an empty response.',
          provider,
          model,
          latencyMs: res.latencyMs,
        };
      }
      return { ok: true, replyText, provider, model, agentSourceLabel, latencyMs: res.latencyMs };
    } catch {
      return {
        ok: false,
        code: 'LLM_UPSTREAM_ERROR',
        detail: 'Failed to parse Anthropic JSON response.',
        provider,
        model,
        latencyMs: res.latencyMs,
      };
    }
  }

  // 2. Google Gemini generateContent API
  if (provider === 'gemini') {
    const cleanBase = baseUrl.replace(/\/models\/.*$/, '');
    const endpoint = `${cleanBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const h of recentHistory) {
      const role: 'user' | 'model' = h.role === 'assistant' ? 'model' : 'user';
      const text = h.speakerName && role === 'model' ? `[${h.speakerName}]: ${h.content}` : h.content;
      if (!text.trim()) continue;
      contents.push({ role, parts: [{ text }] });
    }
    contents.push({ role: 'user', parts: [{ text: input.userMessage }] });

    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature: 0.7,
        },
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        code: 'LLM_UPSTREAM_ERROR',
        detail: `Gemini (${res.status || 'network'}): ${extractErrorDetail(res.text, res.networkError || 'Request failed')}`,
        provider,
        model,
        latencyMs: res.latencyMs,
      };
    }

    try {
      const parsed = JSON.parse(res.text) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const replyText = (parsed.candidates?.[0]?.content?.parts || [])
        .map(p => (typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim();
      if (!replyText) {
        return {
          ok: false,
          code: 'LLM_UPSTREAM_ERROR',
          detail: 'Gemini returned an empty response.',
          provider,
          model,
          latencyMs: res.latencyMs,
        };
      }
      return { ok: true, replyText, provider, model, agentSourceLabel, latencyMs: res.latencyMs };
    } catch {
      return {
        ok: false,
        code: 'LLM_UPSTREAM_ERROR',
        detail: 'Failed to parse Gemini JSON response.',
        provider,
        model,
        latencyMs: res.latencyMs,
      };
    }
  }

  // 3. Ollama local/LAN API
  if (provider === 'ollama') {
    const endpoint = baseUrl.endsWith('/api/chat') ? baseUrl : `${baseUrl}/api/chat`;
    const messages = [
      { role: 'system', content: systemPrompt },
      ...recentHistory.map(h => ({
        role: h.role,
        content: h.speakerName && h.role === 'assistant' ? `[${h.speakerName}]: ${h.content}` : h.content,
      })),
      { role: 'user', content: input.userMessage },
    ];

    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages,
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        code: 'LLM_UPSTREAM_ERROR',
        detail: `Ollama at ${baseUrl} (${res.status || 'unreachable'}): ${extractErrorDetail(res.text, res.networkError || 'Is Ollama running?')}`,
        provider,
        model,
        latencyMs: res.latencyMs,
      };
    }

    try {
      const parsed = JSON.parse(res.text) as { message?: { content?: string } };
      const replyText = (parsed.message?.content || '').trim();
      if (!replyText) {
        return {
          ok: false,
          code: 'LLM_UPSTREAM_ERROR',
          detail: 'Ollama returned an empty response.',
          provider,
          model,
          latencyMs: res.latencyMs,
        };
      }
      return { ok: true, replyText, provider, model, agentSourceLabel, latencyMs: res.latencyMs };
    } catch {
      return {
        ok: false,
        code: 'LLM_UPSTREAM_ERROR',
        detail: 'Failed to parse Ollama JSON response.',
        provider,
        model,
        latencyMs: res.latencyMs,
      };
    }
  }

  // 4. OpenAI / OpenRouter / DeepSeek / HuggingFace / Custom OpenAI-Compatible
  const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://loka.chat';
    headers['X-Title'] = 'LokaChat';
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map(h => ({
      role: h.role,
      content: h.speakerName && h.role === 'assistant' ? `[${h.speakerName}]: ${h.content}` : h.content,
    })),
    { role: 'user', content: input.userMessage },
  ];

  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.7,
      messages,
    }),
  });

  if (!res.ok) {
    return {
      ok: false,
      code: 'LLM_UPSTREAM_ERROR',
      detail: `${preset.label} (${res.status || 'network'}): ${extractErrorDetail(res.text, res.networkError || 'Request failed')}`,
      provider,
      model,
      latencyMs: res.latencyMs,
    };
  }

  try {
    const parsed = JSON.parse(res.text) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
    };
    const rawContent = parsed.choices?.[0]?.message?.content;
    const replyText =
      typeof rawContent === 'string'
        ? rawContent.trim()
        : Array.isArray(rawContent)
          ? rawContent.map(p => p.text || '').join('').trim()
          : '';
    if (!replyText) {
      return {
        ok: false,
        code: 'LLM_UPSTREAM_ERROR',
        detail: `${preset.label} returned an empty response.`,
        provider,
        model,
        latencyMs: res.latencyMs,
      };
    }
    return { ok: true, replyText, provider, model, agentSourceLabel, latencyMs: res.latencyMs };
  } catch {
    return {
      ok: false,
      code: 'LLM_UPSTREAM_ERROR',
      detail: `Failed to parse ${preset.label} JSON response.`,
      provider,
      model,
      latencyMs: res.latencyMs,
    };
  }
}

export async function testDirectLlmConnection(
  byok?: Partial<ByokLlmConfig>,
): Promise<TestDirectLlmResult> {
  const provider = resolveDirectProvider(byok);
  if (!provider) {
    return {
      ok: false,
      provider: byok?.provider || 'unconfigured',
      model: byok?.model || '',
      latencyMs: 0,
      detail: 'Enter an API key (or choose Ollama) to test direct connection.',
    };
  }

  const preset = DIRECT_LLM_PRESETS[provider];
  const model = (byok?.model || '').trim() || preset.defaultModel;

  const res = await callDirectLlm({
    byok,
    speakerName: 'LokaChat Connection Probe',
    topic: 'Direct API Connectivity Test',
    userMessage: 'Reply with OK.',
    maxTokens: 16,
  });

  if (res.ok) {
    return {
      ok: true,
      provider: res.provider || provider,
      model: res.model || model,
      latencyMs: res.latencyMs,
      detail: `Connected directly to ${preset.label} (${res.model || model}) in ${res.latencyMs}ms`,
    };
  }

  return {
    ok: false,
    provider: res.provider || provider,
    model: res.model || model,
    latencyMs: res.latencyMs,
    detail: res.detail || `Failed to reach ${preset.label}.`,
  };
}
