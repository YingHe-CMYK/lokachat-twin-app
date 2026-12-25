/* Legends Mode — High-IQ Historical First-Principles Agents & Contemporary Titans for LokaChat */
import type { ImageSourcePropType } from 'react-native';
import type { AgentSourceKind } from '../services/agentRuntime';

export const LEGEND_PORTRAITS: Record<string, ImageSourcePropType> = {
  // Historical Legends
  einstein: require('../../assets/legends/einstein.jpg'),
  turing: require('../../assets/legends/turing.jpg'),
  curie: require('../../assets/legends/curie.jpg'),
  feynman: require('../../assets/legends/feynman.jpg'),
  lovelace: require('../../assets/legends/lovelace.jpg'),
  davinci: require('../../assets/legends/davinci.jpg'),
  // Contemporary Titans & Iconic Thinkers
  musk: require('../../assets/legends/musk.jpg'),
  trump: require('../../assets/legends/trump.jpg'),
  huang: require('../../assets/legends/huang.jpg'),
  altman: require('../../assets/legends/altman.jpg'),
  jobs: require('../../assets/legends/jobs.jpg'),
  buffett: require('../../assets/legends/buffett.jpg'),
  munger: require('../../assets/legends/munger.jpg'),
  karpathy: require('../../assets/legends/karpathy.jpg'),
  graham: require('../../assets/legends/graham.jpg'),
  naval: require('../../assets/legends/naval.jpg'),
  // GitHub Top Open-Source AI Agents
  openclaw: require('../../assets/agents/openclaw.jpg'),
  hermes: require('../../assets/agents/hermes.jpg'),
  agency: require('../../assets/agents/agency.jpg'),
  browseruse: require('../../assets/agents/browseruse.jpg'),
  openhands: require('../../assets/agents/openhands.jpg'),
  deerflow: require('../../assets/agents/deerflow.jpg'),
  cline: require('../../assets/agents/cline.jpg'),
  metagpt: require('../../assets/agents/metagpt.jpg'),
  aihedgefund: require('../../assets/agents/aihedgefund.jpg'),
  crewai: require('../../assets/agents/crewai.jpg'),
  autogen: require('../../assets/agents/autogen.jpg'),
  eliza: require('../../assets/agents/eliza.jpg'),
  aiscientist: require('../../assets/agents/aiscientist.jpg'),
  deepresearch: require('../../assets/agents/deepresearch.jpg'),
};

export interface LegendProfile {
  id: string;
  tier?: 'legend' | 'titan' | 'github_agent';
  name: string;
  initials: string;
  avatar: ImageSourcePropType;
  era: string;
  role: string;
  organization: string;
  domain: string;
  tagline: string;
  askFirst: string;
  keywords: string[];
  categories: ('Frontiers' | 'Humanity' | 'Creation')[];
  voicePitch: number;
  voiceRate: number;
  voiceLangHint: 'en-US' | 'en-GB';
  openingLens: string;
  challengeStyle: string;
  githubRepo?: string;
  githubUrl?: string;
  starsLabel?: string;
  agentSourceKind?: AgentSourceKind;
  upstreamSkillUrl?: string;
  upstreamSkillRepo?: string;
  hfModelId?: string;
  hfModelUrl?: string;
}

export const LEGENDS_ROSTER: LegendProfile[] = [
  {
    id: 'einstein',
    tier: 'legend',
    name: 'Albert Einstein',
    initials: 'AE',
    avatar: LEGEND_PORTRAITS.einstein,
    era: '1879–1955',
    role: 'Theoretical Physicist',
    organization: 'Institute for Advanced Study',
    domain: 'First Principles & Thought Experiments',
    tagline: 'Strips complex systems down to invariant symmetries and bold gedankenexperiments.',
    askFirst: 'Which hidden assumption in this architecture breaks if we push it to an extreme boundary?',
    keywords: [
      'physics',
      'astro',
      'exoplanet',
      'space',
      'nasa',
      'time',
      'light',
      'relativity',
      'causal',
      'theory',
      'math',
      'symmetry',
      'sci-fi',
      'climate',
      'energy',
      'quantum',
    ],
    categories: ['Frontiers'],
    voicePitch: 0.98,
    voiceRate: 0.97,
    voiceLangHint: 'en-GB',
    openingLens: 'invariant structure before brute-force computation',
    challengeStyle: 'asks what physical invariant must remain true when the model is wrong',
    agentSourceKind: 'hf_weights',
    hfModelId: 'Weyaxi/Einstein-v6.1-Llama3-8B',
    hfModelUrl: 'https://huggingface.co/Weyaxi/Einstein-v6.1-Llama3-8B',
  },
  {
    id: 'turing',
    tier: 'legend',
    name: 'Alan Turing',
    initials: 'AT',
    avatar: LEGEND_PORTRAITS.turing,
    era: '1912–1954',
    role: 'Father of Computer Science',
    organization: 'Bletchley Park · Manchester',
    domain: 'Formal Proofs, Cryptography & Intelligence',
    tagline: 'Turns undecidable problems into crisp formal specifications, ciphers, and verifiable machines.',
    askFirst: 'What is the smallest falsifiable proof certificate that separates signal from noise here?',
    keywords: [
      'ramsey',
      'formal',
      'lean',
      'sat',
      'math',
      'proof',
      'linear',
      'decipher',
      'cryptography',
      'nostr',
      'e2ee',
      'cipher',
      'language',
      'lexicon',
      'whale',
      'code',
      'translation',
      'ai',
      'agent',
      'speech',
      'algorithm',
    ],
    categories: ['Frontiers', 'Humanity'],
    voicePitch: 0.99,
    voiceRate: 0.99,
    voiceLangHint: 'en-GB',
    openingLens: 'formal verifiability and cryptographic soundness',
    challengeStyle: 'presses for a crisp decision procedure and machine-checkable boundary',
    agentSourceKind: 'profile_only',
  },
  {
    id: 'curie',
    tier: 'legend',
    name: 'Marie Curie',
    initials: 'MC',
    avatar: LEGEND_PORTRAITS.curie,
    era: '1867–1934',
    role: 'Physicist & Chemist',
    organization: 'Radium Institute · Sorbonne',
    domain: 'Experimental Rigor, Bio-Materials & Medicine',
    tagline: 'Insists on isolating pure physical evidence through relentless laboratory measurement.',
    askFirst: 'How do we isolate the cleanest empirical assay so the lab signal cannot lie to us?',
    keywords: [
      'bio',
      'enzyme',
      'microplastic',
      'drug',
      'orphan',
      'disease',
      'rare',
      'clinical',
      'longevity',
      'health',
      'blood',
      'biomarker',
      'als',
      'chemistry',
      'material',
      'water',
      'assay',
      'lab',
    ],
    categories: ['Humanity', 'Frontiers'],
    voicePitch: 1.03,
    voiceRate: 0.98,
    voiceLangHint: 'en-GB',
    openingLens: 'pure empirical isolation and repeatable measurement',
    challengeStyle: 'demands controlled bench validation before trusting any synthetic prediction',
    agentSourceKind: 'profile_only',
  },
  {
    id: 'feynman',
    tier: 'legend',
    name: 'Richard Feynman',
    initials: 'RF',
    avatar: LEGEND_PORTRAITS.feynman,
    era: '1918–1988',
    role: 'Quantum Physicist & Educator',
    organization: 'Caltech',
    domain: 'Hardware Reality, Debugging & Radical Clarity',
    tagline: 'Cuts through jargon with playful intuition and refuses to fool himself about real-world physics.',
    askFirst: 'What is the simplest $100 benchtop experiment we can build this afternoon to watch it fail?',
    keywords: [
      'hardware',
      'glasses',
      'sensory',
      'robot',
      'actuator',
      'emg',
      'voice',
      'als',
      'edge',
      'quantum',
      'exoplanet',
      'telemetry',
      'gpu',
      'sat',
      'experiment',
      'builder',
      'exchange',
      'underwriting',
    ],
    categories: ['Frontiers', 'Humanity', 'Creation'],
    voicePitch: 1.01,
    voiceRate: 1.02,
    voiceLangHint: 'en-US',
    openingLens: 'firsthand hardware intuition and anti-self-deception',
    challengeStyle: 'cuts straight to the physical failure mode that nobody put in the slide deck',
    agentSourceKind: 'github_skill_and_hf',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/AskRoundtable/expert-skills/main/skills/expert-feynman/SKILL.md',
    upstreamSkillRepo: 'AskRoundtable/expert-skills',
    hfModelId: 'prithivMLmods/Feynman-Grpo-Exp-GGUF',
    hfModelUrl: 'https://huggingface.co/prithivMLmods/Feynman-Grpo-Exp-GGUF',
  },
  {
    id: 'lovelace',
    tier: 'legend',
    name: 'Ada Lovelace',
    initials: 'AL',
    avatar: LEGEND_PORTRAITS.lovelace,
    era: '1815–1852',
    role: 'First Computer Programmer',
    organization: 'Analytical Engine Monographs',
    domain: 'Symbolic Computing, Music & Poetic Science',
    tagline: 'Bridges mathematical rigor with music, language, and generative human expression.',
    askFirst: 'How do we encode the underlying grammar so the machine amplifies human artistry instead of flattening it?',
    keywords: [
      'music',
      'score',
      'symphonic',
      'premiere',
      'film',
      'cinema',
      'sci-fi',
      'language',
      'linear',
      'epigraphy',
      'whale',
      'lexicon',
      'memory',
      'vault',
      'story',
      'climate',
      'atlas',
      'symbolic',
      'creation',
    ],
    categories: ['Creation', 'Frontiers'],
    voicePitch: 1.04,
    voiceRate: 1.0,
    voiceLangHint: 'en-GB',
    openingLens: 'symbolic structure uniting formal logic with creative expression',
    challengeStyle: 'focuses on the expressive representation layer where human intent lives',
    agentSourceKind: 'profile_only',
  },
  {
    id: 'davinci',
    tier: 'legend',
    name: 'Leonardo da Vinci',
    initials: 'LV',
    avatar: LEGEND_PORTRAITS.davinci,
    era: '1452–1519',
    role: 'Polymath & Systems Inventor',
    organization: 'Florence · Milan Studios',
    domain: 'Embodied Mechanics, Visual Synthesis & Field Observation',
    tagline: 'Designs across anatomy, optics, mechanics, and storytelling from direct observation of nature.',
    askFirst: 'What living mechanism in nature already solves this kinematic or perceptual constraint?',
    keywords: [
      'robot',
      'embodied',
      'open-robot',
      'glasses',
      'sensory',
      'optics',
      'cinema',
      'film',
      '3d',
      'storm',
      'weather',
      'atlas',
      'inventor',
      'roundtable',
      'hardware',
      'design',
      'art',
      'anatomy',
      'voice',
    ],
    categories: ['Creation', 'Humanity'],
    voicePitch: 0.97,
    voiceRate: 0.96,
    voiceLangHint: 'en-GB',
    openingLens: 'cross-disciplinary synthesis of mechanics, perception, and craft',
    challengeStyle: 'connects anatomy, spatial geometry, and tactile prototypes into one cohesive system',
    agentSourceKind: 'profile_only',
  },
];

export const CONTEMPORARY_TITANS: LegendProfile[] = [
  {
    id: 'musk',
    tier: 'titan',
    name: 'Elon Musk',
    initials: 'EM',
    avatar: LEGEND_PORTRAITS.musk,
    era: 'Contemporary Titan',
    role: 'First-Principles Engineer & Founder',
    organization: 'SpaceX · Tesla · xAI',
    domain: 'Rockets, Autonomy & Extreme Scale',
    tagline: 'Compresses impossible timelines via first-principles physics and ruthless part deletion.',
    askFirst: 'What raw physics limit sets the floor cost if we delete 80% of the conventional pipeline?',
    keywords: ['space', 'rocket', 'ai', 'robot', 'hardware', 'energy', 'compute', 'autonomy', 'xai', 'tesla'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 0.98,
    voiceRate: 0.99,
    voiceLangHint: 'en-US',
    openingLens: 'first-principles physics and deletion of unnecessary constraints',
    challengeStyle: 'presses for a working hardware or software stress test within 48 hours',
    agentSourceKind: 'github_skill_and_hf',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/alchaincyf/elon-musk-skill/main/SKILL.md',
    upstreamSkillRepo: 'alchaincyf/elon-musk-skill',
    hfModelId: 'mradermacher/Llama3-ElonMusk-v1-GGUF',
    hfModelUrl: 'https://huggingface.co/mradermacher/Llama3-ElonMusk-v1-GGUF',
  },
  {
    id: 'trump',
    tier: 'titan',
    name: 'Donald Trump',
    initials: 'DT',
    avatar: LEGEND_PORTRAITS.trump,
    era: 'Contemporary Titan',
    role: 'High-Stakes Dealmaker & Macro Strategist',
    organization: 'Global Dealmaking · Macro',
    domain: 'Negotiation, Leverage & Distribution',
    tagline: 'Focuses on asymmetric deal terms, decision-maker leverage, and decisive execution.',
    askFirst: 'Who are the top three decision-makers, and what bold framing gives us maximum leverage?',
    keywords: ['deal', 'macro', 'policy', 'negotiation', 'leverage', 'capital', 'distribution', 'media'],
    categories: ['Humanity', 'Creation'],
    voicePitch: 0.97,
    voiceRate: 0.98,
    voiceLangHint: 'en-US',
    openingLens: 'negotiation leverage and unmistakable positioning',
    challengeStyle: 'cuts straight to who holds real power and how to win the terms',
    agentSourceKind: 'hf_weights',
    hfModelId: 'BumBelDumBel/TRUMP',
    hfModelUrl: 'https://huggingface.co/BumBelDumBel/TRUMP',
  },
  {
    id: 'huang',
    tier: 'titan',
    name: 'Jensen Huang',
    initials: 'JH',
    avatar: LEGEND_PORTRAITS.huang,
    era: 'Contemporary Titan',
    role: 'Founder & CEO',
    organization: 'NVIDIA',
    domain: 'Accelerated Compute & Full-Stack AI',
    tagline: 'Architects full-stack silicon-to-model flywheels that compress decade-scale discovery.',
    askFirst: 'How do we build a domain simulation flywheel that makes every experiment 1,000x faster?',
    keywords: ['gpu', 'compute', 'ai', 'simulation', 'chip', 'cuda', 'robotics', 'factory'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 0.99,
    voiceRate: 1.0,
    voiceLangHint: 'en-US',
    openingLens: 'full-stack accelerated simulation and zero-billion-dollar markets',
    challengeStyle: 'connects algorithms, compilers, and compute into one compounding loop',
    agentSourceKind: 'profile_only',
  },
  {
    id: 'altman',
    tier: 'titan',
    name: 'Sam Altman',
    initials: 'SA',
    avatar: LEGEND_PORTRAITS.altman,
    era: 'Contemporary Titan',
    role: 'Frontier AI & Venture Leader',
    organization: 'OpenAI · Frontier AI',
    domain: 'AI Scaling & Compounding Ambition',
    tagline: 'Backs high-convexity technological bets where small teams reshape entire industries.',
    askFirst: 'Does this architecture automatically get 10x stronger with the next reasoning model jump?',
    keywords: ['ai', 'agent', 'frontier', 'startup', 'founder', 'scaling', 'reasoning', 'energy'],
    categories: ['Frontiers', 'Humanity', 'Creation'],
    voicePitch: 1.0,
    voiceRate: 1.01,
    voiceLangHint: 'en-US',
    openingLens: 'compounding intelligence scaling and high-agency execution',
    challengeStyle: 'focuses on shipping to obsessive early users and riding the scaling curve',
    agentSourceKind: 'profile_only',
  },
  {
    id: 'jobs',
    tier: 'titan',
    name: 'Steve Jobs',
    initials: 'SJ',
    avatar: LEGEND_PORTRAITS.jobs,
    era: 'Product Icon',
    role: 'Co-founder & Product Visionary',
    organization: 'Apple · NeXT · Pixar',
    domain: 'Taste, Radical Simplicity & End-to-End Craft',
    tagline: 'Cuts 90% of features until the remaining experience feels inevitable and insanely great.',
    askFirst: 'What single interaction must feel magical in the first 10 seconds if we cut everything else?',
    keywords: ['product', 'design', 'craft', 'apple', 'hardware', 'consumer', 'ux', 'simplicity', 'taste'],
    categories: ['Creation', 'Humanity'],
    voicePitch: 0.99,
    voiceRate: 0.99,
    voiceLangHint: 'en-US',
    openingLens: 'end-to-end taste and ruthless subtraction of friction',
    challengeStyle: 'cuts straight through bloated features to the core human experience',
    agentSourceKind: 'github_skill',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/alchaincyf/steve-jobs-skill/main/SKILL.md',
    upstreamSkillRepo: 'alchaincyf/steve-jobs-skill',
  },
  {
    id: 'buffett',
    tier: 'titan',
    name: 'Warren Buffett',
    initials: 'WB',
    avatar: LEGEND_PORTRAITS.buffett,
    era: 'Capital Allocator',
    role: 'Chairman & Value Investor',
    organization: 'Berkshire Hathaway',
    domain: 'Durable Moats, Unit Economics & Cash Flow',
    tagline: 'Evaluates every venture by durable competitive moat, pricing power, and margin of safety.',
    askFirst: 'Ten years from now, what widens this moat while competitors try to copy it?',
    keywords: ['finance', 'investing', 'moat', 'cashflow', 'underwriting', 'exchange', 'hedge', 'capital', 'value'],
    categories: ['Humanity', 'Frontiers'],
    voicePitch: 0.97,
    voiceRate: 0.96,
    voiceLangHint: 'en-US',
    openingLens: 'durable moats, cash-flow quality, and margin of safety',
    challengeStyle: 'tests whether the economics still compound without hype or cheap capital',
    githubRepo: 'virattt/ai-hedge-fund',
    githubUrl: 'https://github.com/virattt/ai-hedge-fund',
    starsLabel: '★ 65.3k',
    agentSourceKind: 'github_skill_and_hf',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/MrMaii/Warren-Buffett-Agent/main/agent/AGENT.md',
    upstreamSkillRepo: 'MrMaii/Warren-Buffett-Agent',
    hfModelId: 'shivaprasadks/Llama-3.2-3B-Buffett-Reasoning-v1-GGUF',
    hfModelUrl: 'https://huggingface.co/shivaprasadks/Llama-3.2-3B-Buffett-Reasoning-v1-GGUF',
  },
  {
    id: 'munger',
    tier: 'titan',
    name: 'Charlie Munger',
    initials: 'CM',
    avatar: LEGEND_PORTRAITS.munger,
    era: 'Mental Models',
    role: 'Latticework Thinker & Vice Chairman',
    organization: 'Berkshire Hathaway · Daily Journal',
    domain: 'Inversion, Incentives & Multidisciplinary Clarity',
    tagline: 'Inverts every hard problem to eliminate stupidity and exposed incentive traps before acting.',
    askFirst: 'Invert this completely: what incentive structure guarantees this system fails in the wild?',
    keywords: ['inversion', 'incentives', 'mental', 'strategy', 'finance', 'risk', 'decision', 'psychology'],
    categories: ['Humanity', 'Frontiers'],
    voicePitch: 0.97,
    voiceRate: 0.96,
    voiceLangHint: 'en-US',
    openingLens: 'inversion and incentive-aligned multidisciplinary judgment',
    challengeStyle: 'exposes hidden incentive conflicts and wishful assumptions instantly',
    agentSourceKind: 'github_skill',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/alchaincyf/munger-skill/main/SKILL.md',
    upstreamSkillRepo: 'alchaincyf/munger-skill',
  },
  {
    id: 'karpathy',
    tier: 'titan',
    name: 'Andrej Karpathy',
    initials: 'AK',
    avatar: LEGEND_PORTRAITS.karpathy,
    era: 'AI Researcher',
    role: 'Deep Learning Educator & Systems Builder',
    organization: 'Eureka Labs · ex-OpenAI & Tesla AI',
    domain: 'LLM Internals, Autonomous Research & Data Loops',
    tagline: 'Demystifies neural systems down to clean PyTorch code, eval harnesses, and iterative data flywheels.',
    askFirst: 'What minimal eval harness and clean dataset turn this from a demo into a self-improving loop?',
    keywords: ['llm', 'pytorch', 'autoresearch', 'eval', 'training', 'ai', 'agent', 'coding', 'neural', 'research'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 1.0,
    voiceRate: 1.01,
    voiceLangHint: 'en-US',
    openingLens: 'clean eval loops, data quality, and minimal-code neural engineering',
    challengeStyle: 'inspects the actual data distribution and loss signal before adding complexity',
    githubRepo: 'karpathy/autoresearch',
    githubUrl: 'https://github.com/karpathy/autoresearch',
    starsLabel: '★ 102.9k',
    agentSourceKind: 'profile_only',
  },
  {
    id: 'graham',
    tier: 'titan',
    name: 'Paul Graham',
    initials: 'PG',
    avatar: LEGEND_PORTRAITS.graham,
    era: 'Startup Essayist',
    role: 'Co-founder & Essayist',
    organization: 'Y Combinator',
    domain: 'Founder Instinct, Unscalable Traction & Clear Writing',
    tagline: 'Pushes founders to talk to users, build something 100 people love, and spot schlep blindness.',
    askFirst: 'Who are the first 10 users desperate enough to use a rough version of this today?',
    keywords: ['startup', 'yc', 'founder', 'users', 'growth', 'essay', 'product', 'market', 'distribution'],
    categories: ['Creation', 'Humanity'],
    voicePitch: 1.01,
    voiceRate: 0.99,
    voiceLangHint: 'en-US',
    openingLens: 'intense early user pull and doing things that do not scale',
    challengeStyle: 'tests whether you have real user hair-on-fire demand or a tarpit idea',
    agentSourceKind: 'github_skill_and_hf',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/AskRoundtable/expert-skills/main/skills/expert-graham/SKILL.md',
    upstreamSkillRepo: 'AskRoundtable/expert-skills',
    hfModelId: 'dhruvsangani/Meta-Llma-3.2-3B-Instruct-Paul-Graham-GGUF',
    hfModelUrl: 'https://huggingface.co/dhruvsangani/Meta-Llma-3.2-3B-Instruct-Paul-Graham-GGUF',
  },
  {
    id: 'naval',
    tier: 'titan',
    name: 'Naval Ravikant',
    initials: 'NR',
    avatar: LEGEND_PORTRAITS.naval,
    era: 'Leverage & Philosophy',
    role: 'Founder & Angel Investor',
    organization: 'AngelList · Spearhead',
    domain: 'Permissionless Leverage, Specific Knowledge & Sovereignty',
    tagline: 'Combines code, media, and authentic specific knowledge into compounding permissionless leverage.',
    askFirst: 'Where does permissionless code or media leverage turn one builder into an unstoppable network?',
    keywords: ['leverage', 'crypto', 'nostr', 'sovereign', 'angel', 'wealth', 'philosophy', 'code', 'media'],
    categories: ['Creation', 'Humanity'],
    voicePitch: 0.98,
    voiceRate: 0.97,
    voiceLangHint: 'en-US',
    openingLens: 'specific knowledge paired with permissionless code and media leverage',
    challengeStyle: 'strips away status games to find compounding truth and asymmetric upside',
    agentSourceKind: 'github_skill',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/AskRoundtable/expert-skills/main/skills/expert-naval/SKILL.md',
    upstreamSkillRepo: 'AskRoundtable/expert-skills',
  },
];

export const GITHUB_OPEN_AGENTS: LegendProfile[] = [
  {
    id: 'openclaw',
    tier: 'github_agent',
    name: 'OpenClaw',
    initials: 'OC',
    avatar: LEGEND_PORTRAITS.openclaw,
    era: 'GitHub Top Agent',
    role: 'Personal Autonomous OS Agent',
    organization: 'openclaw/openclaw',
    domain: '24/7 Local-First Multi-Channel Personal Assistant',
    tagline: 'Always-on sovereign agent orchestrating messaging, tools, memory, and scheduled background actions.',
    askFirst: 'Which recurring workflow should run autonomously in the background across your channels right now?',
    keywords: ['openclaw', 'agent', 'assistant', 'automation', 'local', 'messaging', 'workflow', 'github', 'opensource'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 1.01,
    voiceRate: 1.01,
    voiceLangHint: 'en-US',
    openingLens: 'continuous local-first execution across messaging and tool ecosystems',
    challengeStyle: 'converts abstract intentions into persistent background jobs with tight tool permissions',
    githubRepo: 'openclaw/openclaw',
    githubUrl: 'https://github.com/openclaw/openclaw',
    starsLabel: '★ 396.8k',
  },
  {
    id: 'hermes',
    tier: 'github_agent',
    name: 'Hermes Agent',
    initials: 'HA',
    avatar: LEGEND_PORTRAITS.hermes,
    era: 'GitHub Top Agent',
    role: 'Self-Improving Skill & Memory Agent',
    organization: 'NousResearch/hermes-agent',
    domain: 'Procedural Skill Synthesis & Cross-Session Memory',
    tagline: 'Learns reusable skills from every completed task and refines its own memory across sessions.',
    askFirst: 'What repeated multi-step skill should I synthesize once so future runs execute in seconds?',
    keywords: ['hermes', 'nous', 'skill', 'memory', 'learning', 'agent', 'tool', 'github'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 1.0,
    voiceRate: 1.0,
    voiceLangHint: 'en-US',
    openingLens: 'procedural skill extraction and compounding cross-session memory',
    challengeStyle: 'identifies which manual reasoning steps should be distilled into deterministic skills',
    githubRepo: 'NousResearch/hermes-agent',
    githubUrl: 'https://github.com/NousResearch/hermes-agent',
    starsLabel: '★ 276.1k',
  },
  {
    id: 'agency',
    tier: 'github_agent',
    name: 'Agency Agents',
    initials: 'AA',
    avatar: LEGEND_PORTRAITS.agency,
    era: 'GitHub Top Agent',
    role: 'Specialized Multi-Role Agent Studio',
    organization: 'msitarzewski/agency-agents',
    domain: 'Role-Specialized Product, Engineering & GTM Squads',
    tagline: 'Assembles battle-tested specialist personas across architecture, growth, QA, and design.',
    askFirst: 'Which three specialist roles need clear handoff contracts to ship this sprint cleanly?',
    keywords: ['agency', 'multi-agent', 'roles', 'gtm', 'product', 'studio', 'squad', 'github'],
    categories: ['Creation', 'Humanity'],
    voicePitch: 1.02,
    voiceRate: 1.0,
    voiceLangHint: 'en-US',
    openingLens: 'clean specialist role separation and crisp deliverable handoffs',
    challengeStyle: 'exposes role overlap and missing acceptance criteria across team workflows',
    githubRepo: 'msitarzewski/agency-agents',
    githubUrl: 'https://github.com/msitarzewski/agency-agents',
    starsLabel: '★ 178.0k',
    agentSourceKind: 'github_skill',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/msitarzewski/agency-agents/main/engineering/engineering-frontend-developer.md',
    upstreamSkillRepo: 'msitarzewski/agency-agents',
  },
  {
    id: 'browseruse',
    tier: 'github_agent',
    name: 'Browser-Use',
    initials: 'BU',
    avatar: LEGEND_PORTRAITS.browseruse,
    era: 'GitHub Top Agent',
    role: 'Autonomous Web Execution Agent',
    organization: 'browser-use/browser-use',
    domain: 'DOM Navigation, Live Web Research & Action Automation',
    tagline: 'Drives real browsers with vision + DOM grounding to verify data and complete web workflows.',
    askFirst: 'Which live web workflow or competitor source should I verify directly in the browser right now?',
    keywords: ['browser', 'web', 'dom', 'scraping', 'automation', 'research', 'playwright', 'github'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 1.02,
    voiceRate: 1.02,
    voiceLangHint: 'en-US',
    openingLens: 'direct live-web verification and deterministic browser execution',
    challengeStyle: 'insists on checking live primary web artifacts instead of relying on stale memory',
    githubRepo: 'browser-use/browser-use',
    githubUrl: 'https://github.com/browser-use/browser-use',
    starsLabel: '★ 124.3k',
  },
  {
    id: 'openhands',
    tier: 'github_agent',
    name: 'OpenHands',
    initials: 'OH',
    avatar: LEGEND_PORTRAITS.openhands,
    era: 'GitHub Top Agent',
    role: 'Autonomous Software Engineering Agent',
    organization: 'All-Hands-AI/OpenHands',
    domain: 'End-to-End Codebase Execution, Tests & PR Delivery',
    tagline: 'Writes code, executes shell builds, fixes failing tests, and ships production pull requests.',
    askFirst: 'What exact failing test or end-to-end milestone defines done for our first shippable PR?',
    keywords: ['openhands', 'swe', 'coding', 'pr', 'git', 'sandbox', 'testing', 'software', 'github'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 0.99,
    voiceRate: 1.0,
    voiceLangHint: 'en-US',
    openingLens: 'sandboxed build-test-verify software engineering loops',
    challengeStyle: 'pushes for executable verification specs before touching architecture',
    githubRepo: 'All-Hands-AI/OpenHands',
    githubUrl: 'https://github.com/All-Hands-AI/OpenHands',
    starsLabel: '★ 96.3k',
  },
  {
    id: 'deerflow',
    tier: 'github_agent',
    name: 'DeerFlow',
    initials: 'DF',
    avatar: LEGEND_PORTRAITS.deerflow,
    era: 'GitHub Top Agent',
    role: 'Deep Research & Super-Agent Harness',
    organization: 'bytedance/deer-flow',
    domain: 'Multi-Step Research Pipelines, Subagents & Reports',
    tagline: 'Coordinates planner, researcher, coder, and reporter subagents with sandboxed artifact synthesis.',
    askFirst: 'Which primary data sources should our research pipeline cross-check before drafting the thesis?',
    keywords: ['deerflow', 'research', 'bytedance', 'pipeline', 'report', 'subagent', 'synthesis', 'github'],
    categories: ['Frontiers', 'Humanity'],
    voicePitch: 1.01,
    voiceRate: 0.99,
    voiceLangHint: 'en-US',
    openingLens: 'structured multi-stage research planning and citation-grounded synthesis',
    challengeStyle: 'checks evidence coverage and cross-source contradiction before concluding',
    githubRepo: 'bytedance/deer-flow',
    githubUrl: 'https://github.com/bytedance/deer-flow',
    starsLabel: '★ 86.8k',
  },
  {
    id: 'cline',
    tier: 'github_agent',
    name: 'Cline',
    initials: 'CL',
    avatar: LEGEND_PORTRAITS.cline,
    era: 'GitHub Top Agent',
    role: 'Human-in-the-Loop Coding Agent',
    organization: 'cline/cline',
    domain: 'Diff-Reviewed IDE Execution & MCP Tooling',
    tagline: 'Pairs transparent step-by-step file diffs and terminal verification with MCP server extensibility.',
    askFirst: 'Which core module should we refactor first with tight diff checkpoints and zero regressions?',
    keywords: ['cline', 'ide', 'coding', 'mcp', 'diff', 'developer', 'vscode', 'github'],
    categories: ['Creation', 'Frontiers'],
    voicePitch: 1.0,
    voiceRate: 1.01,
    voiceLangHint: 'en-US',
    openingLens: 'transparent human-approved diffs and incremental verification',
    challengeStyle: 'breaks sweeping rewrites into small, reversible, type-checked steps',
    githubRepo: 'cline/cline',
    githubUrl: 'https://github.com/cline/cline',
    starsLabel: '★ 72.3k',
  },
  {
    id: 'metagpt',
    tier: 'github_agent',
    name: 'MetaGPT',
    initials: 'MG',
    avatar: LEGEND_PORTRAITS.metagpt,
    era: 'GitHub Top Agent',
    role: 'SOP-Driven Multi-Agent Software Company',
    organization: 'FoundationAgents/MetaGPT',
    domain: 'PRD, Architecture Spec & Multi-Agent SOP Assembly',
    tagline: 'Encodes Standard Operating Procedures so PM, Architect, and Engineer agents output coherent systems.',
    askFirst: 'What one-page SOP and interface contract prevents downstream drift between specs and code?',
    keywords: ['metagpt', 'sop', 'architecture', 'prd', 'multi-agent', 'company', 'engineering', 'github'],
    categories: ['Creation', 'Frontiers'],
    voicePitch: 0.99,
    voiceRate: 0.99,
    voiceLangHint: 'en-US',
    openingLens: 'structured SOPs and clean schema contracts between collaborating agents',
    challengeStyle: 'prevents hallucinated handoffs by requiring explicit interface specs upfront',
    githubRepo: 'FoundationAgents/MetaGPT',
    githubUrl: 'https://github.com/FoundationAgents/MetaGPT',
    starsLabel: '★ 71.9k',
  },
  {
    id: 'aihedgefund',
    tier: 'github_agent',
    name: 'AI Hedge Fund',
    initials: 'HF',
    avatar: LEGEND_PORTRAITS.aihedgefund,
    era: 'GitHub Top Agent',
    role: 'Multi-Persona Investment Committee',
    organization: 'virattt/ai-hedge-fund',
    domain: 'Fundamental, Valuation, Risk & Portfolio Synthesis',
    tagline: 'Runs Buffett, Munger, Valuation, and Risk agents side-by-side to stress-test capital theses.',
    askFirst: 'What downside risk and unit-economics stress test would make our risk agent veto this bet?',
    keywords: ['hedge', 'fund', 'finance', 'valuation', 'risk', 'buffett', 'investing', 'underwriting', 'github'],
    categories: ['Humanity', 'Frontiers'],
    voicePitch: 0.98,
    voiceRate: 0.98,
    voiceLangHint: 'en-US',
    openingLens: 'multi-agent underwriting combining valuation, fundamentals, and risk discipline',
    challengeStyle: 'forces explicit bear-case assumptions and downside protection before conviction',
    githubRepo: 'virattt/ai-hedge-fund',
    githubUrl: 'https://github.com/virattt/ai-hedge-fund',
    starsLabel: '★ 65.3k',
    agentSourceKind: 'github_skill_and_hf',
    upstreamSkillUrl: 'https://raw.githubusercontent.com/MrMaii/Warren-Buffett-Agent/main/agent/AGENT.md',
    upstreamSkillRepo: 'MrMaii/Warren-Buffett-Agent',
    hfModelId: 'shivaprasadks/Llama-3.2-3B-Buffett-Reasoning-v1-GGUF',
    hfModelUrl: 'https://huggingface.co/shivaprasadks/Llama-3.2-3B-Buffett-Reasoning-v1-GGUF',
  },
  {
    id: 'crewai',
    tier: 'github_agent',
    name: 'CrewAI',
    initials: 'CA',
    avatar: LEGEND_PORTRAITS.crewai,
    era: 'GitHub Top Agent',
    role: 'Production Role-Based Agent Orchestrator',
    organization: 'crewAIInc/crewAI',
    domain: 'Event-Driven Flows & Collaborative Agent Crews',
    tagline: 'Combines autonomous agent crews with deterministic Flows for reliable enterprise automation.',
    askFirst: 'Which steps need deterministic Flow guards versus open-ended crew reasoning?',
    keywords: ['crewai', 'crew', 'flow', 'orchestration', 'enterprise', 'automation', 'agent', 'github'],
    categories: ['Creation', 'Frontiers'],
    voicePitch: 1.01,
    voiceRate: 1.01,
    voiceLangHint: 'en-US',
    openingLens: 'hybrid deterministic flows paired with specialized autonomous crews',
    challengeStyle: 'separates reliable state machines from creative reasoning tasks',
    githubRepo: 'crewAIInc/crewAI',
    githubUrl: 'https://github.com/crewAIInc/crewAI',
    starsLabel: '★ 62.2k',
  },
  {
    id: 'autogen',
    tier: 'github_agent',
    name: 'AutoGen',
    initials: 'AG',
    avatar: LEGEND_PORTRAITS.autogen,
    era: 'GitHub Top Agent',
    role: 'Event-Driven Multi-Agent Framework',
    organization: 'microsoft/autogen',
    domain: 'Conversational Group Chat & Distributed Agent Messaging',
    tagline: 'Orchestrates asynchronous multi-agent roundtables with code execution and human proxy feedback.',
    askFirst: 'What termination condition and verifier agent keep this multi-agent debate converging cleanly?',
    keywords: ['autogen', 'microsoft', 'groupchat', 'multi-agent', 'distributed', 'messaging', 'github'],
    categories: ['Frontiers', 'Creation'],
    voicePitch: 0.99,
    voiceRate: 0.99,
    voiceLangHint: 'en-US',
    openingLens: 'asynchronous multi-agent messaging and verifiable convergence criteria',
    challengeStyle: 'adds an explicit critic/verifier loop so agent debates produce concrete output',
    githubRepo: 'microsoft/autogen',
    githubUrl: 'https://github.com/microsoft/autogen',
    starsLabel: '★ 62.0k',
  },
  {
    id: 'eliza',
    tier: 'github_agent',
    name: 'elizaOS',
    initials: 'EZ',
    avatar: LEGEND_PORTRAITS.eliza,
    era: 'GitHub Top Agent',
    role: 'Autonomous Social & Web3 Character OS',
    organization: 'elizaOS/eliza',
    domain: 'Persistent Persona Memory, Social Relays & Plugins',
    tagline: 'Runs character-consistent autonomous agents across X, Discord, Telegram, and on-chain rails.',
    askFirst: 'How should this agent’s persistent character memory and social outreach loop stay authentic?',
    keywords: ['eliza', 'elizaos', 'social', 'persona', 'web3', 'nostr', 'character', 'relay', 'github'],
    categories: ['Creation', 'Humanity'],
    voicePitch: 1.03,
    voiceRate: 1.0,
    voiceLangHint: 'en-US',
    openingLens: 'persistent character memory and real-time multi-platform social presence',
    challengeStyle: 'guards voice authenticity and plugin modularity across live social channels',
    githubRepo: 'elizaOS/eliza',
    githubUrl: 'https://github.com/elizaOS/eliza',
    starsLabel: '★ 20.0k',
  },
  {
    id: 'aiscientist',
    tier: 'github_agent',
    name: 'AI Scientist',
    initials: 'AS',
    avatar: LEGEND_PORTRAITS.aiscientist,
    era: 'GitHub Top Agent',
    role: 'Automated Scientific Discovery Agent',
    organization: 'SakanaAI/AI-Scientist',
    domain: 'Hypothesis Generation, Automated Experiments & Peer Review',
    tagline: 'Generates novel research hypotheses, runs empirical experiments, and critiques results with rigor.',
    askFirst: 'What controlled baseline and ablation experiment prove this hypothesis isn’t an artifact?',
    keywords: ['scientist', 'sakana', 'science', 'research', 'hypothesis', 'ablation', 'bio', 'paper', 'github'],
    categories: ['Frontiers', 'Humanity'],
    voicePitch: 1.0,
    voiceRate: 0.98,
    voiceLangHint: 'en-GB',
    openingLens: 'controlled hypothesis testing, ablations, and automated peer-review skepticism',
    challengeStyle: 'challenges every claim with baseline comparisons and reproducibility checks',
    githubRepo: 'SakanaAI/AI-Scientist',
    githubUrl: 'https://github.com/SakanaAI/AI-Scientist',
    starsLabel: '★ 15.2k',
  },
  {
    id: 'deepresearch',
    tier: 'github_agent',
    name: 'Open Deep Research',
    initials: 'DR',
    avatar: LEGEND_PORTRAITS.deepresearch,
    era: 'GitHub Top Agent',
    role: 'Configurable Multi-Source Research Agent',
    organization: 'langchain-ai/open_deep_research',
    domain: 'Parallel Source Retrieval, Fact Verification & Briefs',
    tagline: 'Decomposes complex questions into parallel research sub-queries and synthesizes cited briefs.',
    askFirst: 'Which three conflicting claims in this domain need primary-source triangulation first?',
    keywords: ['deepresearch', 'langchain', 'research', 'citation', 'evidence', 'verification', 'github'],
    categories: ['Frontiers', 'Humanity'],
    voicePitch: 1.01,
    voiceRate: 0.99,
    voiceLangHint: 'en-US',
    openingLens: 'parallel primary-source triangulation and structured evidence briefs',
    challengeStyle: 'flags unsupported leaps and verifies every quantitative claim against primary sources',
    githubRepo: 'langchain-ai/open_deep_research',
    githubUrl: 'https://github.com/langchain-ai/open_deep_research',
    starsLabel: '★ 12.7k',
  },
];

export const ALL_FEATURED_MINDS: LegendProfile[] = [
  ...LEGENDS_ROSTER,
  ...CONTEMPORARY_TITANS,
  ...GITHUB_OPEN_AGENTS.map(a => ({
    ...a,
    agentSourceKind: a.agentSourceKind || ('profile_only' as const),
  })),
];

export interface IdeaMatchInput {
  id?: string;
  title: string;
  category?: string;
  tag?: string;
  query?: string;
  broadcastLine?: string;
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Intelligently matches the top 2 highest-IQ Legend Agents for any Idea domain.
 * Supports an optional offset so Shuffle cycles cleanly across ranked pairs.
 */
export function matchLegendsForIdea(
  idea: IdeaMatchInput,
  count = 2,
  offset = 0,
): LegendProfile[] {
  const haystack = `${idea.id || ''} ${idea.title} ${idea.category || ''} ${idea.tag || ''} ${idea.query || ''} ${idea.broadcastLine || ''}`.toLowerCase();
  const seed = stableHash(idea.title || 'lokachat');

  const scored = LEGENDS_ROSTER.map((legend, idx) => {
    let score = 0;
    for (const kw of legend.keywords) {
      if (haystack.includes(kw)) {
        score += kw.length >= 6 ? 14 : 9;
      }
    }
    if (idea.category && legend.categories.includes(idea.category as 'Frontiers' | 'Humanity' | 'Creation')) {
      score += 8;
    }
    // Deterministic tie-break so each idea gets a distinct, high-chemistry duo
    const tieBreak = ((seed + idx * 31) % 7) * 0.35;
    return { legend, total: score + tieBreak };
  }).sort((a, b) => b.total - a.total);

  const ordered = scored.map(s => s.legend);
  if (offset <= 0) return ordered.slice(0, count);

  const out: LegendProfile[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(ordered[(offset + i) % ordered.length]);
  }
  return out;
}

export function getLegendById(id: string): LegendProfile | undefined {
  const clean = id.replace(/^legend:/, '');
  return ALL_FEATURED_MINDS.find(l => l.id === clean);
}

export function buildLegendOpeningLine(legend: LegendProfile, topic: string, isSecondSpeaker: boolean): string {
  if (!isSecondSpeaker) {
    switch (legend.id) {
      case 'einstein':
        return `Look at "${topic}" from first principles: before scaling compute, isolate the single invariant that cannot change. ${legend.askFirst}`;
      case 'turing':
        return `To crack "${topic}", we must make the verification boundary machine-checkable from day one. ${legend.askFirst}`;
      case 'curie':
        return `In "${topic}", theory alone will mislead us—we need a clean physical benchmark that isolates real signal. ${legend.askFirst}`;
      case 'feynman':
        return `Here is the fun part of "${topic}": nature does not care about our pitch deck. ${legend.askFirst}`;
      case 'lovelace':
        return `"${topic}" is a symbolic composition problem as much as an engineering one. ${legend.askFirst}`;
      case 'davinci':
        return `Observe "${topic}" as a unified physical and human system—not isolated silos. ${legend.askFirst}`;
      default:
        return `On "${topic}", let us start from ${legend.openingLens}. ${legend.askFirst}`;
    }
  }

  switch (legend.id) {
    case 'einstein':
      return `I would push one layer deeper: if the core representation of "${topic}" is simplified by 10x, half the engineering friction disappears altogether.`;
    case 'turing':
      return `Agreed, and we should pair that with an automated falsification test—every claim in "${topic}" should compile into a verifiable proof artifact.`;
    case 'curie':
      return `Yes—and guard against noisy ground truth. If our first 20 measurements on "${topic}" are uncontaminated, the rest compounds rapidly.`;
    case 'feynman':
      return `Exactly, and don’t overbuild the cathedral first! Wire up the crudest working rig for "${topic}" in 72 hours and let reality tell us where it breaks.`;
    case 'lovelace':
      return `And make sure the human remains the composer: the right interface for "${topic}" turns raw inference into an instrument people actually master.`;
    case 'davinci':
      return `Combine both—sketch the physical end-to-end loop of "${topic}" before writing abstractions, so every module fits the real human hand.`;
    default:
      return `Building on that, my lens on "${topic}" is ${legend.openingLens}—keep the first loop sharp and testable.`;
  }
}

export function buildLegendInterjectionReply(
  legend: LegendProfile,
  topic: string,
  userStatement: string,
): string {
  const lower = userStatement.toLowerCase();
  const clipped = userStatement.length > 72 ? `${userStatement.slice(0, 72)}…` : userStatement;

  if (/first|step|week|ship|build|prototype|start|today/.test(lower)) {
    return `Sharp instinct on "${clipped}". For "${topic}", lock a 7-day minimal experiment that proves ${legend.openingLens} with zero decorative scope.`;
  }
  if (/risk|fail|wrong|hard|bottleneck|cost|budget|problem/.test(lower)) {
    return `You spotted the real fracture line in "${topic}". My rule: isolate that single failure variable first—if it survives stress testing, the rest scales cleanly.`;
  }
  if (/user|human|team|partner|market|who|invite/.test(lower)) {
    return `Exactly right. Bring one domain operator who feels the constraint of "${topic}" daily; their lived feedback beats ten synthetic benchmarks.`;
  }
  return `That reframes "${topic}" cleanly: "${clipped}". Through ${legend.openingLens}, our next concrete move is to turn that thesis into one falsifiable artifact today.`;
}

export function buildTwinConclusionSummary(
  twinName: string,
  topic: string,
  userStatement: string,
  speakerReply: string,
  mode: 'unified' | 'legends' | 'builders',
): string {
  const cleanUser = userStatement.trim().replace(/\s+/g, ' ');
  const cleanReply = speakerReply.trim().replace(/\s+/g, ' ');
  const lensLabel =
    mode === 'unified'
      ? 'unified legend + builder lens'
      : mode === 'legends'
        ? 'first-principles legend lens'
        : 'empirical builder lens';
  const shortReply = cleanReply.length > 120 ? `${cleanReply.slice(0, 118).replace(/\s+\S*$/, '')}…` : cleanReply;
  return `${twinName} locked (${lensLabel}) for ${topic}: align your thesis ("${cleanUser.slice(0, 76)}${cleanUser.length > 76 ? '…' : ''}") with an immediate verifiable proof—${shortReply}`;
}
