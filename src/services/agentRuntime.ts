/* Real Upstream Agent Runtime for LokaChat Mobile
   - Fetches & caches live upstream GitHub `SKILL.md` / `AGENT.md` / ElizaOS `character.json` directly from raw.githubusercontent.com
   - Invokes live external running Agent HTTP endpoints (OpenAI-compatible / OpenClaw Gateway / ElizaOS REST)
   - Persists user-connected Custom External Agents in AsyncStorage & syncs to `/api/v1/agents/custom` when Loka Server is online */

import AsyncStorage from '@react-native-async-storage/async-storage';

const CUSTOM_AGENTS_STORAGE_KEY = '@lokachat/custom-external-agents-v1';
const UPSTREAM_SKILL_CACHE_KEY = '@lokachat/upstream-skill-cache-v1';
const SKILL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type AgentSourceKind =
  | 'github_skill'
  | 'hf_weights'
  | 'github_skill_and_hf'
  | 'external_endpoint'
  | 'profile_only';

export type ExternalEndpointProtocol =
  | 'openai_compatible'
  | 'openclaw_gateway'
  | 'elizaos_rest';

export interface UpstreamSkillDoc {
  url: string;
  content: string;
  charCount: number;
  sourceRepo: string;
  format: 'skill_md' | 'agent_md' | 'eliza_character' | 'raw';
  fetchedAt: number;
  label: string;
}

export interface CustomExternalAgent {
  id: string;
  name: string;
  initials: string;
  role: string;
  organization: string;
  tagline: string;
  sourceKind: 'external_endpoint' | 'github_skill' | 'hf_weights';
  externalEndpointUrl?: string;
  externalProtocol?: ExternalEndpointProtocol;
  externalApiKey?: string;
  externalModel?: string;
  upstreamSkillUrl?: string;
  hfModelId?: string;
  lastSkillCharCount?: number;
  createdAt: number;
  syncedToBackend?: boolean;
}

export interface ExternalAgentHistoryMsg {
  role: 'user' | 'assistant';
  speakerName?: string;
  content: string;
}

export interface CallExternalAgentResult {
  ok: boolean;
  replyText?: string;
  provider: string;
  model: string;
  latencyMs: number;
  agentSourceLabel: string;
  code?: string;
  detail?: string;
}

const memorySkillCache = new Map<string, UpstreamSkillDoc>();

export function normalizeRawGithubUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  // Convert https://github.com/owner/repo/blob/branch/path -> https://raw.githubusercontent.com/owner/repo/branch/path
  const blobMatch = trimmed.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i,
  );
  if (blobMatch) {
    return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
  }
  return trimmed;
}

function extractRepoFromUrl(url: string): string {
  const rawMatch = url.match(/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\//i);
  if (rawMatch) return rawMatch[1];
  const ghMatch = url.match(/github\.com\/([^/]+\/[^/]+)/i);
  if (ghMatch) return ghMatch[1];
  try {
    const u = new URL(url);
    return u.hostname;
  } catch {
    return 'upstream';
  }
}

export function formatCharCountShort(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k chars`;
  return `${count} chars`;
}

function parseElizaCharacterJson(rawText: string): string | null {
  try {
    const obj = JSON.parse(rawText) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object') return null;
    const parts: string[] = [];
    if (typeof obj.name === 'string') parts.push(`Character Name: ${obj.name}`);
    if (typeof obj.system === 'string' && obj.system.trim()) {
      parts.push(`System Directive:\n${obj.system.trim()}`);
    }
    if (Array.isArray(obj.bio) && obj.bio.length > 0) {
      parts.push(`Bio:\n- ${obj.bio.map(String).join('\n- ')}`);
    } else if (typeof obj.bio === 'string' && obj.bio.trim()) {
      parts.push(`Bio: ${obj.bio.trim()}`);
    }
    if (Array.isArray(obj.lore) && obj.lore.length > 0) {
      parts.push(`Lore:\n- ${obj.lore.slice(0, 12).map(String).join('\n- ')}`);
    }
    if (obj.style && typeof obj.style === 'object') {
      const st = obj.style as Record<string, unknown>;
      const styleLines: string[] = [];
      if (Array.isArray(st.all)) styleLines.push(...st.all.map(String));
      if (Array.isArray(st.chat)) styleLines.push(...st.chat.map(String));
      if (styleLines.length > 0) {
        parts.push(`Voice & Style Rules:\n- ${styleLines.slice(0, 14).join('\n- ')}`);
      }
    }
    if (Array.isArray(obj.topics) && obj.topics.length > 0) {
      parts.push(`Core Topics: ${obj.topics.slice(0, 16).map(String).join(', ')}`);
    }
    if (Array.isArray(obj.adjectives) && obj.adjectives.length > 0) {
      parts.push(`Traits: ${obj.adjectives.slice(0, 12).map(String).join(', ')}`);
    }
    return parts.length > 0 ? parts.join('\n\n') : null;
  } catch {
    return null;
  }
}

async function readDiskSkillCache(): Promise<Record<string, UpstreamSkillDoc>> {
  try {
    const raw = await AsyncStorage.getItem(UPSTREAM_SKILL_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, UpstreamSkillDoc>;
    }
  } catch {
    // ignore corrupted cache
  }
  return {};
}

async function writeDiskSkillCache(doc: UpstreamSkillDoc): Promise<void> {
  try {
    const existing = await readDiskSkillCache();
    const keys = Object.keys(existing);
    if (keys.length > 24) {
      keys
        .sort((a, b) => (existing[a]?.fetchedAt || 0) - (existing[b]?.fetchedAt || 0))
        .slice(0, keys.length - 20)
        .forEach(k => delete existing[k]);
    }
    existing[doc.url] = doc;
    await AsyncStorage.setItem(UPSTREAM_SKILL_CACHE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage write error
  }
}

/**
 * Fetches live upstream GitHub `SKILL.md` / `AGENT.md` / ElizaOS `character.json` directly from
 * `raw.githubusercontent.com` (or any raw HTTPS URL) and caches parsed execution context.
 */
export async function fetchUpstreamAgentSkill(
  rawUrl: string,
  options: { forceRefresh?: boolean } = {},
): Promise<{ ok: boolean; doc?: UpstreamSkillDoc; error?: string }> {
  const url = normalizeRawGithubUrl(rawUrl);
  if (!url || !/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'Invalid upstream skill URL.' };
  }

  const now = Date.now();
  if (!options.forceRefresh) {
    const mem = memorySkillCache.get(url);
    if (mem && now - mem.fetchedAt < SKILL_CACHE_TTL_MS) {
      return { ok: true, doc: mem };
    }
    const disk = await readDiskSkillCache();
    const cached = disk[url];
    if (cached && now - cached.fetchedAt < SKILL_CACHE_TTL_MS && cached.content) {
      memorySkillCache.set(url, cached);
      return { ok: true, doc: cached };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'text/plain, text/markdown, application/json, */*' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Upstream HTTP ${res.status} while fetching ${url}` };
    }
    const rawText = (await res.text()).trim();
    if (!rawText) {
      return { ok: false, error: 'Upstream skill document was empty.' };
    }

    const lowerUrl = url.toLowerCase();
    let format: UpstreamSkillDoc['format'] = 'raw';
    let parsedContent = rawText;
    if (lowerUrl.endsWith('.json') || rawText.startsWith('{')) {
      const elizaParsed = parseElizaCharacterJson(rawText);
      if (elizaParsed) {
        format = 'eliza_character';
        parsedContent = elizaParsed;
      }
    } else if (lowerUrl.includes('agent.md')) {
      format = 'agent_md';
    } else if (lowerUrl.includes('skill.md') || lowerUrl.endsWith('.md')) {
      format = 'skill_md';
    }

    const charCount = rawText.length;
    const sourceRepo = extractRepoFromUrl(url);
    const formatLabel =
      format === 'eliza_character'
        ? 'ElizaOS character.json'
        : format === 'agent_md'
          ? 'GitHub AGENT.md'
          : format === 'skill_md'
            ? 'GitHub SKILL.md'
            : 'Upstream Spec';

    const doc: UpstreamSkillDoc = {
      url,
      content: parsedContent,
      charCount,
      sourceRepo,
      format,
      fetchedAt: now,
      label: `${formatLabel} · ${formatCharCountShort(charCount)}`,
    };

    memorySkillCache.set(url, doc);
    writeDiskSkillCache(doc).catch(() => {});
    return { ok: true, doc };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch upstream skill URL',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls a user-connected live external Agent HTTP endpoint directly from the device.
 * Supports OpenAI-compatible (`/v1/chat/completions`), OpenClaw Gateway, and ElizaOS REST.
 */
export async function callExternalAgentEndpoint(input: {
  endpointUrl: string;
  protocol?: ExternalEndpointProtocol;
  apiKey?: string;
  model?: string;
  agentName: string;
  topic: string;
  roomId: string;
  userName?: string;
  userMessage: string;
  history?: ExternalAgentHistoryMsg[];
}): Promise<CallExternalAgentResult> {
  const start = Date.now();
  const rawEndpoint = input.endpointUrl.trim().replace(/\/+$/, '');
  const protocol: ExternalEndpointProtocol = input.protocol || 'openai_compatible';

  if (!rawEndpoint || !/^https?:\/\//i.test(rawEndpoint)) {
    return {
      ok: false,
      provider: 'external_agent',
      model: input.model || protocol,
      latencyMs: 0,
      agentSourceLabel: 'External Agent',
      code: 'LLM_UPSTREAM_ERROR',
      detail: 'Invalid External Agent HTTP endpoint URL.',
    };
  }

  let hostLabel = 'External';
  try {
    hostLabel = new URL(rawEndpoint).host;
  } catch {
    hostLabel = rawEndpoint.slice(0, 28);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);

  try {
    // 1. ElizaOS REST (`POST /<agentId>/message` or custom REST endpoint)
    if (protocol === 'elizaos_rest') {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (input.apiKey?.trim()) {
        headers.Authorization = `Bearer ${input.apiKey.trim()}`;
      }
      const res = await fetch(rawEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: input.userMessage,
          userId: input.userName || 'lokachat-user',
          userName: input.userName || 'Founder',
          roomId: input.roomId,
          topic: input.topic,
        }),
        signal: controller.signal,
      });
      const text = await res.text();
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return {
          ok: false,
          provider: 'elizaos_rest',
          model: input.agentName,
          latencyMs,
          agentSourceLabel: `External Agent · ${hostLabel}`,
          code: 'LLM_UPSTREAM_ERROR',
          detail: `ElizaOS endpoint (${res.status}): ${text.slice(0, 180) || 'Request failed'}`,
        };
      }
      let replyText = '';
      try {
        const parsed = JSON.parse(text) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          replyText = parsed
            .map(item =>
              item && typeof item === 'object'
                ? String((item as Record<string, unknown>).text || (item as Record<string, unknown>).content || '')
                : '',
            )
            .filter(Boolean)
            .join('\n')
            .trim();
        } else if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          replyText = String(obj.text ?? obj.reply ?? obj.response ?? obj.message ?? obj.content ?? '').trim();
        }
      } catch {
        replyText = text.trim();
      }
      if (!replyText) {
        return {
          ok: false,
          provider: 'elizaos_rest',
          model: input.agentName,
          latencyMs,
          agentSourceLabel: `External Agent · ${hostLabel}`,
          code: 'LLM_UPSTREAM_ERROR',
          detail: 'External ElizaOS endpoint returned an empty response.',
        };
      }
      return {
        ok: true,
        replyText,
        provider: 'elizaos',
        model: input.agentName,
        latencyMs,
        agentSourceLabel: `External Agent · ${hostLabel}`,
      };
    }

    // 2. OpenAI-Compatible or OpenClaw Gateway (`POST {url}/chat/completions` or direct URL)
    const targetUrl =
      rawEndpoint.endsWith('/chat/completions') || rawEndpoint.endsWith('/message')
        ? rawEndpoint
        : rawEndpoint.endsWith('/v1')
          ? `${rawEndpoint}/chat/completions`
          : `${rawEndpoint}/v1/chat/completions`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (input.apiKey?.trim()) {
      headers.Authorization = `Bearer ${input.apiKey.trim()}`;
    }
    if (protocol === 'openclaw_gateway') {
      headers['x-openclaw-agent-id'] = input.model?.trim() || 'main';
    }

    const recentHistory = (input.history || []).slice(-12);
    const messages = [
      {
        role: 'system',
        content: `Live LokaChat voice roundtable topic: "${input.topic}". Respond concisely in natural spoken English (2-4 crisp sentences).`,
      },
      ...recentHistory.map(h => ({
        role: h.role,
        content: h.speakerName && h.role === 'assistant' ? `[${h.speakerName}]: ${h.content}` : h.content,
      })),
      { role: 'user', content: input.userMessage },
    ];

    const modelName =
      input.model?.trim() || (protocol === 'openclaw_gateway' ? 'openclaw:main' : 'default');

    const res = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: modelName,
        messages,
        max_tokens: 300,
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    const latencyMs = Date.now() - start;

    if (!res.ok) {
      return {
        ok: false,
        provider: protocol === 'openclaw_gateway' ? 'openclaw' : 'external_http',
        model: modelName,
        latencyMs,
        agentSourceLabel: `External Agent · ${hostLabel}`,
        code: 'LLM_UPSTREAM_ERROR',
        detail: `External agent (${res.status}): ${text.slice(0, 180) || 'Request failed'}`,
      };
    }

    let replyText = '';
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const choices = parsed.choices as Array<{ message?: { content?: string } }> | undefined;
      if (Array.isArray(choices) && choices[0]?.message?.content) {
        replyText = String(choices[0].message.content).trim();
      } else {
        replyText = String(parsed.reply ?? parsed.response ?? parsed.text ?? parsed.content ?? '').trim();
      }
    } catch {
      replyText = text.trim();
    }

    if (!replyText) {
      return {
        ok: false,
        provider: protocol === 'openclaw_gateway' ? 'openclaw' : 'external_http',
        model: modelName,
        latencyMs,
        agentSourceLabel: `External Agent · ${hostLabel}`,
        code: 'LLM_UPSTREAM_ERROR',
        detail: 'External agent returned an empty response.',
      };
    }

    return {
      ok: true,
      replyText,
      provider: protocol === 'openclaw_gateway' ? 'openclaw' : 'external_http',
      model: modelName,
      latencyMs,
      agentSourceLabel:
        protocol === 'openclaw_gateway'
          ? `External OpenClaw · ${hostLabel}`
          : `External Agent · ${hostLabel}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      provider: protocol,
      model: input.model || input.agentName,
      latencyMs: Date.now() - start,
      agentSourceLabel: `External Agent · ${hostLabel}`,
      code: 'LLM_UPSTREAM_ERROR',
      detail: `Cannot reach external agent at ${rawEndpoint}: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ==================== Custom External Agents Persistence (AsyncStorage + Optional Backend Sync) ==================== */

function initialsOf(name: string): string {
  const parts = (name || 'EA').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'EA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function loadCustomExternalAgents(
  serverBaseUrl = '',
  bearerToken = '',
): Promise<CustomExternalAgent[]> {
  let localAgents: CustomExternalAgent[] = [];
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_AGENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) localAgents = parsed as CustomExternalAgent[];
    }
  } catch {
    // ignore storage read error
  }

  const base = serverBaseUrl.trim().replace(/\/+$/, '');
  if (!base) return localAgents;

  // Optional sync with backend `/api/v1/agents/custom` if server supports it
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const res = await fetch(`${base}/api/v1/agents/custom`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        agents?: Array<Record<string, unknown>>;
        items?: Array<Record<string, unknown>>;
      } | Array<Record<string, unknown>>;
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data.agents)
          ? data.agents
          : Array.isArray(data.items)
            ? data.items
            : [];
      const remoteList: CustomExternalAgent[] = rawList
        .filter(item => item && typeof item === 'object')
        .map(raw => {
          const modeRaw = String(raw.mode ?? raw.sourceKind ?? 'endpoint');
          const sourceKind: CustomExternalAgent['sourceKind'] =
            modeRaw === 'github_skill'
              ? 'github_skill'
              : modeRaw === 'hf_model' || modeRaw === 'hf_weights'
                ? 'hf_weights'
                : 'external_endpoint';
          const protoRaw = String(raw.endpoint_protocol ?? raw.externalProtocol ?? 'openai_compatible');
          const externalProtocol: ExternalEndpointProtocol =
            protoRaw === 'elizaos' || protoRaw === 'elizaos_rest'
              ? 'elizaos_rest'
              : protoRaw === 'openclaw_gateway'
                ? 'openclaw_gateway'
                : 'openai_compatible';
          const name = String(raw.name ?? 'External Agent');
          return {
            id: String(raw.id ?? raw.agent_id ?? `ext_${Date.now().toString(36)}`),
            name,
            initials: initialsOf(name),
            role: String(raw.role ?? 'External Connected Agent'),
            organization: String(raw.org ?? raw.organization ?? 'External'),
            tagline: String(raw.bio ?? raw.tagline ?? ''),
            sourceKind,
            externalEndpointUrl: typeof raw.endpoint_url === 'string' && raw.endpoint_url ? raw.endpoint_url : typeof raw.externalEndpointUrl === 'string' ? raw.externalEndpointUrl : undefined,
            externalProtocol: sourceKind === 'external_endpoint' ? externalProtocol : undefined,
            externalModel: typeof raw.model === 'string' && raw.model ? raw.model : typeof raw.externalModel === 'string' ? raw.externalModel : undefined,
            upstreamSkillUrl: typeof raw.upstream_skill_url === 'string' && raw.upstream_skill_url ? raw.upstream_skill_url : typeof raw.upstreamSkillUrl === 'string' ? raw.upstreamSkillUrl : undefined,
            hfModelId: typeof raw.hf_model_id === 'string' && raw.hf_model_id ? raw.hf_model_id : typeof raw.hfModelId === 'string' ? raw.hfModelId : undefined,
            createdAt:
              typeof raw.createdAt === 'number'
                ? raw.createdAt
                : typeof raw.created_at === 'string' && !Number.isNaN(Date.parse(raw.created_at))
                  ? Date.parse(raw.created_at)
                  : Date.now(),
            syncedToBackend: true,
          };
        });
      if (remoteList.length > 0) {
        const map = new Map<string, CustomExternalAgent>();
        for (const a of [...remoteList, ...localAgents]) {
          if (a?.id && !map.has(a.id)) map.set(a.id, a);
        }
        const merged = Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        await AsyncStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
        return merged;
      }
    }
  } catch {
    // gracefully remain local-first
  }

  return localAgents;
}

export async function saveCustomExternalAgent(
  draft: Omit<CustomExternalAgent, 'id' | 'initials' | 'createdAt'> & { id?: string },
  serverBaseUrl = '',
  bearerToken = '',
): Promise<CustomExternalAgent> {
  const cleanName = draft.name.trim() || 'External Agent';
  const agent: CustomExternalAgent = {
    ...draft,
    id: draft.id || `ext_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    initials: initialsOf(cleanName),
    role: draft.role.trim() || 'External Connected Agent',
    organization:
      draft.organization.trim() ||
      (draft.sourceKind === 'github_skill'
        ? extractRepoFromUrl(draft.upstreamSkillUrl || '')
        : draft.sourceKind === 'hf_weights'
          ? 'HuggingFace Hub'
          : 'External Endpoint'),
    tagline:
      draft.tagline.trim() ||
      (draft.sourceKind === 'github_skill'
        ? `Runs live upstream ${draft.upstreamSkillUrl}`
        : draft.sourceKind === 'hf_weights'
          ? `Runs HuggingFace weights: ${draft.hfModelId}`
          : `Connected live endpoint: ${draft.externalEndpointUrl}`),
    upstreamSkillUrl: draft.upstreamSkillUrl ? normalizeRawGithubUrl(draft.upstreamSkillUrl) : undefined,
    createdAt: Date.now(),
    syncedToBackend: false,
  };

  const existing = await loadCustomExternalAgents();
  const next = [agent, ...existing.filter(a => a.id !== agent.id)];
  await AsyncStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});

  const base = serverBaseUrl.trim().replace(/\/+$/, '');
  if (base) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;

      // Exact schema match for backend `CustomExternalAgentIn`
      const backendMode: 'endpoint' | 'github_skill' | 'hf_model' =
        agent.sourceKind === 'github_skill'
          ? 'github_skill'
          : agent.sourceKind === 'hf_weights'
            ? 'hf_model'
            : 'endpoint';
      const backendProtocol: 'openai_compatible' | 'elizaos' | 'a2a' =
        agent.externalProtocol === 'elizaos_rest' ? 'elizaos' : 'openai_compatible';

      const backendPayload = {
        name: agent.name,
        role: agent.role,
        org: agent.organization,
        bio: agent.tagline,
        mode: backendMode,
        endpoint_url: agent.externalEndpointUrl || '',
        endpoint_protocol: backendProtocol,
        upstream_skill_url: agent.upstreamSkillUrl || '',
        hf_model_id: agent.hfModelId || '',
        secret_key: agent.externalApiKey || '',
        model: agent.externalModel || '',
        tags: [backendMode],
      };

      const res = await fetch(`${base}/api/v1/agents/custom`, {
        method: 'POST',
        headers,
        body: JSON.stringify(backendPayload),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        agent.syncedToBackend = true;
        const syncedList = next.map(a => (a.id === agent.id ? agent : a));
        await AsyncStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(syncedList)).catch(() => {});
      }
    } catch {
      // keep locally persisted
    }
  }

  return agent;
}

export async function deleteCustomExternalAgent(
  id: string,
  serverBaseUrl = '',
  bearerToken = '',
): Promise<CustomExternalAgent[]> {
  const existing = await loadCustomExternalAgents();
  const next = existing.filter(a => a.id !== id);
  await AsyncStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});

  const base = serverBaseUrl.trim().replace(/\/+$/, '');
  if (base) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const headers: Record<string, string> = {};
      if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
      await fetch(`${base}/api/v1/agents/custom/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);
    } catch {
      // ignore backend delete error
    }
  }

  return next;
}
