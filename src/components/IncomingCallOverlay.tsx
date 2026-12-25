import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Lock, Phone, PhoneOff, Volume2, VolumeX } from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../theme/tokens';
import { useTwin } from '../store/TwinContext';

/* Web Audio Glass Marimba Triad Chime: E5 (659.25Hz) → G#5 (830.61Hz) → B5 (987.77Hz) */
function playGlassMarimbaChime() {
  if (Platform.OS !== 'web') return;
  try {
    const g = globalThis as unknown as {
      AudioContext?: new () => AudioContext;
      webkitAudioContext?: new () => AudioContext;
    };
    const AudioCtx = g.AudioContext || g.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 830.61, 987.77]; // E5, G#5, B5
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.16;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2.0, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);

      overtoneGain.gain.setValueAtTime(0.0001, start);
      overtoneGain.gain.exponentialRampToValueAtTime(0.032, start + 0.012);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + 0.76);
      overtone.stop(start + 0.32);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Web audio blocked until user interaction
  }
}

async function triggerDoublePulseHaptics() {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }, 180);
  } catch {
    // ignore simulator/unsupported haptics
  }
}

export function IncomingCallOverlay() {
  const { incomingCall, acceptIncomingCall, declineIncomingCall, vaultIdentity } = useTwin();
  const [muted, setMuted] = useState(false);

  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const ring3 = useRef(new Animated.Value(0)).current;
  const liveDot = useRef(new Animated.Value(0.4)).current;

  // Reset mute when a new call arrives
  useEffect(() => {
    if (incomingCall) {
      setMuted(false);
    }
  }, [incomingCall?.id]);

  // 3 concentric soft slate breathing rings animation on pure white ceramic canvas
  useEffect(() => {
    if (!incomingCall) return;

    const makeWave = (anim: Animated.Value, delayMs: number) => {
      anim.setValue(0);
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delayMs),
          Animated.timing(anim, {
            toValue: 1,
            duration: 2400,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      );
    };

    const a1 = makeWave(ring1, 0);
    const a2 = makeWave(ring2, 800);
    const a3 = makeWave(ring3, 1600);
    const dotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(liveDot, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(liveDot, { toValue: 0.35, duration: 750, useNativeDriver: true }),
      ]),
    );

    a1.start();
    a2.start();
    a3.start();
    dotLoop.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
      dotLoop.stop();
    };
  }, [incomingCall, ring1, ring2, ring3, liveDot]);

  // 2400ms Haptics double-pulse + Web Audio Glass Marimba Triad Chime
  useEffect(() => {
    if (!incomingCall || muted) return;

    const pulse = () => {
      triggerDoublePulseHaptics();
      playGlassMarimbaChime();
    };

    pulse();
    const timer = setInterval(pulse, 2400);
    return () => clearInterval(timer);
  }, [incomingCall, muted]);

  if (!incomingCall) return null;

  const renderRing = (anim: Animated.Value, key: string) => {
    const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 2.25] });
    const opacity = anim.interpolate({ inputRange: [0, 0.28, 1], outputRange: [0.95, 0.65, 0] });
    return (
      <Animated.View
        key={key}
        pointerEvents="none"
        style={[
          styles.waveRing,
          {
            transform: [{ scale }],
            opacity,
          },
        ]}
      />
    );
  };

  return (
    <Modal visible animationType="fade" transparent={false} statusBarTranslucent>
      <View style={styles.root}>
        <SafeAreaView style={styles.safe}>
          {/* Top Bar */}
          <View style={styles.topRow}>
            <View style={styles.statusPill}>
              <Animated.View style={[styles.liveDot, { opacity: liveDot }]} />
              <Text style={styles.statusPillText}>INCOMING CALL · NOSTR E2EE</Text>
            </View>
            <Pressable
              onPress={() => setMuted(prev => !prev)}
              style={({ pressed }) => [styles.muteBtn, pressed && styles.pressed]}
              accessibilityLabel="Toggle ringtone mute"
            >
              {muted ? (
                <VolumeX color={Colors.inkSecondary} size={18} strokeWidth={1.8} />
              ) : (
                <Volume2 color={Colors.inkPrimary} size={18} strokeWidth={1.8} />
              )}
            </Pressable>
          </View>

          {/* Center Identity & Acoustic Rings */}
          <View style={styles.center}>
            <View style={styles.avatarStage}>
              {renderRing(ring1, 'r1')}
              {renderRing(ring2, 'r2')}
              {renderRing(ring3, 'r3')}
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarInitials}>{incomingCall.callerInitials}</Text>
              </View>
            </View>

            <Text style={styles.callerName}>{incomingCall.callerName}</Text>
            <Text style={styles.callerSub}>
              {incomingCall.callerRole} · {incomingCall.callerOrg}
            </Text>

            {/* Frosted Glass Topic Card */}
            <View style={styles.topicCard}>
              <View style={styles.topicHeader}>
                <Text style={styles.topicEyebrow}>PULLING YOU INTO</Text>
                <View style={styles.cipherTag}>
                  <Lock color={Colors.inkSecondary} size={11} strokeWidth={2} />
                  <Text style={styles.cipherTagText}>{vaultIdentity.cipherName}</Text>
                </View>
              </View>
              <Text style={styles.topicTitle}>{incomingCall.topic}</Text>
              {incomingCall.ideaSubtitle ? (
                <Text style={styles.topicSubtitle}>{incomingCall.ideaSubtitle}</Text>
              ) : null}
              <View style={styles.topicMetaRow}>
                <Text style={styles.topicMetaMono}>
                  {incomingCall.source === 'api' ? 'RELAY LIVE · /api/v1/calls' : 'LOCAL E2EE INVITE'}
                </Text>
                <Text style={styles.topicMetaMono}>EPOCH #{vaultIdentity.keyEpoch}</Text>
              </View>
            </View>
          </View>

          {/* Bottom WeChat-Style Dual 68px Call Controls */}
          <View style={styles.bottomBar}>
            <View style={styles.actionCol}>
              <Pressable
                onPress={() => {
                  declineIncomingCall();
                }}
                style={({ pressed }) => [styles.circleBtn, styles.declineBtn, pressed && styles.btnPressed]}
                accessibilityLabel="Decline incoming call"
              >
                <PhoneOff color="#FFFFFF" size={26} strokeWidth={2.2} />
              </Pressable>
              <Text style={styles.actionLabel}>Decline</Text>
            </View>

            <View style={styles.actionCol}>
              <Pressable
                onPress={() => {
                  acceptIncomingCall();
                }}
                style={({ pressed }) => [styles.circleBtn, styles.acceptBtn, pressed && styles.btnPressed]}
                accessibilityLabel="Accept incoming call"
              >
                <Phone color="#FFFFFF" size={26} strokeWidth={2.2} />
              </Pressable>
              <Text style={[styles.actionLabel, styles.acceptLabel]}>Accept</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bgScreen,
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceGlass,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: Colors.signalLive,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: Colors.inkPrimary,
  },
  muteBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceGlass,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  pressed: {
    opacity: 0.7,
  },
  center: {
    alignItems: 'center',
    gap: 12,
  },
  avatarStage: {
    width: 210,
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  waveRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1.5,
    borderColor: 'rgba(15, 23, 42, 0.14)',
    backgroundColor: 'rgba(15, 23, 42, 0.025)',
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: Colors.bgChassis,
    borderWidth: 1.5,
    borderColor: Colors.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  avatarInitials: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.inkPrimary,
  },
  callerName: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: Colors.inkPrimary,
    textAlign: 'center',
  },
  callerSub: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.inkSecondary,
    textAlign: 'center',
    marginBottom: 14,
  },
  topicCard: {
    width: '100%',
    backgroundColor: Colors.surfaceGlass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: 18,
    gap: 8,
    ...Shadows.card,
  },
  topicHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topicEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: Colors.inkTertiary,
  },
  cipherTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgScreen,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  cipherTagText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  topicTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: Colors.inkPrimary,
  },
  topicSubtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    color: Colors.inkSecondary,
  },
  topicMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  topicMetaMono: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: Colors.inkTertiary,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  actionCol: {
    alignItems: 'center',
    gap: 10,
  },
  circleBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.composer,
  },
  declineBtn: {
    backgroundColor: Colors.signalDanger,
  },
  acceptBtn: {
    backgroundColor: Colors.signalLive,
  },
  btnPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.88,
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.inkSecondary,
  },
  acceptLabel: {
    color: Colors.inkPrimary,
  },
});
