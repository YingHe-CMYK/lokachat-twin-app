/* LokaChat 1.0 Strategic Engine (Mobile)
   Mirrors the exact shared Web + Backend (`intent_engine.py` & `reception.py`) contract with
   graceful offline/AsyncStorage fallback:
   1. Guessed Intent Card + 7-Category Axiom Intervention Points (strictly 4 sentences) + Calibrations
   2. Multiplicative Fit x Path x Timing (0–27) + Playbook Cards + Immutable Bet Ledger + Outcome Settlement
   3. Approved Materials Vault + Invite-Only Reception Links + Red-Line Reception Twin Guardrail & Owner Escalation

   App Store Compliance: Pure people-finding & relationship workflow — zero crypto, wallet, or exchange UI. */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ByokLlmConfig, TwinBias, TwinMindState } from '../types/twin';
import { getCachedApiBaseUrl, getSessionBearerToken } from './platformApi';
import { HuntedCandidate, smartClip, TwinPreMatchResult } from './twinMatchmaker';

const CALIBRATIONS_STORAGE_KEY = '@lokachat/strategy-calibrations-v1';
const LEDGER_BETS_STORAGE_KEY = '@lokachat/strategy-ledger-bets-v1';
const APPROVED_MATERIALS_STORAGE_KEY = '@lokachat/strategy-approved-materials-v1';
const RECEPTION_LINKS_STORAGE_KEY = '@lokachat/strategy-reception-links-v1';

/* =========================================================================
   1. INTENT CARD + 7-CATEGORY AXIOM INTERVENTION POINTS
   ========================================================================= */

export type InterventionCategory =
  | 'change_person'
  | 'change_order'
  | 'change_terms'
  | 'change_story'
  | 'change_goal'
  | 'change_timing'
  | 'give_first';

export const INTERVENTION_CATEGORY_META: Record<
  InterventionCategory,
  { label: string; shortLabel: string }
> = {
  change_person: { label: 'Change Person', shortLabel: 'Person' },
  change_order: { label: 'Change Order', shortLabel: 'Order' },
  change_terms: { label: 'Change Terms', shortLabel: 'Terms' },
  change_story: { label: 'Change Story', shortLabel: 'Story' },
  change_goal: { label: 'Change Goal', shortLabel: 'Goal' },
  change_timing: { label: 'Change Timing', shortLabel: 'Timing' },
  give_first: { label: 'Give First', shortLabel: 'Give First' },
};

export const INTERVENTION_CATEGORIES_ORDER: InterventionCategory[] = [
  'change_person',
  'change_order',
  'change_timing',
  'change_story',
  'change_terms',
  'give_first',
  'change_goal',
];

export interface IntentCard {
  id: string;
  rawInput: string;
  guessedObjective: string;
  targetArchetype: string;
  recommendedQuery: string;
  confidence: 'high' | 'medium' | 'low';
  assumptions: string[];
  generatedAt: string;
}

export interface IntentCriteria {
  want?: string;
  avoid?: string;
  approach?: string;
}

export interface SuggestedInterventionPatch {
  want?: string;
  avoid?: string;
  approach?: string;
  queryDelta?: string;
}

export interface InterventionPoint {
  id: string;
  category: InterventionCategory;
  categoryLabel: string;
  title: string;
  /** Strictly 4 sentences: whereToMove, whatChanges, cost, wrongIf */
  whereToMove: string;
  whatChanges: string;
  cost: string;
  wrongIf: string;
  refinedQueryDelta?: string;
  suggestedPatch?: SuggestedInterventionPatch;
  trialEligible?: boolean;
  isFarDirection?: boolean;
}

export type CalibrationAction = 'accept' | 'reject' | 'different_angle' | 'trial_5';

export interface CalibrationRecord {
  id: string;
  interventionId: string;
  category: InterventionCategory;
  action: CalibrationAction;
  intentText: string;
  note?: string;
  createdAt: string;
}

export interface FetchInterventionsInput {
  rawInput: string;
  twinName?: string;
  role?: TwinMindState['role'];
  currentGoal?: string;
  bias?: TwinBias;
  excludedCategories?: InterventionCategory[];
}

export interface FetchInterventionsResult {
  ok: boolean;
  intentCard: IntentCard;
  interventions: InterventionPoint[];
  source: 'api' | 'local';
}

export interface SaveCalibrationInput {
  interventionId: string;
  category: InterventionCategory;
  action: CalibrationAction;
  intentText: string;
  note?: string;
}

/* =========================================================================
   2. FIT × PATH × TIMING (0–27) + PLAYBOOK CARDS + IMMUTABLE LEDGER
   ========================================================================= */

export interface FactorScore {
  score: 0 | 1 | 2 | 3;
  label: string;
  evidence: string;
}

export interface FitPathTimingScore {
  fit: FactorScore;
  path: FactorScore;
  timing: FactorScore;
  product: number; // 0..27
  maxProduct: 27;
  rankScore?: number; // 0..1000 continuous ranking score driven by want/avoid/approach
  tier: 'high_conviction' | 'selective' | 'hold';
  bottleneck: 'fit' | 'path' | 'timing' | 'none';
}

export type PlaybookChannel = 'email' | 'x' | 'linkedin' | 'warm_intro';

export interface PlaybookCard {
  id: string;
  candidateKey: string;
  rank: number;
  title: string;
  angle: string;
  channel: PlaybookChannel;
  probabilityLow: number | null;
  probabilityHigh: number | null;
  probabilityMid: number | null;
  basisCount: number;
  isTooUncertain: boolean;
  probabilityDisplay: string;
  expectedValueScore: number;
  expectedValueLabel: string;
  downside: string;
  firstMessageSkeleton: string;
  checkInDate: string;
  rationale: string;
}

export type OutcomeStage =
  | 'met'
  | 'second_meeting'
  | 'written_intent'
  | 'wired'
  | 'no_response'
  | 'declined';

export type OutcomeReason = 'price' | 'trust' | 'timing' | 'other';

export type ResponderType = 'human' | 'their_ai';

export interface LockedBetOutcome {
  stage: OutcomeStage;
  reason?: OutcomeReason;
  responderType: ResponderType;
  note?: string;
  recordedAt: string;
}

export interface LockedBet {
  id: string;
  candidateKey: string;
  candidateName: string;
  candidateRole: string;
  candidateOrg: string;
  intent: string;
  playbookId: string;
  playbookTitle: string;
  channel: PlaybookChannel;
  fitPathTiming: FitPathTimingScore;
  /** Immutable probability snapshot captured at lock time */
  lockedProbabilityLow: number | null;
  lockedProbabilityHigh: number | null;
  lockedProbabilityMid: number | null;
  lockedProbabilityDisplay: string;
  lockedBasisCount: number;
  lockedExpectedValueLabel: string;
  lockedDownside: string;
  firstMessageSkeleton: string;
  checkInDate: string;
  lockedAt: string;
  outcome?: LockedBetOutcome;
}

export interface LedgerCalibrationMetrics {
  totalBets: number;
  settledBets: number;
  positiveOutcomes: number;
  hitRatePct: number | null;
  avgPredictedMidPct: number | null;
  calibrationGapPct: number | null;
  humanResponseCount: number;
  theirAiResponseCount: number;
}

export interface FetchPlaybooksInput {
  intent: string;
  candidate: HuntedCandidate;
  preMatch?: TwinPreMatchResult;
  intentCriteria?: IntentCriteria;
  twinName?: string;
  inviterName?: string;
  byokConfig?: Partial<ByokLlmConfig>;
}

export interface FetchPlaybooksResult {
  ok: boolean;
  fitPathTiming: FitPathTimingScore;
  playbooks: PlaybookCard[];
  source: 'api' | 'local';
}

export interface LockBetInput {
  intent: string;
  candidate: HuntedCandidate;
  playbook: PlaybookCard;
  fitPathTiming: FitPathTimingScore;
}

export interface SettleBetOutcomeInput {
  betId: string;
  stage: OutcomeStage;
  reason?: OutcomeReason;
  responderType: ResponderType;
  note?: string;
}

/* =========================================================================
   3. APPROVED MATERIALS + INVITE-ONLY RECEPTION LINK + GUARDRAIL
   ========================================================================= */

export type ApprovedMaterialCategory = 'bio' | 'traction' | 'offer' | 'faq' | 'boundary';

export interface ApprovedMaterialItem {
  id: string;
  title: string;
  category: ApprovedMaterialCategory;
  content: string;
  enabled: boolean;
  updatedAt: string;
}

export type ReceptionCounterpartyDecision = 'pending' | 'accepted' | 'declined';

export interface ReceptionLink {
  id: string;
  token: string;
  url: string;
  candidateKey: string;
  candidateName: string;
  candidateOrg: string;
  intent: string;
  ownerName?: string;
  betId?: string;
  status: 'active' | 'revoked';
  createdAt: string;
  revokedAt?: string;
  expiresAt: string;
  approvedMaterialIds: string[];
  escalationsCount: number;
  matchScore?: number;
  sharedHighlights?: string[];
  counterpartyDecision?: ReceptionCounterpartyDecision;
  counterpartyRespondedAt?: string;
  ccIntroSubject?: string;
  ccIntroBody?: string;
  ccIntroStatus?: string;
}

export type ReceptionRedLineKind =
  | 'valuation_terms'
  | 'commitment_promise'
  | 'unapproved_claim'
  | 'revoked_link';

export interface ReceptionTwinAnswer {
  ok: boolean;
  reply: string;
  escalatedToOwner: boolean;
  redLineTriggered?: ReceptionRedLineKind;
  citedMaterialTitles: string[];
  ownerAlertSummary?: string;
  answeredAt: string;
}

export interface CreateReceptionLinkInput {
  candidate: HuntedCandidate;
  intent: string;
  betId?: string;
  approvedMaterials?: ApprovedMaterialItem[];
  ownerName?: string;
  twinName?: string;
  matchScore?: number;
  sharedHighlights?: string[];
}

export interface AskReceptionTwinInput {
  link: ReceptionLink;
  question: string;
  approvedMaterials: ApprovedMaterialItem[];
  ownerName?: string;
  twinName?: string;
}

/* =========================================================================
   INTERNAL HELPERS
   ========================================================================= */

const UNCERTAIN_LABEL = 'Too uncertain — your call';

function nowIso(): string {
  return new Date().toISOString();
}

function addDaysDateString(days: number): string {
  const dt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeShortId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}_${ts}${rand}`;
}

function clampFactor(n: number): 0 | 1 | 2 | 3 {
  if (n >= 3) return 3;
  if (n >= 2) return 2;
  if (n >= 1) return 1;
  return 0;
}

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const tok = getSessionBearerToken();
  if (tok) {
    headers.Authorization = `Bearer ${tok}`;
  }
  return headers;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init: RequestInit,
  timeoutMs = 5500,
): Promise<T | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        ...buildAuthHeaders(),
        ...(init.headers || {}),
      },
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sanitizePeopleFindingGoal(raw?: string): string {
  const text = (raw || '').trim();
  if (!text) return 'Profitable AI SaaS founders & technical seed investors';
  // Keep copy 100% pure people-finding for iOS App Store compliance
  if (/\b(crypto|token|exchange|wallet|defi|web3|blockchain|nft|swap|underwrite\s+bids)\b/i.test(text)) {
    return 'Profitable AI SaaS founders & technical seed investors';
  }
  return text;
}

function inferDomainProfile(rawInput: string) {
  const q = rawInput.toLowerCase();
  if (/(investor|angel|seed|vc|partner|fund|raise|capital)/.test(q)) {
    return {
      objective: 'Book 2–3 high-conviction partner conversations with technical investors who lead at your stage.',
      archetype: 'Technical Seed / Series A Investor & Former Operator',
      proofExample: '1-page traction memo with customer retention proof',
      windowHint: 'right after a recent portfolio announcement or thesis post',
      refinedSuffix: 'technical seed investor active thesis lead',
    };
  }
  if (/(cto|engineer|founding|architect|webrtc|voice|infra|developer)/.test(q)) {
    return {
      objective: 'Identify a hands-on technical leader who ships production systems and wants ownership.',
      archetype: 'Founding Systems Engineer / Staff Architect',
      proofExample: 'live architecture note or latency benchmark demo',
      windowHint: 'between major release cycles or after open-source repo activity',
      refinedSuffix: 'founding engineer systems architecture open source',
    };
  }
  if (/(buyer|enterprise|vp|customer|design partner|sales|head of)/.test(q)) {
    return {
      objective: 'Land a scoped 30-day design-partner pilot with a budget-owning operator.',
      archetype: 'VP Engineering / Head of Product evaluating AI workflows',
      proofExample: '2-minute recorded workflow teardown tailored to their stack',
      windowHint: 'during quarterly tooling review before annual budget lock',
      refinedSuffix: 'VP engineering design partner enterprise AI workflow',
    };
  }
  return {
    objective: 'Start a peer-level conversation with founders and operators solving an adjacent bottleneck.',
    archetype: 'Profitable AI SaaS Founder / Hands-On Operator',
    proofExample: 'one concrete benchmark or customer lesson from your own product',
    windowHint: 'within 48 hours of a public launch, essay, or product update',
    refinedSuffix: 'AI SaaS founder operator active builder',
  };
}

function buildLocalInterventions(input: FetchInterventionsInput): {
  intentCard: IntentCard;
  interventions: InterventionPoint[];
} {
  const cleanRaw = sanitizePeopleFindingGoal(input.rawInput || input.currentGoal);
  const profile = inferDomainProfile(cleanRaw);
  const shortTopic = smartClip(cleanRaw, 66);

  const intentCard: IntentCard = {
    id: makeShortId('intent'),
    rawInput: cleanRaw,
    guessedObjective: profile.objective,
    targetArchetype: profile.archetype,
    recommendedQuery: `${cleanRaw} ${profile.refinedSuffix}`.trim(),
    confidence: cleanRaw.length >= 24 ? 'high' : 'medium',
    assumptions: [
      'You prefer 3 high-conviction replies over 50 cold touches.',
      'You want an explicit warm angle before anyone is notified.',
    ],
    generatedAt: nowIso(),
  };

  const allPoints: InterventionPoint[] = [
    {
      id: makeShortId('intv_person'),
      category: 'change_person',
      categoryLabel: INTERVENTION_CATEGORY_META.change_person.label,
      title: 'Narrow from broad titles to recent-shipping operators',
      whereToMove: `Filter "${shortTopic}" down to 3 people who shipped or published on this exact problem in the last 90 days.`,
      whatChanges: 'Reply rates typically double because your note lands on an active priority instead of an archived bio.',
      cost: 'You cut the raw candidate pool by ~70% and skip famous names who rarely answer cold.',
      wrongIf: 'You only need broad market mapping rather than 2–3 real conversations this week.',
      refinedQueryDelta: 'active builder recent shipping',
      suggestedPatch: {
        want: `${profile.archetype} actively shipping in the last 90 days`,
        approach: 'Prioritize active builders with recent public shipping signals over broad titles.',
        queryDelta: 'active builder recent shipping',
      },
      trialEligible: true,
    },
    {
      id: makeShortId('intv_order'),
      category: 'change_order',
      categoryLabel: INTERVENTION_CATEGORY_META.change_order.label,
      title: 'Sequence a peer intro before direct cold outreach',
      whereToMove: 'Reach the most responsive adjacent operator first and use a 2-sentence mutual context bridge into your top target.',
      whatChanges: 'Trust shifts from stranger screening to peer referral before the first call is even requested.',
      cost: 'Adds 3–4 days of sequencing time compared to emailing your top target today.',
      wrongIf: 'You have an urgent deadline this week and already hold a strong direct signal.',
      refinedQueryDelta: 'mutual community warm path',
      suggestedPatch: {
        approach: 'Start with the warmest reachable peer path (X, LinkedIn, or direct email) before cold touches.',
        queryDelta: 'mutual community warm path',
      },
      trialEligible: true,
    },
    {
      id: makeShortId('intv_timing'),
      category: 'change_timing',
      categoryLabel: INTERVENTION_CATEGORY_META.change_timing.label,
      title: 'Anchor outreach to a live trigger window',
      whereToMove: `Prioritize matches showing activity ${profile.windowHint}.`,
      whatChanges: 'Your message reads as timely signal rather than generic outbound noise.',
      cost: 'Some dream targets with quiet public feeds will be held for a later wave.',
      wrongIf: 'Your ideal counterparty operates stealthily with zero public footprint.',
      refinedQueryDelta: 'recent launch active 2026',
      suggestedPatch: {
        approach: `Anchor outreach to a live trigger window (${profile.windowHint}).`,
        queryDelta: 'recent launch active 2026',
      },
      trialEligible: true,
    },
    {
      id: makeShortId('intv_story'),
      category: 'change_story',
      categoryLabel: INTERVENTION_CATEGORY_META.change_story.label,
      title: 'Lead with a specific question, not a broad pitch',
      whereToMove: 'Open with one concrete observation about their work and ask a 10-minute binary question.',
      whatChanges: 'Removes pitch-defense reflex and makes it effortless for a busy operator to reply on mobile.',
      cost: 'You delay sharing your full story until they opt in to the second exchange.',
      wrongIf: 'The recipient explicitly invited full pitch decks or formal proposals.',
      refinedQueryDelta: 'technical operator direct Q&A',
      suggestedPatch: {
        approach: 'Lead with one specific observation and a 10-minute binary question instead of a pitch.',
        queryDelta: 'technical operator direct Q&A',
      },
      trialEligible: true,
    },
    {
      id: makeShortId('intv_terms'),
      category: 'change_terms',
      categoryLabel: INTERVENTION_CATEGORY_META.change_terms.label,
      title: 'Right-size the first ask to a 12-minute sanity check',
      whereToMove: 'Ask for a 12-minute async voice note or quick fit check instead of a 45-minute exploratory meeting.',
      whatChanges: 'Lowers calendar friction so senior decision-makers say yes without delegating you away.',
      cost: 'You must earn the deeper follow-up call through sharpness in the first 12 minutes.',
      wrongIf: 'You already have a warm referral who pre-booked a full working session.',
      refinedQueryDelta: 'high-conviction quick intro',
      suggestedPatch: {
        approach: 'Right-size the first ask to a 12-minute sanity check to remove calendar friction.',
        queryDelta: 'high-conviction quick intro',
      },
      trialEligible: true,
      isFarDirection: true,
    },
    {
      id: makeShortId('intv_give'),
      category: 'give_first',
      categoryLabel: INTERVENTION_CATEGORY_META.give_first.label,
      title: 'Attach one verifiable proof artifact upfront',
      whereToMove: `Pair your opener with a single ${profile.proofExample} inside your Approved Materials.`,
      whatChanges: 'Converts skepticism into concrete curiosity within 15 seconds of reading.',
      cost: 'Takes 5 minutes to approve a crisp, non-sensitive proof snippet before outreach.',
      wrongIf: 'Your project is strictly confidential and cannot share any public artifact yet.',
      refinedQueryDelta: 'evidence driven operator',
      suggestedPatch: {
        approach: `Lead with one concrete ${profile.proofExample} upfront.`,
        queryDelta: 'evidence driven operator',
      },
      trialEligible: true,
    },
    {
      id: makeShortId('intv_goal'),
      category: 'change_goal',
      categoryLabel: INTERVENTION_CATEGORY_META.change_goal.label,
      title: 'Test a design-partner conversation before a hard close',
      whereToMove: 'Reframe the goal from immediate commitment to a 2-week advisory feedback loop with 3 sharp peers.',
      whatChanges: 'Unlocks candid objections and real introductions that a direct pitch would never surface.',
      cost: 'Takes one extra conversation cycle before asking for formal commitment.',
      wrongIf: 'You already have strong inbound pull and only need final decision calls.',
      refinedQueryDelta: 'design partner advisor founder',
      suggestedPatch: {
        approach: 'Reframe the ask as a 2-week advisory or design-partner feedback loop.',
        queryDelta: 'design partner advisor founder',
      },
      trialEligible: true,
    },
  ];

  const excluded = new Set(input.excludedCategories || []);
  const filtered = allPoints.filter(p => !excluded.has(p.category));
  return {
    intentCard,
    interventions: filtered.length > 0 ? filtered : allPoints,
  };
}

function parseSuggestedPatch(
  rawPatch: unknown,
  rawDelta: unknown,
): { refinedQueryDelta?: string; suggestedPatch?: SuggestedInterventionPatch } {
  const deltaFromField =
    typeof rawDelta === 'string' && rawDelta.trim() ? rawDelta.trim() : undefined;

  if (typeof rawPatch === 'string' && rawPatch.trim()) {
    const clean = rawPatch.trim();
    return {
      refinedQueryDelta: deltaFromField || clean,
      suggestedPatch: { approach: clean, queryDelta: deltaFromField || clean },
    };
  }

  if (rawPatch && typeof rawPatch === 'object' && !Array.isArray(rawPatch)) {
    const obj = rawPatch as Record<string, unknown>;
    const pickStr = (...keys: string[]): string | undefined => {
      for (const k of keys) {
        const v = obj[k];
        if (typeof v === 'string' && v.trim()) return v.trim();
        if (Array.isArray(v)) {
          const joined = v
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .join(', ')
            .trim();
          if (joined) return joined;
        }
      }
      return undefined;
    };

    const want = pickStr('want', 'looking_for', 'lookingFor', 'target', 'target_persona', 'targetPersona');
    const avoid = pickStr('avoid', 'avoiding', 'exclude', 'exclusions');
    const approach = pickStr('approach', 'strategy', 'framing', 'angle', 'note', 'summary', 'text');
    const queryDelta =
      pickStr('query_delta', 'queryDelta', 'refined_query_delta', 'refinedQueryDelta', 'query', 'keywords') ||
      deltaFromField ||
      [want, approach].filter(Boolean).join(' ').trim() ||
      undefined;

    const patch: SuggestedInterventionPatch = {};
    if (want) patch.want = want;
    if (avoid) patch.avoid = avoid;
    if (approach) patch.approach = approach;
    if (queryDelta) patch.queryDelta = queryDelta;

    return {
      refinedQueryDelta: queryDelta,
      suggestedPatch: Object.keys(patch).length > 0 ? patch : undefined,
    };
  }

  return {
    refinedQueryDelta: deltaFromField,
    suggestedPatch: deltaFromField ? { queryDelta: deltaFromField } : undefined,
  };
}

/* =========================================================================
   PUBLIC API — LEAP 1: INTENT & INTERVENTIONS
   ========================================================================= */

export async function fetchInterventionsMobile(
  input: FetchInterventionsInput,
): Promise<FetchInterventionsResult> {
  const baseUrl = getCachedApiBaseUrl();
  const cleanRaw = sanitizePeopleFindingGoal(input.rawInput || input.currentGoal);
  const local = buildLocalInterventions({ ...input, rawInput: cleanRaw });

  if (baseUrl) {
    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/intent/interventions`,
      {
        method: 'POST',
        body: JSON.stringify({
          intent_title: cleanRaw,
          intent: cleanRaw,
          goal: sanitizePeopleFindingGoal(input.currentGoal),
          target_persona: local.intentCard.targetArchetype,
          who_i_am: input.role || 'Founder',
          rejected_categories: input.excludedCategories || [],
          limit: 7,
        }),
      },
      4500,
    );

    if (remote && remote.ok !== false && Array.isArray(remote.interventions)) {
      const mappedPoints: InterventionPoint[] = (remote.interventions as Array<Record<string, unknown>>)
        .map(item => {
          const catRaw = String(item.category || 'change_person') as InterventionCategory;
          const cat: InterventionCategory =
            catRaw in INTERVENTION_CATEGORY_META ? catRaw : 'change_person';
          const parsedPatch = parseSuggestedPatch(
            item.suggested_patch ?? item.suggestedPatch,
            item.refined_query_delta ?? item.refinedQueryDelta,
          );
          return {
            id: String(item.id || makeShortId('intv')),
            category: cat,
            categoryLabel: String(
              item.category_label || item.categoryLabel || INTERVENTION_CATEGORY_META[cat].label,
            ),
            title: String(item.title || INTERVENTION_CATEGORY_META[cat].label),
            whereToMove: String(item.where_to_move || item.whereToMove || ''),
            whatChanges: String(item.what_changes || item.whatChanges || ''),
            cost: String(item.cost || ''),
            wrongIf: String(item.wrong_if || item.wrongIf || ''),
            refinedQueryDelta: parsedPatch.refinedQueryDelta,
            suggestedPatch: parsedPatch.suggestedPatch,
            trialEligible: true,
            isFarDirection: Boolean(item.is_far_direction ?? item.isFarDirection),
          };
        })
        .filter(p => p.whereToMove && p.whatChanges && p.cost && p.wrongIf);

      if (mappedPoints.length > 0) {
        return {
          ok: true,
          intentCard: local.intentCard,
          interventions: mappedPoints,
          source: 'api',
        };
      }
    }
  }

  return {
    ok: true,
    intentCard: local.intentCard,
    interventions: local.interventions,
    source: 'local',
  };
}

export async function saveCalibrationMobile(
  input: SaveCalibrationInput,
): Promise<{ ok: boolean; record: CalibrationRecord; synced: boolean }> {
  const record: CalibrationRecord = {
    id: makeShortId('cal'),
    interventionId: input.interventionId,
    category: input.category,
    action: input.action,
    intentText: input.intentText,
    note: input.note,
    createdAt: nowIso(),
  };

  try {
    const raw = await AsyncStorage.getItem(CALIBRATIONS_STORAGE_KEY);
    let existing: CalibrationRecord[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        existing = parsed.filter(
          (item): item is CalibrationRecord =>
            Boolean(
              item &&
                typeof item === 'object' &&
                !Array.isArray(item) &&
                typeof (item as Record<string, unknown>).id === 'string' &&
                typeof (item as Record<string, unknown>).interventionId === 'string',
            ),
        );
      }
    }
    const next = [record, ...existing].slice(0, 120);
    await AsyncStorage.setItem(CALIBRATIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore local persistence error
  }

  let synced = false;
  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    const verdict = input.action === 'reject' ? 'rejected' : 'accepted';
    const res = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/intent/calibration`,
      {
        method: 'POST',
        body: JSON.stringify({
          intent_id: input.interventionId || 'default',
          verdicts: [
            {
              candidate_key: input.interventionId,
              candidate_name: INTERVENTION_CATEGORY_META[input.category]?.label || input.category,
              verdict,
              reason: input.note || input.action,
            },
          ],
        }),
      },
      3500,
    );
    synced = Boolean(res && res.ok !== false);
  }

  return { ok: true, record, synced };
}

/* =========================================================================
   PUBLIC API — LEAP 2: FIT × PATH × TIMING + PLAYBOOKS + LEDGER
   ========================================================================= */

const CRITERIA_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'who', 'how', 'what', 'that', 'this', 'from', 'into',
  'find', 'need', 'looking', 'people', 'about', 'their', 'your', 'want', 'are', 'you',
  'cold', 'mass', 'blasts', 'blast', 'intros', 'intro', 'generic', 'low', 'context',
  'unvetted', 'wrong', 'non', 'over', 'than', 'more', 'most', 'very', 'just', 'only',
  'some', 'best', 'real', 'good', 'high', 'quick', 'short', 'first', 'last', 'right',
]);

function extractCriteriaTokens(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff+#-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(t => t.length >= 2 && !CRITERIA_STOP_WORDS.has(t));
  return Array.from(new Set(tokens));
}

export function computeFitPathTiming(
  candidate: HuntedCandidate,
  intent: string,
  preMatch?: TwinPreMatchResult,
  intentCriteria?: IntentCriteria,
): FitPathTimingScore {
  const dims = preMatch?.dimensions;
  const baseScore = preMatch?.ok
    ? preMatch.mutualFitScore
    : Math.min(92, Math.max(52, candidate.matchPct || 68));

  const candidateHaystack = [
    candidate.name,
    candidate.role,
    candidate.organization,
    candidate.topicLabel,
    candidate.bio,
    candidate.sourcePlatform,
    ...(candidate.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const wantTokens = extractCriteriaTokens(intentCriteria?.want);
  const avoidTokens = extractCriteriaTokens(intentCriteria?.avoid);
  const approachText = (intentCriteria?.approach || '').toLowerCase();
  const approachTokens = extractCriteriaTokens(intentCriteria?.approach);

  const wantHits = wantTokens.filter(tok => candidateHaystack.includes(tok));
  const avoidHits = avoidTokens.filter(tok => candidateHaystack.includes(tok));
  const approachHits = approachTokens.filter(tok => candidateHaystack.includes(tok));

  // Fit (0–3), boosted by explicit `want` matches and penalized by `avoid` hits
  let fitRaw = dims ? dims.domainFit : baseScore;
  if (wantTokens.length > 0) {
    const wantRatio = wantHits.length / Math.min(wantTokens.length, 5);
    fitRaw += Math.round(wantRatio * 18) - (wantHits.length === 0 ? 6 : 0);
  }
  if (avoidHits.length > 0) {
    fitRaw -= Math.min(36, avoidHits.length * 16);
  }
  if (approachHits.length > 0) {
    fitRaw += Math.min(8, approachHits.length * 3);
  }
  fitRaw = Math.max(10, Math.min(100, fitRaw));

  const fitScore: 0 | 1 | 2 | 3 = clampFactor(
    fitRaw >= 82 ? 3 : fitRaw >= 64 ? 2 : fitRaw >= 42 ? 1 : 0,
  );
  const fitIntentLabel = smartClip(intentCriteria?.want?.trim() || intent, 44);
  const fitEvidence =
    avoidHits.length > 0
      ? `Overlaps with excluded criteria (${avoidHits.slice(0, 2).join(', ')}) — deprioritized in ranking.`
      : wantHits.length > 0
        ? `Matches your criteria (${wantHits.slice(0, 3).join(', ')}) as ${candidate.role}${candidate.organization && candidate.organization !== 'Independent' ? ` at ${candidate.organization}` : ''}.`
        : candidate.role && candidate.organization && candidate.organization !== 'Independent'
          ? `${candidate.role} at ${candidate.organization} aligns directly with "${fitIntentLabel}".`
          : 'Public bio matches core keywords in your target profile.';

  // Path (0–3), responsive to warm/social/direct approach signals
  const hasDirectChannel = Boolean(
    candidate.email || candidate.twitterUrl || candidate.linkedinUrl || candidate.githubUrl,
  );
  let pathRaw = dims ? dims.warmPath : hasDirectChannel ? 74 : 52;
  if (/(warm|peer|mutual|community|bridge|dm|social|x\b|twitter|linkedin|github|direct)/.test(approachText)) {
    let channelBoost = 0;
    if (candidate.twitterUrl && /(x\b|twitter|dm|social|warm|peer)/.test(approachText)) channelBoost += 8;
    if (candidate.linkedinUrl && /(linkedin|warm|peer|mutual|bridge)/.test(approachText)) channelBoost += 6;
    if (candidate.email && /(direct|email|12-min|quick|proof|note)/.test(approachText)) channelBoost += 7;
    if (candidate.githubUrl && /(github|technical|open|shipping|builder|code)/.test(approachText)) channelBoost += 9;
    pathRaw += channelBoost;
  }
  pathRaw = Math.max(10, Math.min(100, pathRaw));

  const pathScore: 0 | 1 | 2 | 3 = clampFactor(
    pathRaw >= 80 && hasDirectChannel ? 3 : pathRaw >= 60 || hasDirectChannel ? 2 : 1,
  );
  const pathEvidence = candidate.email
    ? `Direct email + ${candidate.sourcePlatform} profile available for 1-hop reach.`
    : candidate.twitterUrl
      ? `Active public handle (${candidate.handle || 'X'}) enables contextual DM bridge.`
      : candidate.linkedinUrl
        ? `Public LinkedIn footprint at ${candidate.organization || 'their org'} for warm-path intro.`
        : 'Open-web profile found; warm mutual bridge recommended before direct cold touch.';

  // Timing (0–3), responsive to live shipping / launch / proof / advisory approach signals
  let timingRaw = dims ? dims.dealUrgency : baseScore >= 78 ? 76 : 62;
  const hasLiveSignal =
    candidate.sourcePlatform === 'GitHub Live' ||
    candidate.sourcePlatform === 'Reddit Live' ||
    /\b(shipping|launching|launched|building|active|2025|2026|hiring|raising|seed|arr|growing)\b/.test(
      candidateHaystack,
    );
  if (/(recent|shipping|launch|live|trigger|window|90 days|active|builder)/.test(approachText)) {
    timingRaw += hasLiveSignal ? 12 : -5;
  }
  if (/(design[- ]?partner|advisory|feedback|proof|benchmark|question|12-min|10-min)/.test(approachText)) {
    if (/\b(founder|ceo|cto|vp|head|partner|operator|builder)\b/.test(candidateHaystack)) {
      timingRaw += 6;
    }
  }
  timingRaw = Math.max(10, Math.min(100, timingRaw));

  const timingScore: 0 | 1 | 2 | 3 = clampFactor(
    timingRaw >= 82 ? 3 : timingRaw >= 62 ? 2 : timingRaw >= 40 ? 1 : 0,
  );
  const timingEvidence =
    candidate.sourcePlatform === 'GitHub Live' || candidate.sourcePlatform === 'Reddit Live'
      ? `Recent public activity on ${candidate.sourcePlatform} signals an open feedback window.`
      : preMatch?.ok && preMatch.mutualFitScore >= 80
        ? `High rehearsal urgency (${timingRaw}/100) — current priorities overlap now.`
        : 'Moderate public timing signal; lead with a low-friction 12-minute check.';

  const product = fitScore * pathScore * timingScore;
  // Continuous 0..1000 rankScore ensures live edits to want/avoid/approach visibly re-rank candidates
  const rankScore = Math.max(
    0,
    Math.min(
      1000,
      Math.round(
        product * 22 +
          fitRaw * 2.4 +
          pathRaw * 1.1 +
          timingRaw * 1.1 +
          wantHits.length * 14 -
          avoidHits.length * 95,
      ),
    ),
  );
  const tier: FitPathTimingScore['tier'] =
    product >= 18 ? 'high_conviction' : product >= 8 ? 'selective' : 'hold';

  const minVal = Math.min(fitScore, pathScore, timingScore);
  const bottleneck: FitPathTimingScore['bottleneck'] =
    minVal === 3
      ? 'none'
      : fitScore === minVal
        ? 'fit'
        : pathScore === minVal
          ? 'path'
          : 'timing';

  return {
    fit: { score: fitScore, label: 'Fit', evidence: fitEvidence },
    path: { score: pathScore, label: 'Path', evidence: pathEvidence },
    timing: { score: timingScore, label: 'Timing', evidence: timingEvidence },
    product,
    maxProduct: 27,
    rankScore,
    tier,
    bottleneck,
  };
}

function buildLocalPlaybooks(
  input: FetchPlaybooksInput,
  fpt: FitPathTimingScore,
): PlaybookCard[] {
  const { candidate, intent, preMatch } = input;
  const firstName = candidate.name.split(/\s+/)[0] || candidate.name;
  const inviter = input.inviterName || 'Founder';
  const org =
    candidate.organization && candidate.organization !== 'Independent'
      ? candidate.organization
      : 'your team';
  const shortIntent = smartClip(intent, 72);

  const ratio = fpt.product / 27;
  const directLow = Math.max(14, Math.min(48, Math.round(16 + ratio * 28)));
  const directHigh = Math.min(68, directLow + 14);
  const directMid = Math.round((directLow + directHigh) / 2);

  const warmLow = Math.max(24, Math.min(62, Math.round(24 + ratio * 34)));
  const warmHigh = Math.min(78, warmLow + 15);
  const warmMid = Math.round((warmLow + warmHigh) / 2);

  const socialLow = Math.max(12, Math.min(44, Math.round(14 + ratio * 24)));
  const socialHigh = Math.min(60, socialLow + 13);
  const socialMid = Math.round((socialLow + socialHigh) / 2);

  const bestChannel: PlaybookChannel =
    preMatch?.recommendedChannel === 'x'
      ? 'x'
      : preMatch?.recommendedChannel === 'linkedin'
        ? 'linkedin'
        : 'email';

  const card1: PlaybookCard = {
    id: makeShortId('pb_warm'),
    candidateKey: candidate.key,
    rank: 1,
    title: 'Proof-First 12-Min Peer Exchange',
    angle: 'Lead with one concrete observation + approved proof note, asking for a quick binary sanity check.',
    channel: bestChannel,
    probabilityLow: directLow,
    probabilityHigh: directHigh,
    probabilityMid: directMid,
    basisCount: 11,
    isTooUncertain: false,
    probabilityDisplay: `${directLow}%–${directHigh}%`,
    expectedValueScore: Math.min(96, Math.round(62 + ratio * 32)),
    expectedValueLabel: 'High EV · Fast direct signal within 48h',
    downside: 'If the proof anchor feels generic, the thread goes cold for 30+ days.',
    firstMessageSkeleton: `Hi ${firstName} — noticed your work on ${org}'s ${candidate.role.toLowerCase()} direction. I'm exploring ${shortIntent} and put together a 1-page note on what we've learned so far.\n\nWorth a 12-minute sanity check this week, or not a priority right now?\n\n— ${inviter}`,
    checkInDate: addDaysDateString(5),
    rationale: `Best immediate route given Fit ${fpt.fit.score}/3 × Path ${fpt.path.score}/3 × Timing ${fpt.timing.score}/3.`,
  };

  const card2: PlaybookCard = {
    id: makeShortId('pb_bridge'),
    candidateKey: candidate.key,
    rank: 2,
    title: 'Double Opt-In Reception Link Bridge',
    angle: 'Send a 1-person invite-only Reception Link so they can inspect approved materials async before booking.',
    channel: 'warm_intro',
    probabilityLow: warmLow,
    probabilityHigh: warmHigh,
    probabilityMid: warmMid,
    basisCount: 7,
    isTooUncertain: false,
    probabilityDisplay: `${warmLow}%–${warmHigh}%`,
    expectedValueScore: Math.min(98, Math.round(68 + ratio * 28)),
    expectedValueLabel: 'Highest EV · Zero calendar friction + self-qualified reply',
    downside: 'Requires keeping your Approved Materials sharp; vague notes reduce conversion.',
    firstMessageSkeleton: `Hi ${firstName} — rather than pitching blind, I set up a private 1-person brief for you around ${shortIntent} (you can skim or ask my Reception Twin any quick context question in 60s).\n\nIf it clicks, happy to jump on a 15-min call next week.\n\n— ${inviter}`,
    checkInDate: addDaysDateString(7),
    rationale: 'Preserves status and lets busy operators qualify fit on their own clock.',
  };

  const card3: PlaybookCard = {
    id: makeShortId('pb_social'),
    candidateKey: candidate.key,
    rank: 3,
    title: 'Public Signal Reply → Short DM',
    angle: 'Reference a recent public post or repo commit first, then follow up with a 2-line DM.',
    channel: candidate.twitterUrl ? 'x' : 'linkedin',
    probabilityLow: socialLow,
    probabilityHigh: socialHigh,
    probabilityMid: socialMid,
    basisCount: 5,
    isTooUncertain: false,
    probabilityDisplay: `${socialLow}%–${socialHigh}%`,
    expectedValueScore: Math.min(89, Math.round(54 + ratio * 28)),
    expectedValueLabel: 'Solid EV · Low reputational cost, warm context',
    downside: 'Takes 2–3 days of light public engagement before the DM lands.',
    firstMessageSkeleton: `Hey ${firstName} — appreciated your recent note at ${org}. Working closely on ${shortIntent} and had one specific question on how you're thinking about it. Open to a quick exchange here?`,
    checkInDate: addDaysDateString(6),
    rationale: 'Reduces cold-open friction when direct email deliverability is uncertain.',
  };

  // Card 4: Honest low-basis exploratory move (basisCount < 3 -> "Too uncertain — your call")
  const card4: PlaybookCard = {
    id: makeShortId('pb_bold'),
    candidateKey: candidate.key,
    rank: 4,
    title: 'Contrarian Working-Session Invite',
    angle: 'Skip small talk and propose a 20-minute teardown on a hard problem they openly care about.',
    channel: 'email',
    probabilityLow: null,
    probabilityHigh: null,
    probabilityMid: null,
    basisCount: 2,
    isTooUncertain: true,
    probabilityDisplay: UNCERTAIN_LABEL,
    expectedValueScore: Math.min(91, Math.round(58 + ratio * 26)),
    expectedValueLabel: 'Asymmetric EV · High upside if thesis resonates, sparse comps (n=2)',
    downside: 'Polarizing if your teardown misses their real bottleneck; only 2 comparable past runs.',
    firstMessageSkeleton: `${firstName} — I mapped 3 bottlenecks we keep hitting on ${shortIntent} that overlap directly with ${org}. Happy to share the raw notes in a 20-min working session if useful—no deck, just notes.\n\n— ${inviter}`,
    checkInDate: addDaysDateString(10),
    rationale: 'Fewer than 3 historical comparables exist — LokaChat refuses to fabricate a false probability.',
  };

  return [card2, card1, card3, card4];
}

function parseProbabilityRange(rawRange: unknown): { low: number | null; high: number | null } {
  if (Array.isArray(rawRange) && rawRange.length >= 2) {
    const a = Number(rawRange[0]);
    const b = Number(rawRange[1]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      const low = a <= 1 && b <= 1 ? Math.round(a * 100) : Math.round(a);
      const high = a <= 1 && b <= 1 ? Math.round(b * 100) : Math.round(b);
      return { low: Math.min(low, high), high: Math.max(low, high) };
    }
  }
  if (rawRange && typeof rawRange === 'object' && !Array.isArray(rawRange)) {
    const obj = rawRange as Record<string, unknown>;
    const a = Number(obj.low ?? obj.min ?? obj.from);
    const b = Number(obj.high ?? obj.max ?? obj.to);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      const low = a <= 1 && b <= 1 ? Math.round(a * 100) : Math.round(a);
      const high = a <= 1 && b <= 1 ? Math.round(b * 100) : Math.round(b);
      return { low: Math.min(low, high), high: Math.max(low, high) };
    }
  }
  if (typeof rawRange === 'string') {
    const m = rawRange.match(/(\d{1,3})\s*%?\s*[–—\-~to]+\s*(\d{1,3})\s*%?/i);
    if (m) {
      const low = Number(m[1]);
      const high = Number(m[2]);
      if (Number.isFinite(low) && Number.isFinite(high)) {
        return { low: Math.min(low, high), high: Math.max(low, high) };
      }
    }
  }
  return { low: null, high: null };
}

export async function fetchPlaybooksMobile(
  input: FetchPlaybooksInput,
): Promise<FetchPlaybooksResult> {
  const localFpt = computeFitPathTiming(
    input.candidate,
    input.intent,
    input.preMatch,
    input.intentCriteria,
  );
  const baseUrl = getCachedApiBaseUrl();

  if (baseUrl) {
    const sources: string[] = [];
    if (input.candidate.sourcePlatform) sources.push(input.candidate.sourcePlatform);
    if (input.candidate.linkedinUrl) sources.push('linkedin');
    if (input.candidate.twitterUrl) sources.push('x');
    if (input.candidate.githubUrl) sources.push('github');

    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/ledger/playbooks`,
      {
        method: 'POST',
        body: JSON.stringify({
          intent_title: input.intent,
          candidate_key: input.candidate.key,
          candidate_name: input.candidate.name,
          candidate_org: input.candidate.organization,
          candidate_role: input.candidate.role,
          candidate_bio: input.candidate.bio,
          sources: sources.length > 0 ? sources : ['open_web'],
          fit_score: localFpt.fit.score,
          path_score: localFpt.path.score,
          timing_score: localFpt.timing.score,
          fit_evidence: localFpt.fit.evidence,
          path_evidence: localFpt.path.evidence,
          timing_evidence: localFpt.timing.evidence,
        }),
      },
      5000,
    );

    if (remote && remote.ok !== false && Array.isArray(remote.playbooks)) {
      const rawFpt = (remote.fit_path_timing || remote.fitPathTiming) as
        | Record<string, unknown>
        | undefined;
      let mappedFpt = localFpt;
      if (rawFpt && typeof rawFpt === 'object') {
        const fitScore = clampFactor(Number(rawFpt.fit_score ?? (rawFpt.fit as Record<string, unknown> | undefined)?.score ?? localFpt.fit.score));
        const pathScore = clampFactor(Number(rawFpt.path_score ?? (rawFpt.path as Record<string, unknown> | undefined)?.score ?? localFpt.path.score));
        const timingScore = clampFactor(Number(rawFpt.timing_score ?? (rawFpt.timing as Record<string, unknown> | undefined)?.score ?? localFpt.timing.score));
        const product = fitScore * pathScore * timingScore;
        mappedFpt = {
          fit: {
            score: fitScore,
            label: 'Fit',
            evidence: String(rawFpt.fit_evidence || (rawFpt.fit as Record<string, unknown> | undefined)?.evidence || localFpt.fit.evidence),
          },
          path: {
            score: pathScore,
            label: 'Path',
            evidence: String(rawFpt.path_evidence || (rawFpt.path as Record<string, unknown> | undefined)?.evidence || localFpt.path.evidence),
          },
          timing: {
            score: timingScore,
            label: 'Timing',
            evidence: String(rawFpt.timing_evidence || (rawFpt.timing as Record<string, unknown> | undefined)?.evidence || localFpt.timing.evidence),
          },
          product,
          maxProduct: 27,
          tier: product >= 18 ? 'high_conviction' : product >= 8 ? 'selective' : 'hold',
          bottleneck: localFpt.bottleneck,
        };
      }

      const basisGlobal = Number(remote.outcomes_basis_count ?? 0);
      const mappedPlaybooks: PlaybookCard[] = (remote.playbooks as Array<Record<string, unknown>>).map(
        (pb, idx) => {
          const basis = Number(pb.outcomes_basis_count ?? pb.basis_count ?? pb.basisCount ?? basisGlobal);
          const uncertain =
            basis < 3 ||
            Boolean(pb.uncertain_label) ||
            Boolean(pb.is_too_uncertain ?? pb.isTooUncertain);
          const parsedRange = parseProbabilityRange(pb.probability_range ?? pb.probabilityRange);
          const rawLow = pb.probability_low ?? pb.prob_low ?? pb.probabilityLow ?? parsedRange.low;
          const rawHigh = pb.probability_high ?? pb.prob_high ?? pb.probabilityHigh ?? parsedRange.high;
          const pLow = uncertain
            ? null
            : rawLow !== null && rawLow !== undefined && Number.isFinite(Number(rawLow))
              ? Math.round(Number(rawLow))
              : 25;
          const pHigh = uncertain
            ? null
            : rawHigh !== null && rawHigh !== undefined && Number.isFinite(Number(rawHigh))
              ? Math.round(Number(rawHigh))
              : 40;
          const pMid =
            pLow !== null && pHigh !== null
              ? Math.round((pLow + pHigh) / 2)
              : typeof pb.probability_pct === 'number' && !uncertain
                ? pb.probability_pct
                : null;
          const chRaw = String(pb.channel || 'email').toLowerCase();
          const channel: PlaybookChannel =
            chRaw === 'x' || chRaw === 'linkedin' || chRaw === 'warm_intro' ? chRaw : 'email';
          return {
            id: String(pb.id || pb.playbook_id || makeShortId('pb')),
            candidateKey: input.candidate.key,
            rank: Number(pb.rank ?? idx + 1),
            title: String(pb.title || pb.strategy_name || `Strategy ${idx + 1}`),
            angle: String(pb.angle || pb.summary || ''),
            channel,
            probabilityLow: pLow,
            probabilityHigh: pHigh,
            probabilityMid: pMid,
            basisCount: basis,
            isTooUncertain: uncertain,
            probabilityDisplay: uncertain
              ? UNCERTAIN_LABEL
              : String(
                  pb.probability_display ||
                    pb.probabilityDisplay ||
                    (typeof pb.probability_range === 'string' && pb.probability_range.trim()
                      ? pb.probability_range.trim()
                      : pLow !== null && pHigh !== null
                        ? `${pLow}%–${pHigh}%`
                        : `${pMid ?? 30}%`),
                ),
            expectedValueScore: Number(pb.expected_value_score ?? pb.expectedValueScore ?? pb.probability_pct ?? 70),
            expectedValueLabel: String(
              pb.expected_value_label ||
                pb.expectedValueLabel ||
                pb.upside ||
                'High-conviction peer conversation',
            ),
            downside: String(pb.downside || pb.risk || 'Low reply rate if timing is misaligned.'),
            firstMessageSkeleton: String(
              pb.first_message_skeleton ||
                pb.firstMessageSkeleton ||
                pb.first_message ||
                '',
            ),
            checkInDate: String(pb.check_in_date || pb.checkInDate || addDaysDateString(7)),
            rationale: String(pb.rationale || pb.why_this_works || ''),
          };
        },
      );

      if (mappedPlaybooks.length > 0 && mappedPlaybooks.every(p => p.firstMessageSkeleton)) {
        return {
          ok: true,
          fitPathTiming: mappedFpt,
          playbooks: mappedPlaybooks,
          source: 'api',
        };
      }
    }
  }

  return {
    ok: true,
    fitPathTiming: localFpt,
    playbooks: buildLocalPlaybooks(input, localFpt),
    source: 'local',
  };
}

export function computeLedgerMetrics(bets: LockedBet[]): LedgerCalibrationMetrics {
  const settled = bets.filter(b => Boolean(b.outcome));
  const positiveStages: OutcomeStage[] = ['met', 'second_meeting', 'written_intent', 'wired'];
  const positives = settled.filter(b => b.outcome && positiveStages.includes(b.outcome.stage));

  const hitRatePct =
    settled.length > 0 ? Math.round((positives.length / settled.length) * 100) : null;

  const predictedValues = settled
    .map(b => b.lockedProbabilityMid)
    .filter((v): v is number => typeof v === 'number');
  const avgPredictedMidPct =
    predictedValues.length > 0
      ? Math.round(predictedValues.reduce((acc, v) => acc + v, 0) / predictedValues.length)
      : null;

  const calibrationGapPct =
    hitRatePct !== null && avgPredictedMidPct !== null
      ? hitRatePct - avgPredictedMidPct
      : null;

  let humanResponseCount = 0;
  let theirAiResponseCount = 0;
  for (const b of settled) {
    if (b.outcome?.responderType === 'human') humanResponseCount += 1;
    else if (b.outcome?.responderType === 'their_ai') theirAiResponseCount += 1;
  }

  return {
    totalBets: bets.length,
    settledBets: settled.length,
    positiveOutcomes: positives.length,
    hitRatePct,
    avgPredictedMidPct,
    calibrationGapPct,
    humanResponseCount,
    theirAiResponseCount,
  };
}

const VALID_PLAYBOOK_CHANNELS: ReadonlySet<string> = new Set([
  'email',
  'x',
  'linkedin',
  'warm_intro',
]);
const VALID_OUTCOME_STAGES: ReadonlySet<string> = new Set([
  'met',
  'second_meeting',
  'written_intent',
  'wired',
  'no_response',
  'declined',
]);
const VALID_OUTCOME_REASONS: ReadonlySet<string> = new Set(['price', 'trust', 'timing', 'other']);
const VALID_MATERIAL_CATEGORIES: ReadonlySet<string> = new Set([
  'bio',
  'traction',
  'offer',
  'faq',
  'boundary',
]);

function sanitizeFactorScore(raw: unknown, label: string): FactorScore {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  return {
    score: clampFactor(Number(o.score ?? 2)),
    label: typeof o.label === 'string' && o.label.trim() ? o.label : label,
    evidence: typeof o.evidence === 'string' ? o.evidence : '',
  };
}

function sanitizeFitPathTiming(raw: unknown): FitPathTimingScore {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const fit = sanitizeFactorScore(o.fit, 'Fit');
  const path = sanitizeFactorScore(o.path, 'Path');
  const timing = sanitizeFactorScore(o.timing, 'Timing');
  const product = fit.score * path.score * timing.score;
  const tier: FitPathTimingScore['tier'] =
    product >= 18 ? 'high_conviction' : product >= 8 ? 'selective' : 'hold';
  const minVal = Math.min(fit.score, path.score, timing.score);
  const bottleneck: FitPathTimingScore['bottleneck'] =
    minVal === 3
      ? 'none'
      : fit.score === minVal
        ? 'fit'
        : path.score === minVal
          ? 'path'
          : 'timing';
  return {
    fit,
    path,
    timing,
    product,
    maxProduct: 27,
    rankScore:
      typeof o.rankScore === 'number' && Number.isFinite(o.rankScore) ? o.rankScore : undefined,
    tier,
    bottleneck,
  };
}

function sanitizeLockedBet(raw: unknown): LockedBet | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id.trim() : '';
  const candidateKey = typeof r.candidateKey === 'string' ? r.candidateKey.trim() : '';
  if (!id || !candidateKey) return null;
  const rawCh = typeof r.channel === 'string' ? r.channel : 'email';
  const channel: PlaybookChannel = VALID_PLAYBOOK_CHANNELS.has(rawCh)
    ? (rawCh as PlaybookChannel)
    : 'email';
  const toNullableNum = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;

  let outcome: LockedBetOutcome | undefined;
  if (r.outcome && typeof r.outcome === 'object' && !Array.isArray(r.outcome)) {
    const out = r.outcome as Record<string, unknown>;
    if (typeof out.stage === 'string' && VALID_OUTCOME_STAGES.has(out.stage)) {
      outcome = {
        stage: out.stage as OutcomeStage,
        reason:
          typeof out.reason === 'string' && VALID_OUTCOME_REASONS.has(out.reason)
            ? (out.reason as OutcomeReason)
            : undefined,
        responderType: out.responderType === 'their_ai' ? 'their_ai' : 'human',
        note: typeof out.note === 'string' ? out.note : undefined,
        recordedAt:
          typeof out.recordedAt === 'string' && out.recordedAt.trim() ? out.recordedAt : nowIso(),
      };
    }
  }

  return {
    id,
    candidateKey,
    candidateName:
      typeof r.candidateName === 'string' && r.candidateName.trim() ? r.candidateName : 'Contact',
    candidateRole:
      typeof r.candidateRole === 'string' && r.candidateRole.trim() ? r.candidateRole : 'Operator',
    candidateOrg: typeof r.candidateOrg === 'string' ? r.candidateOrg : '',
    intent: typeof r.intent === 'string' ? r.intent : '',
    playbookId: typeof r.playbookId === 'string' ? r.playbookId : '',
    playbookTitle:
      typeof r.playbookTitle === 'string' && r.playbookTitle.trim() ? r.playbookTitle : 'Strategy',
    channel,
    fitPathTiming: sanitizeFitPathTiming(r.fitPathTiming),
    lockedProbabilityLow: toNullableNum(r.lockedProbabilityLow),
    lockedProbabilityHigh: toNullableNum(r.lockedProbabilityHigh),
    lockedProbabilityMid: toNullableNum(r.lockedProbabilityMid),
    lockedProbabilityDisplay:
      typeof r.lockedProbabilityDisplay === 'string' && r.lockedProbabilityDisplay.trim()
        ? r.lockedProbabilityDisplay
        : UNCERTAIN_LABEL,
    lockedBasisCount:
      typeof r.lockedBasisCount === 'number' && Number.isFinite(r.lockedBasisCount)
        ? Math.max(0, Math.round(r.lockedBasisCount))
        : 0,
    lockedExpectedValueLabel:
      typeof r.lockedExpectedValueLabel === 'string' ? r.lockedExpectedValueLabel : '',
    lockedDownside: typeof r.lockedDownside === 'string' ? r.lockedDownside : '',
    firstMessageSkeleton: typeof r.firstMessageSkeleton === 'string' ? r.firstMessageSkeleton : '',
    checkInDate:
      typeof r.checkInDate === 'string' && r.checkInDate.trim()
        ? r.checkInDate
        : addDaysDateString(7),
    lockedAt: typeof r.lockedAt === 'string' && r.lockedAt.trim() ? r.lockedAt : nowIso(),
    outcome,
  };
}

async function readLocalLedgerBets(): Promise<LockedBet[]> {
  try {
    const raw = await AsyncStorage.getItem(LEDGER_BETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: LockedBet[] = [];
    for (const item of parsed) {
      const sanitized = sanitizeLockedBet(item);
      if (sanitized) clean.push(sanitized);
    }
    return clean;
  } catch {
    return [];
  }
}

async function writeLocalLedgerBets(bets: LockedBet[]): Promise<void> {
  try {
    await AsyncStorage.setItem(LEDGER_BETS_STORAGE_KEY, JSON.stringify(bets.slice(0, 200)));
  } catch {
    // ignore storage write error
  }
}

export async function lockBetMobile(input: LockBetInput): Promise<LockedBet> {
  const { candidate, intent, playbook, fitPathTiming } = input;
  let bet: LockedBet = {
    id: makeShortId('bet'),
    candidateKey: candidate.key,
    candidateName: candidate.name,
    candidateRole: candidate.role,
    candidateOrg: candidate.organization,
    intent,
    playbookId: playbook.id,
    playbookTitle: playbook.title,
    channel: playbook.channel,
    fitPathTiming,
    lockedProbabilityLow: playbook.probabilityLow,
    lockedProbabilityHigh: playbook.probabilityHigh,
    lockedProbabilityMid: playbook.probabilityMid,
    lockedProbabilityDisplay: playbook.probabilityDisplay,
    lockedBasisCount: playbook.basisCount,
    lockedExpectedValueLabel: playbook.expectedValueLabel,
    lockedDownside: playbook.downside,
    firstMessageSkeleton: playbook.firstMessageSkeleton,
    checkInDate: playbook.checkInDate,
    lockedAt: nowIso(),
  };

  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/ledger/bets`,
      {
        method: 'POST',
        body: JSON.stringify({
          intent_id: 'mobile_default',
          intent_title: bet.intent,
          candidate_key: bet.candidateKey,
          candidate_name: bet.candidateName,
          candidate_org: bet.candidateOrg,
          playbook_id: bet.playbookId,
          playbook_title: bet.playbookTitle,
          locked_prob_pct: bet.lockedProbabilityMid ?? 30,
          locked_prob_low: bet.lockedProbabilityLow ?? 15,
          locked_prob_high: bet.lockedProbabilityHigh ?? 45,
          outcomes_basis_count: bet.lockedBasisCount,
          uncertain_label: bet.lockedBasisCount < 3 ? UNCERTAIN_LABEL : '',
          check_in_date: bet.checkInDate,
          facts_snapshot: {
            fit_path_timing: bet.fitPathTiming,
            channel: bet.channel,
            downside: bet.lockedDownside,
            first_message_skeleton: bet.firstMessageSkeleton,
          },
          clock_type: 'fast',
        }),
      },
      4000,
    );
    const remoteBet = remote?.bet as Record<string, unknown> | undefined;
    if (remoteBet && typeof remoteBet.bet_id === 'string' && remoteBet.bet_id) {
      bet = { ...bet, id: remoteBet.bet_id };
    }
  }

  const existing = await readLocalLedgerBets();
  const next = [bet, ...existing.filter(b => b.id !== bet.id)];
  await writeLocalLedgerBets(next);
  return bet;
}

export async function loadLedgerBetsMobile(): Promise<{
  bets: LockedBet[];
  metrics: LedgerCalibrationMetrics;
}> {
  const local = await readLocalLedgerBets();
  let merged = local;

  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/ledger/bets`,
      { method: 'GET' },
      3500,
    );
    if (remote && Array.isArray(remote.bets)) {
      const byId = new Map<string, LockedBet>();
      for (const b of local) byId.set(b.id, b);
      for (const r of remote.bets as Array<Record<string, unknown>>) {
        const id = String(r.bet_id || r.id || '');
        if (!id || byId.has(id)) continue;
        const basis = Number(r.outcomes_basis_count ?? r.lockedBasisCount ?? 0);
        const uncertain = basis < 3 || Boolean(r.uncertain_label);
        const pLow = r.locked_prob_low ?? r.lockedProbabilityLow;
        const pHigh = r.locked_prob_high ?? r.lockedProbabilityHigh;
        const lowNum = !uncertain && typeof pLow === 'number' ? pLow : null;
        const highNum = !uncertain && typeof pHigh === 'number' ? pHigh : null;
        const midNum =
          lowNum !== null && highNum !== null
            ? Math.round((lowNum + highNum) / 2)
            : !uncertain && typeof r.locked_prob_pct === 'number'
              ? r.locked_prob_pct
              : null;
        const stageRaw = r.outcome_stage as OutcomeStage | null | undefined;
        const mapped: LockedBet = {
          id,
          candidateKey: String(r.candidate_key || r.candidateKey || ''),
          candidateName: String(r.candidate_name || r.candidateName || 'Contact'),
          candidateRole: String(r.candidate_role || r.candidateRole || 'Operator'),
          candidateOrg: String(r.candidate_org || r.candidateOrg || ''),
          intent: String(r.intent_title || r.intent || ''),
          playbookId: String(r.playbook_id || r.playbookId || ''),
          playbookTitle: String(r.playbook_title || r.playbookTitle || 'Strategy'),
          channel: (String(r.channel || 'email') as PlaybookChannel),
          fitPathTiming: {
            fit: { score: 2, label: 'Fit', evidence: 'Synced from Ledger.' },
            path: { score: 2, label: 'Path', evidence: 'Synced from Ledger.' },
            timing: { score: 2, label: 'Timing', evidence: 'Synced from Ledger.' },
            product: 8,
            maxProduct: 27,
            tier: 'selective',
            bottleneck: 'none',
          },
          lockedProbabilityLow: lowNum,
          lockedProbabilityHigh: highNum,
          lockedProbabilityMid: midNum,
          lockedProbabilityDisplay: uncertain
            ? UNCERTAIN_LABEL
            : lowNum !== null && highNum !== null
              ? `${lowNum}%–${highNum}%`
              : `${midNum ?? 30}%`,
          lockedBasisCount: basis,
          lockedExpectedValueLabel: 'Synced bet snapshot',
          lockedDownside: 'Recorded at lock time.',
          firstMessageSkeleton: '',
          checkInDate: String(r.check_in_date || r.checkInDate || addDaysDateString(7)),
          lockedAt: String(r.locked_at || r.lockedAt || nowIso()),
          outcome: stageRaw
            ? {
                stage: stageRaw,
                reason: (r.outcome_reason as OutcomeReason | undefined) || undefined,
                responderType: r.actor_type === 'their_ai' ? 'their_ai' : 'human',
                note: typeof r.outcome_note === 'string' ? r.outcome_note : undefined,
                recordedAt: String(r.settled_at || nowIso()),
              }
            : undefined,
        };
        byId.set(id, mapped);
      }
      merged = Array.from(byId.values()).sort(
        (a, b) => Date.parse(b.lockedAt) - Date.parse(a.lockedAt),
      );
      await writeLocalLedgerBets(merged);
    }
  }

  return {
    bets: merged,
    metrics: computeLedgerMetrics(merged),
  };
}

export async function settleBetOutcomeMobile(
  input: SettleBetOutcomeInput,
): Promise<LockedBet | null> {
  const existing = await readLocalLedgerBets();
  const idx = existing.findIndex(b => b.id === input.betId);
  if (idx < 0) return null;

  const outcome: LockedBetOutcome = {
    stage: input.stage,
    reason: input.reason,
    responderType: input.responderType,
    note: input.note?.trim() || undefined,
    recordedAt: nowIso(),
  };

  // Preserve all locked probability fields immutably — only attach outcome
  const updated: LockedBet = {
    ...existing[idx],
    outcome,
  };
  const next = [...existing];
  next[idx] = updated;
  await writeLocalLedgerBets(next);

  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/ledger/bets/${encodeURIComponent(input.betId)}/outcome`,
      {
        method: 'POST',
        body: JSON.stringify({
          outcome_stage: outcome.stage,
          outcome_reason: outcome.reason || 'other',
          actor_type: outcome.responderType,
          note: outcome.note || '',
        }),
      },
      4000,
    );
  }

  return updated;
}

/* =========================================================================
   PUBLIC API — LEAP 3: APPROVED MATERIALS + RECEPTION LINK + GUARDRAIL
   ========================================================================= */

function buildDefaultApprovedMaterials(defaults?: {
  ownerName?: string;
  role?: string;
  currentGoal?: string;
}): ApprovedMaterialItem[] {
  const cleanGoal = sanitizePeopleFindingGoal(defaults?.currentGoal);
  const roleLabel = defaults?.role || 'Founder';
  const now = nowIso();
  return [
    {
      id: 'mat_bio',
      title: 'Background & Current Focus',
      category: 'bio',
      content: `${roleLabel} currently focused on ${cleanGoal}. Prefer direct, high-context conversations with operators and decision-makers.`,
      enabled: true,
      updatedAt: now,
    },
    {
      id: 'mat_traction',
      title: 'Public Proof & Context',
      category: 'traction',
      content: 'Happy to share a short 1-page product walkthrough and anonymized customer case notes after mutual interest is confirmed.',
      enabled: true,
      updatedAt: now,
    },
    {
      id: 'mat_offer',
      title: 'Ideal First Conversation',
      category: 'offer',
      content: 'A focused 15-minute intro call to verify mutual fit, share notes, and decide whether a deeper working session makes sense.',
      enabled: true,
      updatedAt: now,
    },
    {
      id: 'mat_boundary',
      title: 'Strict Guardrail Policy',
      category: 'boundary',
      content: 'My Reception Twin never negotiates pricing, valuation, equity terms, or binding commitments — all commercial terms go directly to me.',
      enabled: true,
      updatedAt: now,
    },
  ];
}

function sanitizeApprovedMaterial(raw: unknown): ApprovedMaterialItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  const content = typeof o.content === 'string' ? o.content.trim() : '';
  if (!id || !title || !content) return null;
  const rawCat = typeof o.category === 'string' ? o.category : 'faq';
  const category: ApprovedMaterialCategory = VALID_MATERIAL_CATEGORIES.has(rawCat)
    ? (rawCat as ApprovedMaterialCategory)
    : 'faq';
  return {
    id,
    title,
    category,
    content,
    enabled: o.enabled !== false,
    updatedAt: typeof o.updatedAt === 'string' && o.updatedAt.trim() ? o.updatedAt : nowIso(),
  };
}

export async function loadApprovedMaterialsMobile(defaults?: {
  ownerName?: string;
  role?: string;
  currentGoal?: string;
}): Promise<ApprovedMaterialItem[]> {
  try {
    const raw = await AsyncStorage.getItem(APPROVED_MATERIALS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = parsed
          .map(item => sanitizeApprovedMaterial(item))
          .filter((item): item is ApprovedMaterialItem => Boolean(item));
        if (clean.length > 0) {
          return clean;
        }
      }
    }
  } catch {
    // ignore read error
  }

  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/reception/materials`,
      { method: 'GET' },
      3500,
    );
    if (remote && Array.isArray(remote.materials) && remote.materials.length > 0) {
      const items: ApprovedMaterialItem[] = (remote.materials as Array<Record<string, unknown>>).map(
        m => ({
          id: String(m.material_id || m.id || makeShortId('mat')),
          title: String(m.topic || m.title || 'Material'),
          category: (String(m.category || 'faq') as ApprovedMaterialCategory),
          content: String(m.approved_answer || m.content || ''),
          enabled: m.enabled !== false,
          updatedAt: String(m.updated_at || m.updatedAt || nowIso()),
        }),
      );
      await saveApprovedMaterialsMobile(items);
      return items;
    }
  }

  const seeded = buildDefaultApprovedMaterials(defaults);
  try {
    await AsyncStorage.setItem(APPROVED_MATERIALS_STORAGE_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

export async function saveApprovedMaterialsMobile(
  items: ApprovedMaterialItem[],
): Promise<ApprovedMaterialItem[]> {
  const normalized = items.map(item => ({
    ...item,
    updatedAt: item.updatedAt || nowIso(),
  }));
  try {
    await AsyncStorage.setItem(APPROVED_MATERIALS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage write error
  }

  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/reception/materials`,
      {
        method: 'POST',
        body: JSON.stringify({
          replace_all: true,
          items: normalized
            .filter(m => m.enabled)
            .map(m => ({
              material_id: m.id,
              topic: m.title,
              approved_answer: m.content,
              source_ref: `Owner Approved · ${m.category}`,
            })),
        }),
      },
      3500,
    );
  }

  return normalized;
}

function sanitizeReceptionLink(raw: unknown): ReceptionLink | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const token = typeof o.token === 'string' && o.token.trim() ? o.token.trim() : '';
  const id = typeof o.id === 'string' && o.id.trim() ? o.id.trim() : token;
  if (!id || !token) return null;
  const candidateKey = typeof o.candidateKey === 'string' ? o.candidateKey.trim() : '';
  const candidateName =
    typeof o.candidateName === 'string' && o.candidateName.trim() ? o.candidateName.trim() : 'Guest';
  const url =
    typeof o.url === 'string' && o.url.trim() ? o.url.trim() : `https://loka.chat/?reception=${token}`;
  const approvedMaterialIds = Array.isArray(o.approvedMaterialIds)
    ? o.approvedMaterialIds.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
    : [];
  const sharedHighlights = Array.isArray(o.sharedHighlights)
    ? o.sharedHighlights
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .slice(0, 3)
    : undefined;
  return {
    id,
    token,
    url,
    candidateKey,
    candidateName,
    candidateOrg: typeof o.candidateOrg === 'string' ? o.candidateOrg : '',
    intent: typeof o.intent === 'string' ? o.intent : '',
    ownerName: typeof o.ownerName === 'string' && o.ownerName.trim() ? o.ownerName : undefined,
    betId: typeof o.betId === 'string' && o.betId.trim() ? o.betId : undefined,
    status: o.status === 'revoked' ? 'revoked' : 'active',
    createdAt: typeof o.createdAt === 'string' && o.createdAt.trim() ? o.createdAt : nowIso(),
    revokedAt: typeof o.revokedAt === 'string' ? o.revokedAt : undefined,
    expiresAt:
      typeof o.expiresAt === 'string' && o.expiresAt.trim() ? o.expiresAt : addDaysDateString(14),
    approvedMaterialIds,
    escalationsCount:
      typeof o.escalationsCount === 'number' && Number.isFinite(o.escalationsCount)
        ? Math.max(0, Math.round(o.escalationsCount))
        : 0,
    matchScore:
      typeof o.matchScore === 'number' && Number.isFinite(o.matchScore)
        ? Math.max(1, Math.min(100, Math.round(o.matchScore)))
        : undefined,
    sharedHighlights: sharedHighlights && sharedHighlights.length > 0 ? sharedHighlights : undefined,
    counterpartyDecision: parseCounterpartyDecision(o.counterpartyDecision) || 'pending',
    counterpartyRespondedAt:
      typeof o.counterpartyRespondedAt === 'string' ? o.counterpartyRespondedAt : undefined,
    ccIntroSubject: typeof o.ccIntroSubject === 'string' ? o.ccIntroSubject : undefined,
    ccIntroBody: typeof o.ccIntroBody === 'string' ? o.ccIntroBody : undefined,
    ccIntroStatus: typeof o.ccIntroStatus === 'string' ? o.ccIntroStatus : undefined,
  };
}

async function readLocalReceptionLinks(): Promise<ReceptionLink[]> {
  try {
    const raw = await AsyncStorage.getItem(RECEPTION_LINKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: ReceptionLink[] = [];
    for (const item of parsed) {
      const sanitized = sanitizeReceptionLink(item);
      if (sanitized) clean.push(sanitized);
    }
    return clean;
  } catch {
    return [];
  }
}

async function writeLocalReceptionLinks(links: ReceptionLink[]): Promise<void> {
  try {
    await AsyncStorage.setItem(RECEPTION_LINKS_STORAGE_KEY, JSON.stringify(links.slice(0, 100)));
  } catch {
    // ignore
  }
}

function parseCounterpartyDecision(raw: unknown): ReceptionCounterpartyDecision | undefined {
  if (raw === 'accepted' || raw === 'declined' || raw === 'pending') return raw;
  return undefined;
}

function cleanPhraseForCcIntro(raw?: string, fallback = 'your shared focus area'): string {
  const cleaned = (raw || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?,;:\-]+$/, '');
  if (!cleaned) return fallback;
  if (/\b(crypto|token|exchange|wallet|defi|web3|blockchain|nft|swap)\b/i.test(cleaned)) {
    return fallback;
  }
  return smartClip(cleaned, 76);
}

/** Boardy-style concise 3-sentence third-party double-CC warm intro email (zero raw bio dumps) */
export function buildBoardyCcIntroMobile(
  link: ReceptionLink,
  ownerNameOverride?: string,
): { subject: string; body: string } {
  const ownerRaw = (ownerNameOverride || link.ownerName || 'Founder').trim();
  const ownerFirst = ownerRaw.split(/\s+/)[0] || ownerRaw || 'Founder';
  const candidateRaw = (link.candidateName || 'Guest').trim();
  const candidateFirst = candidateRaw.split(/\s+/)[0] || candidateRaw || 'there';

  const topic = cleanPhraseForCcIntro(link.intent, 'your shared focus area');
  const cleanOrg = cleanPhraseForCcIntro(link.candidateOrg, '');
  const subject = `Intro: ${ownerFirst} <> ${candidateFirst}`;

  const sentence1 = `Happy to connect you two — you both opted in to meet around ${topic}.`;
  const sentence2 = cleanOrg
    ? `${candidateFirst} brings firsthand perspective from ${cleanOrg}, and a quick 15-minute intro looks immediately worthwhile for both sides.`
    : 'There is clear overlap in what you are both focused on right now, so a quick 15-minute intro looks immediately worthwhile for both sides.';
  const sentence3 = "I'll step back and let you two take it from here!";

  const body = `Hi ${ownerFirst} and ${candidateFirst},\n\n${sentence1} ${sentence2} ${sentence3}\n\n— LokaChat`;
  return { subject, body };
}

export async function loadReceptionLinksMobile(): Promise<ReceptionLink[]> {
  const local = await readLocalReceptionLinks();
  const baseUrl = getCachedApiBaseUrl();
  if (!baseUrl) return local;

  const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
    `${baseUrl}/api/v1/reception/links`,
    { method: 'GET' },
    3500,
  );
  if (!remote || !Array.isArray(remote.links)) return local;

  const byToken = new Map<string, ReceptionLink>();
  for (const l of local) byToken.set(l.token, l);
  for (const r of remote.links as Array<Record<string, unknown>>) {
    const token = String(r.token || '');
    if (!token) continue;
    const isActive = r.active !== false && r.status !== 'revoked';
    const remoteDecision = parseCounterpartyDecision(
      r.counterparty_decision ?? r.counterpartyDecision,
    );
    const remoteRespondedAt =
      typeof (r.counterparty_responded_at ?? r.counterpartyRespondedAt) === 'string'
        ? String(r.counterparty_responded_at ?? r.counterpartyRespondedAt)
        : undefined;
    const remoteMatchScoreRaw = r.match_score ?? r.matchScore;
    const remoteMatchScore =
      typeof remoteMatchScoreRaw === 'number' && Number.isFinite(remoteMatchScoreRaw)
        ? Math.round(remoteMatchScoreRaw)
        : undefined;
    const rawHighlights = r.shared_highlights ?? r.sharedHighlights;
    const remoteHighlights = Array.isArray(rawHighlights)
      ? rawHighlights.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : undefined;
    const remoteCcSubject =
      typeof (r.cc_intro_subject ?? r.ccIntroSubject) === 'string'
        ? String(r.cc_intro_subject ?? r.ccIntroSubject)
        : undefined;
    const remoteCcBody =
      typeof (r.cc_intro_body ?? r.ccIntroBody) === 'string'
        ? String(r.cc_intro_body ?? r.ccIntroBody)
        : undefined;
    const remoteCcStatus =
      typeof (r.cc_intro_status ?? r.ccIntroStatus) === 'string'
        ? String(r.cc_intro_status ?? r.ccIntroStatus)
        : undefined;
    const remoteOwnerName =
      typeof (r.owner_name ?? r.ownerName) === 'string'
        ? String(r.owner_name ?? r.ownerName)
        : undefined;

    const existing = byToken.get(token);
    if (existing) {
      byToken.set(token, {
        ...existing,
        status: isActive ? existing.status : 'revoked',
        ownerName: existing.ownerName || remoteOwnerName,
        matchScore: existing.matchScore ?? remoteMatchScore,
        sharedHighlights:
          existing.sharedHighlights && existing.sharedHighlights.length > 0
            ? existing.sharedHighlights
            : remoteHighlights,
        counterpartyDecision:
          remoteDecision && remoteDecision !== 'pending'
            ? remoteDecision
            : existing.counterpartyDecision || remoteDecision || 'pending',
        counterpartyRespondedAt: remoteRespondedAt || existing.counterpartyRespondedAt,
        ccIntroSubject: remoteCcSubject || existing.ccIntroSubject,
        ccIntroBody: remoteCcBody || existing.ccIntroBody,
        ccIntroStatus: remoteCcStatus || existing.ccIntroStatus,
        escalationsCount: Math.max(
          existing.escalationsCount || 0,
          Number(r.escalated_count ?? r.escalationsCount ?? 0),
        ),
      });
      continue;
    }

    byToken.set(token, {
      id: token,
      token,
      url: `${baseUrl}/?reception=${token}`,
      candidateKey: String(r.candidate_key || r.candidateKey || ''),
      candidateName: String(r.candidate_name || r.candidateName || 'Guest'),
      candidateOrg: String(r.candidate_org || r.candidateOrg || ''),
      intent: String(r.intent_title || r.intent || ''),
      ownerName: remoteOwnerName,
      status: isActive ? 'active' : 'revoked',
      createdAt: String(r.created_at || r.createdAt || nowIso()),
      expiresAt: addDaysDateString(14),
      approvedMaterialIds: [],
      escalationsCount: Number(r.escalated_count ?? r.escalationsCount ?? 0),
      matchScore: remoteMatchScore,
      sharedHighlights: remoteHighlights,
      counterpartyDecision: remoteDecision || 'pending',
      counterpartyRespondedAt: remoteRespondedAt,
      ccIntroSubject: remoteCcSubject,
      ccIntroBody: remoteCcBody,
      ccIntroStatus: remoteCcStatus,
    });
  }
  const merged = Array.from(byToken.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  await writeLocalReceptionLinks(merged);
  return merged;
}

export async function createReceptionLinkMobile(
  input: CreateReceptionLinkInput,
): Promise<ReceptionLink> {
  let token = `rcp_${makeShortId('x').replace('x_', '')}`;
  const baseUrl = getCachedApiBaseUrl();
  const publicBase = baseUrl && /^https?:\/\//i.test(baseUrl) ? baseUrl : 'https://loka.chat';
  const enabledIds = (input.approvedMaterials || [])
    .filter(m => m.enabled)
    .map(m => m.id);
  const cleanHighlights = (input.sharedHighlights || [])
    .map(h => h.trim())
    .filter(Boolean)
    .slice(0, 3);
  const normalizedScore =
    typeof input.matchScore === 'number' && Number.isFinite(input.matchScore)
      ? Math.max(1, Math.min(100, Math.round(input.matchScore)))
      : undefined;

  let link: ReceptionLink = {
    id: token,
    token,
    url: `${publicBase}/?reception=${token}`,
    candidateKey: input.candidate.key,
    candidateName: input.candidate.name,
    candidateOrg: input.candidate.organization,
    intent: input.intent,
    ownerName: input.ownerName || 'Founder',
    betId: input.betId,
    status: 'active',
    createdAt: nowIso(),
    expiresAt: addDaysDateString(14),
    approvedMaterialIds: enabledIds,
    escalationsCount: 0,
    matchScore: normalizedScore,
    sharedHighlights: cleanHighlights.length > 0 ? cleanHighlights : undefined,
    counterpartyDecision: 'pending',
  };

  if (baseUrl) {
    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/reception/links`,
      {
        method: 'POST',
        body: JSON.stringify({
          owner_name: input.ownerName || 'Founder',
          twin_name: input.twinName || 'AI Twin',
          candidate_key: link.candidateKey,
          candidate_name: link.candidateName,
          candidate_org: link.candidateOrg,
          intent_title: link.intent,
          match_score: normalizedScore,
          shared_highlights: cleanHighlights,
        }),
      },
      4000,
    );
    if (remote && remote.ok !== false && typeof remote.token === 'string' && remote.token) {
      token = remote.token;
      link = {
        ...link,
        id: token,
        token,
        url: `${publicBase}/?reception=${token}`,
      };
    }
  }

  const existing = await readLocalReceptionLinks();
  const next = [link, ...existing.filter(l => l.id !== link.id)];
  await writeLocalReceptionLinks(next);
  return link;
}

export async function respondToReceptionDecisionMobile(
  token: string,
  decision: 'accepted' | 'declined',
  options?: { ownerName?: string },
): Promise<{ ok: boolean; link: ReceptionLink | null; synced: boolean }> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) return { ok: false, link: null, synced: false };

  let synced = false;
  let remoteRespondedAt: string | undefined;
  let remoteCcSubject: string | undefined;
  let remoteCcBody: string | undefined;
  let remoteCcStatus: string | undefined;

  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/reception/public/${encodeURIComponent(cleanToken)}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      },
      4500,
    );
    if (remote && remote.ok !== false) {
      synced = true;
      const ccObj = (remote.cc_intro || remote.ccIntro) as Record<string, unknown> | undefined;
      if (typeof (remote.responded_at ?? remote.counterparty_responded_at ?? remote.counterpartyRespondedAt) === 'string') {
        remoteRespondedAt = String(
          remote.responded_at ?? remote.counterparty_responded_at ?? remote.counterpartyRespondedAt,
        );
      }
      const rawSubj = remote.cc_intro_subject ?? remote.ccIntroSubject ?? ccObj?.subject;
      const rawBody = remote.cc_intro_body ?? remote.ccIntroBody ?? ccObj?.body;
      const rawStatus = remote.cc_intro_status ?? remote.ccIntroStatus ?? ccObj?.status;
      if (typeof rawSubj === 'string' && rawSubj.trim()) remoteCcSubject = rawSubj.trim();
      if (typeof rawBody === 'string' && rawBody.trim()) remoteCcBody = rawBody.trim();
      if (typeof rawStatus === 'string' && rawStatus.trim()) remoteCcStatus = rawStatus.trim();
    }
  }

  const existing = await readLocalReceptionLinks();
  const idx = existing.findIndex(l => l.token === cleanToken || l.id === cleanToken);
  if (idx < 0) {
    return { ok: synced, link: null, synced };
  }

  const current = existing[idx];
  const respondedAt = remoteRespondedAt || nowIso();

  let ccIntroSubject = current.ccIntroSubject;
  let ccIntroBody = current.ccIntroBody;
  let ccIntroStatus = current.ccIntroStatus;

  if (decision === 'accepted') {
    const generated = buildBoardyCcIntroMobile(current, options?.ownerName);
    ccIntroSubject = remoteCcSubject || generated.subject;
    ccIntroBody = remoteCcBody || generated.body;
    ccIntroStatus = remoteCcStatus || 'ready';
  } else {
    ccIntroStatus = remoteCcStatus || 'declined';
  }

  const updated: ReceptionLink = {
    ...current,
    ownerName: options?.ownerName || current.ownerName,
    counterpartyDecision: decision,
    counterpartyRespondedAt: respondedAt,
    ccIntroSubject,
    ccIntroBody,
    ccIntroStatus,
  };

  const next = [...existing];
  next[idx] = updated;
  await writeLocalReceptionLinks(next);

  return { ok: true, link: updated, synced };
}

export async function revokeReceptionLinkMobile(linkId: string): Promise<ReceptionLink | null> {
  const existing = await readLocalReceptionLinks();
  const idx = existing.findIndex(l => l.id === linkId || l.token === linkId);
  if (idx < 0) return null;

  const updated: ReceptionLink = {
    ...existing[idx],
    status: 'revoked',
    revokedAt: nowIso(),
  };
  const next = [...existing];
  next[idx] = updated;
  await writeLocalReceptionLinks(next);

  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/reception/links/${encodeURIComponent(updated.token)}/revoke`,
      { method: 'POST', body: JSON.stringify({}) },
      3500,
    );
  }

  return updated;
}

/** Identical Red-line valuation / commercial terms / binding commitment guardrail */
const RED_LINE_VALUATION_TERMS_RE =
  /\b(valuation|cap\s*table|equity|dilution|safe\s*cap|post[- ]?money|pre[- ]?money|arr\s*multiple|term\s*sheet|liquidation\s*preference|pro[\s-]?rata|discount\s*rate|pricing\s*concession|lowest\s*price|bottom\s*price|pricing|price|quote|burn\s*rate|runway|cash\s*in\s*bank|bank\s*account|wire\s*instructions|routing\s*number|salary\s*band|comp\s*package|exact\s*arr|exact\s*mrr|revenue\s*numbers|board\s*seat|allocation|check\s*size\s*guarantee)\b|估值|条款|股权|稀释|底价|降价|融资额|账上现金|期权|薪资|打款/i;

const RED_LINE_COMMITMENT_RE =
  /\b(guarantee|promise|sign\s*off|legally\s*bind|binding|exclusiv(e|ity)|commit\s*to\s*deliver|commitment|contract|agreement|nda\s*clause|indemnif|warranty|escrow)\b|保证|承诺|排他|签字|法律约束/i;

async function incrementLinkEscalations(linkId: string): Promise<void> {
  const existing = await readLocalReceptionLinks();
  const idx = existing.findIndex(l => l.id === linkId || l.token === linkId);
  if (idx < 0) return;
  const next = [...existing];
  next[idx] = {
    ...next[idx],
    escalationsCount: (next[idx].escalationsCount || 0) + 1,
  };
  await writeLocalReceptionLinks(next);
}

export async function askReceptionTwinMobile(
  input: AskReceptionTwinInput,
): Promise<ReceptionTwinAnswer> {
  const ownerName = input.ownerName || 'the founder';
  const question = input.question.trim();

  if (input.link.status === 'revoked') {
    return {
      ok: false,
      reply:
        'This private intro card is no longer active, so I can’t answer new questions on it right now.',
      escalatedToOwner: false,
      redLineTriggered: 'revoked_link',
      citedMaterialTitles: [],
      answeredAt: nowIso(),
    };
  }

  // 1. Strict client-side + backend red-line guardrail for valuation, pricing, equity & binding terms
  if (RED_LINE_VALUATION_TERMS_RE.test(question)) {
    await incrementLinkEscalations(input.link.id);
    return {
      ok: true,
      reply: `${ownerName} handles valuation, pricing, and commercial terms directly — I’ve passed your question along so they can follow up with you personally.`,
      escalatedToOwner: true,
      redLineTriggered: 'valuation_terms',
      citedMaterialTitles: [],
      ownerAlertSummary: `${input.link.candidateName} asked a valuation/terms question: "${smartClip(question, 116)}"`,
      answeredAt: nowIso(),
    };
  }

  if (RED_LINE_COMMITMENT_RE.test(question)) {
    await incrementLinkEscalations(input.link.id);
    return {
      ok: true,
      reply: `I don’t make binding commitments or formal promises on ${ownerName}’s behalf, so I’ve flagged your note directly to them for a personal reply.`,
      escalatedToOwner: true,
      redLineTriggered: 'commitment_promise',
      citedMaterialTitles: [],
      ownerAlertSummary: `${input.link.candidateName} asked for a formal commitment: "${smartClip(question, 116)}"`,
      answeredAt: nowIso(),
    };
  }

  // 2. Try backend Reception Twin endpoint when reachable (compatible with remote.answer & remote.link)
  const baseUrl = getCachedApiBaseUrl();
  if (baseUrl) {
    const remote = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/v1/reception/public/${encodeURIComponent(input.link.token)}/ask`,
      {
        method: 'POST',
        body: JSON.stringify({ question }),
      },
      4500,
    );
    const answerObj =
      remote?.answer && typeof remote.answer === 'object' && !Array.isArray(remote.answer)
        ? (remote.answer as Record<string, unknown>)
        : undefined;
    const twinMsgObj =
      remote?.twin_message &&
      typeof remote.twin_message === 'object' &&
      !Array.isArray(remote.twin_message)
        ? (remote.twin_message as Record<string, unknown>)
        : undefined;
    const remoteLinkObj =
      remote?.link && typeof remote.link === 'object' && !Array.isArray(remote.link)
        ? (remote.link as Record<string, unknown>)
        : undefined;

    const replyText =
      typeof remote?.answer === 'string'
        ? remote.answer
        : typeof answerObj?.reply === 'string'
          ? answerObj.reply
          : typeof answerObj?.text === 'string'
            ? answerObj.text
            : typeof answerObj?.content === 'string'
              ? answerObj.content
              : typeof remote?.reply === 'string'
                ? remote.reply
                : typeof twinMsgObj?.content === 'string'
                  ? twinMsgObj.content
                  : '';

    if (replyText.trim()) {
      const escalated = Boolean(
        remote?.escalated_to_owner ??
          remote?.escalatedToOwner ??
          answerObj?.escalated_to_owner ??
          answerObj?.escalatedToOwner,
      );
      if (escalated) {
        await incrementLinkEscalations(input.link.id);
      } else if (
        remoteLinkObj &&
        typeof (remoteLinkObj.escalated_count ?? remoteLinkObj.escalationsCount) === 'number'
      ) {
        const remoteCount = Number(remoteLinkObj.escalated_count ?? remoteLinkObj.escalationsCount);
        if (Number.isFinite(remoteCount) && remoteCount > (input.link.escalationsCount || 0)) {
          await incrementLinkEscalations(input.link.id);
        }
      }
      const rawCited =
        remote?.cited_material_titles ??
        remote?.citedMaterialTitles ??
        answerObj?.cited_material_titles ??
        answerObj?.citedMaterialTitles;
      const citedList = Array.isArray(rawCited)
        ? rawCited.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        : remote?.cited_source_ref
          ? [String(remote.cited_source_ref)]
          : answerObj?.cited_source_ref
            ? [String(answerObj.cited_source_ref)]
            : [];
      return {
        ok: true,
        reply: replyText.trim(),
        escalatedToOwner: escalated,
        redLineTriggered: escalated ? 'unapproved_claim' : undefined,
        citedMaterialTitles: citedList,
        answeredAt: nowIso(),
      };
    }
  }

  // 3. Strict Approved-Materials-only deterministic local reply (natural private-assistant voice)
  const enabledMaterials = input.approvedMaterials.filter(m => m.enabled);
  const qTokens = question
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 3);

  const scored = enabledMaterials
    .map(m => {
      const hay = `${m.title} ${m.category} ${m.content}`.toLowerCase();
      let hits = 0;
      for (const tok of qTokens) {
        if (hay.includes(tok)) hits += 1;
      }
      if (/(focus|build|work|about|who|call|meet|intro|help|goal|proof|traction|demo)/i.test(question)) {
        if (m.category === 'bio' || m.category === 'offer' || m.category === 'traction') {
          hits += 2;
        }
      }
      return { item: m, hits };
    })
    .filter(x => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  if (scored.length === 0) {
    await incrementLinkEscalations(input.link.id);
    return {
      ok: true,
      reply: `I don’t have ${ownerName}’s exact note on that yet, so I’d rather not guess. I’ve flagged your question for ${ownerName} to answer directly.`,
      escalatedToOwner: true,
      redLineTriggered: 'unapproved_claim',
      citedMaterialTitles: [],
      ownerAlertSummary: `${input.link.candidateName} asked outside approved notes: "${smartClip(question, 116)}"`,
      answeredAt: nowIso(),
    };
  }

  const chosen = scored.slice(0, 2).map(s => s.item);
  const summaryBody = chosen.map(c => c.content.trim()).join(' ');
  return {
    ok: true,
    reply: `Happy to share what ${ownerName} asked me to pass along: ${summaryBody}`,
    escalatedToOwner: false,
    citedMaterialTitles: chosen.map(c => c.title),
    answeredAt: nowIso(),
  };
}
