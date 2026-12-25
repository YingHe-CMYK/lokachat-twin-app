import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  ExternalLink,
  Globe,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import {
  FEATURED_BUILDERS,
  FeaturedBuilder,
  TOTAL_DIRECTORY_COUNT,
} from '../../src/data/moonshotIdeas';
import {
  ALL_FEATURED_MINDS,
  CONTEMPORARY_TITANS,
  GITHUB_OPEN_AGENTS,
  LegendProfile,
  LEGENDS_ROSTER,
} from '../../src/data/legends';
import {
  CustomExternalAgent,
  ExternalEndpointProtocol,
  fetchUpstreamAgentSkill,
  formatCharCountShort,
} from '../../src/services/agentRuntime';
import {
  listPeopleRemote,
  PlatformPersonMatch,
  searchPeopleRemote,
} from '../../src/services/platformApi';
import { RoundtableParticipant, useTwin } from '../../src/store/TwinContext';

type ConnectAgentKind = 'external_endpoint' | 'github_skill' | 'hf_weights';

function renderSourceProvenanceBadges(
  leg: LegendProfile,
  stylesObj: typeof styles,
) {
  const hasSkill = Boolean(leg.upstreamSkillUrl);
  const hasHf = Boolean(leg.hfModelId);
  const isAgentMd = Boolean(leg.upstreamSkillUrl?.toLowerCase().includes('agent.md'));

  return (
    <View style={stylesObj.provenanceRow}>
      {hasSkill ? (
        <Pressable
          onPress={() => {
            if (leg.upstreamSkillUrl) Linking.openURL(leg.upstreamSkillUrl).catch(() => {});
          }}
          style={({ pressed }) => [
            stylesObj.provenancePill,
            stylesObj.provenancePillLive,
            pressed && stylesObj.pressed,
          ]}
        >
          <Code2 color={Colors.signalLive} size={11} strokeWidth={2.2} />
          <Text style={stylesObj.provenanceTextLive} numberOfLines={1}>
            {isAgentMd ? 'GitHub AGENT.md' : 'GitHub SKILL.md'}
            {leg.upstreamSkillRepo ? ` · ${leg.upstreamSkillRepo}` : ''}
          </Text>
          <ExternalLink color={Colors.signalLive} size={10} strokeWidth={2} />
        </Pressable>
      ) : null}

      {hasHf ? (
        <Pressable
          onPress={() => {
            const url = leg.hfModelUrl || `https://huggingface.co/${leg.hfModelId}`;
            Linking.openURL(url).catch(() => {});
          }}
          style={({ pressed }) => [
            stylesObj.provenancePill,
            stylesObj.provenancePillLive,
            pressed && stylesObj.pressed,
          ]}
        >
          <Cpu color={Colors.signalLive} size={11} strokeWidth={2.2} />
          <Text style={stylesObj.provenanceTextLive} numberOfLines={1}>
            HF Weights · {leg.hfModelId?.split('/').pop()}
          </Text>
          <ExternalLink color={Colors.signalLive} size={10} strokeWidth={2} />
        </Pressable>
      ) : null}

      {!hasSkill && !hasHf ? (
        <View style={stylesObj.provenancePill}>
          <Text style={stylesObj.provenanceTextMuted}>Profile Only</Text>
        </View>
      ) : null}
    </View>
  );
}

type DirectoryFilter = 'all' | 'legends_icons' | 'github_agents' | 'builders';

const DIRECTORY_FILTERS: { id: DirectoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'legends_icons', label: 'Legends & Icons' },
  { id: 'github_agents', label: 'GitHub Agents' },
  { id: 'builders', label: 'Builders' },
];

const FEATURED_LEGEND_IDS = ['einstein', 'turing', 'curie', 'feynman', 'davinci'];
const FEATURED_LEGENDS: LegendProfile[] = FEATURED_LEGEND_IDS.map(id =>
  LEGENDS_ROSTER.find(l => l.id === id),
).filter((l): l is LegendProfile => Boolean(l));
const PRIORITY_MINDS: LegendProfile[] = [
  ...FEATURED_LEGENDS,
  ...CONTEMPORARY_TITANS,
  ...GITHUB_OPEN_AGENTS.slice(0, 6),
];

export default function DirectoryScreen() {
  const {
    mind,
    apiOnline,
    customExternalAgents,
    addCustomExternalAgent,
    removeCustomExternalAgent,
    startDirectCall,
    triggerSimulatedCall,
    recordSearchEvent,
  } = useTwin();

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<DirectoryFilter>('all');
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'api' | 'local'>('local');
  const [totalIndexed, setTotalIndexed] = useState(TOTAL_DIRECTORY_COUNT);
  const [people, setPeople] = useState<PlatformPersonMatch[]>([]);

  // + Connect External Agent collapsible form state
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectKind, setConnectKind] = useState<ConnectAgentKind>('external_endpoint');
  const [agentNameDraft, setAgentNameDraft] = useState('');
  const [agentRoleDraft, setAgentRoleDraft] = useState('');
  const [agentTargetDraft, setAgentTargetDraft] = useState('');
  const [agentProtocol, setAgentProtocol] =
    useState<ExternalEndpointProtocol>('openai_compatible');
  const [agentApiKeyDraft, setAgentApiKeyDraft] = useState('');
  const [agentModelDraft, setAgentModelDraft] = useState('');
  const [savingExternal, setSavingExternal] = useState(false);
  const [connectError, setConnectError] = useState('');
  const [connectNotice, setConnectNotice] = useState('');

  const loadDirectory = useCallback(
    async (q: string) => {
      setLoading(true);
      try {
        const trimmed = q.trim();
        const res = trimmed
          ? await searchPeopleRemote(trimmed, { limit: 15, bias: mind.bias })
          : await listPeopleRemote('', 15);
        setPeople(res.results);
        setSource(res.source);
        setTotalIndexed(res.totalIndexed || TOTAL_DIRECTORY_COUNT);
        if (trimmed) recordSearchEvent(trimmed);
      } finally {
        setLoading(false);
      }
    },
    [mind.bias, recordSearchEvent],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDirectory(query);
    }, 220);
    return () => clearTimeout(timer);
  }, [query, loadDirectory]);

  const handleWildcardCall = useCallback(async () => {
    const pool = people.length > 0 ? people : [];
    if (pool.length > 0) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      await startDirectCall({
        peerName: pick.name,
        peerRole: pick.role,
        peerOrg: pick.organization,
        topic: `Wildcard Drop-In · ${pick.topicLabel}`,
        ideaSubtitle: pick.bio,
        suggestedQuestions: [
          pick.askFirst,
          `What non-obvious inflection point unlocked traction at ${pick.organization}?`,
          'What would you rebuild from scratch today with modern AI?',
        ],
      });
      return;
    }
    const fb = FEATURED_BUILDERS[Math.floor(Math.random() * FEATURED_BUILDERS.length)];
    await startDirectCall({
      peerName: fb.name,
      peerRole: fb.role,
      peerOrg: fb.organization,
      topic: `Wildcard Drop-In · ${fb.specialty}`,
      ideaSubtitle: fb.topicLabel,
      suggestedQuestions: [fb.askFirst],
    });
  }, [people, startDirectCall]);

  const matchesMindQuery = useCallback(
    (leg: LegendProfile) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${leg.name} ${leg.role} ${leg.domain} ${leg.organization} ${leg.githubRepo || ''} ${leg.tagline} ${leg.keywords.join(' ')}`
        .toLowerCase()
        .includes(q);
    },
    [query],
  );

  const filteredHistoricalLegends = useMemo(
    () => LEGENDS_ROSTER.filter(matchesMindQuery),
    [matchesMindQuery],
  );

  const filteredTitans = useMemo(
    () => CONTEMPORARY_TITANS.filter(matchesMindQuery),
    [matchesMindQuery],
  );

  const filteredGithubAgents = useMemo(
    () => GITHUB_OPEN_AGENTS.filter(matchesMindQuery),
    [matchesMindQuery],
  );

  const showLegendsAndIcons = activeFilter === 'all' || activeFilter === 'legends_icons';
  const showGithubAgents = activeFilter === 'all' || activeFilter === 'github_agents';
  const showBuilders = activeFilter === 'all' || activeFilter === 'builders';

  const handleLegendTap = useCallback(
    async (leg: LegendProfile) => {
      const activeTopic = query.trim() || `${leg.name} · ${leg.domain}`;
      const legParticipant: RoundtableParticipant = {
        id: leg.id,
        name: leg.name,
        initials: leg.initials,
        role: leg.role,
        organization: leg.organization,
        kind: 'legend',
        voicePitch: leg.voicePitch,
        voiceRate: leg.voiceRate,
        voiceLangHint: leg.voiceLangHint,
        agentSourceKind: leg.agentSourceKind,
        upstreamSkillUrl: leg.upstreamSkillUrl,
        hfModelId: leg.hfModelId,
      };
      const topBuilders: RoundtableParticipant[] = people.slice(0, 2).map((p, idx) => ({
        id: p.key,
        name: p.name,
        initials: p.initials,
        role: p.role,
        organization: p.organization,
        kind: 'builder',
        voicePitch: idx === 0 ? 0.98 : 1.02,
        voiceRate: idx === 0 ? 0.99 : 1.01,
        voiceLangHint: idx === 0 ? 'en-US' : 'en-GB',
      }));
      await startDirectCall({
        peerName: [legParticipant, ...topBuilders].map(p => p.name).join(' & '),
        peerRole: `${leg.role} · Legend AI`,
        peerOrg: leg.organization,
        topic: activeTopic,
        ideaSubtitle: leg.tagline,
        query: query.trim() || leg.domain,
        mode: 'unified',
        participants: [legParticipant, ...topBuilders],
        buildersBackup: topBuilders,
        legendsBackup: [legParticipant],
        suggestedQuestions: [
          leg.askFirst,
          `What first-principles constraint breaks first on "${activeTopic}"?`,
          'What 7-day benchtop proof would convince you immediately?',
        ],
      });
    },
    [people, query, startDirectCall],
  );

  const handlePullCustomAgent = useCallback(
    async (agent: CustomExternalAgent) => {
      const activeTopic = query.trim() || `${agent.name} · Live Agent Session`;
      const participant: RoundtableParticipant = {
        id: agent.id,
        name: agent.name,
        initials: agent.initials,
        role: agent.role,
        organization: agent.organization,
        kind: 'legend',
        voicePitch: 1.0,
        voiceRate: 1.0,
        voiceLangHint: 'en-US',
        agentSourceKind: agent.sourceKind,
        externalEndpointUrl: agent.externalEndpointUrl,
        externalProtocol: agent.externalProtocol,
        externalApiKey: agent.externalApiKey,
        externalModel: agent.externalModel,
        upstreamSkillUrl: agent.upstreamSkillUrl,
        hfModelId: agent.hfModelId,
      };
      await startDirectCall({
        peerName: agent.name,
        peerRole: agent.role,
        peerOrg: agent.organization,
        topic: activeTopic,
        ideaSubtitle: agent.tagline,
        mode: 'legends',
        participants: [participant],
        legendsBackup: [participant],
        buildersBackup: [],
        suggestedQuestions: [
          `Introduce your operating lens on "${activeTopic}" in 3 crisp sentences.`,
          'What is the highest-leverage next step we should verify today?',
        ],
      });
    },
    [query, startDirectCall],
  );

  const handleSaveExternalAgent = async (launchImmediately: boolean) => {
    setConnectError('');
    setConnectNotice('');
    const cleanName = agentNameDraft.trim();
    const cleanTarget = agentTargetDraft.trim();
    if (!cleanName) {
      setConnectError('Enter an agent name (e.g. My OpenClaw, Buffett Agent).');
      return;
    }
    if (!cleanTarget) {
      setConnectError(
        connectKind === 'external_endpoint'
          ? 'Enter the live HTTP endpoint URL (e.g. http://127.0.0.1:18789/v1/chat/completions).'
          : connectKind === 'github_skill'
            ? 'Enter a GitHub raw SKILL.md / AGENT.md / character.json URL.'
            : 'Enter a HuggingFace Model ID (e.g. Weyaxi/Einstein-v6.1-Llama3-8B).',
      );
      return;
    }

    setSavingExternal(true);
    try {
      let lastSkillCharCount: number | undefined;
      if (connectKind === 'github_skill') {
        const probe = await fetchUpstreamAgentSkill(cleanTarget, { forceRefresh: true });
        if (!probe.ok || !probe.doc) {
          setConnectError(probe.error || 'Could not fetch upstream GitHub file (check URL).');
          return;
        }
        lastSkillCharCount = probe.doc.charCount;
      }

      const saved = await addCustomExternalAgent({
        name: cleanName,
        role:
          agentRoleDraft.trim() ||
          (connectKind === 'external_endpoint'
            ? `External Agent (${agentProtocol})`
            : connectKind === 'github_skill'
              ? 'GitHub Upstream Skill Agent'
              : 'HuggingFace Weights Agent'),
        organization:
          connectKind === 'external_endpoint'
            ? 'External HTTP'
            : connectKind === 'github_skill'
              ? 'GitHub Upstream'
              : 'HuggingFace Hub',
        tagline:
          connectKind === 'external_endpoint'
            ? `Live endpoint: ${cleanTarget}`
            : connectKind === 'github_skill'
              ? `Live spec (${formatCharCountShort(lastSkillCharCount || 0)}): ${cleanTarget}`
              : `HF Model: ${cleanTarget}`,
        sourceKind: connectKind,
        externalEndpointUrl: connectKind === 'external_endpoint' ? cleanTarget : undefined,
        externalProtocol: connectKind === 'external_endpoint' ? agentProtocol : undefined,
        externalApiKey:
          connectKind === 'external_endpoint' && agentApiKeyDraft.trim()
            ? agentApiKeyDraft.trim()
            : undefined,
        externalModel:
          connectKind === 'external_endpoint' && agentModelDraft.trim()
            ? agentModelDraft.trim()
            : undefined,
        upstreamSkillUrl: connectKind === 'github_skill' ? cleanTarget : undefined,
        hfModelId: connectKind === 'hf_weights' ? cleanTarget : undefined,
        lastSkillCharCount,
      });

      setAgentNameDraft('');
      setAgentRoleDraft('');
      setAgentTargetDraft('');
      setAgentApiKeyDraft('');
      setAgentModelDraft('');
      setConnectNotice(
        lastSkillCharCount
          ? `Connected "${saved.name}" · Loaded live upstream spec (${formatCharCountShort(lastSkillCharCount)}).`
          : `Connected "${saved.name}".`,
      );
      if (launchImmediately) {
        setConnectOpen(false);
        await handlePullCustomAgent(saved);
      }
    } finally {
      setSavingExternal(false);
    }
  };

  const handleFeaturedTap = useCallback(
    async (b: FeaturedBuilder) => {
      await startDirectCall({
        peerName: b.name,
        peerRole: b.role,
        peerOrg: b.organization,
        topic: b.topicLabel,
        ideaSubtitle: `${b.role} at ${b.organization} · ${b.specialty}`,
        suggestedQuestions: [
          b.askFirst,
          `How did you verify day-one demand in ${b.specialty.toLowerCase()}?`,
        ],
      });
    },
    [startDirectCall],
  );

  const handlePullIntoCall = useCallback(
    async (p: PlatformPersonMatch) => {
      await startDirectCall({
        peerName: p.name,
        peerRole: p.role,
        peerOrg: p.organization,
        topic: p.topicLabel,
        ideaSubtitle: p.bio,
        suggestedQuestions: [
          p.askFirst,
          `Which operating proof mattered most when scaling ${p.organization}?`,
        ],
      });
    },
    [startDirectCall],
  );

  const handleSimulateFromPerson = useCallback(
    async (p: PlatformPersonMatch) => {
      await triggerSimulatedCall({
        callerName: p.name,
        callerRole: p.role,
        callerOrg: p.organization,
        topic: p.topicLabel,
        ideaSubtitle: p.askFirst,
      });
    },
    [triggerSimulatedCall],
  );

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Directory</Text>
            <View style={styles.subRow}>
              <Text style={styles.subtitle}>
                {totalIndexed.toLocaleString()} Verified Founders
              </Text>
              <Text style={styles.sep}>·</Text>
              <Text style={styles.sourceLabel}>
                {source === 'api' || apiOnline ? 'API Live' : 'Local Corpus'}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={handleWildcardCall}
            style={({ pressed }) => [styles.wildcardBtn, pressed && styles.pressed]}
          >
            <Shuffle color={Colors.ctaInk} size={14} strokeWidth={2.2} />
            <Text style={styles.wildcardText}>Wildcard</Text>
          </Pressable>
        </View>

        {/* Search Input */}
        <View style={styles.searchWrap}>
          <Search color={Colors.inkTertiary} size={16} strokeWidth={2} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search legends, icons, GitHub agents, or 2,180 founders…"
            placeholderTextColor={Colors.inkTertiary}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X color={Colors.inkTertiary} size={16} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>

        {/* Minimal Monochrome Filter Pills: All | Legends & Icons | GitHub Agents | Builders */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterRail}
          contentContainerStyle={styles.filterRailContent}
        >
          {DIRECTORY_FILTERS.map(tab => {
            const active = activeFilter === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveFilter(tab.id)}
                style={({ pressed }) => [
                  styles.filterPill,
                  active && styles.filterPillActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* + Connect External Agent Collapsible Bar & Form */}
        <View style={styles.connectOuter}>
          <Pressable
            onPress={() => {
              setConnectOpen(prev => !prev);
              setConnectError('');
            }}
            style={({ pressed }) => [styles.connectToggleBar, pressed && styles.pressed]}
          >
            <View style={styles.connectToggleLeft}>
              <Plus color={Colors.inkPrimary} size={14} strokeWidth={2.4} />
              <Text style={styles.connectToggleTitle}>Connect External Agent</Text>
              {customExternalAgents.length > 0 ? (
                <View style={styles.connectCountPill}>
                  <Text style={styles.connectCountText}>{customExternalAgents.length}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.connectToggleRight}>
              <Text style={styles.connectToggleSub}>HTTP · GitHub SKILL · HF</Text>
              {connectOpen ? (
                <ChevronUp color={Colors.inkSecondary} size={15} strokeWidth={2.1} />
              ) : (
                <ChevronDown color={Colors.inkSecondary} size={15} strokeWidth={2.1} />
              )}
            </View>
          </Pressable>

          {connectOpen ? (
            <View style={styles.connectCard}>
              <View style={styles.connectModeRow}>
                {(
                  [
                    { id: 'external_endpoint', label: 'External HTTP' },
                    { id: 'github_skill', label: 'GitHub SKILL.md' },
                    { id: 'hf_weights', label: 'HF Model ID' },
                  ] as const
                ).map(m => {
                  const active = connectKind === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        setConnectKind(m.id);
                        setConnectError('');
                      }}
                      style={[styles.connectModeChip, active && styles.connectModeChipActive]}
                    >
                      <Text
                        style={[
                          styles.connectModeChipText,
                          active && styles.connectModeChipTextActive,
                        ]}
                      >
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={agentNameDraft}
                onChangeText={setAgentNameDraft}
                placeholder="Agent name (e.g. My OpenClaw, Naval Skill, Einstein HF)"
                placeholderTextColor={Colors.inkTertiary}
                style={styles.connectInput}
              />

              <TextInput
                value={agentTargetDraft}
                onChangeText={setAgentTargetDraft}
                placeholder={
                  connectKind === 'external_endpoint'
                    ? 'Endpoint URL (OpenClaw / ElizaOS / OpenAI-compatible)'
                    : connectKind === 'github_skill'
                      ? 'https://raw.githubusercontent.com/.../SKILL.md or character.json'
                      : 'HuggingFace Model ID (e.g. Weyaxi/Einstein-v6.1-Llama3-8B)'
                }
                placeholderTextColor={Colors.inkTertiary}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.connectInput}
              />

              {connectKind === 'external_endpoint' ? (
                <>
                  <View style={styles.connectModeRow}>
                    {(
                      [
                        { id: 'openai_compatible', label: 'OpenAI-Compat' },
                        { id: 'openclaw_gateway', label: 'OpenClaw' },
                        { id: 'elizaos_rest', label: 'ElizaOS REST' },
                      ] as const
                    ).map(proto => {
                      const active = agentProtocol === proto.id;
                      return (
                        <Pressable
                          key={proto.id}
                          onPress={() => setAgentProtocol(proto.id)}
                          style={[styles.connectSubChip, active && styles.connectModeChipActive]}
                        >
                          <Text
                            style={[
                              styles.connectModeChipText,
                              active && styles.connectModeChipTextActive,
                            ]}
                          >
                            {proto.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.connectSplitRow}>
                    <TextInput
                      value={agentApiKeyDraft}
                      onChangeText={setAgentApiKeyDraft}
                      placeholder="Bearer token (optional)"
                      placeholderTextColor={Colors.inkTertiary}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[styles.connectInput, styles.connectInputFlex]}
                    />
                    <TextInput
                      value={agentModelDraft}
                      onChangeText={setAgentModelDraft}
                      placeholder="Model / Agent ID"
                      placeholderTextColor={Colors.inkTertiary}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[styles.connectInput, styles.connectInputFlex]}
                    />
                  </View>
                </>
              ) : (
                <TextInput
                  value={agentRoleDraft}
                  onChangeText={setAgentRoleDraft}
                  placeholder="Short role / specialty (optional)"
                  placeholderTextColor={Colors.inkTertiary}
                  style={styles.connectInput}
                />
              )}

              {connectError ? <Text style={styles.connectErrorText}>{connectError}</Text> : null}
              {connectNotice ? <Text style={styles.connectNoticeText}>{connectNotice}</Text> : null}

              <View style={styles.connectBtnRow}>
                <Pressable
                  onPress={() => handleSaveExternalAgent(false)}
                  disabled={savingExternal}
                  style={({ pressed }) => [styles.ringOutlineBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.ringOutlineText}>
                    {savingExternal ? 'Checking…' : 'Save'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSaveExternalAgent(true)}
                  disabled={savingExternal}
                  style={({ pressed }) => [styles.pullBtn, pressed && styles.pressed]}
                >
                  {savingExternal ? (
                    <ActivityIndicator size="small" color={Colors.ctaInk} />
                  ) : (
                    <Phone color={Colors.ctaInk} size={13} strokeWidth={2.2} />
                  )}
                  <Text style={styles.pullBtnText}>
                    {savingExternal ? 'Connecting…' : 'Save & Pull into Voice'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          indicatorStyle="black"
        >
          {/* User-Connected External & Custom Agents */}
          {customExternalAgents.length > 0 ? (
            <View style={styles.legendsDirectoryBlock}>
              <View style={styles.resultsHeader}>
                <View style={styles.legendHeaderRow}>
                  <Globe color={Colors.signalLive} size={13} strokeWidth={2.1} />
                  <Text style={styles.eyebrow}>
                    CONNECTED EXTERNAL AGENTS ({customExternalAgents.length})
                  </Text>
                </View>
                <Text style={styles.hint}>Live endpoints &amp; upstream specs</Text>
              </View>

              <View style={styles.cardsStack}>
                {customExternalAgents.map(ext => (
                  <View key={ext.id} style={[styles.personCard, styles.legendPersonCard]}>
                    <View style={styles.cardTop}>
                      <View style={[styles.avatarCircle, styles.legendAvatarCircle]}>
                        <Text style={styles.avatarText}>{ext.initials}</Text>
                      </View>
                      <View style={styles.cardIdentity}>
                        <View style={styles.nameLine}>
                          <Text style={styles.personName}>{ext.name}</Text>
                          <View style={[styles.provenancePill, styles.provenancePillLive]}>
                            <Text style={styles.provenanceTextLive}>
                              {ext.sourceKind === 'external_endpoint'
                                ? 'External Agent'
                                : ext.sourceKind === 'github_skill'
                                  ? `GitHub SKILL.md${ext.lastSkillCharCount ? ` · ${formatCharCountShort(ext.lastSkillCharCount)}` : ''}`
                                  : 'HF Weights'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.personRole} numberOfLines={1}>
                          {ext.role} · {ext.organization}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.personBio} numberOfLines={2}>
                      {ext.tagline}
                    </Text>

                    <View style={styles.cardActions}>
                      <Pressable
                        onPress={() => removeCustomExternalAgent(ext.id)}
                        style={({ pressed }) => [styles.ringOutlineBtn, pressed && styles.pressed]}
                      >
                        <Trash2 color={Colors.signalDanger} size={13} strokeWidth={2.1} />
                        <Text style={[styles.ringOutlineText, { color: Colors.signalDanger }]}>
                          Remove
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handlePullCustomAgent(ext)}
                        style={({ pressed }) => [styles.pullBtn, pressed && styles.pressed]}
                      >
                        <Phone color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                        <Text style={styles.pullBtnText}>Pull into Live Voice</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {/* Featured Horizontal Avatar Rail — Legends → Icons → Top GitHub Agents → Curated Builders */}
          <View style={styles.featuredSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.eyebrow}>FEATURED MINDS &amp; AGENTS · TAP TO CALL</Text>
              <Text style={styles.hint}>
                {ALL_FEATURED_MINDS.length} AI · {FEATURED_BUILDERS.length} Builders
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.featuredRail}
            >
              {PRIORITY_MINDS.map(leg => (
                <Pressable
                  key={`rail_${leg.id}`}
                  onPress={() => handleLegendTap(leg)}
                  style={({ pressed }) => [styles.featuredItem, pressed && styles.pressed]}
                >
                  <View style={[styles.featuredAvatar, styles.featuredLegendAvatar]}>
                    <Image
                      source={leg.avatar}
                      style={{ width: '100%', height: '100%', borderRadius: 26 }}
                      resizeMode="cover"
                    />
                    <View style={styles.legendRailBadge}>
                      <Text style={styles.legendRailBadgeText}>
                        {leg.tier === 'github_agent'
                          ? 'GH'
                          : leg.tier === 'titan'
                            ? 'TOP'
                            : 'AI'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.featuredName} numberOfLines={1}>
                    {leg.tier === 'github_agent'
                      ? leg.name.split(' ')[0]
                      : leg.name.split(' ').slice(-1)[0]}
                  </Text>
                  <Text style={styles.featuredOrg} numberOfLines={1}>
                    {leg.starsLabel
                      ? leg.starsLabel
                      : leg.tier === 'titan'
                        ? leg.organization.split('·')[0].trim()
                        : 'Legend'}
                  </Text>
                </Pressable>
              ))}

              {FEATURED_BUILDERS.map(b => (
                <Pressable
                  key={b.key}
                  onPress={() => handleFeaturedTap(b)}
                  style={({ pressed }) => [styles.featuredItem, pressed && styles.pressed]}
                >
                  <View style={styles.featuredAvatar}>
                    <Text style={styles.featuredInitials}>{b.initials}</Text>
                    <View style={styles.onlineIndicator} />
                  </View>
                  <Text style={styles.featuredName} numberOfLines={1}>
                    {b.name.split(' ')[0]}
                  </Text>
                  <Text style={styles.featuredOrg} numberOfLines={1}>
                    {b.organization}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* 1. Historical Legends */}
          {showLegendsAndIcons && filteredHistoricalLegends.length > 0 ? (
            <View style={styles.legendsDirectoryBlock}>
              <View style={styles.resultsHeader}>
                <View style={styles.legendHeaderRow}>
                  <Sparkles color={Colors.inkPrimary} size={13} strokeWidth={2} />
                  <Text style={styles.eyebrow}>
                    HISTORICAL LEGENDS ({filteredHistoricalLegends.length})
                  </Text>
                </View>
                <Text style={styles.hint}>First-principles voice</Text>
              </View>

              <View style={styles.cardsStack}>
                {filteredHistoricalLegends.map(leg => (
                  <View key={leg.id} style={[styles.personCard, styles.legendPersonCard]}>
                    <View style={styles.cardTop}>
                      <View
                        style={[
                          styles.avatarCircle,
                          styles.legendAvatarCircle,
                          { overflow: 'hidden' },
                        ]}
                      >
                        <Image
                          source={leg.avatar}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                      </View>
                      <View style={styles.cardIdentity}>
                        <View style={styles.nameLine}>
                          <Text style={styles.personName}>{leg.name}</Text>
                          <View style={styles.legendTagBadge}>
                            <Text style={styles.legendTagBadgeText}>LEGEND AI</Text>
                          </View>
                        </View>
                        <Text style={styles.personRole} numberOfLines={1}>
                          {leg.role} · {leg.era}
                        </Text>
                      </View>
                    </View>

                    {renderSourceProvenanceBadges(leg, styles)}

                    <Text style={styles.personBio}>{leg.tagline}</Text>

                    <View style={styles.askBox}>
                      <Text style={styles.askLabel}>FIRST-PRINCIPLES LENS</Text>
                      <Text style={styles.askBody}>{leg.askFirst}</Text>
                    </View>

                    <View style={styles.cardActions}>
                      <Pressable
                        onPress={() => handleLegendTap(leg)}
                        style={({ pressed }) => [styles.pullBtn, pressed && styles.pressed]}
                      >
                        <Phone color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                        <Text style={styles.pullBtnText}>
                          {query.trim()
                            ? `Discuss “${query.trim().slice(0, 18)}”`
                            : 'Pull into Live Voice'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* 2. Contemporary Titans & Celebrated Thinker Agents */}
          {showLegendsAndIcons && filteredTitans.length > 0 ? (
            <View style={styles.legendsDirectoryBlock}>
              <View style={styles.resultsHeader}>
                <View style={styles.legendHeaderRow}>
                  <Sparkles color={Colors.inkPrimary} size={13} strokeWidth={2} />
                  <Text style={styles.eyebrow}>
                    TOP ICONS &amp; THINKER AGENTS ({filteredTitans.length})
                  </Text>
                </View>
                <Text style={styles.hint}>Instant voice · Real portraits</Text>
              </View>

              <View style={styles.cardsStack}>
                {filteredTitans.map(leg => (
                  <View key={leg.id} style={[styles.personCard, styles.legendPersonCard]}>
                    <View style={styles.cardTop}>
                      <View
                        style={[
                          styles.avatarCircle,
                          styles.legendAvatarCircle,
                          { overflow: 'hidden' },
                        ]}
                      >
                        <Image
                          source={leg.avatar}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                      </View>
                      <View style={styles.cardIdentity}>
                        <View style={styles.nameLine}>
                          <Text style={styles.personName}>{leg.name}</Text>
                          <View style={styles.legendTagBadge}>
                            <Text style={styles.legendTagBadgeText}>TOP ICON</Text>
                          </View>
                        </View>
                        <Text style={styles.personRole} numberOfLines={1}>
                          {leg.role} · {leg.organization}
                        </Text>
                      </View>
                    </View>

                    {leg.githubRepo && leg.githubUrl ? (
                      <Pressable
                        onPress={() => {
                          Linking.openURL(leg.githubUrl!).catch(() => {});
                        }}
                        style={({ pressed }) => [styles.githubRepoPill, pressed && styles.pressed]}
                      >
                        <Code2 color={Colors.inkPrimary} size={12} strokeWidth={2.1} />
                        <Text style={styles.githubRepoText} numberOfLines={1}>
                          {leg.starsLabel ? `${leg.starsLabel} · ` : ''}
                          {leg.githubRepo}
                        </Text>
                        <ExternalLink color={Colors.inkTertiary} size={11} strokeWidth={2} />
                      </Pressable>
                    ) : null}

                    {renderSourceProvenanceBadges(leg, styles)}

                    <Text style={styles.personBio}>{leg.tagline}</Text>

                    <View style={styles.askBox}>
                      <Text style={styles.askLabel}>FIRST-PRINCIPLES LENS</Text>
                      <Text style={styles.askBody}>{leg.askFirst}</Text>
                    </View>

                    <View style={styles.cardActions}>
                      <Pressable
                        onPress={() => handleLegendTap(leg)}
                        style={({ pressed }) => [styles.pullBtn, pressed && styles.pressed]}
                      >
                        <Phone color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                        <Text style={styles.pullBtnText}>
                          {query.trim()
                            ? `Discuss “${query.trim().slice(0, 18)}”`
                            : 'Pull into Live Voice'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* 3. GitHub Top Open-Source AI Agents (14 Agents with Star Counts + GitHub Links) */}
          {showGithubAgents && filteredGithubAgents.length > 0 ? (
            <View style={styles.legendsDirectoryBlock}>
              <View style={styles.resultsHeader}>
                <View style={styles.legendHeaderRow}>
                  <Code2 color={Colors.inkPrimary} size={13} strokeWidth={2.1} />
                  <Text style={styles.eyebrow}>
                    GITHUB TOP OPEN AGENTS ({filteredGithubAgents.length})
                  </Text>
                </View>
                <Text style={styles.hint}>Tap repo to open GitHub</Text>
              </View>

              <View style={styles.cardsStack}>
                {filteredGithubAgents.map(agent => (
                  <View key={agent.id} style={[styles.personCard, styles.legendPersonCard]}>
                    <View style={styles.cardTop}>
                      <View
                        style={[
                          styles.avatarCircle,
                          styles.legendAvatarCircle,
                          { overflow: 'hidden' },
                        ]}
                      >
                        <Image
                          source={agent.avatar}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                      </View>
                      <View style={styles.cardIdentity}>
                        <View style={styles.nameLine}>
                          <Text style={styles.personName}>{agent.name}</Text>
                          <View style={styles.legendTagBadge}>
                            <Text style={styles.legendTagBadgeText}>
                              {agent.starsLabel || 'OPEN AGENT'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.personRole} numberOfLines={1}>
                          {agent.role}
                        </Text>
                      </View>
                    </View>

                    {agent.githubRepo && agent.githubUrl ? (
                      <Pressable
                        onPress={() => {
                          Linking.openURL(agent.githubUrl!).catch(() => {});
                        }}
                        style={({ pressed }) => [styles.githubRepoPill, pressed && styles.pressed]}
                      >
                        <Code2 color={Colors.inkPrimary} size={12} strokeWidth={2.1} />
                        <Text style={styles.githubRepoText} numberOfLines={1}>
                          {agent.starsLabel ? `${agent.starsLabel} · ` : ''}
                          {agent.githubRepo}
                        </Text>
                        <ExternalLink color={Colors.inkTertiary} size={11} strokeWidth={2} />
                      </Pressable>
                    ) : null}

                    {renderSourceProvenanceBadges(agent, styles)}

                    <Text style={styles.personBio}>{agent.tagline}</Text>

                    <View style={styles.askBox}>
                      <Text style={styles.askLabel}>AGENT SPECIALTY</Text>
                      <Text style={styles.askBody}>{agent.askFirst}</Text>
                    </View>

                    <View style={styles.cardActions}>
                      {agent.githubUrl ? (
                        <Pressable
                          onPress={() => {
                            Linking.openURL(agent.githubUrl!).catch(() => {});
                          }}
                          style={({ pressed }) => [styles.ringOutlineBtn, pressed && styles.pressed]}
                        >
                          <ExternalLink color={Colors.inkPrimary} size={13} strokeWidth={2} />
                          <Text style={styles.ringOutlineText}>GitHub</Text>
                        </Pressable>
                      ) : null}

                      <Pressable
                        onPress={() => handleLegendTap(agent)}
                        style={({ pressed }) => [styles.pullBtn, pressed && styles.pressed]}
                      >
                        <Phone color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                        <Text style={styles.pullBtnText}>Pull into Live Voice</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* 4. Real Builders (2,180 Verified Founders) */}
          {showBuilders ? (
            <>
              <View style={styles.resultsHeader}>
                <Text style={styles.eyebrow}>
                  {query.trim()
                    ? `MATCHED FOUNDERS (${people.length})`
                    : `VERIFIED FOUNDERS (${totalIndexed.toLocaleString()})`}
                </Text>
                {loading ? <ActivityIndicator size="small" color={Colors.inkPrimary} /> : null}
              </View>

              <View style={styles.cardsStack}>
                {people.map(person => (
                  <View key={person.key} style={styles.personCard}>
                    <View style={styles.cardTop}>
                      <View style={[styles.avatarCircle, { overflow: 'hidden' }]}>
                        {person.avatarUrl ? (
                          <Image
                            source={{ uri: person.avatarUrl }}
                            style={{ width: '100%', height: '100%' }}
                            resizeMode="cover"
                          />
                        ) : (
                          <Text style={styles.avatarText}>{person.initials}</Text>
                        )}
                      </View>
                      <View style={styles.cardIdentity}>
                        <View style={styles.nameLine}>
                          <Text style={styles.personName}>{person.name}</Text>
                          <View style={styles.scoreBadge}>
                            <Text style={styles.scoreText}>{person.matchPct}%</Text>
                          </View>
                        </View>
                        <Text style={styles.personRole} numberOfLines={1}>
                          {person.role} · {person.organization}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.personBio}>{person.bio}</Text>

                    {person.counterpartyName ? (
                      <View style={styles.counterpartyRow}>
                        <ShieldCheck color={Colors.signalLive} size={13} strokeWidth={2} />
                        <Text style={styles.counterpartyText}>
                          Counterparty verified: {person.counterpartyName} ({person.counterpartyOrg})
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.askBox}>
                      <Text style={styles.askLabel}>ASK FIRST</Text>
                      <Text style={styles.askBody}>{person.askFirst}</Text>
                    </View>

                    <View style={styles.tagsRow}>
                      {person.tags.slice(0, 4).map(t => (
                        <View key={t} style={styles.tagPill}>
                          <Text style={styles.tagText}>{t}</Text>
                        </View>
                      ))}
                    </View>

                    <View style={styles.cardActions}>
                      <Pressable
                        onPress={() => handleSimulateFromPerson(person)}
                        style={({ pressed }) => [styles.ringOutlineBtn, pressed && styles.pressed]}
                      >
                        <Bell color={Colors.inkPrimary} size={14} strokeWidth={2} />
                        <Text style={styles.ringOutlineText}>Ring Me</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handlePullIntoCall(person)}
                        style={({ pressed }) => [styles.pullBtn, pressed && styles.pressed]}
                      >
                        <Phone color={Colors.ctaInk} size={14} strokeWidth={2.2} />
                        <Text style={styles.pullBtnText}>Pull into Call</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bgCanvas,
  },
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.bgChassis,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: Colors.inkPrimary,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.inkSecondary,
  },
  sep: {
    fontSize: 12,
    color: Colors.inkMuted,
  },
  sourceLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  wildcardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  wildcardText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.985 }],
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: Colors.inkPrimary,
  },
  filterRail: {
    maxHeight: 40,
    marginBottom: 4,
  },
  filterRailContent: {
    paddingHorizontal: 16,
    gap: 7,
    alignItems: 'center',
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    ...Shadows.buttonLight,
  },
  filterPillActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  filterPillTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
  githubRepoPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    maxWidth: '100%',
  },
  githubRepoText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
    flexShrink: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  featuredSection: {
    paddingTop: 8,
    paddingBottom: 14,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: Colors.inkTertiary,
  },
  hint: {
    fontSize: 11,
    color: Colors.inkTertiary,
  },
  featuredRail: {
    paddingHorizontal: 16,
    gap: 14,
  },
  featuredItem: {
    width: 68,
    alignItems: 'center',
    gap: 5,
  },
  featuredAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.buttonLight,
  },
  featuredLegendAvatar: {
    borderWidth: 1.6,
    borderColor: Colors.inkPrimary,
    backgroundColor: Colors.bgChassis,
  },
  legendRailBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    borderWidth: 1.5,
    borderColor: Colors.bgChassis,
  },
  legendRailBadgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: Colors.ctaInk,
    letterSpacing: 0.4,
  },
  legendsDirectoryBlock: {
    marginBottom: 14,
  },
  legendHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendPersonCard: {
    borderColor: Colors.borderActive,
  },
  legendAvatarCircle: {
    borderColor: Colors.inkPrimary,
    borderWidth: 1.5,
    backgroundColor: Colors.bgChassis,
  },
  legendTagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  legendTagBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: Colors.ctaInk,
  },
  featuredInitials: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  onlineIndicator: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.signalLive,
    borderWidth: 2,
    borderColor: Colors.bgChassis,
  },
  featuredName: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  featuredOrg: {
    fontSize: 10.5,
    color: Colors.inkTertiary,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  cardsStack: {
    paddingHorizontal: 16,
    gap: 12,
  },
  personCard: {
    padding: 16,
    borderRadius: Radii.lg,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 10,
    ...Shadows.card,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceActive,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  cardIdentity: {
    flex: 1,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  personName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  scoreBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.signalLiveBg,
    borderWidth: 1,
    borderColor: Colors.signalLiveBorder,
  },
  scoreText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.signalLive,
    fontVariant: ['tabular-nums'],
  },
  personRole: {
    fontSize: 12.5,
    color: Colors.inkSecondary,
  },
  personBio: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.inkSecondary,
  },
  counterpartyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  counterpartyText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.inkPrimary,
  },
  askBox: {
    padding: 11,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    gap: 4,
  },
  askLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkTertiary,
  },
  askBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.inkPrimary,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  tagText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  ringOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  ringOutlineText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  pullBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
    ...Shadows.buttonDark,
  },
  pullBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  connectOuter: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
    gap: 8,
  },
  connectToggleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    ...Shadows.buttonLight,
  },
  connectToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  connectToggleTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  connectCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radii.pill,
    backgroundColor: Colors.ctaBg,
  },
  connectCountText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.ctaInk,
  },
  connectToggleRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  connectToggleSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
  connectCard: {
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1,
    borderColor: Colors.borderActive,
    gap: 9,
    ...Shadows.card,
  },
  connectModeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  connectModeChip: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
  },
  connectSubChip: {
    flex: 1,
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
  },
  connectModeChipActive: {
    backgroundColor: Colors.ctaBg,
    borderColor: Colors.ctaBg,
  },
  connectModeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  connectModeChipTextActive: {
    color: Colors.ctaInk,
    fontWeight: '700',
  },
  connectInput: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: Radii.sm,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    fontSize: 12.5,
    color: Colors.inkPrimary,
  },
  connectSplitRow: {
    flexDirection: 'row',
    gap: 8,
  },
  connectInputFlex: {
    flex: 1,
  },
  connectBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  connectErrorText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.signalDanger,
  },
  connectNoticeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.signalLive,
  },
  provenanceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  provenancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    maxWidth: '100%',
  },
  provenancePillLive: {
    backgroundColor: Colors.signalLiveBg,
    borderColor: Colors.signalLiveBorder,
  },
  provenanceTextLive: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.signalLive,
    flexShrink: 1,
  },
  provenanceTextMuted: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.inkTertiary,
  },
});
