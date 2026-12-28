/* LokaChat Platform Backend Client (`loka-platform` FastAPI @ http://127.0.0.1:8000)
   - Supports configurable LAN IP persisted in AsyncStorage for Expo Go real-device testing
   - Gracefully falls back to local `peopleCorpus.ts` + `scoringEngine.ts` when offline */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { sha256Hex } from '../utils/sha256';
import {
  resolveStandaloneAvatarUrl,
  searchStandaloneFounders,
  TOTAL_STANDALONE_FOUNDERS,
} from './standalonePeople';
import {
  callDirectLlm,
  DIRECT_LLM_PRESETS,
  DirectHistoryMessage,
  DirectTrainingMemory,
  hasDirectLlmConfigured,
} from './directLlm';
import {
  callExternalAgentEndpoint,
  ExternalEndpointProtocol,
  fetchUpstreamAgentSkill,
} from './agentRuntime';
import {
  buildLiveRoomUrl,
  buildMailtoUrl,
  buildStandaloneOutreachReceipt,
} from './standaloneOutreach';
import {
  AuthSession,
  ByokLlmConfig,
  DimKey,
  DiscussionMode,
  EmailDeliveryStatus,
  EmailInviteReceipt,
  EmailInviteRecipient,
  EmailInviteRecord,
  InviteChannelKey,
  InviteChannelScore,
  PassportCommitment,
  PersonRecord,
  ScoredCandidate,
  SystemIntegrationsStatus,
  TrustPassportData,
  TwinBias,
  TwinPermissionsActions,
  TwinPermissionsData,
  TwinPermissionsScopes,
  TwinTrainingRecord,
  VerificationStatus,
  WorldModelSummary,
} from '../types/twin';

export type { EmailInviteRecord, InviteChannelKey, InviteChannelScore };

export const DEFAULT_PLATFORM_API_URL = '';
const API_URL_STORAGE_KEY = '@lokachat/platform-api-url-v1';
const STANDALONE_PASSPORT_STORAGE_KEY = '@lokachat/standalone-passport-v1';
const STANDALONE_PERMISSIONS_STORAGE_KEY = '@lokachat/standalone-permissions-v1';

const GENESIS_HASH = '0'.repeat(64);
const BASE_UNVERIFIED_CREDIT_LIMIT_USD = 5000.0;
const TIER_1_CREDIT_LIMIT_USD = 15000.0;

let cachedApiBaseUrl = DEFAULT_PLATFORM_API_URL;
let cachedSessionToken = '';

export function setSessionBearerToken(token?: string | null): void {
  const clean = (token || '').trim();
  cachedSessionToken = clean && !clean.startsWith('local_tok_') ? clean : '';
}

export function getSessionBearerToken(): string {
  return cachedSessionToken;
}

export function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export async function loadApiBaseUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
    if (saved !== null) {
      cachedApiBaseUrl = normalizeApiUrl(saved);
    }
  } catch {
    // ignore storage read error
  }
  return cachedApiBaseUrl;
}

export function getCachedApiBaseUrl(): string {
  return cachedApiBaseUrl;
}

export function getServerBaseUrl(): string {
  return cachedApiBaseUrl;
}

export async function setServerBaseUrl(rawUrl: string): Promise<string> {
  const normalized = normalizeApiUrl(rawUrl);
  cachedApiBaseUrl = normalized;
  try {
    await AsyncStorage.setItem(API_URL_STORAGE_KEY, normalized);
  } catch {
    // ignore storage write error
  }
  return normalized;
}

export async function saveApiBaseUrl(rawUrl: string): Promise<string> {
  return setServerBaseUrl(rawUrl);
}

export interface PlatformHealthResult {
  ok: boolean;
  latencyMs: number;
  baseUrl: string;
  statusText: string;
  backend?: string;
  version?: string;
}

export interface PlatformPersonMatch {
  key: string;
  name: string;
  initials: string;
  role: string;
  organization: string;
  topicLabel: string;
  bio: string;
  askFirst: string;
  matchPct: number;
  passedCount: number;
  tags: string[];
  avatarUrl?: string;
  linkedinUrl?: string;
  twitterUrl?: string;
  domain?: string;
  counterpartyName?: string;
  counterpartyOrg?: string;
  source: 'api' | 'local';
  scoredCandidate?: ScoredCandidate;
  personRecord?: PersonRecord;
}

export interface CallInvitation {
  id: string;
  callerName: string;
  callerRole: string;
  callerOrg: string;
  callerInitials: string;
  calleeId: string;
  topic: string;
  ideaId?: string;
  ideaSubtitle?: string;
  roomId: string;
  status: 'pending' | 'ringing' | 'accepted' | 'declined' | 'ended';
  createdAt: number;
  source: 'api' | 'local';
}

export interface RemoteNostrEventPayload {
  id: string;
  pubkey: string;
  npub?: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
  room_id?: string;
  room_title?: string;
  sender_name?: string;
  cipher?: string;
  key_epoch?: number;
}

function initialsOf(name: string): string {
  const parts = (name || 'LC').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function fetchJsonWithTimeout<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 5000,
): Promise<{ ok: boolean; status: number; data: T | null; latencyMs: number; error?: string }> {
  const start = Date.now();
  const base = cachedApiBaseUrl.replace(/\/+$/, '');
  if (!base) {
    return {
      ok: false,
      status: 0,
      data: null,
      latencyMs: 0,
      error: 'Standalone mode (no Loka server URL configured)',
    };
  }
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const authHeaders: Record<string, string> = {};
  if (cachedSessionToken) {
    authHeaders.Authorization = `Bearer ${cachedSessionToken}`;
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - start;
    const text = await res.text();
    let parsed: T | null = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as T;
      } catch {
        parsed = null;
      }
    }
    if (!res.ok) {
      const detail =
        parsed && typeof parsed === 'object' && 'detail' in (parsed as Record<string, unknown>)
          ? String((parsed as Record<string, unknown>).detail)
          : `HTTP ${res.status}`;
      return { ok: false, status: res.status, data: parsed, latencyMs, error: detail };
    }
    return { ok: true, status: res.status, data: parsed, latencyMs };
  } catch (err: unknown) {
    const latencyMs = Date.now() - start;
    const message = err instanceof Error ? err.message : 'network unreachable';
    return { ok: false, status: 0, data: null, latencyMs, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkPlatformHealth(overrideUrl?: string): Promise<PlatformHealthResult> {
  if (overrideUrl !== undefined) {
    cachedApiBaseUrl = normalizeApiUrl(overrideUrl);
  }
  if (!cachedApiBaseUrl) {
    return {
      ok: false,
      latencyMs: 0,
      baseUrl: '',
      statusText: 'Standalone Mode (Direct API · No server URL)',
    };
  }
  const res = await fetchJsonWithTimeout<Record<string, unknown>>('/health', { method: 'GET' }, 3000);
  if (res.ok && res.data) {
    const backend = typeof res.data.backend === 'string' ? res.data.backend : 'loka-platform';
    const version =
      typeof res.data.ontology_version === 'string'
        ? res.data.ontology_version
        : typeof res.data.version === 'string'
          ? res.data.version
          : 'v1';
    return {
      ok: true,
      latencyMs: res.latencyMs,
      baseUrl: cachedApiBaseUrl,
      statusText: `Connected (${res.latencyMs}ms · ${backend})`,
      backend,
      version,
    };
  }
  return {
    ok: false,
    latencyMs: res.latencyMs,
    baseUrl: cachedApiBaseUrl,
    statusText: `Standalone (${res.error || 'backend offline'})`,
  };
}

function mapRawApiPerson(item: Record<string, unknown>, idx: number): PlatformPersonMatch {
  const name = String(item.name || item.full_name || item.display_name || `Builder ${idx + 1}`);
  const role = String(item.role || item.title || 'Founder');
  const organization = String(item.organization || item.company || item.org || 'Independent');
  const rawScore = Number(item.match_pct ?? item.matchPct ?? item.score ?? 88 - idx * 3);
  const matchPct = rawScore <= 1 ? Math.round(rawScore * 100) : Math.max(52, Math.min(99, Math.round(rawScore)));
  const tagsRaw = item.tags ?? item.domains ?? item.skills;
  const tags = Array.isArray(tagsRaw) ? tagsRaw.map(t => String(t)).slice(0, 6) : ['verified', 'founder'];

  const rawAvatar = typeof item.avatar_url === 'string' ? item.avatar_url : typeof item.avatarUrl === 'string' ? item.avatarUrl : '';
  const avatarUrl = rawAvatar
    ? /^https?:\/\//i.test(rawAvatar)
      ? rawAvatar
      : cachedApiBaseUrl
        ? `${cachedApiBaseUrl.replace(/\/+$/, '')}${rawAvatar.startsWith('/') ? rawAvatar : `/${rawAvatar}`}`
        : resolveStandaloneAvatarUrl(rawAvatar)
    : undefined;

  return {
    key: String(item.key || item.id || `remote-${idx}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`),
    name,
    initials: initialsOf(name),
    role,
    organization,
    topicLabel: String(item.topicLabel || item.topic || item.headline || `${role} · ${organization}`),
    bio: String(item.bio || item.summary || item.evidence || `${role} at ${organization}. Verified in Loka directory.`),
    askFirst: String(
      item.askFirst ||
        item.ask_first ||
        `What was the hardest firsthand constraint you solved while building at ${organization}?`,
    ),
    matchPct,
    passedCount: Number(
      item.passed_checks ??
        item.passed_count ??
        item.passedCount ??
        Math.min(10, Math.max(6, Math.round(matchPct / 10))),
    ),
    tags,
    avatarUrl,
    linkedinUrl: typeof item.linkedin_url === 'string' ? item.linkedin_url : undefined,
    twitterUrl: typeof item.twitter_url === 'string' ? item.twitter_url : undefined,
    domain: typeof item.domain === 'string' ? item.domain : undefined,
    counterpartyName: typeof item.counterparty_name === 'string' ? item.counterparty_name : undefined,
    counterpartyOrg: typeof item.counterparty_org === 'string' ? item.counterparty_org : undefined,
    source: 'api',
  };
}

export async function searchPeopleRemote(
  query: string,
  options: { limit?: number; bias?: TwinBias; focusDimension?: DimKey | '' } = {},
): Promise<{ source: 'api' | 'local'; results: PlatformPersonMatch[]; totalIndexed: number }> {
  const limit = options.limit ?? 8;
  const cleanQuery = query.trim();

  if (cachedApiBaseUrl) {
    const res = await fetchJsonWithTimeout<unknown>(
      '/api/v1/people/search',
      {
        method: 'POST',
        body: JSON.stringify({
          query: cleanQuery || 'founder builder systems',
          limit,
          bias: options.bias || 'evidence',
        }),
      },
      3500,
    );

    if (res.ok && res.data) {
      const payload = res.data as Record<string, unknown>;
      const rawList = Array.isArray(res.data)
        ? res.data
        : Array.isArray(payload.candidates)
          ? payload.candidates
          : Array.isArray(payload.results)
            ? payload.results
            : Array.isArray(payload.people)
              ? payload.people
              : Array.isArray(payload.items)
                ? payload.items
                : [];

      if (rawList.length > 0) {
        const total = Number(payload.total_corpus ?? payload.total ?? payload.total_indexed ?? TOTAL_STANDALONE_FOUNDERS);
        return {
          source: 'api',
          results: rawList.slice(0, limit).map((item, idx) => mapRawApiPerson(item as Record<string, unknown>, idx)),
          totalIndexed: Number.isFinite(total) && total > 0 ? total : TOTAL_STANDALONE_FOUNDERS,
        };
      }
    }
  }

  // Complete 2,174-Founder Standalone Multi-Dimension Evidence Search
  const standalone = searchStandaloneFounders(cleanQuery, {
    limit,
    bias: options.bias || 'evidence',
  });
  return {
    source: 'local',
    results: standalone.results,
    totalIndexed: standalone.totalIndexed || TOTAL_STANDALONE_FOUNDERS,
  };
}

export async function listPeopleRemote(
  query = '',
  limit = 20,
): Promise<{ source: 'api' | 'local'; results: PlatformPersonMatch[]; totalIndexed: number }> {
  if (cachedApiBaseUrl) {
    const qs = new URLSearchParams();
    if (query.trim()) qs.set('q', query.trim());
    qs.set('limit', String(limit));

    const res = await fetchJsonWithTimeout<unknown>(`/api/v1/people?${qs.toString()}`, { method: 'GET' }, 3200);
    if (res.ok && res.data) {
      const payload = res.data as Record<string, unknown>;
      const rawList = Array.isArray(res.data)
        ? res.data
        : Array.isArray(payload.people)
          ? payload.people
          : Array.isArray(payload.candidates)
            ? payload.candidates
            : Array.isArray(payload.results)
              ? payload.results
              : Array.isArray(payload.items)
                ? payload.items
                : [];
      if (rawList.length > 0) {
        const total = Number(payload.total_corpus ?? payload.total ?? payload.total_indexed ?? TOTAL_STANDALONE_FOUNDERS);
        return {
          source: 'api',
          results: rawList.slice(0, limit).map((item, idx) => mapRawApiPerson(item as Record<string, unknown>, idx)),
          totalIndexed: Number.isFinite(total) && total > 0 ? total : TOTAL_STANDALONE_FOUNDERS,
        };
      }
    }
  }

  // Complete 2,174-Founder Standalone Directory Browse
  const standalone = searchStandaloneFounders(query, { limit });
  return {
    source: 'local',
    results: standalone.results,
    totalIndexed: standalone.totalIndexed || TOTAL_STANDALONE_FOUNDERS,
  };
}

export async function publishNostrEventRemote(event: RemoteNostrEventPayload): Promise<boolean> {
  const res = await fetchJsonWithTimeout<unknown>(
    '/api/v1/nostr/events',
    {
      method: 'POST',
      body: JSON.stringify(event),
    },
    3200,
  );
  return res.ok;
}

export async function fetchNostrEventsRemote(roomId?: string, limit = 30): Promise<RemoteNostrEventPayload[]> {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (roomId) qs.set('room_id', roomId);
  const res = await fetchJsonWithTimeout<unknown>(`/api/v1/nostr/events?${qs.toString()}`, { method: 'GET' }, 3000);
  if (!res.ok || !res.data) return [];
  const payload = res.data as Record<string, unknown>;
  const list = Array.isArray(res.data)
    ? res.data
    : Array.isArray(payload.events)
      ? payload.events
      : Array.isArray(payload.items)
        ? payload.items
        : [];
  return list as RemoteNostrEventPayload[];
}

function mapRawCall(raw: Record<string, unknown>, fallbackSource: 'api' | 'local'): CallInvitation {
  const callerName = String(raw.caller_name ?? raw.callerName ?? raw.from_name ?? 'Harry Hurst');
  const callerRole = String(raw.caller_role ?? raw.callerRole ?? 'Founder');
  const callerOrg = String(raw.caller_org ?? raw.callerOrg ?? 'Loka Network');
  const id = String(raw.id ?? raw.call_id ?? `call_${Date.now()}`);
  const topic = String(raw.topic ?? raw.idea_title ?? raw.title ?? 'Encrypted Builder Roundtable');
  const roomId = String(raw.room_id ?? raw.roomId ?? `room_${id}`);
  const rawCreated = raw.created_at ?? raw.createdAt;
  const parsedCreated =
    typeof rawCreated === 'number' && Number.isFinite(rawCreated)
      ? rawCreated
      : typeof rawCreated === 'string' && !Number.isNaN(Date.parse(rawCreated))
        ? Date.parse(rawCreated)
        : Date.now();
  return {
    id,
    callerName,
    callerRole,
    callerOrg,
    callerInitials: initialsOf(callerName),
    calleeId: String(raw.callee_id ?? raw.user_id ?? 'me'),
    topic,
    ideaId: typeof raw.idea_id === 'string' ? raw.idea_id : undefined,
    ideaSubtitle: typeof raw.idea_subtitle === 'string' ? raw.idea_subtitle : typeof raw.subtitle === 'string' ? raw.subtitle : undefined,
    roomId,
    status: (raw.status as CallInvitation['status']) || 'pending',
    createdAt: parsedCreated,
    source: fallbackSource,
  };
}

export async function inviteCallRemote(input: {
  callerKey?: string;
  callerName: string;
  callerRole: string;
  callerOrg: string;
  topic: string;
  ideaId?: string;
  ideaSubtitle?: string;
  calleeId?: string;
}): Promise<CallInvitation> {
  const roomId = `room_${(input.ideaId || 'live').replace(/[^a-z0-9_-]/gi, '')}_${Date.now().toString(36)}`;
  const orgSlug =
    (input.callerOrg || 'loka')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'loka';
  const callerKey = input.callerKey?.trim() || `${orgSlug}|${input.callerName}`;
  const body = {
    caller_key: callerKey,
    caller_name: input.callerName,
    caller_role: input.callerRole,
    caller_org: input.callerOrg,
    callee_id: input.calleeId || 'me',
    user_id: input.calleeId || 'me',
    topic: input.topic,
    idea_id: input.ideaId || '',
    idea_subtitle: input.ideaSubtitle || '',
    room_id: roomId,
  };

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/calls/invite',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    3200,
  );

  if (res.ok && res.data) {
    const inner = (res.data.call as Record<string, unknown>) || res.data;
    return mapRawCall(
      {
        ...body,
        ...inner,
      },
      'api',
    );
  }

  return {
    id: `local_call_${Date.now()}`,
    callerName: input.callerName,
    callerRole: input.callerRole,
    callerOrg: input.callerOrg,
    callerInitials: initialsOf(input.callerName),
    calleeId: input.calleeId || 'me',
    topic: input.topic,
    ideaId: input.ideaId,
    ideaSubtitle: input.ideaSubtitle,
    roomId,
    status: 'ringing',
    createdAt: Date.now(),
    source: 'local',
  };
}

export async function acceptCallRemote(callId: string): Promise<boolean> {
  if (callId.startsWith('local_call_')) return true;
  const res = await fetchJsonWithTimeout<unknown>(
    `/api/v1/calls/${encodeURIComponent(callId)}/accept`,
    { method: 'POST', body: JSON.stringify({ user_id: 'me' }) },
    2800,
  );
  return res.ok;
}

export async function declineCallRemote(callId: string): Promise<boolean> {
  if (callId.startsWith('local_call_')) return true;
  const res = await fetchJsonWithTimeout<unknown>(
    `/api/v1/calls/${encodeURIComponent(callId)}/decline`,
    { method: 'POST', body: JSON.stringify({ user_id: 'me' }) },
    2800,
  );
  return res.ok;
}

export async function endCallRemote(callId: string): Promise<boolean> {
  if (callId.startsWith('local_call_')) return true;
  const res = await fetchJsonWithTimeout<unknown>(
    `/api/v1/calls/${encodeURIComponent(callId)}/end`,
    { method: 'POST', body: JSON.stringify({ user_id: 'me' }) },
    2800,
  );
  return res.ok;
}

export async function pollPendingCallsRemote(userId = 'me'): Promise<CallInvitation[]> {
  const res = await fetchJsonWithTimeout<unknown>(
    `/api/v1/calls/pending?user_id=${encodeURIComponent(userId)}`,
    { method: 'GET' },
    2400,
  );
  if (!res.ok || !res.data) return [];
  const payload = res.data as Record<string, unknown>;
  const list = Array.isArray(res.data)
    ? res.data
    : Array.isArray(payload.calls)
      ? payload.calls
      : Array.isArray(payload.pending)
        ? payload.pending
        : Array.isArray(payload.items)
          ? payload.items
          : [];
  return list.map(item => mapRawCall(item as Record<string, unknown>, 'api'));
}

/* ==================== Auth, 1:1 Twin Naming, Email Invites & Real Platform APIs ==================== */

export interface SendAuthCodeResult {
  ok: boolean;
  email: string;
  devCode?: string;
  deliveryStatus:
    | 'sent_via_resend'
    | 'sent_via_smtp'
    | 'dev_mode_no_email_provider'
    | 'email_provider_not_configured'
    | 'email_delivery_failed'
    | 'backend_unreachable'
    | 'invalid_email';
  expiresInSec?: number;
  message: string;
  source: 'api' | 'error';
}

export interface VerifyAuthCodeResult {
  ok: boolean;
  session?: AuthSession;
  message: string;
  source: 'api' | 'error';
}

export interface SaveTwinNameResult {
  ok: boolean;
  twinName: string;
  source: 'api' | 'standalone' | 'error';
  message: string;
}

export async function sendAuthCode(rawEmail: string): Promise<SendAuthCodeResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      email,
      deliveryStatus: 'invalid_email',
      message: 'Please enter a valid email address.',
      source: 'error',
    };
  }

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/auth/send-code',
    {
      method: 'POST',
      body: JSON.stringify({ email }),
    },
    5000,
  );

  if (res.ok && res.data) {
    const devCodeRaw = res.data.dev_code ?? res.data.devCode;
    const devCode =
      typeof devCodeRaw === 'string' || typeof devCodeRaw === 'number'
        ? String(devCodeRaw)
        : undefined;
    const rawDelivery = String(
      res.data.delivery_status ??
        (devCode ? 'dev_mode_no_email_provider' : 'sent_via_smtp'),
    );
    const deliveryStatus: SendAuthCodeResult['deliveryStatus'] =
      rawDelivery === 'sent_via_resend'
        ? 'sent_via_resend'
        : rawDelivery === 'sent_via_smtp'
          ? 'sent_via_smtp'
          : 'dev_mode_no_email_provider';

    const message =
      deliveryStatus === 'sent_via_resend'
        ? `Verification code sent to ${email} via Resend.`
        : deliveryStatus === 'sent_via_smtp'
          ? `Verification code sent to ${email} via SMTP.`
          : 'Dev Mode · No email provider configured on backend (code shown below).';

    return {
      ok: true,
      email,
      devCode,
      deliveryStatus,
      expiresInSec: 600,
      message,
      source: 'api',
    };
  }

  if (res.status === 503) {
    return {
      ok: false,
      email,
      deliveryStatus: 'email_provider_not_configured',
      message:
        res.error ||
        'Backend email provider is not configured (set RESEND_API_KEY or SMTP_HOST).',
      source: 'error',
    };
  }

  if (res.status === 502) {
    return {
      ok: false,
      email,
      deliveryStatus: 'email_delivery_failed',
      message: res.error || 'Email provider delivery failed. Check backend SMTP/Resend settings.',
      source: 'error',
    };
  }

  // Honest error when backend is unreachable — never fabricate an offline code
  return {
    ok: false,
    email,
    deliveryStatus: 'backend_unreachable',
    message: `Cannot reach Loka backend at ${cachedApiBaseUrl} (${res.error || 'offline'}). Start loka-platform or update API URL.`,
    source: 'error',
  };
}

export const sendAuthCodeRemote = sendAuthCode;

export async function verifyAuthCode(
  rawEmail: string,
  rawCode: string,
  nostrPubkey = '',
): Promise<VerifyAuthCodeResult> {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.trim();
  if (!email || !/^\d{6}$/.test(code)) {
    return {
      ok: false,
      message: 'Enter the 6-digit verification code.',
      source: 'error',
    };
  }

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/auth/verify',
    {
      method: 'POST',
      body: JSON.stringify({
        email,
        code,
        nostr_pubkey: nostrPubkey.trim(),
      }),
    },
    5000,
  );

  if (res.ok && res.data) {
    const userObj = (res.data.user as Record<string, unknown> | undefined) || res.data;
    const twinNameRaw =
      userObj.twin_name ?? userObj.twinName ?? res.data.twin_name ?? res.data.twinName ?? '';
    const twinName = typeof twinNameRaw === 'string' ? twinNameRaw.trim() : '';
    const tokenRaw = res.data.token ?? res.data.access_token ?? res.data.session_token;
    const token = typeof tokenRaw === 'string' ? tokenRaw : undefined;
    const accountId = String(
      userObj.account_id ?? userObj.user_id ?? userObj.id ?? res.data.account_id ?? '',
    );

    if (token) {
      setSessionBearerToken(token);
    }

    return {
      ok: true,
      source: 'api',
      message: 'Email verified via SQLite session.',
      session: {
        userId: accountId || `usr_${email.split('@')[0]}`,
        accountId: accountId || `usr_${email.split('@')[0]}`,
        email,
        token,
        verified: true,
        twinName,
        twinNamed: Boolean(twinName),
        signedInAt: Date.now(),
        source: 'api',
      },
    };
  }

  if (res.status === 400 || res.status === 401 || res.status === 403) {
    return {
      ok: false,
      source: 'error',
      message: res.error || 'Invalid or expired 6-digit verification code.',
    };
  }

  return {
    ok: false,
    source: 'error',
    message: `Cannot reach Loka backend at ${cachedApiBaseUrl} (${res.error || 'offline'}). Please retry when backend is running.`,
  };
}

export const verifyAuthCodeRemote = verifyAuthCode;

/* ==================== Email + Phone SMS OTP Verification ==================== */

export interface SendSmsAuthCodeResult {
  ok: boolean;
  email: string;
  phone: string;
  maskedPhone: string;
  countryCode: string;
  deliveryStatus:
    | 'sent'
    | 'dev_fallback'
    | 'standalone_preview'
    | 'invalid_email'
    | 'invalid_phone'
    | 'sms_delivery_failed'
    | 'backend_unreachable';
  devCode?: string;
  provider?: string;
  expiresInSec?: number;
  cooldownSec?: number;
  message: string;
  source: 'api' | 'standalone' | 'error';
}

export interface VerifySmsAuthCodeResult {
  ok: boolean;
  session?: AuthSession;
  message: string;
  source: 'api' | 'standalone' | 'error';
}

const standaloneSmsOtpStore = new Map<string, { code: string; expiresAt: number }>();

function normalizeCountryCode(raw?: string): string {
  const digits = (raw || '+1').replace(/[^0-9]/g, '');
  return digits ? `+${digits}` : '+1';
}

function normalizePhoneDigits(raw: string): string {
  return (raw || '').replace(/[^0-9]/g, '');
}

export function formatE164Phone(rawPhone: string, countryCode = '+1'): string {
  const cc = normalizeCountryCode(countryCode);
  const trimmed = (rawPhone || '').trim();
  if (trimmed.startsWith('+')) {
    const allDigits = trimmed.replace(/[^0-9]/g, '');
    return allDigits ? `+${allDigits}` : '';
  }
  const localDigits = normalizePhoneDigits(trimmed).replace(/^0+/, '');
  return localDigits ? `${cc}${localDigits}` : '';
}

export function maskPhoneNumber(e164Phone: string, countryCode = '+1'): string {
  const cc = normalizeCountryCode(countryCode);
  const digitsOnly = e164Phone.replace(/[^0-9]/g, '');
  const ccDigits = cc.replace(/[^0-9]/g, '');
  const local = digitsOnly.startsWith(ccDigits) ? digitsOnly.slice(ccDigits.length) : digitsOnly;
  if (local.length <= 4) return `${cc} ****`;
  if (local.length <= 7) return `${cc} ${local.slice(0, 2)}***${local.slice(-2)}`;
  return `${cc} ${local.slice(0, 3)}****${local.slice(-4)}`;
}

function generateSixDigitOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function sendSmsAuthCodeRemote(
  rawEmail: string,
  rawPhone: string,
  rawCountryCode = '+1',
): Promise<SendSmsAuthCodeResult> {
  const email = (rawEmail || '').trim().toLowerCase();
  const countryCode = normalizeCountryCode(rawCountryCode);
  const localDigits = normalizePhoneDigits(rawPhone);
  const fullPhone = formatE164Phone(rawPhone, countryCode);
  const maskedPhone = maskPhoneNumber(fullPhone || `${countryCode}${localDigits}`, countryCode);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      email,
      phone: fullPhone,
      maskedPhone,
      countryCode,
      deliveryStatus: 'invalid_email',
      message: 'Please enter a valid email address.',
      source: 'error',
    };
  }

  if (localDigits.length < 6 || localDigits.length > 15) {
    return {
      ok: false,
      email,
      phone: fullPhone,
      maskedPhone,
      countryCode,
      deliveryStatus: 'invalid_phone',
      message: 'Please enter a valid mobile phone number (6–15 digits).',
      source: 'error',
    };
  }

  // 1. Try live Loka backend `POST /api/v1/auth/send-sms-code` when configured
  if (cachedApiBaseUrl) {
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      '/api/v1/auth/send-sms-code',
      {
        method: 'POST',
        body: JSON.stringify({
          email,
          phone: fullPhone,
          country_code: countryCode,
        }),
      },
      7000,
    );

    if (res.ok && res.data) {
      const d = res.data;
      const rawStatus = String(d.delivery_status ?? d.deliveryStatus ?? '').toLowerCase();
      const devCodeRaw = d.dev_code ?? d.devCode ?? d.preview_code ?? d.test_code;
      const devCode =
        typeof devCodeRaw === 'string' || typeof devCodeRaw === 'number'
          ? String(devCodeRaw).trim()
          : undefined;
      const serverMasked =
        typeof d.masked_phone === 'string' && d.masked_phone.trim()
          ? d.masked_phone.trim()
          : maskedPhone;
      const isLiveSent = rawStatus === 'sent' || rawStatus === 'sent_via_twilio' || rawStatus === 'sent_via_webhook';
      const deliveryStatus: SendSmsAuthCodeResult['deliveryStatus'] = isLiveSent
        ? 'sent'
        : 'dev_fallback';
      const provider = typeof d.provider === 'string' ? d.provider : undefined;

      // Clear any stale standalone OTP for this identity since backend issued it
      standaloneSmsOtpStore.delete(`${email}|${fullPhone}`);

      return {
        ok: true,
        email,
        phone: fullPhone,
        maskedPhone: serverMasked,
        countryCode,
        deliveryStatus,
        devCode,
        provider,
        expiresInSec: Number(d.expires_in_sec ?? d.expiresInSec ?? 600) || 600,
        cooldownSec: Number(d.cooldown_sec ?? d.cooldownSec ?? 60) || 60,
        message: isLiveSent
          ? `SMS code sent to ${serverMasked}${provider ? ` via ${provider}` : ''}.`
          : String(
              d.message ||
                `Dev SMS fallback — no carrier SMS gateway configured on server (set TWILIO_* or SMS_WEBHOOK_URL). Use test code below.`,
            ),
        source: 'api',
      };
    }

    // Honest error for 4xx/5xx server rejections (rate limit, bad phone, etc.)
    if (res.status >= 400) {
      return {
        ok: false,
        email,
        phone: fullPhone,
        maskedPhone,
        countryCode,
        deliveryStatus: 'sms_delivery_failed',
        message: res.error || `SMS verification request failed (HTTP ${res.status}).`,
        source: 'error',
      };
    }
  }

  // 2. Honest Standalone Preview OTP when no backend URL is configured (or backend offline)
  const previewCode = generateSixDigitOtp();
  standaloneSmsOtpStore.set(`${email}|${fullPhone}`, {
    code: previewCode,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  return {
    ok: true,
    email,
    phone: fullPhone,
    maskedPhone,
    countryCode,
    deliveryStatus: 'standalone_preview',
    devCode: previewCode,
    expiresInSec: 600,
    cooldownSec: 60,
    message:
      'Standalone preview mode — no carrier SMS gateway connected (configure TWILIO_* or SMS_WEBHOOK_URL on Loka Server for live carrier SMS). Use the 6-digit preview code below.',
    source: 'standalone',
  };
}

export async function verifySmsAuthCodeRemote(
  rawEmail: string,
  rawPhone: string,
  rawCode: string,
  rawCountryCode = '+1',
  nostrPubkey = '',
): Promise<VerifySmsAuthCodeResult> {
  const email = (rawEmail || '').trim().toLowerCase();
  const countryCode = normalizeCountryCode(rawCountryCode);
  const fullPhone = formatE164Phone(rawPhone, countryCode);
  const code = (rawCode || '').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: 'Enter a valid email address.', source: 'error' };
  }
  if (!fullPhone || normalizePhoneDigits(rawPhone).length < 6) {
    return { ok: false, message: 'Enter a valid mobile phone number.', source: 'error' };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, message: 'Enter the 6-digit SMS verification code.', source: 'error' };
  }

  const key = `${email}|${fullPhone}`;
  const hasLocalPreview = standaloneSmsOtpStore.has(key);

  // 1. Try live Loka backend `POST /api/v1/auth/verify-sms-code` when configured and not a local preview OTP
  if (cachedApiBaseUrl && !hasLocalPreview) {
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      '/api/v1/auth/verify-sms-code',
      {
        method: 'POST',
        body: JSON.stringify({
          email,
          phone: fullPhone,
          country_code: countryCode,
          code,
          nostr_pubkey: nostrPubkey.trim(),
        }),
      },
      7000,
    );

    if (res.ok && res.data) {
      const userObj = (res.data.user as Record<string, unknown> | undefined) || res.data;
      const twinNameRaw =
        userObj.twin_name ?? userObj.twinName ?? res.data.twin_name ?? res.data.twinName ?? '';
      const twinName = typeof twinNameRaw === 'string' ? twinNameRaw.trim() : '';
      const tokenRaw = res.data.token ?? res.data.access_token ?? res.data.session_token;
      const token = typeof tokenRaw === 'string' ? tokenRaw : undefined;
      const accountId = String(
        userObj.account_id ?? userObj.user_id ?? userObj.id ?? res.data.account_id ?? '',
      );
      const verifiedPhone = String(userObj.phone ?? res.data.phone ?? fullPhone);

      if (token) {
        setSessionBearerToken(token);
      }

      return {
        ok: true,
        source: 'api',
        message: 'Email & mobile phone verified.',
        session: {
          userId: accountId || `usr_${email.split('@')[0]}`,
          accountId: accountId || `usr_${email.split('@')[0]}`,
          email,
          phone: verifiedPhone,
          phoneVerified: true,
          token,
          verified: true,
          twinName,
          twinNamed: Boolean(twinName),
          signedInAt: Date.now(),
          source: 'api',
        },
      };
    }

    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return {
        ok: false,
        source: 'error',
        message: res.error || 'Invalid or expired 6-digit SMS code.',
      };
    }

    return {
      ok: false,
      source: 'error',
      message: `Cannot reach Loka backend at ${cachedApiBaseUrl} (${res.error || 'offline'}). Please tap Send SMS Verification Code again.`,
    };
  }

  // 2. Standalone preview OTP verification
  const record = standaloneSmsOtpStore.get(key);
  if (!record) {
    return {
      ok: false,
      source: 'error',
      message: 'Tap "Send SMS Verification Code" first to request a 6-digit code.',
    };
  }
  if (Date.now() > record.expiresAt) {
    standaloneSmsOtpStore.delete(key);
    return {
      ok: false,
      source: 'error',
      message: 'Verification code expired. Tap "Send SMS Verification Code" for a new code.',
    };
  }
  if (record.code !== code) {
    return {
      ok: false,
      source: 'error',
      message: 'Incorrect 6-digit SMS verification code. Please check and try again.',
    };
  }

  standaloneSmsOtpStore.delete(key);
  const npubId = (nostrPubkey || '').trim().slice(0, 26);
  const accountId = npubId || `usr_${email.split('@')[0] || Date.now().toString(36)}`;
  setSessionBearerToken(null);

  return {
    ok: true,
    source: 'standalone',
    message: 'Email & phone verified (Standalone Preview).',
    session: {
      userId: accountId,
      accountId,
      email,
      phone: fullPhone,
      phoneVerified: true,
      verified: true,
      twinName: '',
      twinNamed: false,
      signedInAt: Date.now(),
      source: 'standalone',
    },
  };
}

export async function saveTwinNameRemote(input: {
  email: string;
  twinName: string;
  userId?: string;
  token?: string;
  nostrPubkey?: string;
  standalone?: boolean;
}): Promise<SaveTwinNameResult> {
  const cleanName = input.twinName.trim().slice(0, 24) || 'Nora';

  // Pure standalone mode (Local Nostr Identity, no backend required)
  if (input.standalone || !cachedApiBaseUrl) {
    return {
      ok: true,
      twinName: cleanName,
      source: 'standalone',
      message: `${cleanName} saved locally to your on-device Nostr identity (Standalone).`,
    };
  }

  const headers: Record<string, string> = {};
  if (input.token && !input.token.startsWith('local_tok_')) {
    headers.Authorization = `Bearer ${input.token}`;
  }

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/auth/twin',
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        email: input.email,
        account_id: input.userId || undefined,
        user_id: input.userId || undefined,
        twin_name: cleanName,
        nostr_pubkey: input.nostrPubkey || undefined,
      }),
    },
    4500,
  );

  if (res.ok) {
    return {
      ok: true,
      twinName: cleanName,
      source: 'api',
      message: `${cleanName} saved to SQLite account.`,
    };
  }

  // If backend is simply offline/unreachable, persist honestly in Standalone mode
  if (res.status === 0) {
    return {
      ok: true,
      twinName: cleanName,
      source: 'standalone',
      message: `${cleanName} saved on-device (Standalone · backend offline).`,
    };
  }

  return {
    ok: false,
    twinName: cleanName,
    source: 'error',
    message: `Failed to save twin name to backend (${res.error || `HTTP ${res.status}`}).`,
  };
}

function normalizeChannelKey(raw: unknown): InviteChannelKey {
  const v = String(raw ?? 'email').toLowerCase();
  if (v === 'x' || v === 'twitter') return 'x';
  if (v === 'linkedin') return 'linkedin';
  return 'email';
}

function mapRawChannels(raw: unknown): InviteChannelScore[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(item => item && typeof item === 'object')
    .map(item => {
      const obj = item as Record<string, unknown>;
      const channel = normalizeChannelKey(obj.channel);
      return {
        channel,
        label: String(
          obj.label ?? (channel === 'x' ? 'X DM' : channel === 'linkedin' ? 'LinkedIn DM' : 'Email'),
        ),
        reach_rate_pct: Math.max(0, Math.min(100, Math.round(Number(obj.reach_rate_pct ?? 0)))),
        available: Boolean(obj.available ?? true),
        target: String(obj.target ?? ''),
        handle: String(obj.handle ?? ''),
        rationale: String(obj.rationale ?? ''),
      };
    });
}

export async function sendEmailInvitesRemote(input: {
  roomId: string;
  topic: string;
  inviterEmail?: string;
  inviterName?: string;
  twinName?: string;
  calleeId?: string;
  invitees: Array<{
    key?: string;
    name: string;
    role?: string;
    organization?: string;
    email?: string;
  }>;
}): Promise<EmailInviteReceipt> {
  const inviteUrl = buildLiveRoomUrl(input.roomId);
  const senderName =
    input.inviterName?.trim() ||
    (input.inviterEmail ? input.inviterEmail.split('@')[0] : 'Founder');
  const twinName = input.twinName?.trim() || 'Nora';

  // Standalone mode (no Loka server URL configured): run full on-device Reach Intelligence + mailto/social drafts
  if (!cachedApiBaseUrl) {
    return buildStandaloneOutreachReceipt({
      roomId: input.roomId,
      topic: input.topic,
      inviterName: senderName,
      twinName,
      invitees: input.invitees,
    });
  }

  const body = {
    room_id: input.roomId,
    topic: input.topic,
    sender_name: senderName,
    twin_name: twinName,
    callee_id: input.calleeId || 'me',
    join_url: inviteUrl,
    recipients: input.invitees.map(inv => ({
      key:
        inv.key?.trim() ||
        `${(inv.organization || 'loka').toLowerCase().replace(/[^a-z0-9]+/g, '-')}|${inv.name}`,
      name: inv.name,
      role: inv.role || 'Builder',
      org: inv.organization || 'Independent',
      email: inv.email?.trim() || undefined,
    })),
  };

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/invites/email',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    5000,
  );

  if (res.ok && res.data) {
    const rawList = Array.isArray(res.data.invites) ? res.data.invites : [];
    const overallStatus = String(
      res.data.delivery_status ?? 'queued_provider_unconfigured',
    ) as EmailDeliveryStatus;
    const deliveryMode = String(res.data.delivery_mode ?? overallStatus);

    const mappedRecipients: EmailInviteRecord[] = rawList.map((item, idx) => {
      const obj = item as Record<string, unknown>;
      const channels = mapRawChannels(obj.channels);
      const bestChannel: InviteChannelKey =
        obj.best_channel != null
          ? normalizeChannelKey(obj.best_channel)
          : channels[0]?.channel || 'email';
      const dualFallback =
        typeof obj.dual_send_email_fallback === 'boolean'
          ? obj.dual_send_email_fallback
          : bestChannel !== 'email';
      const recDeliveryStatus = String(obj.delivery_status ?? overallStatus);
      const isActuallySent =
        recDeliveryStatus === 'sent_via_resend' || recDeliveryStatus === 'sent_via_smtp';
      const recipientEmail = String(obj.recipient_email ?? obj.email ?? '');
      const subject = typeof obj.subject === 'string' ? obj.subject : `Live voice roundtable: ${input.topic}`;
      const bodyPreview =
        typeof obj.body_preview === 'string'
          ? obj.body_preview
          : `Join our live voice roundtable on "${input.topic}": ${inviteUrl}`;
      const mailtoUrl =
        typeof obj.mailto_url === 'string' && obj.mailto_url.trim()
          ? obj.mailto_url
          : buildMailtoUrl(recipientEmail, subject, bodyPreview);

      return {
        invite_id: typeof obj.invite_id === 'string' ? obj.invite_id : undefined,
        name: String(obj.recipient_name ?? obj.name ?? input.invitees[idx]?.name ?? `Builder ${idx + 1}`),
        email: recipientEmail,
        role: String(obj.recipient_role ?? obj.role ?? input.invitees[idx]?.role ?? 'Builder'),
        organization: String(
          obj.recipient_org ?? obj.organization ?? obj.org ?? input.invitees[idx]?.organization ?? '',
        ),
        status: isActuallySent ? 'sent' : 'queued',
        delivery_status: recDeliveryStatus,
        follow_up_status:
          typeof obj.follow_up_status === 'string' ? obj.follow_up_status : undefined,
        follow_up_cadence:
          typeof obj.follow_up_cadence === 'string' ? obj.follow_up_cadence : undefined,
        best_channel: bestChannel,
        dual_send_email_fallback: dualFallback,
        channels,
        subject,
        body_preview: bodyPreview,
        x_dm: typeof obj.x_dm === 'string' ? obj.x_dm : undefined,
        x_url: typeof obj.x_url === 'string' ? obj.x_url : undefined,
        linkedin_dm: typeof obj.linkedin_dm === 'string' ? obj.linkedin_dm : undefined,
        linkedin_url: typeof obj.linkedin_url === 'string' ? obj.linkedin_url : undefined,
        mailto_url: mailtoUrl,
      };
    });

    const firstInvite = rawList.length > 0 ? (rawList[0] as Record<string, unknown>) : null;
    const note =
      overallStatus === 'sent_via_resend'
        ? 'Email sent via Resend · waiting for builders to join.'
        : overallStatus === 'sent_via_smtp'
          ? 'Email sent via SMTP · waiting for builders to join.'
          : overallStatus === 'queued_provider_error'
            ? 'Queued · Email provider returned a delivery error (use Send Email below).'
            : 'Queued · No email key on server — tap Send Email to launch Mail app or open X / LinkedIn.';

    return {
      id: String(firstInvite?.invite_id ?? `inv_${Date.now().toString(36)}`),
      roomId: input.roomId,
      topic: input.topic,
      recipients: mappedRecipients,
      sentAt: Date.now(),
      inviteUrl: typeof firstInvite?.join_url === 'string' ? firstInvite.join_url : inviteUrl,
      deliveryStatus: overallStatus,
      deliveryMode,
      source: 'api',
      note,
    };
  }

  // Backend unreachable -> run full standalone Reach Intelligence + ready-to-send Mail/X/LinkedIn drafts
  return buildStandaloneOutreachReceipt({
    roomId: input.roomId,
    topic: input.topic,
    inviterName: senderName,
    twinName,
    invitees: input.invitees,
  });
}

/* ==================== Real Integrations, Rooms W(q,t), LLM Gateway, Permissions, Passport & WebRTC ==================== */

export async function fetchSystemIntegrations(): Promise<{
  ok: boolean;
  data: SystemIntegrationsStatus | null;
  error?: string;
}> {
  const res = await fetchJsonWithTimeout<SystemIntegrationsStatus>(
    '/api/v1/system/integrations',
    { method: 'GET' },
    4000,
  );
  if (res.ok && res.data) {
    return { ok: true, data: res.data };
  }
  return { ok: false, data: null, error: res.error || 'Backend unreachable' };
}

export interface CreateRoomResult {
  ok: boolean;
  roomId: string;
  worldManifestHash?: string;
  worldModelSummary?: WorldModelSummary;
  error?: string;
}

export async function createRoomRemote(input: {
  accountId?: string;
  ideaId?: string;
  topic: string;
  twinName: string;
  userName?: string;
  roomId?: string;
  participants: Array<{
    key?: string;
    name: string;
    role?: string;
    org?: string;
    category?: string;
    bio?: string;
    kind?: string;
  }>;
}): Promise<CreateRoomResult> {
  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/rooms',
    {
      method: 'POST',
      body: JSON.stringify({
        account_id: input.accountId || 'me',
        idea_id: input.ideaId || null,
        topic: input.topic,
        twin_name: input.twinName || 'Nora',
        user_name: input.userName || 'Founder',
        room_id: input.roomId || null,
        participants: input.participants.map(p => ({
          key: p.key || '',
          name: p.name,
          role: p.role || '',
          org: p.org || '',
          category: p.category || '',
          bio: p.bio || '',
          kind: p.kind || 'person',
        })),
      }),
    },
    5500,
  );

  if (res.ok && res.data) {
    const room = (res.data.room as Record<string, unknown> | undefined) || {};
    const summary = res.data.world_model_summary as WorldModelSummary | undefined;
    const roomId = String(room.room_id ?? input.roomId ?? `room_${Date.now().toString(36)}`);
    const worldManifestHash = String(
      room.world_manifest_hash ?? summary?.world_manifest_hash ?? '',
    );
    return {
      ok: true,
      roomId,
      worldManifestHash: worldManifestHash || undefined,
      worldModelSummary: summary,
    };
  }

  return {
    ok: false,
    roomId: input.roomId || `room_${Date.now().toString(36)}`,
    error: res.error || 'Failed to create persistent room on backend',
  };
}

export async function endRoomRemote(roomId: string): Promise<boolean> {
  const res = await fetchJsonWithTimeout<unknown>(
    `/api/v1/rooms/${encodeURIComponent(roomId)}/end`,
    { method: 'POST' },
    3500,
  );
  return res.ok;
}

export interface RemoteRoomMessage {
  message_id: string;
  room_id: string;
  sender_name: string;
  role?: string;
  sender_role?: string;
  content: string;
  provider?: string;
  model?: string;
  nostr_event_id?: string;
  created_at: string;
}

export async function postRoomMessageRemote(
  roomId: string,
  payload: {
    senderName: string;
    senderRole?: string;
    content: string;
    nostrEventId?: string;
    participantId?: string;
  },
): Promise<{ ok: boolean; message?: RemoteRoomMessage }> {
  if (!cachedApiBaseUrl) return { ok: false };
  const roleVal = payload.senderRole || 'human';
  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    `/api/v1/rooms/${encodeURIComponent(roomId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        speaker_name: payload.senderName,
        sender_name: payload.senderName,
        speaker_role: roleVal,
        role: roleVal,
        text: payload.content,
        content: payload.content,
        participant_id: payload.participantId || undefined,
        nostr_event_id: payload.nostrEventId || '',
      }),
    },
    3500,
  );
  if (res.ok && res.data) {
    return {
      ok: true,
      message: (res.data.message as RemoteRoomMessage) || undefined,
    };
  }
  return { ok: false };
}

export async function fetchRoomMessagesRemote(
  roomId: string,
): Promise<{ ok: boolean; messages: RemoteRoomMessage[] }> {
  if (!cachedApiBaseUrl) return { ok: false, messages: [] };
  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    `/api/v1/rooms/${encodeURIComponent(roomId)}`,
    { method: 'GET' },
    3500,
  );
  if (res.ok && res.data && Array.isArray(res.data.messages)) {
    return { ok: true, messages: res.data.messages as RemoteRoomMessage[] };
  }
  return { ok: false, messages: [] };
}

export interface SendChatTurnResult {
  ok: boolean;
  code?: 'LLM_NOT_CONFIGURED' | 'LLM_UPSTREAM_ERROR' | 'BACKEND_UNREACHABLE' | string;
  detail?: string;
  replyText?: string;
  replyMessageId?: string;
  speakerName?: string;
  provider?: string;
  model?: string;
  agentSourceLabel?: string;
  latencyMs?: number;
  route?: 'backend' | 'direct' | 'external';
}

export async function sendChatTurnRemote(input: {
  roomId: string;
  accountId?: string;
  speakerKey?: string;
  speakerName: string;
  speakerRole?: string;
  speakerBio?: string;
  twinName?: string;
  topic: string;
  userMessage: string;
  userName?: string;
  nostrEventId?: string;
  byok?: Partial<ByokLlmConfig>;
  history?: DirectHistoryMessage[];
  trainingMemories?: DirectTrainingMemory[];
  externalEndpointUrl?: string;
  externalProtocol?: ExternalEndpointProtocol;
  externalApiKey?: string;
  externalModel?: string;
  upstreamSkillUrl?: string;
  hfModelId?: string;
  persistUserMessage?: boolean;
}): Promise<SendChatTurnResult> {
  // 0. Priority 1: Live External Running Agent Endpoint (OpenClaw / ElizaOS / OpenAI-Compatible)
  if (input.externalEndpointUrl && input.externalEndpointUrl.trim()) {
    const extRes = await callExternalAgentEndpoint({
      endpointUrl: input.externalEndpointUrl,
      protocol: input.externalProtocol,
      apiKey: input.externalApiKey,
      model: input.externalModel,
      agentName: input.speakerName,
      topic: input.topic,
      roomId: input.roomId,
      userName: input.userName,
      userMessage: input.userMessage,
      history: input.history,
    });
    if (extRes.ok && extRes.replyText) {
      return {
        ok: true,
        replyText: extRes.replyText,
        replyMessageId: `ext_${Date.now().toString(36)}`,
        speakerName: input.speakerName,
        provider: extRes.provider,
        model: extRes.model,
        agentSourceLabel: extRes.agentSourceLabel,
        latencyMs: extRes.latencyMs,
        route: 'external',
      };
    }
    return {
      ok: false,
      code: extRes.code || 'LLM_UPSTREAM_ERROR',
      detail: extRes.detail || 'External agent endpoint failed.',
      provider: extRes.provider,
      model: extRes.model,
      agentSourceLabel: extRes.agentSourceLabel,
      latencyMs: extRes.latencyMs,
    };
  }

  const byok = input.byok;
  const directReady = hasDirectLlmConfigured(byok);

  // Map mobile presets (openrouter / deepseek / huggingface) to openai_compatible when forwarding to Loka backend
  let backendProvider: string | undefined =
    byok?.provider && byok.provider !== 'auto' ? byok.provider : undefined;
  let backendBaseUrl = byok?.baseUrl?.trim() || undefined;
  let backendModel = byok?.model?.trim() || undefined;
  if (
    backendProvider === 'openrouter' ||
    backendProvider === 'deepseek' ||
    backendProvider === 'huggingface'
  ) {
    const preset = DIRECT_LLM_PRESETS[backendProvider];
    backendProvider = 'openai_compatible';
    if (!backendBaseUrl) backendBaseUrl = preset.baseUrl;
    if (!backendModel) backendModel = preset.defaultModel;
  }

  // If persona has a real upstream GitHub SKILL.md / AGENT.md, fetch it upfront so both backend and direct routes execute real upstream specs!
  let prefetchedUpstreamLabel: string | undefined;
  let enrichedBio = input.speakerBio || '';
  if (input.upstreamSkillUrl && input.upstreamSkillUrl.trim() && cachedApiBaseUrl) {
    const fetched = await fetchUpstreamAgentSkill(input.upstreamSkillUrl);
    if (fetched.ok && fetched.doc) {
      prefetchedUpstreamLabel = fetched.doc.label;
      enrichedBio = `[UPSTREAM ${fetched.doc.label} from ${fetched.doc.sourceRepo}]\n${fetched.doc.content.slice(0, 8000)}`;
    }
  }

  // 1. If a Loka Server URL is configured, try POST /api/v1/chat/turn first
  if (cachedApiBaseUrl) {
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      '/api/v1/chat/turn',
      {
        method: 'POST',
        body: JSON.stringify({
          room_id: input.roomId,
          account_id: input.accountId || 'me',
          speaker_key: input.speakerKey || '',
          speaker_name: input.speakerName,
          speaker_role: input.speakerRole || '',
          speaker_bio: enrichedBio,
          upstream_skill_url: input.upstreamSkillUrl || undefined,
          hf_model_id: input.hfModelId || undefined,
          topic: input.topic,
          user_message: input.userMessage,
          user_name: input.userName || 'You',
          nostr_event_id: input.nostrEventId || '',
          persist_user_message: input.persistUserMessage ?? true,
          provider: backendProvider,
          api_key: byok?.apiKey?.trim() || undefined,
          base_url: backendBaseUrl,
          model: backendModel,
        }),
      },
      45000,
    );

    if (res.ok && res.data) {
      const replyMsg = (res.data.reply_message as Record<string, unknown> | undefined) || {};
      const replyText = String(replyMsg.content ?? '').trim();
      const backendSourceLabel =
        typeof res.data.agent_source_label === 'string'
          ? res.data.agent_source_label
          : prefetchedUpstreamLabel ||
            (input.hfModelId ? 'Profile + HF Ref' : 'Profile Prompt');
      return {
        ok: true,
        replyText,
        replyMessageId: typeof replyMsg.message_id === 'string' ? replyMsg.message_id : undefined,
        speakerName: String(replyMsg.sender_name ?? input.speakerName),
        provider: typeof res.data.provider === 'string' ? res.data.provider : undefined,
        model: typeof res.data.model === 'string' ? res.data.model : undefined,
        agentSourceLabel: backendSourceLabel,
        latencyMs: typeof res.data.latency_ms === 'number' ? res.data.latency_ms : res.latencyMs,
        route: 'backend',
      };
    }

    const shouldTryDirect =
      directReady && (res.status === 0 || res.status === 503 || res.status === 400 || res.status === 422);

    if (!shouldTryDirect) {
      const errCode =
        res.data && typeof res.data.code === 'string'
          ? res.data.code
          : res.status === 503
            ? 'LLM_NOT_CONFIGURED'
            : res.status === 502
              ? 'LLM_UPSTREAM_ERROR'
              : 'LLM_NOT_CONFIGURED';

      const errDetail =
        res.data && typeof res.data.detail === 'string'
          ? res.data.detail
          : errCode === 'LLM_NOT_CONFIGURED'
            ? 'No live LLM connected — configure your API key in Twin Hub (OpenAI, OpenRouter, DeepSeek, HuggingFace, Anthropic, Gemini, or Ollama) to run standalone.'
            : res.error || `Backend unreachable at ${cachedApiBaseUrl}.`;

      return {
        ok: false,
        code: errCode,
        detail: errDetail,
        provider: res.data && typeof res.data.provider === 'string' ? res.data.provider : undefined,
        model: res.data && typeof res.data.model === 'string' ? res.data.model : undefined,
      };
    }
  }

  // 2. Standalone Direct LLM Call (loads real upstream GitHub SKILL.md / AGENT.md or HF Router live!)
  if (directReady) {
    const directRes = await callDirectLlm({
      byok,
      roomId: input.roomId,
      speakerKey: input.speakerKey,
      speakerName: input.speakerName,
      speakerRole: input.speakerRole,
      speakerBio: input.speakerBio,
      twinName: input.twinName,
      topic: input.topic,
      userName: input.userName,
      userMessage: input.userMessage,
      history: input.history,
      trainingMemories: input.trainingMemories,
      upstreamSkillUrl: input.upstreamSkillUrl,
      hfModelId: input.hfModelId,
    });

    if (directRes.ok && directRes.replyText) {
      return {
        ok: true,
        replyText: directRes.replyText,
        replyMessageId: `direct_${Date.now().toString(36)}`,
        speakerName: input.speakerName,
        provider: directRes.provider,
        model: directRes.model,
        agentSourceLabel: directRes.agentSourceLabel,
        latencyMs: directRes.latencyMs,
        route: 'direct',
      };
    }

    return {
      ok: false,
      code: directRes.code || 'LLM_UPSTREAM_ERROR',
      detail: directRes.detail || 'Direct LLM call failed.',
      provider: directRes.provider,
      model: directRes.model,
      agentSourceLabel: directRes.agentSourceLabel,
      latencyMs: directRes.latencyMs,
    };
  }

  // 3. Neither backend LLM nor direct API key configured — strictly honest error, zero fabricated replies
  return {
    ok: false,
    code: 'LLM_NOT_CONFIGURED',
    detail:
      'No live LLM connected — add your API key in Twin Hub (OpenAI, OpenRouter, DeepSeek, HuggingFace, Anthropic, Gemini, or Ollama) to run standalone.',
  };
}

/* ==================== Standalone Local Persistence (Strictly Starts at 0 · Zero Fake Seeds) ==================== */

const DEFAULT_STANDALONE_SCOPES: TwinPermissionsScopes = {
  calendar_readonly: false,
  email_readonly: false,
  notes_readonly: false,
  github_readonly: false,
  social_readonly: false,
};

const DEFAULT_STANDALONE_ACTIONS: TwinPermissionsActions = {
  auto_find_peers: false,
  auto_send_invites: false,
  auto_join_rooms: false,
  auto_sign_commitments: false,
};

async function loadStandalonePermissions(accountId: string): Promise<TwinPermissionsData> {
  try {
    const raw = await AsyncStorage.getItem(STANDALONE_PERMISSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TwinPermissionsData>;
      return {
        account_id: parsed.account_id || accountId,
        scopes: { ...DEFAULT_STANDALONE_SCOPES, ...(parsed.scopes || {}) },
        actions: { ...DEFAULT_STANDALONE_ACTIONS, ...(parsed.actions || {}) },
        updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : null,
      };
    }
  } catch {
    // ignore corrupted local permissions
  }
  return {
    account_id: accountId,
    scopes: { ...DEFAULT_STANDALONE_SCOPES },
    actions: { ...DEFAULT_STANDALONE_ACTIONS },
    updated_at: null,
  };
}

function computeCommitmentDigestLocal(c: {
  commitment_id: string;
  account_id: string;
  counterparty: string;
  amount_usd: number;
  criterion: string;
  due_date: string;
  status: string;
  predicted_prob: number;
  prev_hash: string;
  created_at: string;
  resolved_at: string | null;
}): string {
  const canonical = JSON.stringify({
    account_id: c.account_id,
    amount_usd: Math.round(c.amount_usd * 100) / 100,
    commitment_id: c.commitment_id,
    counterparty: c.counterparty,
    created_at: c.created_at,
    criterion: c.criterion,
    due_date: c.due_date,
    predicted_prob: Math.round(c.predicted_prob * 1e6) / 1e6,
    prev_hash: c.prev_hash,
    resolved_at: c.resolved_at,
    status: c.status,
  });
  return sha256Hex(canonical);
}

function computeStandalonePassportState(
  accountId: string,
  commitments: PassportCommitment[],
): TrustPassportData {
  let fulfilledCount = 0;
  let fulfilledOnTimeCount = 0;
  let fulfilledLateCount = 0;
  let disputedCount = 0;
  let defaultedCount = 0;
  let openCount = 0;
  let verifiedVolumeUsd = 0;
  const verifiedCounterparties = new Set<string>();
  const brierTerms: number[] = [];

  let tier = 0;
  let onTimeStreak = 0;
  let unlockedTier1 = false;

  for (const row of commitments) {
    if (row.status === 'open') {
      openCount += 1;
    } else if (row.status === 'fulfilled_on_time') {
      fulfilledCount += 1;
      fulfilledOnTimeCount += 1;
      verifiedVolumeUsd += row.amount_usd;
      verifiedCounterparties.add(row.counterparty.trim().toLowerCase());
    } else if (row.status === 'fulfilled_late') {
      fulfilledCount += 1;
      fulfilledLateCount += 1;
      verifiedVolumeUsd += row.amount_usd;
      verifiedCounterparties.add(row.counterparty.trim().toLowerCase());
    } else if (row.status === 'disputed') {
      disputedCount += 1;
    } else if (row.status === 'defaulted') {
      defaultedCount += 1;
    }
  }

  const resolvedRows = commitments
    .filter(c => c.status !== 'open')
    .sort((a, b) => (a.resolved_at || '').localeCompare(b.resolved_at || ''));

  for (const row of resolvedRows) {
    const prob = row.predicted_prob;
    if (row.status === 'fulfilled_on_time') {
      brierTerms.push((prob - 1.0) ** 2);
      if (!unlockedTier1) {
        tier = 1;
        unlockedTier1 = true;
      }
      onTimeStreak += 1;
      if (onTimeStreak % 5 === 0) {
        tier += 1;
      }
    } else if (row.status === 'fulfilled_late') {
      brierTerms.push((prob - 0.7) ** 2);
      if (!unlockedTier1) {
        tier = 1;
        unlockedTier1 = true;
      }
      onTimeStreak = 0;
    } else if (row.status === 'disputed') {
      brierTerms.push((prob - 0.25) ** 2);
      onTimeStreak = 0;
    } else if (row.status === 'defaulted') {
      brierTerms.push((prob - 0.0) ** 2);
      onTimeStreak = 0;
      tier = Math.max(0, tier - 2);
    }
  }

  const creditLimitUsd =
    tier === 0 ? BASE_UNVERIFIED_CREDIT_LIMIT_USD : TIER_1_CREDIT_LIMIT_USD * 2 ** (tier - 1);
  const singleTxCapUsd = Math.round(Math.min(creditLimitUsd, verifiedVolumeUsd * 0.3) * 100) / 100;
  const brierScore =
    brierTerms.length > 0
      ? Math.round((brierTerms.reduce((acc, v) => acc + v, 0) / brierTerms.length) * 10000) / 10000
      : null;
  const chainHeadHash =
    commitments.length > 0 ? commitments[commitments.length - 1].digest_sha256 : GENESIS_HASH;

  return {
    account_id: accountId,
    tier,
    credit_limit_usd: Math.round(creditLimitUsd * 100) / 100,
    single_tx_cap_usd: singleTxCapUsd,
    base_credit_limit_usd: BASE_UNVERIFIED_CREDIT_LIMIT_USD,
    verified_volume_usd: Math.round(verifiedVolumeUsd * 100) / 100,
    total_commitments: commitments.length,
    open_commitments: openCount,
    fulfilled_count: fulfilledCount,
    fulfilled_on_time_count: fulfilledOnTimeCount,
    fulfilled_late_count: fulfilledLateCount,
    disputed_count: disputedCount,
    defaulted_count: defaultedCount,
    on_time_streak: onTimeStreak,
    unique_counterparties: verifiedCounterparties.size,
    brier_score: brierScore,
    chain_head_hash: chainHeadHash,
    commitments,
  };
}

async function loadStandaloneCommitments(): Promise<PassportCommitment[]> {
  try {
    const raw = await AsyncStorage.getItem(STANDALONE_PASSPORT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as PassportCommitment[];
    }
  } catch {
    // ignore corrupted local ledger
  }
  return [];
}

async function saveStandaloneCommitments(commitments: PassportCommitment[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STANDALONE_PASSPORT_STORAGE_KEY, JSON.stringify(commitments));
  } catch {
    // ignore storage write error
  }
}

export async function fetchTwinPermissionsRemote(accountId?: string): Promise<{
  ok: boolean;
  data: TwinPermissionsData | null;
  source?: 'api' | 'standalone';
  error?: string;
}> {
  const resolvedAccount = accountId || 'me';
  if (cachedApiBaseUrl) {
    const qs = accountId ? `?account_id=${encodeURIComponent(accountId)}` : '';
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      `/api/v1/twin/permissions${qs}`,
      { method: 'GET' },
      3500,
    );
    if (res.ok && res.data) {
      return {
        ok: true,
        source: 'api',
        data: {
          account_id: String(res.data.account_id ?? resolvedAccount),
          scopes: res.data.scopes as TwinPermissionsScopes,
          actions: res.data.actions as TwinPermissionsActions,
          updated_at: typeof res.data.updated_at === 'string' ? res.data.updated_at : null,
        },
      };
    }
  }

  // Standalone real on-device persistence (all false by default)
  const localData = await loadStandalonePermissions(resolvedAccount);
  return { ok: true, source: 'standalone', data: localData };
}

export async function saveTwinPermissionsRemote(input: {
  accountId?: string;
  scopes?: Partial<TwinPermissionsScopes>;
  actions?: Partial<TwinPermissionsActions>;
}): Promise<{
  ok: boolean;
  data: TwinPermissionsData | null;
  source?: 'api' | 'standalone';
  error?: string;
}> {
  const resolvedAccount = input.accountId || 'me';
  if (cachedApiBaseUrl) {
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      '/api/v1/twin/permissions',
      {
        method: 'PUT',
        body: JSON.stringify({
          account_id: input.accountId || undefined,
          scopes: input.scopes || {},
          actions: input.actions || {},
        }),
      },
      4000,
    );
    if (res.ok && res.data) {
      return {
        ok: true,
        source: 'api',
        data: {
          account_id: String(res.data.account_id ?? resolvedAccount),
          scopes: res.data.scopes as TwinPermissionsScopes,
          actions: res.data.actions as TwinPermissionsActions,
          updated_at: typeof res.data.updated_at === 'string' ? res.data.updated_at : null,
        },
      };
    }
  }

  // Standalone real on-device persistence
  const existing = await loadStandalonePermissions(resolvedAccount);
  const next: TwinPermissionsData = {
    account_id: resolvedAccount,
    scopes: { ...existing.scopes, ...(input.scopes || {}) },
    actions: { ...existing.actions, ...(input.actions || {}) },
    updated_at: new Date().toISOString(),
  };
  await AsyncStorage.setItem(STANDALONE_PERMISSIONS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  return { ok: true, source: 'standalone', data: next };
}

export async function fetchPassportRemote(accountId?: string): Promise<{
  ok: boolean;
  passport: TrustPassportData | null;
  source?: 'api' | 'standalone';
  error?: string;
}> {
  const resolvedAccount = accountId || 'me';
  if (cachedApiBaseUrl) {
    const qs = accountId ? `?account_id=${encodeURIComponent(accountId)}` : '';
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      `/api/v1/passport/me${qs}`,
      { method: 'GET' },
      3500,
    );
    if (res.ok && res.data && res.data.passport) {
      return { ok: true, source: 'api', passport: res.data.passport as TrustPassportData };
    }
  }

  // Standalone real local ledger (strictly starts at 0 commitments, $0 volume, Tier 0, $5,000 baseline)
  const commitments = await loadStandaloneCommitments();
  return {
    ok: true,
    source: 'standalone',
    passport: computeStandalonePassportState(resolvedAccount, commitments),
  };
}

export async function createCommitmentRemote(input: {
  accountId?: string;
  counterparty: string;
  amountUsd: number;
  criterion: string;
  dueDate: string;
  predictedProb?: number;
}): Promise<{
  ok: boolean;
  commitment: PassportCommitment | null;
  passport: TrustPassportData | null;
  source?: 'api' | 'standalone';
  error?: string;
}> {
  const resolvedAccount = input.accountId || 'me';
  if (cachedApiBaseUrl) {
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      '/api/v1/passport/commitments',
      {
        method: 'POST',
        body: JSON.stringify({
          account_id: input.accountId || undefined,
          counterparty: input.counterparty.trim(),
          amount_usd: input.amountUsd,
          criterion: input.criterion.trim(),
          due_date: input.dueDate.trim(),
          predicted_prob: input.predictedProb ?? 0.85,
        }),
      },
      4500,
    );
    if (res.ok && res.data) {
      return {
        ok: true,
        source: 'api',
        commitment: (res.data.commitment as PassportCommitment) || null,
        passport: (res.data.passport as TrustPassportData) || null,
      };
    }
  }

  // Standalone real local SHA-256 chain append
  const existing = await loadStandaloneCommitments();
  const prevHash = existing.length > 0 ? existing[existing.length - 1].digest_sha256 : GENESIS_HASH;
  const createdAt = new Date().toISOString();
  const commitmentId = `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const predictedProb = input.predictedProb ?? 0.85;
  const baseRow = {
    commitment_id: commitmentId,
    account_id: resolvedAccount,
    counterparty: input.counterparty.trim(),
    amount_usd: Math.round(input.amountUsd * 100) / 100,
    criterion: input.criterion.trim(),
    due_date: input.dueDate.trim(),
    status: 'open' as const,
    predicted_prob: predictedProb,
    prev_hash: prevHash,
    created_at: createdAt,
    resolved_at: null,
  };
  const digest = computeCommitmentDigestLocal(baseRow);
  const commitment: PassportCommitment = { ...baseRow, digest_sha256: digest };
  const next = [...existing, commitment];
  await saveStandaloneCommitments(next);
  return {
    ok: true,
    source: 'standalone',
    commitment,
    passport: computeStandalonePassportState(resolvedAccount, next),
  };
}

export async function verifyCommitmentRemote(
  commitmentId: string,
  status: VerificationStatus,
  accountId = 'me',
): Promise<{
  ok: boolean;
  commitment: PassportCommitment | null;
  passport: TrustPassportData | null;
  source?: 'api' | 'standalone';
  error?: string;
}> {
  if (cachedApiBaseUrl) {
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      `/api/v1/passport/commitments/${encodeURIComponent(commitmentId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      },
      4500,
    );
    if (res.ok && res.data) {
      return {
        ok: true,
        source: 'api',
        commitment: (res.data.commitment as PassportCommitment) || null,
        passport: (res.data.passport as TrustPassportData) || null,
      };
    }
  }

  // Standalone real local verification & SHA-256 re-hash
  const existing = await loadStandaloneCommitments();
  const idx = existing.findIndex(c => c.commitment_id === commitmentId);
  if (idx === -1) {
    return {
      ok: false,
      commitment: null,
      passport: null,
      error: 'Commitment not found in local ledger.',
    };
  }
  const target = existing[idx];
  const resolvedAt = new Date().toISOString();
  const updatedBase = {
    ...target,
    status,
    resolved_at: resolvedAt,
  };
  const updated: PassportCommitment = {
    ...updatedBase,
    digest_sha256: computeCommitmentDigestLocal(updatedBase),
  };
  const next = existing.map((c, i) => (i === idx ? updated : c));
  await saveStandaloneCommitments(next);
  return {
    ok: true,
    source: 'standalone',
    commitment: updated,
    passport: computeStandalonePassportState(target.account_id || accountId, next),
  };
}

export async function sendCallSignalRemote(input: {
  callId: string;
  senderId: string;
  targetId?: string;
  signalType: 'offer' | 'answer' | 'ice';
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; signalId?: string; deliveredSubscribers?: number; error?: string }> {
  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    `/api/v1/calls/${encodeURIComponent(input.callId)}/signal`,
    {
      method: 'POST',
      body: JSON.stringify({
        sender_id: input.senderId,
        target_id: input.targetId || null,
        signal_type: input.signalType,
        payload: input.payload,
      }),
    },
    4000,
  );
  if (res.ok && res.data) {
    const sig = (res.data.signal as Record<string, unknown> | undefined) || {};
    return {
      ok: true,
      signalId: typeof sig.signal_id === 'string' ? sig.signal_id : undefined,
      deliveredSubscribers: Number(res.data.delivered_subscribers ?? 0),
    };
  }
  return { ok: false, error: res.error || 'Failed to send WebRTC signal' };
}

export async function confirmInviteJoinRemote(input: {
  inviteId: string;
  roomId: string;
  topic: string;
  callerName: string;
  callerRole: string;
  callerOrg: string;
  ideaSubtitle?: string;
  userId?: string;
}): Promise<CallInvitation> {
  const safeId = input.inviteId?.trim() || `inv_${Date.now().toString(36)}`;
  const body = {
    user_id: input.userId || 'me',
    callee_id: input.userId || 'me',
    room_id: input.roomId,
    topic: input.topic,
    caller_name: input.callerName,
    caller_role: input.callerRole,
    caller_org: input.callerOrg,
    idea_subtitle: input.ideaSubtitle || 'Accepted your invitation · joining live voice room',
  };

  if (!safeId.startsWith('local_inv_')) {
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      `/api/v1/invites/${encodeURIComponent(safeId)}/confirm-join`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      3600,
    );

    if (res.ok && res.data) {
      const callObj =
        (res.data.call as Record<string, unknown> | undefined) ||
        (res.data.invitation as Record<string, unknown> | undefined) ||
        res.data;
      return mapRawCall(
        {
          ...body,
          ...callObj,
          status: 'ringing',
        },
        'api',
      );
    }
  }

  // Graceful fallback: trigger real `/api/v1/calls/invite` or local ringing CallInvitation
  return inviteCallRemote({
    callerName: input.callerName,
    callerRole: input.callerRole,
    callerOrg: input.callerOrg,
    topic: input.topic,
    ideaSubtitle: input.ideaSubtitle || 'Accepted your outreach invitation · Ready to talk live',
    calleeId: input.userId || 'me',
  });
}

export interface SaveTwinTrainingInput {
  id: string;
  roomId: string;
  topic: string;
  mode: DiscussionMode;
  participants: string[];
  yourConclusion: string;
  twinConclusion: string;
  twinName: string;
  email?: string;
  userId?: string;
  createdAt?: number;
}

export async function saveTwinTrainingRemote(
  input: SaveTwinTrainingInput,
): Promise<{ ok: boolean; synced: boolean; record: TwinTrainingRecord }> {
  const createdAt = input.createdAt ?? Date.now();
  const entries: Array<{ source: 'user' | 'twin'; speaker: string; conclusion: string }> = [];
  if (input.yourConclusion.trim()) {
    entries.push({
      source: 'user',
      speaker: input.email ? input.email.split('@')[0] : 'You',
      conclusion: input.yourConclusion.trim(),
    });
  }
  if (input.twinConclusion.trim()) {
    entries.push({
      source: 'twin',
      speaker: input.twinName || 'Nora',
      conclusion: input.twinConclusion.trim(),
    });
  }

  // Exact schema match for loka-platform `POST /api/v1/twin/training` (`TwinTrainingRequest`)
  const payload = {
    user_id: input.userId || input.email || 'me',
    twin_name: input.twinName || 'Nora',
    room_id: input.roomId,
    topic: input.topic,
    mode: input.mode,
    entries,
  };

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/twin/training',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    3400,
  );

  const record: TwinTrainingRecord = {
    id: input.id,
    roomId: input.roomId,
    topic: input.topic,
    mode: input.mode,
    participants: input.participants,
    yourConclusion: input.yourConclusion,
    twinConclusion: input.twinConclusion,
    twinName: input.twinName,
    createdAt,
    syncedToBackend: res.ok,
  };

  return { ok: true, synced: res.ok, record };
}

function parseTimestampMs(raw: unknown, fallbackMs: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw * 1000;
  }
  if (typeof raw === 'string' && !Number.isNaN(Date.parse(raw))) {
    return Date.parse(raw);
  }
  return fallbackMs;
}

export async function fetchTwinTrainingRemote(params: {
  email?: string;
  userId?: string;
  twinName?: string;
  limit?: number;
} = {}): Promise<{ ok: boolean; records: TwinTrainingRecord[] }> {
  const qs = new URLSearchParams();
  qs.set('user_id', params.userId || params.email || 'me');
  qs.set('limit', String(params.limit ?? 60));

  const res = await fetchJsonWithTimeout<unknown>(
    `/api/v1/twin/training?${qs.toString()}`,
    { method: 'GET' },
    3200,
  );

  if (!res.ok || !res.data) {
    return { ok: false, records: [] };
  }

  const payload = res.data as Record<string, unknown>;
  const list = Array.isArray(res.data)
    ? res.data
    : Array.isArray(payload.entries)
      ? payload.entries
      : Array.isArray(payload.records)
        ? payload.records
        : [];

  // Group `loka-platform` per-entry memories (`source: "user" | "twin" | "agent"`) by room_id into conclusion pairs
  const grouped = new Map<string, TwinTrainingRecord>();

  list.forEach((item, idx) => {
    const raw = item as Record<string, unknown>;
    const roomId = String(raw.room_id ?? raw.roomId ?? `room_remote_${idx}`);
    const topic = String(raw.topic ?? 'Voice Roundtable');
    const rawMode = String(raw.mode ?? 'unified').toLowerCase();
    const mode: DiscussionMode =
      rawMode === 'unified'
        ? 'unified'
        : rawMode === 'builders' || rawMode === 'real_builders'
          ? 'builders'
          : 'legends';
    const twinName = String(raw.twin_name ?? raw.twinName ?? params.twinName ?? 'Nora');
    const createdAt = parseTimestampMs(raw.created_at ?? raw.createdAt, Date.now() - idx * 1000);
    const source = String(raw.source ?? '').toLowerCase();
    const conclusion = String(raw.conclusion ?? '');
    const speaker = String(raw.speaker ?? '');

    // Direct pair shape support (if a backend returns paired records)
    if (raw.your_conclusion || raw.twin_conclusion) {
      const id = String(raw.id ?? raw.memory_id ?? `tr_pair_${roomId}_${idx}`);
      grouped.set(id, {
        id,
        roomId,
        topic,
        mode,
        participants: Array.isArray(raw.participants) ? raw.participants.map(String) : [],
        yourConclusion: String(raw.your_conclusion ?? ''),
        twinConclusion: String(raw.twin_conclusion ?? ''),
        twinName,
        createdAt,
        syncedToBackend: true,
      });
      return;
    }

    const groupKey = `${roomId}::${topic}`;
    const existing = grouped.get(groupKey);
    if (!existing) {
      grouped.set(groupKey, {
        id: String(raw.memory_id ?? `tr_remote_${roomId}`),
        roomId,
        topic,
        mode,
        participants: speaker && source === 'agent' ? [speaker] : [],
        yourConclusion: source === 'user' ? conclusion : '',
        twinConclusion: source === 'twin' || source === 'agent' ? conclusion : '',
        twinName,
        createdAt,
        syncedToBackend: true,
      });
    } else {
      if (source === 'user' && !existing.yourConclusion) {
        existing.yourConclusion = conclusion;
      } else if ((source === 'twin' || source === 'agent') && !existing.twinConclusion) {
        existing.twinConclusion = conclusion;
      }
      if (speaker && source === 'agent' && !existing.participants.includes(speaker)) {
        existing.participants.push(speaker);
      }
      existing.createdAt = Math.max(existing.createdAt, createdAt);
    }
  });

  const records = Array.from(grouped.values())
    .filter(r => Boolean(r.yourConclusion || r.twinConclusion))
    .map(r => ({
      ...r,
      yourConclusion: r.yourConclusion || `Explored "${r.topic}" in voice roundtable.`,
      twinConclusion: r.twinConclusion || `${r.twinName} captured this conclusion into Twin Training.`,
    }));

  return { ok: true, records };
}
