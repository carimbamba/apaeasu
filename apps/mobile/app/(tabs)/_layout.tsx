import React from 'react';
import { Tabs } from 'expo-router';
import { AppIcon } from '../../src/components/ui/AppIcon';
import { useAppStore } from '../../src/state/app-store';

export default function TabsLayout() {
  const { palette } = useAppStore();
  const resolveColor = (c: unknown): string => (typeof c === 'string' ? c : palette.textMuted);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarStyle: {
          backgroundColor: palette.tabBarBg,
          borderTopColor: palette.border,
          height: 62,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="learn"
        options={{
          title: 'Conteúdo',
          tabBarIcon: ({ color }) => <AppIcon name="compass" size={21} color={resolveColor(color)} />,
        }}
      />
      <Tabs.Screen
        name="research"
        options={{
          title: 'Pesquisa',
          tabBarIcon: ({ color }) => <AppIcon name="layers" size={21} color={resolveColor(color)} />,
        }}
      />
      <Tabs.Screen
        name="practice-hub"
        options={{
          title: 'Oficina',
          tabBarIcon: ({ color }) => <AppIcon name="book" size={21} color={resolveColor(color)} />,
        }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: 'Ligas',
          tabBarIcon: ({ color }) => <AppIcon name="trophy" size={21} color={resolveColor(color)} />,
        }}
      />
      <Tabs.Screen
        name="quests"
        options={{
          href: null,
          title: 'Missões',
          tabBarIcon: ({ color }) => <AppIcon name="target" size={21} color={resolveColor(color)} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ color }) => <AppIcon name="user" size={21} color={resolveColor(color)} />,
        }}
      />
    </Tabs>
  );
}
