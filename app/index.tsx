import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useTwin } from '../src/store/TwinContext';
import { Colors } from '../src/theme/tokens';

export default function EntryScreen() {
  const { hydrated, mind } = useTwin();

  if (!hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bgStart }}>
        <ActivityIndicator color={Colors.navy} />
      </View>
    );
  }

  return <Redirect href={mind.onboarded ? '/(tabs)' : '/onboarding'} />;
}
