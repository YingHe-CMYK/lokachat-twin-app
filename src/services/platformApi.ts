/* LokaChat Platform Backend Client (`loka-platform` FastAPI @ http://127.0.0.1:8000)
   - Supports configurable LAN IP persisted in AsyncStorage for Expo Go real-device testing
   - Gracefully falls back to local `peopleCorpus.ts` + `scoringEngine.ts` when offline */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { PEOPLE_CORPUS } from '../data/peopleCorpus';
import { scorePeopleSearch } from '../engine/scoringEngine';
import {
  AuthSession,
  DimKey,
  DiscussionMode,
  EmailInviteReceipt,
  EmailInviteRecipient,
  EmailInviteRecord,
  InviteChannelKey,
  InviteChannelScore,
  PersonRecord,
  ScoredCandidate,
  TwinBias,
  TwinTrainingRecord,
} from '../types/twin';

export type { EmailInviteRecord, InviteChannelKey, InviteChannelScore };

export const DEFAULT_PLATFORM_API_URL = 'http://127.0.0.1:8000';
const API_URL_STORAGE_KEY = '@lokachat/platform-api-url-v1';

let cachedApiBaseUrl = DEFAULT_PLATFORM_API_URL;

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
  timeoutMs = 3800,
): Promise<{ ok: boolean; status: number; data: T | null; latencyMs: number; error?: string }> {
  const start = Date.now();
  const base = cachedApiBaseUrl.replace(/\/+$/, '');
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { ok: false, status: res.status, data: null, latencyMs, error: `HTTP ${res.status}` };
    }
    const text = await res.text();
    const data = text ? (JSON.parse(text) as T) : null;
    return { ok: true, status: res.status, data, latencyMs };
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

/* ==================== Auth, 1:1 Twin Naming, Email Invites & Twin Training APIs ==================== */

export interface SendAuthCodeResult {
  ok: boolean;
  email: string;
  devCode?: string;
  expiresInSec?: number;
  message: string;
  source: 'api' | 'local';
}

export interface VerifyAuthCodeResult {
  ok: boolean;
  session?: AuthSession;
  message: string;
  source: 'api' | 'local';
}

export interface SaveTwinNameResult {
  ok: boolean;
  twinName: string;
  source: 'api' | 'local';
  message: string;
}

function deterministicDevCode(email: string): string {
  let h = 5381;
  const clean = email.trim().toLowerCase();
  for (let i = 0; i < clean.length; i += 1) {
    h = (h * 33) ^ clean.charCodeAt(i);
  }
  const num = (Math.abs(h) % 900000) + 100000;
  return String(num);
}

function synthesizeBuilderEmail(name: string, organization?: string): string {
  const slug =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || 'builder';
  const domain =
    (organization || 'loka.network')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 20) || 'loka';
  return `${slug}@${domain}.io`;
}

export async function sendAuthCode(rawEmail: string): Promise<SendAuthCodeResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      email,
      message: 'Please enter a valid email address.',
      source: 'local',
    };
  }

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/auth/send-code',
    {
      method: 'POST',
      body: JSON.stringify({ email }),
    },
    3500,
  );

  if (res.ok && res.data) {
    const devCodeRaw = res.data.dev_code ?? res.data.devCode ?? res.data.code;
    const devCode = typeof devCodeRaw === 'string' || typeof devCodeRaw === 'number' ? String(devCodeRaw) : undefined;
    const expiresInSec = Number(res.data.expires_in ?? res.data.expiresInSec ?? 600);
    return {
      ok: true,
      email,
      devCode,
      expiresInSec: Number.isFinite(expiresInSec) ? expiresInSec : 600,
      message:
        typeof res.data.message === 'string'
          ? res.data.message
          : devCode
            ? 'Verification code sent (dev preview active).'
            : `Verification code sent to ${email}.`,
      source: 'api',
    };
  }

  // Graceful local fallback when backend is offline
  const localDevCode = deterministicDevCode(email);
  return {
    ok: true,
    email,
    devCode: localDevCode,
    expiresInSec: 600,
    message: 'Backend offline · local dev verification code generated.',
    source: 'local',
  };
}

export async function verifyAuthCode(
  rawEmail: string,
  rawCode: string,
): Promise<VerifyAuthCodeResult> {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.trim();
  if (!email || !code || code.length < 4) {
    return {
      ok: false,
      message: 'Enter the 6-digit verification code sent to your email.',
      source: 'local',
    };
  }

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/auth/verify',
    {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    },
    3500,
  );

  if (res.ok && res.data) {
    const userObj = (res.data.user as Record<string, unknown> | undefined) || res.data;
    const twinNameRaw =
      userObj.twin_name ?? userObj.twinName ?? res.data.twin_name ?? res.data.twinName ?? '';
    const twinName = typeof twinNameRaw === 'string' ? twinNameRaw.trim() : '';
    const tokenRaw = res.data.token ?? res.data.access_token ?? res.data.session_token;
    const token = typeof tokenRaw === 'string' ? tokenRaw : undefined;
    const userId = String(userObj.id ?? userObj.user_id ?? res.data.user_id ?? `usr_${email.split('@')[0]}`);

    return {
      ok: true,
      source: 'api',
      message: 'Email verified.',
      session: {
        userId,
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

  // Only treat explicit 400/401/403 from live backend as invalid code
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    return {
      ok: false,
      source: 'api',
      message: 'Invalid or expired verification code. Please check and retry.',
    };
  }

  // Graceful offline fallback
  return {
    ok: true,
    source: 'local',
    message: 'Verified locally (offline mode).',
    session: {
      userId: `local_${email.replace(/[^a-z0-9]+/g, '_').slice(0, 24)}`,
      email,
      token: `local_tok_${Date.now().toString(36)}`,
      verified: true,
      twinName: '',
      twinNamed: false,
      signedInAt: Date.now(),
      source: 'local',
    },
  };
}

export async function saveTwinNameRemote(input: {
  email: string;
  twinName: string;
  userId?: string;
  token?: string;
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
        user_id: input.userId || input.email,
        twin_name: cleanName,
        twinName: cleanName,
      }),
    },
    3500,
  );

  if (res.ok) {
    return {
      ok: true,
      twinName: cleanName,
      source: 'api',
      message: `${cleanName} saved to your LokaChat account.`,
    };
  }

  return {
    ok: true,
    twinName: cleanName,
    source: 'local',
    message: `${cleanName} saved locally (will sync when online).`,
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

function buildLocalFallbackInviteRecord(
  inv: { name: string; role?: string; organization?: string; email?: string },
  topic: string,
  inviteUrl: string,
  senderName: string,
): EmailInviteRecord {
  const email = inv.email?.trim() || synthesizeBuilderEmail(inv.name, inv.organization);
  const handleSlug = inv.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  const xUrl = `https://x.com/${handleSlug || 'builder'}`;
  const linkedinUrl = `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(`${inv.name} ${inv.organization || ''}`.trim())}`;
  const firstName = inv.name.trim().split(/\s+/)[0] || inv.name;
  const subject = `${topic} — 15-min closed builder roundtable`;
  const bodyPreview = `${firstName} — we are dissecting ${topic} live right now with ${senderName}. Your firsthand operating track record at ${inv.organization || 'your team'} directly maps to the core constraint. Join anytime: ${inviteUrl}`;
  const xDm = `${firstName} — live closed roundtable on "${topic}" right now. Would value your firsthand take from ${inv.organization || 'your work'}: ${inviteUrl}`;
  const linkedinDm = `Hi ${firstName}, running a focused builder session on "${topic}". Your work at ${inv.organization || 'your team'} came up directly — room link: ${inviteUrl}`;

  const channels: InviteChannelScore[] = [
    {
      channel: 'x',
      label: 'X DM',
      reach_rate_pct: 72,
      available: true,
      target: xUrl,
      handle: `@${handleSlug || 'builder'}`,
      rationale: 'Active tech founders respond fastest to direct peer X DMs on concrete build topics.',
    },
    {
      channel: 'email',
      label: 'Direct Email',
      reach_rate_pct: 54,
      available: true,
      target: email,
      handle: email,
      rationale: 'Direct email auto-sent in parallel with the live room link for asynchronous join.',
    },
    {
      channel: 'linkedin',
      label: 'LinkedIn DM',
      reach_rate_pct: 29,
      available: true,
      target: linkedinUrl,
      handle: inv.name,
      rationale: 'Secondary fallback channel behind X DM and direct email.',
    },
  ];

  return {
    name: inv.name,
    role: inv.role || 'Builder',
    organization: inv.organization || 'Independent',
    email,
    status: 'queued_local',
    best_channel: 'x',
    dual_send_email_fallback: true,
    channels,
    subject,
    body_preview: bodyPreview,
    x_dm: xDm,
    x_url: xUrl,
    linkedin_dm: linkedinDm,
    linkedin_url: linkedinUrl,
  };
}

export async function sendEmailInvitesRemote(input: {
  roomId: string;
  topic: string;
  inviterEmail?: string;
  inviterName?: string;
  twinName?: string;
  invitees: Array<{
    key?: string;
    name: string;
    role?: string;
    organization?: string;
    email?: string;
  }>;
}): Promise<EmailInviteReceipt> {
  const inviteUrl = `https://loka.chat/rooms/${encodeURIComponent(input.roomId)}`;
  const senderName =
    input.inviterName?.trim() ||
    (input.inviterEmail ? input.inviterEmail.split('@')[0] : 'Loka Founder');
  const twinName = input.twinName?.trim() || 'Nora';

  const normalizedRecipients: EmailInviteRecord[] = input.invitees.map(inv =>
    buildLocalFallbackInviteRecord(inv, input.topic, inviteUrl, senderName),
  );

  // Exact schema match for loka-platform `POST /api/v1/invites/email` (`EmailInviteRequest`)
  const body = {
    room_id: input.roomId,
    topic: input.topic,
    sender_name: senderName,
    twin_name: twinName,
    join_url: inviteUrl,
    recipients: input.invitees.map((inv, idx) => ({
      key:
        inv.key?.trim() ||
        `${(inv.organization || 'loka').toLowerCase().replace(/[^a-z0-9]+/g, '-')}|${inv.name}`,
      name: inv.name,
      role: inv.role || 'Builder',
      org: inv.organization || 'Independent',
      email: inv.email?.trim() || normalizedRecipients[idx]?.email || undefined,
    })),
  };

  const res = await fetchJsonWithTimeout<Record<string, unknown>>(
    '/api/v1/invites/email',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    3800,
  );

  if (res.ok && res.data) {
    const rawList = Array.isArray(res.data.invites)
      ? res.data.invites
      : Array.isArray(res.data.recipients)
        ? res.data.recipients
        : null;

    const mappedRecipients: EmailInviteRecord[] = rawList
      ? rawList.map((item, idx) => {
          const obj = item as Record<string, unknown>;
          const fallback = normalizedRecipients[idx];
          const channels = mapRawChannels(obj.channels);
          const bestChannel: InviteChannelKey =
            obj.best_channel != null
              ? normalizeChannelKey(obj.best_channel)
              : channels[0]?.channel || fallback?.best_channel || 'email';
          const dualFallback =
            typeof obj.dual_send_email_fallback === 'boolean'
              ? obj.dual_send_email_fallback
              : bestChannel !== 'email';

          return {
            invite_id: typeof obj.invite_id === 'string' ? obj.invite_id : undefined,
            name: String(obj.recipient_name ?? obj.name ?? fallback?.name ?? `Builder ${idx + 1}`),
            email: String(obj.recipient_email ?? obj.email ?? fallback?.email ?? 'builder@loka.chat'),
            role: String(obj.recipient_role ?? obj.role ?? fallback?.role ?? 'Builder'),
            organization: String(
              obj.recipient_org ?? obj.organization ?? obj.org ?? fallback?.organization ?? 'Independent',
            ),
            status: 'sent',
            best_channel: bestChannel,
            dual_send_email_fallback: dualFallback,
            channels: channels.length > 0 ? channels : fallback?.channels,
            subject: typeof obj.subject === 'string' ? obj.subject : fallback?.subject,
            body_preview:
              typeof obj.body_preview === 'string' ? obj.body_preview : fallback?.body_preview,
            x_dm: typeof obj.x_dm === 'string' ? obj.x_dm : fallback?.x_dm,
            x_url: typeof obj.x_url === 'string' ? obj.x_url : fallback?.x_url,
            linkedin_dm:
              typeof obj.linkedin_dm === 'string' ? obj.linkedin_dm : fallback?.linkedin_dm,
            linkedin_url:
              typeof obj.linkedin_url === 'string' ? obj.linkedin_url : fallback?.linkedin_url,
            mailto_url: typeof obj.mailto_url === 'string' ? obj.mailto_url : undefined,
          };
        })
      : normalizedRecipients.map(r => ({ ...r, status: 'sent' as const }));

    const firstInvite = rawList && rawList.length > 0 ? (rawList[0] as Record<string, unknown>) : null;
    const deliveryMode = String(res.data.delivery_mode ?? 'queued_relay');

    return {
      id: String(firstInvite?.invite_id ?? res.data.id ?? `inv_${Date.now().toString(36)}`),
      roomId: input.roomId,
      topic: input.topic,
      recipients: mappedRecipients,
      sentAt: Date.now(),
      inviteUrl:
        typeof firstInvite?.join_url === 'string'
          ? firstInvite.join_url
          : typeof res.data.join_url === 'string'
            ? res.data.join_url
            : inviteUrl,
      source: 'api',
      note:
        deliveryMode === 'smtp'
          ? 'Dispatched via SMTP · waiting for builders to join.'
          : 'Dispatched via Loka Relay · waiting for builders to join.',
    };
  }

  return {
    id: `local_inv_${Date.now().toString(36)}`,
    roomId: input.roomId,
    topic: input.topic,
    recipients: normalizedRecipients,
    sentAt: Date.now(),
    inviteUrl,
    source: 'local',
    note: 'Queued locally (backend offline) · ready to dispatch on reconnect.',
  };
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
