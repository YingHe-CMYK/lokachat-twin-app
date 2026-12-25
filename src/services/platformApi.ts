/* LokaChat Platform Backend Client (`loka-platform` FastAPI @ http://127.0.0.1:8000)
   - Supports configurable LAN IP persisted in AsyncStorage for Expo Go real-device testing
   - Gracefully falls back to local `peopleCorpus.ts` + `scoringEngine.ts` when offline */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { PEOPLE_CORPUS } from '../data/peopleCorpus';
import { scorePeopleSearch } from '../engine/scoringEngine';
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

export const DEFAULT_PLATFORM_API_URL = 'http://127.0.0.1:8000';
const API_URL_STORAGE_KEY = '@lokachat/platform-api-url-v1';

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
  if (!trimmed) return DEFAULT_PLATFORM_API_URL;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export async function loadApiBaseUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && saved.trim()) {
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

export async function saveApiBaseUrl(rawUrl: string): Promise<string> {
  const normalized = normalizeApiUrl(rawUrl);
  cachedApiBaseUrl = normalized;
  try {
    await AsyncStorage.setItem(API_URL_STORAGE_KEY, normalized);
  } catch {
    // ignore storage write error
  }
  return normalized;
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
  if (overrideUrl) {
    cachedApiBaseUrl = normalizeApiUrl(overrideUrl);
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
    statusText: `Local fallback (${res.error || 'backend offline'})`,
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
    counterpartyName: typeof item.counterparty_name === 'string' ? item.counterparty_name : undefined,
    counterpartyOrg: typeof item.counterparty_org === 'string' ? item.counterparty_org : undefined,
    source: 'api',
  };
}

function mapScoredLocalCandidate(c: ScoredCandidate): PlatformPersonMatch {
  return {
    key: c.key,
    name: c.person.name,
    initials: initialsOf(c.person.name),
    role: c.person.role,
    organization: c.person.organization,
    topicLabel: c.person.topicLabel,
    bio: c.person.bio,
    askFirst: c.person.askFirst,
    matchPct: c.matchPct,
    passedCount: c.passedCount,
    tags: c.person.tags,
    counterpartyName: c.person.counterparty?.name,
    counterpartyOrg: c.person.counterparty?.org,
    source: 'local',
    scoredCandidate: c,
    personRecord: c.person,
  };
}

export async function searchPeopleRemote(
  query: string,
  options: { limit?: number; bias?: TwinBias; focusDimension?: DimKey | '' } = {},
): Promise<{ source: 'api' | 'local'; results: PlatformPersonMatch[]; totalIndexed: number }> {
  const limit = options.limit ?? 8;
  const cleanQuery = query.trim();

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
      const total = Number(payload.total_corpus ?? payload.total ?? payload.total_indexed ?? 2180);
      return {
        source: 'api',
        results: rawList.slice(0, limit).map((item, idx) => mapRawApiPerson(item as Record<string, unknown>, idx)),
        totalIndexed: Number.isFinite(total) && total > 0 ? total : 2180,
      };
    }
  }

  // Graceful offline fallback using preserved local `peopleCorpus.ts` + `scoringEngine.ts`
  const localScored = scorePeopleSearch(cleanQuery || 'recurring revenue exchange founder', {
    bias: options.bias || 'evidence',
    focusDimension: options.focusDimension || '',
  });
  return {
    source: 'local',
    results: localScored.candidates.slice(0, limit).map(mapScoredLocalCandidate),
    totalIndexed: 2181,
  };
}

export async function listPeopleRemote(
  query = '',
  limit = 20,
): Promise<{ source: 'api' | 'local'; results: PlatformPersonMatch[]; totalIndexed: number }> {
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
      const total = Number(payload.total_corpus ?? payload.total ?? payload.total_indexed ?? 2180);
      return {
        source: 'api',
        results: rawList.slice(0, limit).map((item, idx) => mapRawApiPerson(item as Record<string, unknown>, idx)),
        totalIndexed: Number.isFinite(total) && total > 0 ? total : 2180,
      };
    }
  }

  // Fallback to local corpus
  const lower = query.trim().toLowerCase();
  const filtered = lower
    ? PEOPLE_CORPUS.filter(p =>
        `${p.name} ${p.role} ${p.organization} ${p.topicLabel} ${p.bio} ${p.tags.join(' ')}`
          .toLowerCase()
          .includes(lower),
      )
    : PEOPLE_CORPUS;

  const list = (filtered.length > 0 ? filtered : PEOPLE_CORPUS).slice(0, limit).map((p, idx) => ({
    key: p.key,
    name: p.name,
    initials: initialsOf(p.name),
    role: p.role,
    organization: p.organization,
    topicLabel: p.topicLabel,
    bio: p.bio,
    askFirst: p.askFirst,
    matchPct: Math.max(78, 97 - idx * 2),
    passedCount: p.counterparty ? 10 : 8,
    tags: p.tags,
    counterpartyName: p.counterparty?.name,
    counterpartyOrg: p.counterparty?.org,
    source: 'local' as const,
    personRecord: p,
  }));

  return { source: 'local', results: list, totalIndexed: 2181 };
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
  source: 'api' | 'error';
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

export async function saveTwinNameRemote(input: {
  email: string;
  twinName: string;
  userId?: string;
  token?: string;
  nostrPubkey?: string;
}): Promise<SaveTwinNameResult> {
  const cleanName = input.twinName.trim().slice(0, 24) || 'Nora';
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
    5000,
  );

  if (res.ok) {
    return {
      ok: true,
      twinName: cleanName,
      source: 'api',
      message: `${cleanName} saved to SQLite account.`,
    };
  }

  return {
    ok: false,
    twinName: cleanName,
    source: 'error',
    message: `Failed to save twin name to backend (${res.error || 'offline'}).`,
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
  const inviteUrl = `https://app.loka.chat/rooms/${encodeURIComponent(input.roomId)}`;
  const senderName =
    input.inviterName?.trim() ||
    (input.inviterEmail ? input.inviterEmail.split('@')[0] : 'Founder');
  const twinName = input.twinName?.trim() || 'Nora';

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

      return {
        invite_id: typeof obj.invite_id === 'string' ? obj.invite_id : undefined,
        name: String(obj.recipient_name ?? obj.name ?? input.invitees[idx]?.name ?? `Builder ${idx + 1}`),
        email: String(obj.recipient_email ?? obj.email ?? ''),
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
        subject: typeof obj.subject === 'string' ? obj.subject : undefined,
        body_preview: typeof obj.body_preview === 'string' ? obj.body_preview : undefined,
        x_dm: typeof obj.x_dm === 'string' ? obj.x_dm : undefined,
        x_url: typeof obj.x_url === 'string' ? obj.x_url : undefined,
        linkedin_dm: typeof obj.linkedin_dm === 'string' ? obj.linkedin_dm : undefined,
        linkedin_url: typeof obj.linkedin_url === 'string' ? obj.linkedin_url : undefined,
        mailto_url: typeof obj.mailto_url === 'string' ? obj.mailto_url : undefined,
      };
    });

    const firstInvite = rawList.length > 0 ? (rawList[0] as Record<string, unknown>) : null;
    const note =
      overallStatus === 'sent_via_resend'
        ? 'Email sent via Resend · waiting for builders to join.'
        : overallStatus === 'sent_via_smtp'
          ? 'Email sent via SMTP · waiting for builders to join.'
          : overallStatus === 'queued_provider_error'
            ? 'Queued · Email provider returned a delivery error.'
            : 'Queued · No email key configured on backend (set RESEND_API_KEY or SMTP_HOST).';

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

  // Honest failure when backend is offline — never claim email was sent
  return {
    id: `err_inv_${Date.now().toString(36)}`,
    roomId: input.roomId,
    topic: input.topic,
    recipients: input.invitees.map(inv => ({
      name: inv.name,
      email: inv.email || '',
      role: inv.role || 'Builder',
      organization: inv.organization || '',
      status: 'failed',
      delivery_status: 'backend_offline',
    })),
    sentAt: Date.now(),
    inviteUrl,
    deliveryStatus: 'backend_offline',
    source: 'error',
    note: `Backend unreachable (${res.error || 'offline'}) · Invite not dispatched.`,
    error: res.error || 'Backend unreachable',
  };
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

export interface SendChatTurnResult {
  ok: boolean;
  code?: 'LLM_NOT_CONFIGURED' | 'LLM_UPSTREAM_ERROR' | 'BACKEND_UNREACHABLE' | string;
  detail?: string;
  replyText?: string;
  replyMessageId?: string;
  speakerName?: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
}

export async function sendChatTurnRemote(input: {
  roomId: string;
  accountId?: string;
  speakerKey?: string;
  speakerName: string;
  speakerRole?: string;
  speakerBio?: string;
  topic: string;
  userMessage: string;
  userName?: string;
  nostrEventId?: string;
  byok?: Partial<ByokLlmConfig>;
}): Promise<SendChatTurnResult> {
  const byok = input.byok;
  const providerVal =
    byok?.provider && byok.provider !== 'auto' ? byok.provider : undefined;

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
        speaker_bio: input.speakerBio || '',
        topic: input.topic,
        user_message: input.userMessage,
        user_name: input.userName || 'You',
        nostr_event_id: input.nostrEventId || '',
        provider: providerVal,
        api_key: byok?.apiKey?.trim() || undefined,
        base_url: byok?.baseUrl?.trim() || undefined,
        model: byok?.model?.trim() || undefined,
      }),
    },
    45000,
  );

  if (res.ok && res.data) {
    const replyMsg = (res.data.reply_message as Record<string, unknown> | undefined) || {};
    const replyText = String(replyMsg.content ?? '').trim();
    return {
      ok: true,
      replyText,
      replyMessageId: typeof replyMsg.message_id === 'string' ? replyMsg.message_id : undefined,
      speakerName: String(replyMsg.sender_name ?? input.speakerName),
      provider: typeof res.data.provider === 'string' ? res.data.provider : undefined,
      model: typeof res.data.model === 'string' ? res.data.model : undefined,
      latencyMs: typeof res.data.latency_ms === 'number' ? res.data.latency_ms : res.latencyMs,
    };
  }

  const errCode =
    res.data && typeof res.data.code === 'string'
      ? res.data.code
      : res.status === 503
        ? 'LLM_NOT_CONFIGURED'
        : res.status === 502
          ? 'LLM_UPSTREAM_ERROR'
          : 'BACKEND_UNREACHABLE';

  const errDetail =
    res.data && typeof res.data.detail === 'string'
      ? res.data.detail
      : res.error ||
        (errCode === 'LLM_NOT_CONFIGURED'
          ? 'No live LLM connected — configure API key in Twin Hub or start Ollama.'
          : `Backend unreachable at ${cachedApiBaseUrl}.`);

  return {
    ok: false,
    code: errCode,
    detail: errDetail,
    provider: res.data && typeof res.data.provider === 'string' ? res.data.provider : undefined,
    model: res.data && typeof res.data.model === 'string' ? res.data.model : undefined,
  };
}

export async function fetchTwinPermissionsRemote(accountId?: string): Promise<{
  ok: boolean;
  data: TwinPermissionsData | null;
  error?: string;
}> {
  const qs = accountId ? `?account_id=${encodeURIComponent(accountId)}` : '';
  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    `/api/v1/twin/permissions${qs}`,
    { method: 'GET' },
    4000,
  );
  if (res.ok && res.data) {
    return {
      ok: true,
      data: {
        account_id: String(res.data.account_id ?? accountId ?? 'me'),
        scopes: res.data.scopes as TwinPermissionsScopes,
        actions: res.data.actions as TwinPermissionsActions,
        updated_at: typeof res.data.updated_at === 'string' ? res.data.updated_at : null,
      },
    };
  }
  return { ok: false, data: null, error: res.error || 'Failed to load permissions from SQLite' };
}

export async function saveTwinPermissionsRemote(input: {
  accountId?: string;
  scopes?: Partial<TwinPermissionsScopes>;
  actions?: Partial<TwinPermissionsActions>;
}): Promise<{
  ok: boolean;
  data: TwinPermissionsData | null;
  error?: string;
}> {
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
    4500,
  );
  if (res.ok && res.data) {
    return {
      ok: true,
      data: {
        account_id: String(res.data.account_id ?? input.accountId ?? 'me'),
        scopes: res.data.scopes as TwinPermissionsScopes,
        actions: res.data.actions as TwinPermissionsActions,
        updated_at: typeof res.data.updated_at === 'string' ? res.data.updated_at : null,
      },
    };
  }
  return { ok: false, data: null, error: res.error || 'Failed to save permissions to SQLite' };
}

export async function fetchPassportRemote(accountId?: string): Promise<{
  ok: boolean;
  passport: TrustPassportData | null;
  error?: string;
}> {
  const qs = accountId ? `?account_id=${encodeURIComponent(accountId)}` : '';
  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    `/api/v1/passport/me${qs}`,
    { method: 'GET' },
    4000,
  );
  if (res.ok && res.data && res.data.passport) {
    return { ok: true, passport: res.data.passport as TrustPassportData };
  }
  return { ok: false, passport: null, error: res.error || 'Failed to load Trust Passport ledger' };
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
  error?: string;
}> {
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
    5000,
  );
  if (res.ok && res.data) {
    return {
      ok: true,
      commitment: (res.data.commitment as PassportCommitment) || null,
      passport: (res.data.passport as TrustPassportData) || null,
    };
  }
  return {
    ok: false,
    commitment: null,
    passport: null,
    error: res.error || 'Failed to create commitment in SQLite ledger',
  };
}

export async function verifyCommitmentRemote(
  commitmentId: string,
  status: VerificationStatus,
): Promise<{
  ok: boolean;
  commitment: PassportCommitment | null;
  passport: TrustPassportData | null;
  error?: string;
}> {
  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    `/api/v1/passport/commitments/${encodeURIComponent(commitmentId)}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    },
    5000,
  );
  if (res.ok && res.data) {
    return {
      ok: true,
      commitment: (res.data.commitment as PassportCommitment) || null,
      passport: (res.data.passport as TrustPassportData) || null,
    };
  }
  return {
    ok: false,
    commitment: null,
    passport: null,
    error: res.error || 'Failed to verify commitment in SQLite ledger',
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
