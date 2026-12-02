import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAppStore } from '../src/state/app-store';

export default function IndexRoute() {
  const { initialized, user, palette } = useAppStore();

  if (!initialized) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.primary} />
        <Text style={[styles.label, { color: palette.textSecondary }]}>
          Preparando a trilha Ape-Açu...
        </Text>
      </View>
    );
  }

  if (user) {
    return <Redirect href="/(tabs)/learn" />;
  }

  return <Redirect href="/onboarding" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
