import React from 'react';
import { Tabs } from 'expo-router';
import { Sparkles, MessageCircle, Brain } from 'lucide-react-native';
import { Colors } from '../../src/theme/tokens';
import { useTwin } from '../../src/store/TwinContext';

export default function TabsLayout() {
  const { mind, unreadCount } = useTwin();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.navy,
        tabBarInactiveTintColor: Colors.inkTertiary,
        tabBarStyle: {
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          borderTopColor: Colors.hairline,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: mind.twinName || 'Twin',
          tabBarIcon: ({ color, size }) => <Sparkles color={color} size={size - 2} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarBadgeStyle: { backgroundColor: Colors.navy, color: '#FFFFFF', fontSize: 10 },
          tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size - 2} />,
        }}
      />
      <Tabs.Screen
        name="brain"
        options={{
          title: 'Super Input',
          tabBarIcon: ({ color, size }) => <Brain color={color} size={size - 2} />,
        }}
      />
    </Tabs>
  );
}
