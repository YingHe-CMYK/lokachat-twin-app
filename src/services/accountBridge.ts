/* Account Server (:8780) / Privy Identity Bridge for LokaChat Mobile
   - Preserves compatibility with the original Account Server (`/api/config`, `/api/me`, `/api/companion`)
     and unified `loka-platform` `POST /api/v1/auth/privy-sync`
   - Default Account Server URL is `''` (empty) so Standalone mode has ZERO startup network timeout. */

import AsyncStorage from '@react-native-async-storage/async-storage';

export const ACCOUNT_SERVER_URL_KEY = 'lokachat_account_server_url_v1';

export interface AccountServerConfig {
  appId: string;
  clientId: string;
  ready: boolean;
}

export interface AccountWallet {
  address: string;
  chain_type?: string;
  wallet_client_type?: string;
}

export interface AccountProfile {
  username?: string;
  display_name?: string;
  avatar_url?: string;
  [key: string]: unknown;
}

export interface AccountMeRecord {
  id: string;
  email: string;
  profile: AccountProfile;
  wallets: AccountWallet[];
}

export interface AccountCompanionRecord {
  ai_id: string;
  name: string;
  appearance: Record<string, unknown> | string | null;
  created_at: string;
  updated_at: string;
}

export interface PrivySyncPayload {
  privy_user_id: string;
  email: string;
  wallet_address: string;
  username?: string;
  twin_name?: string;
  nostr_npub?: string;
  access_token?: string;
}

export interface PrivySyncResult {
  ok: boolean;
  token?: string;
  accountId?: string;
  twinName?: string;
  walletAddress?: string;
  privyUserId?: string;
  error?: string;
}

let cachedAccountServerUrl = '';

export function normalizeAccountServerUrl(raw: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export async function readAccountServerUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(ACCOUNT_SERVER_URL_KEY);
    if (saved !== null) {
      cachedAccountServerUrl = normalizeAccountServerUrl(saved);
    }
  } catch {
    // ignore storage read error
  }
  return cachedAccountServerUrl;
}

export async function writeAccountServerUrl(url: string): Promise<string> {
  const normalized = normalizeAccountServerUrl(url);
  cachedAccountServerUrl = normalized;
  try {
    await AsyncStorage.setItem(ACCOUNT_SERVER_URL_KEY, normalized);
  } catch {
    // ignore storage write error
  }
  return normalized;
}

export function getCachedAccountServerUrl(): string {
  return cachedAccountServerUrl;
}

async function fetchBridgeJson<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 4500,
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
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
          : parsed && typeof parsed === 'object' && 'error' in (parsed as Record<string, unknown>)
            ? String((parsed as Record<string, unknown>).error)
            : `HTTP ${res.status}`;
      return { ok: false, status: res.status, data: parsed, error: detail };
    }
    return { ok: true, status: res.status, data: parsed };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Account Server unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAccountConfig(
  baseUrl: string,
): Promise<{ ok: boolean; config: AccountServerConfig; error?: string }> {
  const base = normalizeAccountServerUrl(baseUrl);
  if (!base) {
    return {
      ok: false,
      config: { appId: '', clientId: '', ready: false },
      error: 'Account Server URL is not configured.',
    };
  }

  const res = await fetchBridgeJson<Record<string, unknown>>(`${base}/api/config`, { method: 'GET' }, 4000);
  if (res.ok && res.data) {
    const appId = String(res.data.appId ?? res.data.privyAppId ?? res.data.app_id ?? '').trim();
    const clientId = String(res.data.clientId ?? res.data.privyClientId ?? res.data.client_id ?? '').trim();
    const ready = Boolean(res.data.ready ?? appId.length > 0);
    return {
      ok: true,
      config: { appId, clientId, ready },
    };
  }

  return {
    ok: false,
    config: { appId: '', clientId: '', ready: false },
    error: res.error || `Cannot reach ${base}/api/config`,
  };
}

export async function fetchAccountMe(
  baseUrl: string,
  token: string,
): Promise<{ ok: boolean; account: AccountMeRecord | null; error?: string }> {
  const base = normalizeAccountServerUrl(baseUrl);
  const cleanTok = (token || '').trim();
  if (!base || !cleanTok) {
    return { ok: false, account: null, error: 'Account Server URL and Bearer token are required.' };
  }

  const res = await fetchBridgeJson<Record<string, unknown>>(
    `${base}/api/me`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${cleanTok}` },
    },
    4500,
  );
  if (res.ok && res.data) {
    const acc = (res.data.account as Record<string, unknown> | undefined) || res.data;
    return {
      ok: true,
      account: {
        id: String(acc.id ?? ''),
        email: String(acc.email ?? ''),
        profile: (acc.profile && typeof acc.profile === 'object' ? acc.profile : {}) as AccountProfile,
        wallets: Array.isArray(acc.wallets) ? (acc.wallets as AccountWallet[]) : [],
      },
    };
  }
  return { ok: false, account: null, error: res.error || 'Failed to fetch /api/me' };
}

export async function saveAccountUsername(
  baseUrl: string,
  token: string,
  username: string,
): Promise<{ ok: boolean; account: AccountMeRecord | null; error?: string }> {
  const base = normalizeAccountServerUrl(baseUrl);
  const cleanTok = (token || '').trim();
  const cleanName = username.trim();
  if (!base || !cleanTok || !cleanName) {
    return { ok: false, account: null, error: 'Account Server URL, token, and username are required.' };
  }

  const res = await fetchBridgeJson<Record<string, unknown>>(
    `${base}/api/me`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${cleanTok}` },
      body: JSON.stringify({ username: cleanName }),
    },
    4500,
  );
  if (res.ok && res.data) {
    const acc = (res.data.account as Record<string, unknown> | undefined) || res.data;
    return {
      ok: true,
      account: {
        id: String(acc.id ?? ''),
        email: String(acc.email ?? ''),
        profile: (acc.profile && typeof acc.profile === 'object' ? acc.profile : {}) as AccountProfile,
        wallets: Array.isArray(acc.wallets) ? (acc.wallets as AccountWallet[]) : [],
      },
    };
  }
  return { ok: false, account: null, error: res.error || 'Failed to save username via PUT /api/me' };
}

export async function fetchAccountCompanion(
  baseUrl: string,
  token: string,
): Promise<{ ok: boolean; companion: AccountCompanionRecord | null; error?: string }> {
  const base = normalizeAccountServerUrl(baseUrl);
  const cleanTok = (token || '').trim();
  if (!base || !cleanTok) {
    return { ok: false, companion: null, error: 'Account Server URL and Bearer token are required.' };
  }

  const res = await fetchBridgeJson<Record<string, unknown>>(
    `${base}/api/companion`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${cleanTok}` },
    },
    4500,
  );
  if (res.ok && res.data) {
    const comp = (res.data.companion as Record<string, unknown> | undefined) || null;
    if (!comp) return { ok: true, companion: null };
    return {
      ok: true,
      companion: {
        ai_id: String(comp.ai_id ?? ''),
        name: String(comp.name ?? ''),
        appearance: (comp.appearance as AccountCompanionRecord['appearance']) ?? null,
        created_at: String(comp.created_at ?? ''),
        updated_at: String(comp.updated_at ?? ''),
      },
    };
  }
  return { ok: false, companion: null, error: res.error || 'Failed to fetch /api/companion' };
}

export async function saveAccountCompanion(
  baseUrl: string,
  token: string,
  name: string,
): Promise<{ ok: boolean; companion: AccountCompanionRecord | null; error?: string }> {
  const base = normalizeAccountServerUrl(baseUrl);
  const cleanTok = (token || '').trim();
  const cleanName = name.trim();
  if (!base || !cleanTok || !cleanName) {
    return { ok: false, companion: null, error: 'Account Server URL, token, and companion name are required.' };
  }

  const res = await fetchBridgeJson<Record<string, unknown>>(
    `${base}/api/companion`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${cleanTok}` },
      body: JSON.stringify({ name: cleanName }),
    },
    4500,
  );
  if (res.ok && res.data) {
    const comp = (res.data.companion as Record<string, unknown> | undefined) || null;
    return {
      ok: true,
      companion: comp
        ? {
            ai_id: String(comp.ai_id ?? ''),
            name: String(comp.name ?? cleanName),
            appearance: (comp.appearance as AccountCompanionRecord['appearance']) ?? null,
            created_at: String(comp.created_at ?? ''),
            updated_at: String(comp.updated_at ?? ''),
          }
        : null,
    };
  }
  return { ok: false, companion: null, error: res.error || 'Failed to update /api/companion' };
}

export async function syncPrivyIdentityToPlatform(
  platformBaseUrl: string,
  payload: PrivySyncPayload,
): Promise<PrivySyncResult> {
  const base = normalizeAccountServerUrl(platformBaseUrl);
  if (!base) {
    return { ok: false, error: 'Loka Platform Server URL is not configured.' };
  }

  const res = await fetchBridgeJson<Record<string, unknown>>(
    `${base}/api/v1/auth/privy-sync`,
    {
      method: 'POST',
      body: JSON.stringify({
        privy_user_id: payload.privy_user_id,
        email: payload.email,
        wallet_address: payload.wallet_address,
        username: payload.username || undefined,
        twin_name: payload.twin_name || undefined,
        nostr_npub: payload.nostr_npub || undefined,
        access_token: payload.access_token || undefined,
      }),
    },
    5000,
  );

  if (res.ok && res.data) {
    const userObj = (res.data.user as Record<string, unknown> | undefined) || res.data;
    return {
      ok: true,
      token: typeof res.data.token === 'string' ? res.data.token : undefined,
      accountId: String(userObj.account_id ?? userObj.user_id ?? res.data.account_id ?? ''),
      twinName: typeof userObj.twin_name === 'string' ? userObj.twin_name : payload.twin_name,
      walletAddress:
        typeof userObj.wallet_address === 'string'
          ? userObj.wallet_address
          : payload.wallet_address,
      privyUserId:
        typeof userObj.privy_user_id === 'string'
          ? userObj.privy_user_id
          : payload.privy_user_id,
    };
  }

  return {
    ok: false,
    error: res.error || `Failed to sync Privy identity to ${base}/api/v1/auth/privy-sync`,
  };
}
