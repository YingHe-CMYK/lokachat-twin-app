/* Legends Mode — High-IQ Historical First-Principles Agents & Contemporary Titans for LokaChat */
import type { ImageSourcePropType } from 'react-native';

export const LEGEND_PORTRAITS: Record<string, ImageSourcePropType> = {
  einstein: require('../../assets/legends/einstein.jpg'),
  turing: require('../../assets/legends/turing.jpg'),
  curie: require('../../assets/legends/curie.jpg'),
  feynman: require('../../assets/legends/feynman.jpg'),
  lovelace: require('../../assets/legends/lovelace.jpg'),
  davinci: require('../../assets/legends/davinci.jpg'),
  musk: require('../../assets/legends/musk.jpg'),
  trump: require('../../assets/legends/trump.jpg'),
  huang: require('../../assets/legends/huang.jpg'),
  altman: require('../../assets/legends/altman.jpg'),
};

export interface LegendProfile {
  id: string;
  tier?: 'legend' | 'titan';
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
  },
];

export const ALL_FEATURED_MINDS: LegendProfile[] = [...LEGENDS_ROSTER, ...CONTEMPORARY_TITANS];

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
  return LEGENDS_ROSTER.find(l => l.id === id);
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
