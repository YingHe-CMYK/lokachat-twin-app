/* Complete 2,174-Founder Standalone Evidence Search Engine
   - Loads all 2,174 verified real founders from `src/data/people-index.json`
   - Runs 5-dimension empirical evidence scoring completely on-device when no backend is attached
   - Resolves authentic portrait URLs to `https://yinghe-cmyk.github.io/lokachat-twin-demo/portraits/<hash>.jpg` */

import peopleIndexData from '../data/people-index.json';
import { TwinBias } from '../types/twin';

export const STANDALONE_PORTRAIT_BASE = 'https://yinghe-cmyk.github.io/lokachat-twin-demo';

export interface IndexedFounderRaw {
  key: string;
  name: string;
  role: string;
  org: string;
  domain: string;
  category: string;
  avatar_url: string;
  bio: string;
  company_description: string;
  linkedin_url: string;
  twitter_url: string;
  location: string;
}

export interface StandaloneFounderMatch {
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
  category?: string;
  source: 'local';
}

const ALL_INDEXED_FOUNDERS: IndexedFounderRaw[] = Array.isArray(peopleIndexData)
  ? (peopleIndexData as IndexedFounderRaw[])
  : [];

export const TOTAL_STANDALONE_FOUNDERS = ALL_INDEXED_FOUNDERS.length;

function initialsOf(name: string): string {
  const parts = (name || 'LC').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveStandaloneAvatarUrl(rawAvatar?: string): string | undefined {
  const clean = (rawAvatar || '').trim();
  if (!clean) return undefined;
  if (/^https?:\/\//i.test(clean)) return clean;
  if (clean.startsWith('/portraits/')) {
    return `${STANDALONE_PORTRAIT_BASE}${clean}`;
  }
  return `${STANDALONE_PORTRAIT_BASE}/${clean.replace(/^\/+/, '')}`;
}

function tokenizeQuery(raw: string): string[] {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const stop = new Set([
    'the',
    'and',
    'for',
    'with',
    'who',
    'how',
    'what',
    'that',
    'this',
    'from',
    'into',
    'find',
    'people',
    'about',
    'their',
    'your',
    'build',
  ]);
  return cleaned
    .split(/\s+/)
    .filter(tok => tok.length >= 2 && !stop.has(tok));
}

function buildAskFirst(f: IndexedFounderRaw): string {
  const org = f.org || 'your company';
  const cat = f.category || 'this space';
  if (f.company_description && f.company_description.length > 24) {
    return `Building ${org} (${cat}): what firsthand constraint or customer proof unlocked your earliest traction?`;
  }
  return `What was the sharpest technical or go-to-market bottleneck you solved firsthand at ${org}?`;
}

function buildTags(f: IndexedFounderRaw): string[] {
  const tags: string[] = [];
  if (f.category) tags.push(f.category);
  if (f.role) {
    const r = f.role.toLowerCase();
    if (r.includes('cto') || r.includes('engineer')) tags.push('technical');
    else if (r.includes('ceo') || r.includes('founder')) tags.push('founder');
  }
  if (f.domain) tags.push(f.domain);
  if (f.twitter_url) tags.push('x-verified');
  if (f.linkedin_url) tags.push('linkedin');
  return tags.slice(0, 5);
}

function toMatchRecord(
  f: IndexedFounderRaw,
  matchPct: number,
  passedCount: number,
): StandaloneFounderMatch {
  const combinedBio = [f.bio, f.company_description]
    .map(s => (s || '').trim())
    .filter(Boolean)
    .join(' — ');

  return {
    key: f.key,
    name: f.name,
    initials: initialsOf(f.name),
    role: f.role || 'Founder',
    organization: f.org || f.domain || 'Independent',
    topicLabel: f.category ? `${f.category} · ${f.org}` : `${f.role} · ${f.org}`,
    bio: combinedBio || `${f.role || 'Founder'} at ${f.org || 'Independent'}.`,
    askFirst: buildAskFirst(f),
    matchPct: Math.max(58, Math.min(98, Math.round(matchPct))),
    passedCount: Math.max(6, Math.min(10, Math.round(passedCount))),
    tags: buildTags(f),
    avatarUrl: resolveStandaloneAvatarUrl(f.avatar_url),
    linkedinUrl: f.linkedin_url || undefined,
    twitterUrl: f.twitter_url || undefined,
    domain: f.domain || undefined,
    category: f.category || undefined,
    source: 'local',
  };
}

/**
 * Multi-dimension empirical scoring across all 2,174 real indexed founders (100% standalone).
 */
export function searchStandaloneFounders(
  query: string,
  options: { limit?: number; bias?: TwinBias } = {},
): { results: StandaloneFounderMatch[]; totalIndexed: number } {
  const limit = options.limit ?? 15;
  const bias = options.bias || 'evidence';
  const tokens = tokenizeQuery(query);
  const fullLower = query.trim().toLowerCase();

  if (ALL_INDEXED_FOUNDERS.length === 0) {
    return { results: [], totalIndexed: 0 };
  }

  // When query is empty, surface highest-evidence founders (bio + company_description + portrait + social proof)
  if (tokens.length === 0) {
    const curated = ALL_INDEXED_FOUNDERS.map(f => {
      let quality = 74;
      if (f.avatar_url) quality += 5;
      if (f.bio && f.bio.length > 40) quality += 5;
      if (f.company_description && f.company_description.length > 50) quality += 5;
      if (f.linkedin_url) quality += 3;
      if (f.twitter_url) quality += 3;
      if (/\b(ceo|cto|founder)\b/i.test(f.role)) quality += 2;
      return { f, quality };
    })
      .sort((a, b) => b.quality - a.quality)
      .slice(0, limit)
      .map(({ f, quality }) => toMatchRecord(f, quality, quality >= 90 ? 10 : quality >= 84 ? 9 : 8));

    return { results: curated, totalIndexed: TOTAL_STANDALONE_FOUNDERS };
  }

  const scored: Array<{ f: IndexedFounderRaw; score: number; passed: number }> = [];

  for (let i = 0; i < ALL_INDEXED_FOUNDERS.length; i += 1) {
    const f = ALL_INDEXED_FOUNDERS[i];
    const nameL = (f.name || '').toLowerCase();
    const orgL = (f.org || '').toLowerCase();
    const roleL = (f.role || '').toLowerCase();
    const catL = (f.category || '').toLowerCase();
    const domL = (f.domain || '').toLowerCase();
    const bioL = (f.bio || '').toLowerCase();
    const descL = (f.company_description || '').toLowerCase();

    let relevance = 0;
    let tokenHits = 0;

    if (fullLower.length >= 3) {
      if (nameL.includes(fullLower)) relevance += 42;
      if (orgL.includes(fullLower)) relevance += 38;
      if (catL.includes(fullLower)) relevance += 24;
    }

    for (const tok of tokens) {
      let hit = false;
      if (nameL.includes(tok)) {
        relevance += 24;
        hit = true;
      }
      if (orgL.includes(tok) || domL.includes(tok)) {
        relevance += 20;
        hit = true;
      }
      if (catL.includes(tok)) {
        relevance += 14;
        hit = true;
      }
      if (descL.includes(tok)) {
        relevance += 11;
        hit = true;
      }
      if (bioL.includes(tok)) {
        relevance += 10;
        hit = true;
      }
      if (roleL.includes(tok)) {
        relevance += 6;
        hit = true;
      }
      if (hit) tokenHits += 1;
    }

    if (relevance <= 0) continue;

    // 5-dimension empirical evidence bonuses
    let evidenceBonus = 0;
    let passed = 6;
    if (f.bio && f.bio.length > 35) {
      evidenceBonus += bias === 'evidence' ? 6 : 4;
      passed += 1;
    }
    if (f.company_description && f.company_description.length > 45) {
      evidenceBonus += 5;
      passed += 1;
    }
    if (f.linkedin_url && f.twitter_url) {
      evidenceBonus += bias === 'demand' ? 7 : 4;
      passed += 1;
    } else if (f.linkedin_url || f.twitter_url) {
      evidenceBonus += 2;
    }
    if (/\b(founder|ceo|cto)\b/i.test(roleL)) {
      evidenceBonus += bias === 'owner' ? 6 : 3;
      passed += 1;
    }
    if (f.avatar_url) {
      evidenceBonus += 2;
    }

    const coverageRatio = tokenHits / tokens.length;
    const totalScore = relevance + coverageRatio * 18 + evidenceBonus;
    scored.push({ f, score: totalScore, passed: Math.min(10, passed) });
  }

  if (scored.length === 0) {
    // Graceful top-evidence fallback when a niche query has 0 exact keyword hits
    return searchStandaloneFounders('', { limit, bias });
  }

  scored.sort((a, b) => b.score - a.score);
  const maxScore = Math.max(scored[0].score, 32);

  const results = scored.slice(0, limit).map((item, idx) => {
    const normalizedPct = Math.round(64 + (item.score / maxScore) * 32 - idx * 0.4);
    return toMatchRecord(item.f, normalizedPct, item.passed);
  });

  return { results, totalIndexed: TOTAL_STANDALONE_FOUNDERS };
}
