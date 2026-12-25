import React from 'react';
import { Tabs } from 'expo-router';
import { Radio, ShieldCheck, Users } from 'lucide-react-native';
import { Colors } from '../../src/theme/tokens';
import { useTwin } from '../../src/store/TwinContext';

export default function TabsLayout() {
  const { vaultEvents } = useTwin();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: Colors.bgCanvas },
        tabBarActiveTintColor: Colors.inkPrimary,
        tabBarInactiveTintColor: Colors.inkTertiary,
        tabBarStyle: {
          backgroundColor: Colors.bgChassis,
          borderTopColor: Colors.borderSubtle,
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 9,
          paddingTop: 7,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          letterSpacing: 0.3,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Broadcast',
          tabBarIcon: ({ color, size }) => <Radio color={color} size={size - 3} strokeWidth={1.8} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Directory',
          tabBarIcon: ({ color, size }) => <Users color={color} size={size - 3} strokeWidth={1.8} />,
        }}
      />
      <Tabs.Screen
        name="brain"
        options={{
          title: 'Vault',
          tabBarBadge: vaultEvents.length > 0 ? vaultEvents.length : undefined,
          tabBarBadgeStyle: {
            backgroundColor: Colors.surfaceActive,
            color: Colors.inkPrimary,
            fontSize: 10,
            fontWeight: '700',
          },
          tabBarIcon: ({ color, size }) => <ShieldCheck color={color} size={size - 3} strokeWidth={1.8} />,
        }}
      />
    </Tabs>
  );
}
