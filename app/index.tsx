import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useTwin } from '../src/store/TwinContext';
import { Colors } from '../src/theme/tokens';

export default function EntryScreen() {
  const { hydrated, authSession } = useTwin();

  if (!hydrated) {
    return (
      <View style={styles.splash}>
        <Text style={styles.brand}>LokaChat</Text>
        <ActivityIndicator size="small" color={Colors.inkPrimary} />
      </View>
    );
  }

  const isReady = Boolean(
    authSession?.verified &&
      authSession?.email?.trim().length > 0 &&
      authSession?.phoneVerified &&
      authSession?.twinNamed &&
      authSession.twinName.trim().length > 0,
  );

  if (isReady) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/onboarding" />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: Colors.bgCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  brand: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: Colors.inkPrimary,
  },
});
