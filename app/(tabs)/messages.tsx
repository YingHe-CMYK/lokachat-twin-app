import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, Phone, Search, ShieldCheck, Shuffle, Sparkles, X } from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../src/theme/tokens';
import {
  FEATURED_BUILDERS,
  FeaturedBuilder,
  TOTAL_DIRECTORY_COUNT,
} from '../../src/data/moonshotIdeas';
import {
  ALL_FEATURED_MINDS,
  CONTEMPORARY_TITANS,
  LegendProfile,
  LEGENDS_ROSTER,
} from '../../src/data/legends';
import {
  listPeopleRemote,
  PlatformPersonMatch,
  searchPeopleRemote,
} from '../../src/services/platformApi';
import { RoundtableParticipant, useTwin } from '../../src/store/TwinContext';

const FEATURED_LEGEND_IDS = ['einstein', 'turing', 'curie', 'feynman', 'davinci'];
const FEATURED_LEGENDS: LegendProfile[] = FEATURED_LEGEND_IDS.map(id =>
  LEGENDS_ROSTER.find(l => l.id === id),
).filter((l): l is LegendProfile => Boolean(l));
const PRIORITY_MINDS: LegendProfile[] = [...FEATURED_LEGENDS, ...CONTEMPORARY_TITANS];

export default function DirectoryScreen() {
  const { mind, apiOnline, startDirectCall, triggerSimulatedCall, recordSearchEvent } = useTwin();

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'api' | 'local'>('local');
  const [totalIndexed, setTotalIndexed] = useState(TOTAL_DIRECTORY_COUNT);
  const [people, setPeople] = useState<PlatformPersonMatch[]>([]);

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

  const filteredLegends = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_FEATURED_MINDS;
    return ALL_FEATURED_MINDS.filter(leg =>
      `${leg.name} ${leg.role} ${leg.domain} ${leg.organization} ${leg.tagline} ${leg.keywords.join(' ')}`
        .toLowerCase()
        .includes(q),
    );
  }, [query]);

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
            placeholder="Search 2,181 founders by domain, proof, or company…"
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

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          indicatorStyle="black"
        >
          {/* Featured Horizontal Avatar Rail — Top 5 Legends First + Curated Builders */}
          <View style={styles.featuredSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.eyebrow}>LEGENDS &amp; FEATURED BUILDERS · TAP TO CALL</Text>
              <Text style={styles.hint}>
                {FEATURED_LEGENDS.length} Legends · {FEATURED_BUILDERS.length} Builders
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
                        {leg.tier === 'titan' ? 'TOP' : 'AI'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.featuredName} numberOfLines={1}>
                    {leg.name.split(' ').slice(-1)[0]}
                  </Text>
                  <Text style={styles.featuredOrg} numberOfLines={1}>
                    {leg.tier === 'titan' ? leg.organization.split('·')[0].trim() : 'Legend'}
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

          {/* Top Priority Legend Agents Directory Section */}
          {filteredLegends.length > 0 ? (
            <View style={styles.legendsDirectoryBlock}>
              <View style={styles.resultsHeader}>
                <View style={styles.legendHeaderRow}>
                  <Sparkles color={Colors.inkPrimary} size={13} strokeWidth={2} />
                  <Text style={styles.eyebrow}>
                    HIGH-IQ LEGEND AGENTS ({filteredLegends.length})
                  </Text>
                </View>
                <Text style={styles.hint}>Instant voice · Any topic</Text>
              </View>

              <View style={styles.cardsStack}>
                {filteredLegends.map(leg => (
                  <View key={leg.id} style={[styles.personCard, styles.legendPersonCard]}>
                    <View style={styles.cardTop}>
                      <View style={[styles.avatarCircle, styles.legendAvatarCircle, { overflow: 'hidden' }]}>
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
                            <Text style={styles.legendTagBadgeText}>
                              {leg.tier === 'titan' ? 'TOP ICON' : 'LEGEND AI'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.personRole} numberOfLines={1}>
                          {leg.role} · {leg.era}
                        </Text>
                      </View>
                    </View>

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

          {/* Search Results List */}
          <View style={styles.resultsHeader}>
            <Text style={styles.eyebrow}>
              {query.trim() ? `MATCHED RESULTS (${people.length})` : `INDEXED FOUNDERS (${people.length})`}
            </Text>
            {loading ? <ActivityIndicator size="small" color={Colors.inkPrimary} /> : null}
          </View>

          <View style={styles.cardsStack}>
            {people.map(person => (
              <View key={person.key} style={styles.personCard}>
                <View style={styles.cardTop}>
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarText}>{person.initials}</Text>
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
});
