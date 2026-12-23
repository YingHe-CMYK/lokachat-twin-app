import { PersonRecord } from '../types/twin';

export const PEOPLE_CORPUS: PersonRecord[] = [
  {
    key: 'harry-hurst',
    name: 'Harry Hurst',
    role: 'Co-founder & former co-CEO',
    organization: 'Pipe',
    topicLabel: 'Getting bids for future revenue',
    bio: 'Co-founded Pipe, connecting banking, accounting, and payment data so institutional buyers could bid directly on recurring subscription cash flows.',
    askFirst: 'What underwriting records unlocked your first institutional bid? Which promising receivable failed to trade, and why?',
    roleCategory: 'founder',
    tags: ['cashflow', 'exchange', 'recurring-revenue', 'underwriting', 'marketplace', 'bids', 'pipe', 'saas'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Founder interview (Alex Danco)', url: 'https://alexdanco.com/', domain: 'alexdanco.com', kind: 'interview' },
      { label: 'Institutional Investor · Buyer underwriting', url: 'https://www.institutionalinvestor.com/article/2bstlvcy8lgwuff6rbx8g/corner-office/how-a-new-asset-class-is-growing-out-of-subscription-revenue', domain: 'institutionalinvestor.com', kind: 'press' },
      { label: 'Pipe · Official platform record', url: 'https://pipe.com/', domain: 'pipe.com', kind: 'official' }
    ],
    counterparty: {
      name: 'Will Davis',
      role: 'Managing Partner',
      org: 'KSD Capital',
      why: 'Actually deployed institutional capital buying recurring SaaS receivables through Pipe—explains what made buyers pull the trigger vs. pass.',
      ask: 'Which raw billing data made you comfortable bidding on day one, and what made you walk away from a cohort?',
      proofUrl: 'https://www.institutionalinvestor.com/article/2bstlvcy8lgwuff6rbx8g/corner-office/how-a-new-asset-class-is-growing-out-of-subscription-revenue'
    },
    contactWaterfall: {
      verificationTier: 'social-verified',
      selectedChannel: 'LokaChat',
      summaryLine: 'Personal X (@harryhurst) & LokaChat Message ready',
      steps: [
        { label: 'Public email scan', detail: 'No verified personal email listed in public records.', status: 'unverified' },
        { label: 'Domain pattern check', detail: 'Pattern unverified without live SMTP check.', status: 'unverified' },
        { label: 'Verified public handle', detail: 'Active X handle (@harryhurst) corroborated.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Private two-way thread ready right inside the card.', status: 'verified' }
      ]
    }
  },
  {
    key: 'hayden-adams',
    name: 'Hayden Adams',
    role: 'Founder',
    organization: 'Uniswap',
    topicLabel: 'Bootstrapping day-one market liquidity',
    bio: 'Created Uniswap and launched the first automated market maker pools, solving cold-start liquidity without traditional order-book market makers.',
    askFirst: 'What convinced the very first liquidity providers to commit capital before daily trading volume was predictable?',
    roleCategory: 'founder',
    tags: ['exchange', 'liquidity', 'marketplace', 'bids', 'trading', 'protocol'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Uniswap · Founding protocol blog', url: 'https://blog.uniswap.org/', domain: 'blog.uniswap.org', kind: 'official' },
      { label: 'Founder technical interview', url: 'https://uniswap.org/', domain: 'uniswap.org', kind: 'interview' }
    ],
    contactWaterfall: {
      verificationTier: 'social-verified',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified X (@haydenzadams) & LokaChat Message ready',
      steps: [
        { label: 'Public email scan', detail: 'No direct personal inbox published.', status: 'unverified' },
        { label: 'Verified public handle', detail: 'Public X (@haydenzadams) & GitHub corroborated.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready for concise technical opener.', status: 'verified' }
      ]
    }
  },
  {
    key: 'andrew-gazdecki',
    name: 'Andrew Gazdecki',
    role: 'Founder & CEO',
    organization: 'Acquire.com',
    topicLabel: 'Proof-of-funds & verified SaaS revenue',
    bio: 'Founded Acquire.com (formerly MicroAcquire), scaling a two-sided SaaS marketplace with verified Stripe MRR integrations and buyer proof-of-funds.',
    askFirst: 'At what point did requiring live billing verification reduce seller drop-off instead of hurting top-of-funnel supply?',
    roleCategory: 'founder',
    tags: ['exchange', 'marketplace', 'recurring-revenue', 'saas', 'verification', 'buyers', 'acquisition'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Acquire.com · Marketplace standards', url: 'https://acquire.com/', domain: 'acquire.com', kind: 'official' },
      { label: 'Founder interview on buyer vetting', url: 'https://blog.acquire.com/', domain: 'blog.acquire.com', kind: 'interview' }
    ],
    contactWaterfall: {
      verificationTier: 'pattern-checked',
      selectedChannel: 'LokaChat',
      summaryLine: 'Active X (@agazdecki) & LokaChat Message ready',
      steps: [
        { label: 'Company domain record', detail: 'acquire.com verified; direct inbox not SMTP-tested.', status: 'unverified' },
        { label: 'Verified public handle', detail: 'Active founder X (@agazdecki) confirmed.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready to send immediately.', status: 'verified' }
      ]
    }
  },
  {
    key: 'dave-slutzkin',
    name: 'Dave Slutzkin',
    role: 'Founder & former CEO',
    organization: 'Flippa.com',
    topicLabel: 'Seller verification & trust rails',
    bio: 'Founded Flippa.com and built seller verification workflows comparing claimed earnings against live analytics and payment rails.',
    askFirst: 'Which automated verification signal caught the most overstated cash-flow listings early on?',
    roleCategory: 'founder',
    tags: ['marketplace', 'exchange', 'cashflow', 'verification', 'revenue', 'buyers'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Flippa · Historical marketplace coverage', url: 'https://flippa.com/', domain: 'flippa.com', kind: 'press' },
      { label: 'Founder interview on digital asset trust', url: 'https://flippa.com/blog/', domain: 'flippa.com', kind: 'interview' }
    ],
    contactWaterfall: {
      verificationTier: 'social-verified',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified founder profile & LokaChat Message ready',
      steps: [
        { label: 'Public email scan', detail: 'No public direct email listed.', status: 'unverified' },
        { label: 'Direct LokaChat Message', detail: 'Private invitation thread ready.', status: 'verified' }
      ]
    }
  },
  {
    key: 'brad-katsuyama',
    name: 'Brad Katsuyama',
    role: 'Co-founder & CEO',
    organization: 'IEX',
    topicLabel: 'Institutional buy-side exchange trust',
    bio: 'Co-founded IEX to challenge incumbent stock exchanges by proving execution fairness with institutional buy-side counterparties before scaling volume.',
    askFirst: 'What concrete proof convinced your first institutional trading desks to route live orders onto a brand-new venue?',
    roleCategory: 'founder',
    tags: ['exchange', 'institutional', 'bids', 'trading', 'buyers', 'liquidity'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'IEX Exchange · Leadership', url: 'https://www.iexexchange.io/', domain: 'iexexchange.io', kind: 'official' },
      { label: 'Institutional buy-side case study', url: 'https://www.iexexchange.io/about', domain: 'iexexchange.io', kind: 'press' }
    ],
    contactWaterfall: {
      verificationTier: 'team-route',
      selectedChannel: 'LokaChat',
      summaryLine: 'Executive office route & LokaChat Message ready',
      steps: [
        { label: 'Public email scan', detail: 'No personal email published.', status: 'unverified' },
        { label: 'Official team route', detail: 'IEX leadership desk verified.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready for concise institutional opener.', status: 'verified' }
      ]
    }
  },
  {
    key: 'justin-cooke',
    name: 'Justin Cooke',
    role: 'Co-founder',
    organization: 'Empire Flippers',
    topicLabel: 'Screening unreliable cash-flow listings',
    bio: 'Built Empire Flippers’ curation and earnings vetting process, screening websites and SaaS businesses before exposing them to institutional buyers.',
    askFirst: 'Where did manual earnings checks add real buyer conversion lift versus slowing down deals?',
    roleCategory: 'founder',
    tags: ['marketplace', 'cashflow', 'verification', 'revenue', 'buyers', 'exchange'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Empire Flippers · Vetting playbook', url: 'https://empireflippers.com/', domain: 'empireflippers.com', kind: 'official' }
    ],
    contactWaterfall: {
      verificationTier: 'team-route',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified founder channel & LokaChat Message ready',
      steps: [
        { label: 'Public profile check', detail: 'Co-founder channel confirmed via Empire Flippers.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Private two-way thread ready.', status: 'verified' }
      ]
    }
  },
  {
    key: 'rohan-parikh',
    name: 'Rohan Parikh',
    role: 'Founder & CEO',
    organization: 'Keye',
    topicLabel: 'Institutional diligence automation',
    bio: 'Ex-investment banking diligence operator building AI underwriting tools that help PE and credit funds verify cohort data rooms in hours.',
    askFirst: 'Which cohort data anomalies make institutional credit committees pause fastest during diligence?',
    roleCategory: 'founder',
    tags: ['underwriting', 'institutional', 'diligence', 'cashflow', 'ai', 'infra', 'credit'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Keye · Product launch & founder notes', url: 'https://keye.co/', domain: 'keye.co', kind: 'official' }
    ],
    contactWaterfall: {
      verificationTier: 'verified-direct',
      selectedChannel: 'Email',
      summaryLine: 'Direct verified founder route & LokaChat Message ready',
      steps: [
        { label: 'Public founder contact', detail: 'Direct founder contact verified on official record.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Instant two-way thread available.', status: 'verified' }
      ]
    }
  },
  {
    key: 'daniel-bartakovics',
    name: 'Daniel Bartakovics',
    role: 'Founder',
    organization: 'Candidately',
    topicLabel: 'Scaling two-sided B2B marketplaces',
    bio: 'Co-founded Gustav, a hiring marketplace reaching 5,000+ staffing firms before its 2023 acquisition, now building Candidately.',
    askFirst: 'How did you break the initial chicken-and-egg freeze when onboarding your first 50 B2B buyers?',
    roleCategory: 'founder',
    tags: ['marketplace', 'b2b', 'acquisition', 'buyers', 'saas', 'growth'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Candidately · Founder background', url: 'https://www.candidately.com/', domain: 'candidately.com', kind: 'official' }
    ],
    contactWaterfall: {
      verificationTier: 'verified-direct',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified founder profile & LokaChat Message ready',
      steps: [
        { label: 'Public founder record', detail: 'Verified across acquisition press and company site.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready to send immediately.', status: 'verified' }
      ]
    }
  },
  {
    key: 'dylan-fox',
    name: 'Dylan Fox',
    role: 'Founder & CEO',
    organization: 'AssemblyAI',
    topicLabel: 'AI inference systems at production scale',
    bio: 'Founded AssemblyAI, scaling production speech-to-text and audio intelligence inference APIs for thousands of enterprise engineering teams.',
    askFirst: 'What architectural bottleneck surprised you most when scaling real-time model inference from prototype to enterprise SLAs?',
    roleCategory: 'founder',
    tags: ['ai', 'infra', 'inference', 'engineering', 'api', 'saas', 'founding'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'AssemblyAI · Engineering & scale notes', url: 'https://www.assemblyai.com/', domain: 'assemblyai.com', kind: 'official' }
    ],
    contactWaterfall: {
      verificationTier: 'social-verified',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified founder handle & LokaChat Message ready',
      steps: [
        { label: 'Public founder handle', detail: 'Verified across AssemblyAI & developer talks.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready to send immediately.', status: 'verified' }
      ]
    }
  },
  {
    key: 'william-bryk',
    name: 'William Bryk',
    role: 'Founder & CEO',
    organization: 'Exa',
    topicLabel: 'AI search & retrieval infrastructure',
    bio: 'Co-founded Exa, building neural web-search and real-time retrieval infrastructure powering autonomous AI research agents at scale.',
    askFirst: 'How did you hire your first infra engineers capable of owning both model quality and low-latency serving?',
    roleCategory: 'founder',
    tags: ['ai', 'infra', 'inference', 'search', 'api', 'engineering', 'agents'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Exa · Technical launch & founder talks', url: 'https://exa.ai/', domain: 'exa.ai', kind: 'official' }
    ],
    contactWaterfall: {
      verificationTier: 'social-verified',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified public handle & LokaChat Message ready',
      steps: [
        { label: 'Public founder handle', detail: 'Verified across Exa & X.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready to send immediately.', status: 'verified' }
      ]
    }
  },
  {
    key: 'ana-robakidze',
    name: 'Ana Robakidze',
    role: 'Founder & CEO',
    organization: 'Theneo',
    topicLabel: 'Enterprise API adoption & developer tools',
    bio: 'Founded Theneo, helping engineering teams ship interactive API products and tracking how enterprises shift budget from static SaaS to APIs.',
    askFirst: 'Which enterprise buyer signals show a team is genuinely moving budget from traditional SaaS seats into API consumption?',
    roleCategory: 'founder',
    tags: ['api', 'saas', 'enterprise', 'developer', 'ai', 'infra'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Theneo · Official founder record', url: 'https://www.theneo.io/', domain: 'theneo.io', kind: 'official' }
    ],
    contactWaterfall: {
      verificationTier: 'verified-direct',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified founder profile & LokaChat Message ready',
      steps: [
        { label: 'Public founder profile', detail: 'Verified across Theneo & press interviews.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready to send immediately.', status: 'verified' }
      ]
    }
  },
  {
    key: 'mark-loranger',
    name: 'Mark Loranger',
    role: 'CEO',
    organization: 'Braavo Capital',
    topicLabel: 'Cohort financing & recurring revenue credit',
    bio: 'Led Braavo Capital, financing mobile and subscription businesses with non-dilutive advances tied directly to verified recurring app-store cohorts.',
    askFirst: 'Which cohort retention thresholds separated healthy recurring-revenue financing deals from adverse selection?',
    roleCategory: 'investor',
    tags: ['cashflow', 'financing', 'recurring-revenue', 'cohort', 'underwriting', 'credit', 'investor'],
    directContribution: true,
    hasQuantifiedOutcome: true,
    sources: [
      { label: 'Braavo Capital · Cohort underwriting overview', url: 'https://getbraavo.com/', domain: 'getbraavo.com', kind: 'official' }
    ],
    contactWaterfall: {
      verificationTier: 'social-verified',
      selectedChannel: 'LokaChat',
      summaryLine: 'Verified executive profile & LokaChat Message ready',
      steps: [
        { label: 'Official executive record', detail: 'Verified across Braavo Capital press.', status: 'verified' },
        { label: 'Direct LokaChat Message', detail: 'Ready to send immediately.', status: 'verified' }
      ]
    }
  }
];

export function findPersonByKey(key: string): PersonRecord | undefined {
  return PEOPLE_CORPUS.find(p => p.key === key);
}

export function searchPeopleCorpus(query: string, limit = 6): { person: PersonRecord; rawRelevance: number; directHits: string[] }[] {
  const q = query.toLowerCase();
  const tokens = q.split(/[^a-z0-9\u4e00-\u9fa5]+/).filter(t => t.length >= 2);

  // Concept expansion for Chinese + English queries
  const expanded = new Set(tokens);
  if (/交易所|现金流|应收|承销|买方|pipe|recurring|exchange|cashflow/.test(q)) {
    ['cashflow', 'exchange', 'recurring-revenue', 'underwriting', 'bids', 'buyers', 'marketplace'].forEach(t => expanded.add(t));
  }
  if (/ai|模型|推理|基础设施|infra|inference|engineer|api/.test(q)) {
    ['ai', 'infra', 'inference', 'engineering', 'api', 'saas'].forEach(t => expanded.add(t));
  }
  if (/融资|获客|cohort|financing|credit/.test(q)) {
    ['financing', 'cohort', 'cashflow', 'underwriting', 'credit'].forEach(t => expanded.add(t));
  }

  const ranked = PEOPLE_CORPUS.map(person => {
    const hay = [person.name, person.role, person.organization, person.topicLabel, person.bio, ...person.tags].join(' ').toLowerCase();
    const directHits: string[] = [];
    let score = 30;
    for (const tok of expanded) {
      if (hay.includes(tok)) {
        directHits.push(tok);
        score += person.tags.includes(tok) ? 14 : 8;
      }
    }
    if (person.counterparty) score += 10;
    return { person, rawRelevance: Math.min(100, score), directHits: [...new Set(directHits)] };
  });

  ranked.sort((a, b) => b.rawRelevance - a.rawRelevance);
  return ranked.slice(0, limit);
}
