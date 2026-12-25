import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TwinProvider } from '../src/store/TwinContext';
import { IncomingCallOverlay } from '../src/components/IncomingCallOverlay';
import { VoiceRoundtableModal } from '../src/components/VoiceRoundtableModal';
import { Colors } from '../src/theme/tokens';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: Colors.bgCanvas }}>
        <TwinProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'fade',
              contentStyle: { backgroundColor: Colors.bgCanvas },
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="onboarding" />
          </Stack>
          <IncomingCallOverlay />
          <VoiceRoundtableModal />
        </TwinProvider>
      </View>
    </SafeAreaProvider>
  );
}
