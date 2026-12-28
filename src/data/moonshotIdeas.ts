/* 15 High-Value People-Matching & Dealmaking Intents + Curated Builders for LokaChat */

export type IdeaChannel = 'All' | 'Frontiers' | 'Humanity' | 'Creation';

export type IntentBadgeType =
  | 'FUNDRAISING'
  | 'CASH-FLOW DEAL'
  | 'CO-FOUNDER'
  | 'ENTERPRISE'
  | 'AI TALENT'
  | 'FRONTIER';

export interface MoonshotIdea {
  id: string;
  indexLabel: string;
  title: string;
  category: Exclude<IdeaChannel, 'All'>;
  tag: string;
  intentBadge: IntentBadgeType;
  timestampLabel: string;
  dealTarget: string;
  lookingFor: string;
  broadcastLine: string;
  impossibleBefore: string;
  aiUnlock: string;
  firstStep: string;
  query: string;
  relLeft: string;
  relRight: string;
  suggestedCaller: {
    name: string;
    role: string;
    org: string;
    initials: string;
  };
}

export interface FeaturedBuilder {
  key: string;
  name: string;
  initials: string;
  role: string;
  organization: string;
  specialty: string;
  topicLabel: string;
  askFirst: string;
  tags: string[];
}

export const TOTAL_DIRECTORY_COUNT = 2174;

export const IDEA_CHANNELS: IdeaChannel[] = ['All', 'Frontiers', 'Humanity', 'Creation'];

export const MOONSHOT_IDEAS: MoonshotIdea[] = [
  {
    id: 'saas-arr-cashflow-bids',
    indexLabel: '01',
    title: 'List SaaS ARR for Non-Dilutive Institutional Bids',
    category: 'Frontiers',
    tag: 'CASH-FLOW EXCHANGE',
    intentBadge: 'CASH-FLOW DEAL',
    timestampLabel: 'Live · 2m ago',
    dealTarget: '$150K–$500K Facility',
    lookingFor:
      'Finding recurring-revenue exchange founders & credit underwriters who price verified B2B SaaS contracts with zero equity dilution.',
    broadcastLine:
      'Connecting $50K+ MRR SaaS founders with institutional cash-flow bidders using clean billing telemetry',
    impossibleBefore:
      'Founders had to sell 15–20% equity or spend 4 months in opaque bank underwriting just to pull forward contracted annual revenue.',
    aiUnlock:
      'Real-time Stripe/ERP ledger verification + cohort churn modeling lets institutional buyers underwrite recurring cash flows in 24 hours.',
    firstStep:
      'Verify raw billing cohorts with 2 recurring-revenue underwriters and benchmark advance rates before opening bids.',
    query: 'recurring revenue exchange cash flow underwriting fintech founder institutional credit',
    relLeft: 'SaaS Founders ($50K+ MRR)',
    relRight: 'Institutional Cash-Flow Buyers',
    suggestedCaller: {
      name: 'Harry Hurst',
      role: 'Co-founder & former co-CEO',
      org: 'Pipe',
      initials: 'HH',
    },
  },
  {
    id: 'ai-agent-infra-preseed',
    indexLabel: '02',
    title: 'AI Agent Runtime & Tooling Pre-Seed Lead',
    category: 'Frontiers',
    tag: 'SEED CAPITAL',
    intentBadge: 'FUNDRAISING',
    timestampLabel: 'Live · 4m ago',
    dealTarget: '$500K–$1.5M Pre-Seed',
    lookingFor:
      'Hunting technical angels and developer-tool seed funds actively writing $100K–$500K checks into verifiable multi-agent runtimes.',
    broadcastLine:
      'Raising a fast pre-seed from operator angels who built developer platforms, eval pipelines, or agent sandboxes',
    impossibleBefore:
      'Generalist funds struggled to distinguish thin prompt wrappers from durable agent infrastructure without deep technical diligence.',
    aiUnlock:
      'Twin-to-Twin pre-qualification matches founders directly with ex-CTO angels who inspect live GitHub repos and latency benchmarks first.',
    firstStep:
      'Run Twin pre-qualification across 10 developer-tool seed leads and share a 90-second live runtime benchmark.',
    query: 'developer tools AI agent infrastructure seed investor technical angel founder',
    relLeft: 'Agent Infrastructure Founders',
    relRight: 'Technical Seed Investors',
    suggestedCaller: {
      name: 'Patrick Collison',
      role: 'Co-founder & CEO',
      org: 'Stripe',
      initials: 'PC',
    },
  },
  {
    id: 'founding-cto-realtime-voice',
    indexLabel: '03',
    title: 'Founding CTO for Sub-300ms Multilingual Voice AI',
    category: 'Creation',
    tag: 'TECHNICAL CO-FOUNDER',
    intentBadge: 'CO-FOUNDER',
    timestampLabel: 'Live · 7m ago',
    dealTarget: 'Founding CTO · 25–40%',
    lookingFor:
      'Seeking a hands-on WebRTC & real-time speech systems engineer to co-build encrypted, voice-preserving audio rooms across 30 languages.',
    broadcastLine:
      'Matching a product founder with a low-latency audio/WebRTC CTO ready to ship day-one voice infrastructure',
    impossibleBefore:
      'Finding a rare systems engineer who understands both WebRTC jitter buffers and streaming speech models took 6+ months of cold recruiting.',
    aiUnlock:
      'Cross-platform hunting across GitHub audio repos, X builders, and verified founders surfaces hands-on speech engineers in minutes.',
    firstStep:
      'Pre-qualify 5 WebRTC/speech builders via Twin-to-Twin technical screening and pair-code a 20-minute latency test.',
    query: 'WebRTC real-time speech translation low latency voice AI audio systems CTO engineer',
    relLeft: 'Voice AI Product Founder',
    relRight: 'WebRTC & Speech Systems CTO',
    suggestedCaller: {
      name: 'Yuki Takahashi',
      role: 'Realtime Audio Lead',
      org: 'BabelRoom',
      initials: 'YT',
    },
  },
  {
    id: 'enterprise-fintech-risk-buyers',
    indexLabel: '04',
    title: 'Enterprise FinTech Risk & Compliance Design Partners',
    category: 'Frontiers',
    tag: 'ENTERPRISE PIPELINE',
    intentBadge: 'ENTERPRISE',
    timestampLabel: 'Live · 11m ago',
    dealTarget: '$120K ACV Design Partner',
    lookingFor:
      'Connecting with VP Risk, Head of Compliance, and Engineering leads at Series B+ fintechs adopting automated underwriting audits.',
    broadcastLine:
      'Signing 3 paid enterprise design partners who need deterministic audit trails for AI-assisted credit decisions',
    impossibleBefore:
      'Cold outbound into enterprise risk leaders averaged <1% reply rates because generic SDR emails missed real regulatory pain points.',
    aiUnlock:
      'Twins negotiate compliance scope, SOC2 fit, and pilot ROI directly before booking a 15-minute live architecture call.',
    firstStep:
      'Target 8 fintech risk & payments leaders with a tailored audit-trail sandbox and secure 2 pilot commitments.',
    query: 'fintech risk underwriting payments compliance infrastructure VP engineering founder',
    relLeft: 'AI Compliance Founders',
    relRight: 'FinTech Risk & Compliance Buyers',
    suggestedCaller: {
      name: 'Hayden Adams',
      role: 'Founder',
      org: 'Uniswap',
      initials: 'HA',
    },
  },
  {
    id: 'founding-rl-posttraining-lead',
    indexLabel: '05',
    title: 'Founding RL & Post-Training Systems Engineer',
    category: 'Frontiers',
    tag: 'CORE ML HIRE',
    intentBadge: 'AI TALENT',
    timestampLabel: 'Live · 15m ago',
    dealTarget: '$280K+ · Founding Equity',
    lookingFor:
      'Hunting senior post-training & RLHF engineers who shipped verifiable reward loops, synthetic data pipelines, and GPU inference kernels.',
    broadcastLine:
      'Recruiting a hands-on ML systems builder directly from open-source GitHub commits and X research threads',
    impossibleBefore:
      'Top post-training engineers ignore recruiter InMails and rarely appear on traditional job boards.',
    aiUnlock:
      'Live GitHub + X + Graph hunting verifies actual shipped PRs, evaluation harnesses, and inference optimizations before outreach.',
    firstStep:
      'Pull top GitHub/X RL contributors, run Twin technical alignment, and send a direct founder-to-engineer benchmark note.',
    query: 'reinforcement learning post-training LLM inference CUDA evaluation machine learning engineer',
    relLeft: 'Frontier AI Lab Founders',
    relRight: 'RL & Inference Systems Engineers',
    suggestedCaller: {
      name: 'Elena Vance',
      role: 'Formal Methods Lead',
      org: 'Axiom Lab',
      initials: 'EV',
    },
  },
  {
    id: 'b2b-invoice-liquidity-pool',
    indexLabel: '06',
    title: 'B2B Trade Receivables & Net-60 Invoice Liquidity',
    category: 'Frontiers',
    tag: 'CREDIT LIQUIDITY',
    intentBadge: 'CASH-FLOW DEAL',
    timestampLabel: 'Live · 19m ago',
    dealTarget: '$300K–$2M Asset Pool',
    lookingFor:
      'Finding private credit operators and B2B marketplace founders who turn verified enterprise net-60 invoices into instant working capital.',
    broadcastLine:
      'Structuring a repeatable receivables facility with marketplace operators and specialty finance buyers',
    impossibleBefore:
      'Small B2B marketplaces lacked standardized invoice verification, locking up millions in 60-to-90-day receivables.',
    aiUnlock:
      'Automated counterparty verification + cryptographic commitment ledgers cut default ambiguity and attract institutional liquidity.',
    firstStep:
      'Compare advance terms across 3 specialty credit founders and align on counterparty verification criteria.',
    query: 'B2B marketplace fintech credit receivables working capital liquidity founder',
    relLeft: 'B2B Marketplace Operators',
    relRight: 'Private Credit Underwriters',
    suggestedCaller: {
      name: 'Harry Hurst',
      role: 'Co-founder & former co-CEO',
      org: 'Pipe',
      initials: 'HH',
    },
  },
  {
    id: 'healthcare-ai-seed-syndicate',
    indexLabel: '07',
    title: 'Vertical Healthcare & Clinical AI Seed Syndicate',
    category: 'Humanity',
    tag: 'HEALTHCARE SEED',
    intentBadge: 'FUNDRAISING',
    timestampLabel: 'Live · 24m ago',
    dealTarget: '$2M–$4M Seed Round',
    lookingFor:
      'Finding digital-health founders and clinical-tech seed partners with warm hospital CIO & payer distribution access.',
    broadcastLine:
      'Assembling a high-conviction healthcare seed syndicate with real clinical deployment channels',
    impossibleBefore:
      'Clinical AI startups died in 18-month hospital procurement cycles without investors who already held health-system trust.',
    aiUnlock:
      'Targeted multi-platform matching locates clinician-founders and health-tech angels who already cleared HIPAA & EHR integrations.',
    firstStep:
      'Pre-qualify 6 clinical-AI investors on hospital distribution overlap before sending the live pilot deck.',
    query: 'digital health clinical AI biotech genomics healthcare investor founder',
    relLeft: 'Clinical AI Founders',
    relRight: 'Health-Tech Seed Syndicates',
    suggestedCaller: {
      name: 'Dr. Maya Lin',
      role: 'Clinical Data Architect',
      org: 'Baseline Health',
      initials: 'ML',
    },
  },
  {
    id: 'technical-gtm-cofounder',
    indexLabel: '08',
    title: 'Founding GTM Co-Founder for Bottom-Up DevTools',
    category: 'Creation',
    tag: 'GTM CO-FOUNDER',
    intentBadge: 'CO-FOUNDER',
    timestampLabel: 'Live · 31m ago',
    dealTarget: 'Co-Founder · 15–30%',
    lookingFor:
      'Seeking an ex-founder or founding GTM lead who grew a developer tool from $0 to $3M ARR via GitHub, X, and technical communities.',
    broadcastLine:
      'Pairing an open-source technical founder with a builder-native GTM partner who speaks developer workflows',
    impossibleBefore:
      'Traditional enterprise sales leaders struggled with self-serve developer adoption, while technical founders lacked outbound velocity.',
    aiUnlock:
      'Evidence scoring identifies operators who previously scaled open-source communities into paid enterprise contracts.',
    firstStep:
      'Run Twin pre-match on 6 DevTools GTM founders to validate ICP thesis, equity expectations, and 90-day revenue plan.',
    query: 'developer tools open source growth GTM SaaS founder sales engineering',
    relLeft: 'Open-Source Product CTO',
    relRight: 'Developer-Native GTM Co-Founder',
    suggestedCaller: {
      name: 'Patrick Collison',
      role: 'Co-founder & CEO',
      org: 'Stripe',
      initials: 'PC',
    },
  },
  {
    id: 'microplastic-enzyme-lab-partner',
    indexLabel: '09',
    title: 'Ambient Microplastic Enzyme Wet-Lab & Pilot Partner',
    category: 'Frontiers',
    tag: 'BIO-FOUNDRY',
    intentBadge: 'FRONTIER',
    timestampLabel: 'Live · 38m ago',
    dealTarget: '$250K Research Pilot',
    lookingFor:
      'Connecting generative protein-design founders with automated bio-foundries and municipal water operators to assay cold-active PET hydrolases.',
    broadcastLine:
      'Partnering AI protein designers with wet-lab foundries for 48-hour ambient wastewater enzyme trials',
    impossibleBefore:
      'Natural plastic-eating enzymes required 65°C industrial reactors and years of blind directed evolution before field validation.',
    aiUnlock:
      'Diffusion protein backbones + zero-shot thermostability predictors produce 96 testable cold-active variants in a single weekend.',
    firstStep:
      'Match with 2 synthetic-biology foundry leads to run a 96-variant 18°C catalytic benchmark this quarter.',
    query: 'protein design generative biology enzyme engineering synthetic biology biotech founder',
    relLeft: 'Protein ML Architects',
    relRight: 'Bio-Foundry & Water Operators',
    suggestedCaller: {
      name: 'Dr. Soren Lind',
      role: 'Enzyme Design Founder',
      org: 'PolyClear Bio',
      initials: 'SL',
    },
  },
  {
    id: 'sovereign-nostr-vault-enterprise',
    indexLabel: '10',
    title: 'Sovereign Nostr E2EE Vault for Family Offices',
    category: 'Humanity',
    tag: 'ZERO-TRUST VAULT',
    intentBadge: 'ENTERPRISE',
    timestampLabel: 'Live · 44m ago',
    dealTarget: '$80K–$200K Pilot',
    lookingFor:
      'Finding cryptography architects and private-wealth CTOs who need local-first, end-to-end encrypted memory & document vaults.',
    broadcastLine:
      'Deploying sovereign Nostr E2EE storage with key-sharded recovery for privacy-sensitive families and funds',
    impossibleBefore:
      'Sensitive family archives and private records were trapped inside proprietary SaaS clouds with vendor lock-in and breach exposure.',
    aiUnlock:
      'Local-first AI indexing paired with Nostr NIP-44 encryption gives instant private search without ever exposing plaintext to servers.',
    firstStep:
      'Connect with 3 cryptography & security founders to audit key-recovery UX for non-technical principals.',
    query: 'Nostr cryptography local-first encrypted storage security privacy protocol founder',
    relLeft: 'Cryptography Protocol Builders',
    relRight: 'Family Office & Security CTOs',
    suggestedCaller: {
      name: 'Kenji Sato',
      role: 'Protocol Architect',
      org: 'RelayZero',
      initials: 'KS',
    },
  },
  {
    id: 'sim-to-real-robotics-lead',
    indexLabel: '11',
    title: 'Staff Robotics & Sim-to-Real VLA Policy Engineer',
    category: 'Creation',
    tag: 'EMBODIED AI',
    intentBadge: 'AI TALENT',
    timestampLabel: 'Live · 52m ago',
    dealTarget: 'Staff Robotics · Equity',
    lookingFor:
      'Hunting embodied-AI engineers who trained real robot manipulation policies on commodity actuators using Isaac Gym or MuJoCo.',
    broadcastLine:
      'Hiring a hands-on robotics policy builder to take open-hardware manipulation from CAD to real kitchen tasks in 14 days',
    impossibleBefore:
      'Mobile manipulators required $250K custom actuator stacks and multi-year control-theory PhD teams.',
    aiUnlock:
      'Quasi-direct-drive commodity motors + overnight vision-language-action training compress hardware iteration to days.',
    firstStep:
      'Hunt active GitHub robotics maintainers and pre-qualify on real teleop transfer benchmarks.',
    query: 'robotics manipulation sim-to-real VLA embodied AI open hardware actuator engineer founder',
    relLeft: 'Open Robotics Founders',
    relRight: 'VLA & Mechatronics Engineers',
    suggestedCaller: {
      name: 'Liam Chen',
      role: 'Embodied AI Builder',
      org: 'OpenArm Collective',
      initials: 'LC',
    },
  },
  {
    id: 'creator-cinema-angel-checks',
    indexLabel: '12',
    title: 'Operator Angels for 1-Person AI Cinema Engine',
    category: 'Creation',
    tag: 'ANGEL SYNDICATE',
    intentBadge: 'FUNDRAISING',
    timestampLabel: 'Live · 1h ago',
    dealTarget: '$100K–$300K Angel Checks',
    lookingFor:
      'Looking for operator angels in generative video, 3D Gaussian splatting, and creator tools backing a coherent feature-film pipeline.',
    broadcastLine:
      'Raising $300K from creative-tech founders who shipped video diffusion, 3D world-state, or VFX products',
    impossibleBefore:
      'Feature-length sci-fi demanded $40M+ studio budgets and hundreds of artists before a single frame reached audiences.',
    aiUnlock:
      'Persistent 3D Gaussian-splat sets + camera-controllable video diffusion turn one director into an independent studio.',
    firstStep:
      'Share our 4-minute continuity proof reel with 5 generative-media angels pre-qualified via Twin-to-Twin.',
    query: 'generative video 3D Gaussian splatting cinema VFX creator tools AI founder investor',
    relLeft: 'AI Cinema Engine Founders',
    relRight: 'Generative Media Angels',
    suggestedCaller: {
      name: 'Julian Mercer',
      role: 'AI Film Director',
      org: 'FrameZero Studio',
      initials: 'JM',
    },
  },
  {
    id: 'als-emg-voice-clinical-collab',
    indexLabel: '13',
    title: 'Non-Invasive Surface EMG Speech Hardware Co-Builders',
    category: 'Humanity',
    tag: 'NEURO-VOICE',
    intentBadge: 'FRONTIER',
    timestampLabel: 'Live · 1h ago',
    dealTarget: 'Clinical Pilot · 25 Beta',
    lookingFor:
      'Connecting edge biosignal hardware engineers with speech-language pathologists to ship a $240 assistive voice neckband for ALS patients.',
    broadcastLine:
      'Restoring sub-180ms natural conversational speech via non-invasive surface EMG + personal voice cloning',
    impossibleBefore:
      'Implanted BCIs required risky neurosurgery, while eye-tracking boards crawled at 8 words per minute with robotic voices.',
    aiUnlock:
      'Tiny edge neural decoders read faint sub-vocal EMG micro-signals and stream personalized speech cloned from 60s of home video.',
    firstStep:
      'Pair 2 wearable-EMG engineers with 1 ALS clinical partner to ship 25 beta neckbands this quarter.',
    query: 'neural interface wearable EMG speech synthesis accessibility medical hardware founder',
    relLeft: 'Edge Biosignal Engineers',
    relRight: 'ALS Clinical & Speech Partners',
    suggestedCaller: {
      name: 'Hannah Brooks',
      role: 'Assistive BCI Founder',
      org: 'SilentVoice Labs',
      initials: 'HB',
    },
  },
  {
    id: 'edge-vlm-smart-glasses-odm',
    indexLabel: '14',
    title: 'Sub-$150 Assistive Smart Glasses ODM & VLM Partners',
    category: 'Humanity',
    tag: 'OPEN HARDWARE',
    intentBadge: 'ENTERPRISE',
    timestampLabel: 'Live · 2h ago',
    dealTarget: '$150K Supply Chain Pilot',
    lookingFor:
      'Seeking hardware supply-chain leads and quantized on-device VLM engineers to manufacture $142 BOM spatial-audio glasses.',
    broadcastLine:
      'Shipping real-time spatial narration & live captioning glasses under $150 with zero cloud subscription lock-in',
    impossibleBefore:
      'Assistive smart glasses cost $3,500+, depended on brittle cloud fees, and died after 90 minutes of battery life.',
    aiUnlock:
      'Quantized 2B vision-language models on phone NPUs pair with lightweight open-frame cameras and bone-conduction audio.',
    firstStep:
      'Align with 2 industrial ODM founders on a 1,000-unit BOM under $142 and open-source the offline VLM APK.',
    query: 'edge computer vision wearable hardware supply chain smart glasses VLM founder',
    relLeft: 'On-Device VLM Engineers',
    relRight: 'Hardware Supply-Chain & ODM Leads',
    suggestedCaller: {
      name: 'Tomas Rivera',
      role: 'Hardware Systems Lead',
      org: 'ClearSight Open',
      initials: 'TR',
    },
  },
  {
    id: 'formal-verification-lean4-bounties',
    indexLabel: '15',
    title: 'Formal Verification & Lean 4 Proof Pipeline Partners',
    category: 'Frontiers',
    tag: 'FORMAL MATH',
    intentBadge: 'FRONTIER',
    timestampLabel: 'Live · 2h ago',
    dealTarget: 'Co-Invest & GPU Compute',
    lookingFor:
      'Finding formal-methods researchers and distributed GPU engineers building machine-checkable Lean 4 verification for mission-critical code.',
    broadcastLine:
      'Pairing Lean 4 theorem-prover researchers with GPU systems engineers for automated proof verification',
    impossibleBefore:
      'Handcrafted formal proofs took years of rare PhD labor, restricting machine-checked verification to tiny aerospace kernels.',
    aiUnlock:
      'Neural tactic generation + distributed SAT clause synthesis prunes search trees by 10^8x while emitting 100% checkable certificates.',
    firstStep:
      'Recruit 3 Lean 4 & distributed systems researchers to publish an open verifiable proof bounty ledger.',
    query: 'formal verification Lean 4 theorem prover distributed systems GPU cryptography researcher',
    relLeft: 'Formal Methods Researchers',
    relRight: 'Distributed GPU Systems Engineers',
    suggestedCaller: {
      name: 'Elena Vance',
      role: 'Formal Methods Lead',
      org: 'Axiom Lab',
      initials: 'EV',
    },
  },
];

export const FEATURED_BUILDERS: FeaturedBuilder[] = [
  {
    key: 'harry-hurst',
    name: 'Harry Hurst',
    initials: 'HH',
    role: 'Co-founder & former co-CEO',
    organization: 'Pipe',
    specialty: 'Recurring-Revenue Exchange',
    topicLabel: 'Getting institutional bids on future cash flows',
    askFirst: 'What underwriting records unlocked your first institutional bid?',
    tags: ['exchange', 'underwriting', 'cashflow', 'bids'],
  },
  {
    key: 'hayden-adams',
    name: 'Hayden Adams',
    initials: 'HA',
    role: 'Founder',
    organization: 'Uniswap',
    specialty: 'Protocol Liquidity',
    topicLabel: 'Bootstrapping day-one market liquidity',
    askFirst: 'What convinced your very first liquidity providers to commit capital?',
    tags: ['protocol', 'liquidity', 'exchange', 'marketplace'],
  },
  {
    key: 'patrick-collison',
    name: 'Patrick Collison',
    initials: 'PC',
    role: 'Co-founder & CEO',
    organization: 'Stripe',
    specialty: 'Financial Infrastructure',
    topicLabel: 'Developer-first payment underwriting & global rails',
    askFirst: 'Which early underwriting bottleneck forced you to rebuild risk infrastructure?',
    tags: ['payments', 'infrastructure', 'developer', 'fintech'],
  },
  {
    key: 'elena-vance',
    name: 'Elena Vance',
    initials: 'EV',
    role: 'Formal Methods Lead',
    organization: 'Axiom Lab',
    specialty: 'Lean 4 & SAT Proofs',
    topicLabel: 'AI-assisted formal math & verification pipelines',
    askFirst: 'How do you shard proof obligations without losing Lean 4 composability?',
    tags: ['math', 'lean4', 'formal', 'research'],
  },
  {
    key: 'kenji-sato',
    name: 'Kenji Sato',
    initials: 'KS',
    role: 'Protocol Architect',
    organization: 'RelayZero',
    specialty: 'Nostr E2EE Systems',
    topicLabel: 'Zero-trust encrypted relays & sovereign memory',
    askFirst: 'What key-rotation UX actually survives non-technical family usage?',
    tags: ['nostr', 'cryptography', 'e2ee', 'relay'],
  },
  {
    key: 'liam-chen',
    name: 'Liam Chen',
    initials: 'LC',
    role: 'Embodied AI Builder',
    organization: 'OpenArm Collective',
    specialty: 'Open Robotics & VLA',
    topicLabel: '14-day open manipulators & sim-to-real policies',
    askFirst: 'Which actuator failure mode broke your first 100 hours of kitchen teleop?',
    tags: ['robotics', 'vla', 'hardware', 'embodied'],
  },
];
