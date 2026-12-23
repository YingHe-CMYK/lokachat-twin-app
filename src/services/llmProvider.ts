/* Pluggable Model Provider Layer:
   - Supports user's Local Model (Ollama / vLLM / LM Studio / SGLang) or Custom OpenAI-compatible Gateway
   - Gracefully falls back to On-Device Engine whenever offline or unconfigured */
import { LlmConfig, PersonRecord, TwinTone } from '../types/twin';
import { composeOpenerDraft } from '../engine/replyOptimizer';

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  mode: 'local_demo',
  baseUrl: 'http://127.0.0.1:11434/v1',
  model: 'qwen2.5:14b',
  apiKey: '',
};

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callOpenAICompatible(config: LlmConfig, messages: ChatMessage[], timeoutMs = 12000): Promise<string> {
  const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.model || 'qwen2.5:14b',
        messages,
        temperature: 0.35,
        max_tokens: 240,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('Empty model response');
    }
    return content.trim();
  } finally {
    clearTimeout(timer);
  }
}

export async function testModelConnection(config: LlmConfig): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = Date.now();
  try {
    const reply = await callOpenAICompatible(
      config,
      [
        { role: 'system', content: 'Reply with OK in under 5 words.' },
        { role: 'user', content: 'Ping' },
      ],
      8000
    );
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `Connected (${Date.now() - start}ms) · "${reply.slice(0, 40)}"`,
    };
  } catch (err: any) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: `Connection failed (${err?.message || 'network error'}). App will safely fall back to on-device engine.`,
    };
  }
}

export async function draftOpenerWithModel(
  config: LlmConfig,
  person: PersonRecord,
  goal: string,
  tone: TwinTone
): Promise<string> {
  if (config.mode !== 'custom_llm' || !config.baseUrl.trim()) {
    return composeOpenerDraft(person, tone);
  }
  try {
    return await callOpenAICompatible(config, [
      {
        role: 'system',
        content: `You are a 1:1 personal Twin writing a concise, high-reply-rate outreach message (${tone} voice). Maximum 2 sentences. Cite one concrete public fact and ask one sharp question. No fluff.`,
      },
      {
        role: 'user',
        content: `Recipient: ${person.name}, ${person.role} at ${person.organization}. Public record: ${person.bio}. Suggested question: ${person.askFirst}. My goal: ${goal}`,
      },
    ]);
  } catch {
    return composeOpenerDraft(person, tone);
  }
}

export async function synthesizeTheoryOfMindWithModel(
  config: LlmConfig,
  twinName: string,
  role: string,
  goal: string,
  traces: number
): Promise<string | null> {
  if (config.mode !== 'custom_llm' || !config.baseUrl.trim()) return null;
  try {
    return await callOpenAICompatible(config, [
      {
        role: 'system',
        content: `You are ${twinName}, a 1:1 personal Twin with Theory of Mind. In 1 crisp sentence (max 28 words), infer the user's real unspoken doubt or bottleneck behind their stated goal. Never mention email or calendar.`,
      },
      {
        role: 'user',
        content: `Role: ${role}. Goal: ${goal}. Observed traces: ${traces}.`,
      },
    ]);
  } catch {
    return null;
  }
}
