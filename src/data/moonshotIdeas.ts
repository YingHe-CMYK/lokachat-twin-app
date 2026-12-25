/* 15 Cross-Domain Moonshot Ideas & Curated Builders for LokaChat Monochrome Broadcast */

export type IdeaChannel = 'All' | 'Frontiers' | 'Humanity' | 'Creation';

export interface MoonshotIdea {
  id: string;
  indexLabel: string;
  title: string;
  category: Exclude<IdeaChannel, 'All'>;
  tag: string;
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

export const TOTAL_DIRECTORY_COUNT = 2181;

export const IDEA_CHANNELS: IdeaChannel[] = ['All', 'Frontiers', 'Humanity', 'Creation'];

export const MOONSHOT_IDEAS: MoonshotIdea[] = [
  {
    id: 'ramsey-r55',
    indexLabel: '01',
    title: 'Ramsey R(5,5) Formal Search',
    category: 'Frontiers',
    tag: 'FORMAL MATH',
    broadcastLine: 'Narrowing Ramsey R(5,5) from [43, 46] via distributed SAT + Lean 4 proofs',
    impossibleBefore:
      'Checking 2^903 two-colorings of K_43 exceeded brute-force compute budgets, and handcrafted symmetry-breaking proofs required years of specialist combinatorics labor.',
    aiUnlock:
      'Neural-guided SAT clause synthesis paired with Lean 4 tactic generation prunes isomorphic graph families by 10^8x while emitting machine-checkable proof certificates.',
    firstStep:
      'Partition the remaining 43-vertex candidate space into 10,000 verifiable Lean 4 lemmas and publish a bounty ledger for volunteer GPU verifiers.',
    query: 'Formal verification Lean 4 theorem prover distributed SAT combinatorics systems researcher',
    relLeft: 'Combinatorics Theorists',
    relRight: 'Distributed SAT & GPU Engineers',
    suggestedCaller: {
      name: 'Elena Vance',
      role: 'Formal Methods Lead',
      org: 'Axiom Lab',
      initials: 'EV',
    },
  },
  {
    id: 'linear-a',
    indexLabel: '02',
    title: 'Linear A Decipherment',
    category: 'Frontiers',
    tag: 'EPIGRAPHY',
    broadcastLine: 'Decoding Minoan Linear A tablets with cross-script phonetic transformers',
    impossibleBefore:
      'Only ~1,400 fragmented clay inscriptions survive—far too sparse for classical comparative linguistics or statistical cryptanalysis without a bilingual Rosetta Stone.',
    aiUnlock:
      'Multimodal 3D reflectance imaging recovers eroded stylus strokes while low-resource cross-lingual models align Linear B phonetic priors with Anatolian & Semitic morphology.',
    firstStep:
      'Ingest open 3D scans of the Hagia Triada archive into a joint sign-frequency and commodity-ledger graph with Aegean epigraphers.',
    query: 'Computational linguistics ancient script OCR low-resource transformer researcher',
    relLeft: 'Aegean Archaeologists',
    relRight: 'Low-Resource NLP Researchers',
    suggestedCaller: {
      name: 'Marcus Kostas',
      role: 'Computational Epigrapher',
      org: 'Heraklion Archive',
      initials: 'MK',
    },
  },
  {
    id: 'microplastic-enzyme',
    indexLabel: '03',
    title: 'Microplastic Enzyme Foundry',
    category: 'Frontiers',
    tag: 'BIO-FOUNDRY',
    broadcastLine: 'Designing ambient-temperature PET/PE hydrolases for municipal water filters',
    impossibleBefore:
      'Natural plastic-eating enzymes only worked at 65°C industrial reactors and took decades of blind directed evolution to gain marginal stability.',
    aiUnlock:
      'Diffusion protein backbones and zero-shot thermostability predictors generate cold-active catalytic pockets tested in automated 48-hour cell-free assay loops.',
    firstStep:
      'Synthesize 96 AI-ranked hydrolase variants targeting 18°C wastewater streams and open-source the catalytic turnover benchmarks.',
    query: 'Protein design generative biology enzyme engineering synthetic biology founder',
    relLeft: 'Protein ML Architects',
    relRight: 'Municipal Water Operators',
    suggestedCaller: {
      name: 'Dr. Soren Lind',
      role: 'Enzyme Design Founder',
      org: 'PolyClear Bio',
      initials: 'SL',
    },
  },
  {
    id: 'open-nasa-exoplanet',
    indexLabel: '04',
    title: 'Open NASA Exoplanet Hunter',
    category: 'Frontiers',
    tag: 'ASTRO-DATA',
    broadcastLine: 'Mining 200M forgotten TESS & Kepler light curves for exomoons and ring systems',
    impossibleBefore:
      'Standard transit pipelines discard noisy, multi-body, or irregular dips, leaving terabytes of public NASA photometry unexamined by small astronomy teams.',
    aiUnlock:
      'Foundation time-series models trained on synthetic N-body transits surface anomalous dip signatures and auto-draft telescope follow-up proposals in minutes.',
    firstStep:
      'Run a single-weekend GPU sweep over TESS Sector 1–70 raw FFI pixels and publish the top 500 uncatalogued transit candidates.',
    query: 'Astrophysics time series machine learning open science telemetry engineer',
    relLeft: 'Citizen Astronomers',
    relRight: 'Time-Series ML Engineers',
    suggestedCaller: {
      name: 'Nadia Okafor',
      role: 'Exoplanet Pipeline Lead',
      org: 'OpenSky Observatory',
      initials: 'NO',
    },
  },
  {
    id: 'sperm-whale-lexicon',
    indexLabel: '05',
    title: 'Sperm Whale Lexicon',
    category: 'Frontiers',
    tag: 'BIO-ACOUSTICS',
    broadcastLine: 'Mapping combinatorial whale coda rubato into a live two-way acoustic lexicon',
    impossibleBefore:
      'Decades of hydrophone recordings were trapped in raw WAV archives; human analysts could only classify coarse click rhythms, missing subtle tempo and vowel-like shifts.',
    aiUnlock:
      'Self-supervised audio tokenizers separate overlapping clan voices underwater and uncover context-linked coda syntax paired with drone dive-behavior video.',
    firstStep:
      'Align 5,000 hours of Dominica hydrophone arrays with social dive trajectories to test interactive acoustic playback grammar.',
    query: 'Bioacoustics self-supervised audio speech model marine robotics founder',
    relLeft: 'Marine Biologists',
    relRight: 'Audio Representation Researchers',
    suggestedCaller: {
      name: 'Claire Moreau',
      role: 'Acoustic Intelligence Lead',
      org: 'Ceti Field Ops',
      initials: 'CM',
    },
  },
  {
    id: 'orphan-drug-repurposing',
    indexLabel: '06',
    title: 'Orphan Disease Drug Repurposing',
    category: 'Humanity',
    tag: 'RARE CARE',
    broadcastLine: 'Matching 4,000 FDA-approved compounds to 7,000 neglected rare genetic conditions',
    impossibleBefore:
      'Pharma economics ignore diseases affecting fewer than 2,000 patients, and no single clinician can cross-read 35 million PubMed papers plus raw RNA-seq signatures.',
    aiUnlock:
      'Biomedical knowledge graphs coupled with cellular perturbation embeddings rank safe, off-patent compounds with mechanistic citations in hours.',
    firstStep:
      'Partner with 3 parent-led rare disease foundations to screen existing generics against patient-derived iPSC organoids this quarter.',
    query: 'Computational biology drug repurposing clinical genomics rare disease founder',
    relLeft: 'Patient Advocacy Founders',
    relRight: 'Computational Chemists',
    suggestedCaller: {
      name: 'Dr. David Park',
      role: 'Rare Disease Investigator',
      org: 'EveryCure Network',
      initials: 'DP',
    },
  },
  {
    id: 'als-non-invasive-voice',
    indexLabel: '07',
    title: 'ALS Non-Invasive Voice',
    category: 'Humanity',
    tag: 'NEURO-VOICE',
    broadcastLine: 'Restoring natural conversational speech for ALS patients via surface EMG + voice cloning',
    impossibleBefore:
      'Implanted brain-computer interfaces require risky neurosurgery, while eye-tracking boards crawl at 8 words per minute with robotic synthesized output.',
    aiUnlock:
      'Ultra-low-latency neural decoders read faint sub-vocal throat/jaw EMG micro-signals and stream personalized voice cloned from 60 seconds of home video.',
    firstStep:
      'Ship an open-hardware $240 neckband prototype with sub-180ms phoneme streaming for 25 early-stage ALS beta families.',
    query: 'Neural interface wearable EMG speech synthesis accessibility hardware founder',
    relLeft: 'Speech-Language Pathologists',
    relRight: 'Edge Biosignal Engineers',
    suggestedCaller: {
      name: 'Hannah Brooks',
      role: 'Assistive BCI Founder',
      org: 'SilentVoice Labs',
      initials: 'HB',
    },
  },
  {
    id: 'grandparent-nostr-vault',
    indexLabel: '08',
    title: 'Grandparent Nostr Memory Vault',
    category: 'Humanity',
    tag: 'SOVEREIGN MEMORY',
    broadcastLine: 'End-to-end encrypted oral history & voice vault built to outlive every cloud company',
    impossibleBefore:
      'Family stories die with elders or rot inside proprietary SaaS clouds that shut down, change pricing, or harvest intimate family recordings.',
    aiUnlock:
      'Gentle conversational AI interviewers draw out structured life stories in native dialects, sealing audio and transcripts as Nostr E2EE events replicated across family relays.',
    firstStep:
      'Record one 20-minute Sunday conversation with a grandparent, generate an encrypted Nostr memory key, and shard recovery across 3 family devices.',
    query: 'Nostr cryptography local-first encrypted storage oral history voice AI founder',
    relLeft: 'Cryptography & Nostr Builders',
    relRight: 'Family Archivists',
    suggestedCaller: {
      name: 'Kenji Sato',
      role: 'Protocol Architect',
      org: 'RelayZero',
      initials: 'KS',
    },
  },
  {
    id: 'n1-longevity-lab',
    indexLabel: '09',
    title: 'N=1 Longevity Lab',
    category: 'Humanity',
    tag: 'PRECISION HEALTH',
    broadcastLine: 'Turning personal blood panels, CGM & sleep telemetry into rigorous N=1 causal trials',
    impossibleBefore:
      'Population health averages mislead individual biology, yet running statistically valid personal crossover experiments required a biostatistician.',
    aiUnlock:
      'Bayesian causal inference agents design blinded N=1 intervention protocols, flag confounding sleep/stress drift, and synthesize longitudinal biomarker shifts.',
    firstStep:
      'Ingest 12 months of wearable + quarterly bloodwork CSVs into a local-first causal notebook and launch one 6-week blinded protocol.',
    query: 'Biomarker analytics causal inference digital health longevity platform founder',
    relLeft: 'Preventive Physicians',
    relRight: 'Causal Inference Engineers',
    suggestedCaller: {
      name: 'Dr. Maya Lin',
      role: 'Clinical Data Architect',
      org: 'Baseline Health',
      initials: 'ML',
    },
  },
  {
    id: 'sensory-glasses-150',
    indexLabel: '10',
    title: '$150 Sensory Glasses',
    category: 'Humanity',
    tag: 'OPEN HARDWARE',
    broadcastLine: 'Real-time spatial audio & live captioning glasses under $150 for blind & deaf users',
    impossibleBefore:
      'Assistive smart glasses cost $3,500+, depended on brittle cloud subscriptions, and drained batteries within 90 minutes.',
    aiUnlock:
      'Quantized 2B vision-language models running on commodity phone NPUs pair with ultra-lightweight open-frame cameras and bone-conduction audio.',
    firstStep:
      'Release the 3D-printable hinge CAD, BOM under $142 at 1,000 units, and offline Whisper + VLM scene narrator APK.',
    query: 'Edge computer vision wearable hardware open source smart glasses founder',
    relLeft: 'Industrial Hardware Designers',
    relRight: 'On-Device VLM Engineers',
    suggestedCaller: {
      name: 'Tomas Rivera',
      role: 'Hardware Systems Lead',
      org: 'ClearSight Open',
      initials: 'TR',
    },
  },
  {
    id: 'lost-score-premiere',
    indexLabel: '11',
    title: 'Lost Score Premiere',
    category: 'Creation',
    tag: 'SYMPHONIC AI',
    broadcastLine: 'Reconstructing unfinished centuries-old manuscripts for live chamber premieres',
    impossibleBefore:
      'Damaged baroque and romantic sketches with missing inner voices remained silent in library vaults because manual musicological completion took years.',
    aiUnlock:
      'Symbolic counterpoint transformers trained on composer-specific voice-leading rules propose multiple historically faithful completions for human conductors to refine.',
    firstStep:
      'Digitize 4 incomplete 18th-century string quartets from open conservatory archives and rehearse candidate movements with a live quartet.',
    query: 'Symbolic music AI audio synthesis digital humanities conservatory founder',
    relLeft: 'Orchestral Conductors',
    relRight: 'Symbolic Music ML Builders',
    suggestedCaller: {
      name: 'Clara Hoffman',
      role: 'Musicologist & Composer',
      org: 'Vienna Manuscript Lab',
      initials: 'CH',
    },
  },
  {
    id: 'solo-scifi-film',
    indexLabel: '12',
    title: 'Solo 90-Min Sci-Fi Film',
    category: 'Creation',
    tag: 'CINEMA ENGINE',
    broadcastLine: 'Directing a theatrical 90-minute sci-fi feature with 1 filmmaker and coherent world state',
    impossibleBefore:
      'Feature-length sci-fi required $40M+ VFX pipelines, hundreds of artists, and studio gatekeepers who killed original stories before pre-production.',
    aiUnlock:
      'Persistent 3D Gaussian-splat sets, character-consistent camera-controllable video diffusion, and spatial Foley engines turn one director into a full studio.',
    firstStep:
      'Lock a 12-scene continuity bible, build 3 reusable 3D world assets, and ship a festival-grade 4-minute proof reel in 14 days.',
    query: 'Generative video cinema VFX 3D Gaussian splatting indie filmmaker founder',
    relLeft: 'Independent Directors',
    relRight: '3D & Video Diffusion Engineers',
    suggestedCaller: {
      name: 'Julian Mercer',
      role: 'AI Film Director',
      org: 'FrameZero Studio',
      initials: 'JM',
    },
  },
  {
    id: 'hometown-storms',
    indexLabel: '13',
    title: '100,000 Hometown Storms',
    category: 'Creation',
    tag: 'CLIMATE MEMORY',
    broadcastLine: 'Hyper-local living atlas archiving 100,000 neighborhood weather & climate testimonies',
    impossibleBefore:
      'Global climate charts feel abstract while hyper-local storm memories vanish from small-town newspapers, phone videos, and elders’ recollections.',
    aiUnlock:
      'Geotagged voice-to-chronicle ingestion aligns personal flood/drought stories with NOAA historical radar tiles into an interactive planetary cinema.',
    firstStep:
      'Launch a 60-second voice drop portal across 50 coastal and agricultural counties paired with 1950–2026 local rainfall overlays.',
    query: 'Geospatial visualization climate data storytelling civic media founder',
    relLeft: 'Local Historians & Journalists',
    relRight: 'Geospatial WebGL Builders',
    suggestedCaller: {
      name: 'Amara Osei',
      role: 'Civic Cartographer',
      org: 'Atlas of Weather',
      initials: 'AO',
    },
  },
  {
    id: 'inventor-roundtable-30',
    indexLabel: '14',
    title: '30-Language Inventor Roundtable',
    category: 'Creation',
    tag: 'VOICE BRIDGE',
    broadcastLine: 'Real-time voice-preserving roundtables connecting builders across 30 native tongues',
    impossibleBefore:
      'Breakthrough hardware hackers in Shenzhen, Sao Paulo, Osaka, and Nairobi rarely collaborated live because English-only rooms filtered out 80% of raw talent.',
    aiUnlock:
      'Sub-400ms speech-to-speech translation preserves speaker timbre, technical jargon, and cadence inside encrypted multi-party audio rooms.',
    firstStep:
      'Host a weekly 6-person hardware & AI builders roundtable spanning Mandarin, Japanese, Spanish, Arabic, and English with live E2EE transcripts.',
    query: 'Real-time speech translation WebRTC voice AI multilingual community founder',
    relLeft: 'Global Hardware Makers',
    relRight: 'Low-Latency Voice AI Engineers',
    suggestedCaller: {
      name: 'Yuki Takahashi',
      role: 'Realtime Audio Lead',
      org: 'BabelRoom',
      initials: 'YT',
    },
  },
  {
    id: 'open-robot-14day',
    indexLabel: '15',
    title: '14-Day Open Robot',
    category: 'Creation',
    tag: 'EMBODIED AI',
    broadcastLine: 'From blank CAD to walking, task-trained home manipulator built openly in 14 days',
    impossibleBefore:
      'Humanoid and mobile manipulators demanded $250k actuator stacks, proprietary firmware, and multi-year control-theory PhDs.',
    aiUnlock:
      'Off-the-shelf quasi-direct-drive motors + sim-to-real vision-language-action policies trained overnight in Isaac/MuJoCo compress iteration to days.',
    firstStep:
      'Publish the $1,800 actuator BOM, teleop data collector, and 3-task kitchen manipulation checkpoint under Apache-2.0.',
    query: 'Robotics manipulation sim-to-real VLA open hardware actuator founder',
    relLeft: 'Mechatronics Builders',
    relRight: 'Robot Policy Researchers',
    suggestedCaller: {
      name: 'Liam Chen',
      role: 'Embodied AI Builder',
      org: 'OpenArm Collective',
      initials: 'LC',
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
    topicLabel: 'AI-assisted formal math & Ramsey bounds',
    askFirst: 'How do you shard SAT proof obligations without losing Lean 4 composability?',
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
