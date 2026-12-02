import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppStore } from '../state/app-store';
import { formatDurationSeconds, STAGE_LABELS } from '../theme/tokens';
import { AppIcon } from './ui/AppIcon';

export const TopStatusBar: React.FC = () => {
  const router = useRouter();
  const {
    user,
    heartsState,
    entitlements,
    simulatedOffline,
    pendingSyncCount,
    unreadCount,
    palette,
  } = useAppStore();

  if (!user) return null;

  const unlimited = Boolean(heartsState?.unlimitedHeartsAvailable);
  const hearts = heartsState?.hearts ?? user.hearts;
  const regenSec = heartsState?.secondsUntilNextHeartSegment ?? null;

  const tierLabel =
    entitlements?.subscriptionTier === 'pesquisador'
      ? 'Pesquisador'
      : entitlements?.subscriptionTier === 'acervo_family'
        ? 'Acervo Família'
        : entitlements?.subscriptionTier === 'acervo'
          ? 'Acervo'
          : entitlements?.subscriptionTier === 'immersive_trial'
            ? 'Trial 3d'
            : entitlements?.schoolsMode
              ? 'Modo Escola'
              : 'Gratuito';

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: palette.surface,
          borderBottomColor: palette.border,
        },
      ]}
    >
      <View style={styles.leftGroup}>
        <Pressable
          onPress={() => router.push('/sections')}
          accessibilityRole="button"
          accessibilityLabel="Abrir mapa de seções e currículo BNCC"
          style={[styles.pill, { backgroundColor: palette.primarySoft, borderColor: palette.primary }]}
        >
          <AppIcon name="compass" size={16} color={palette.primary} />
          <Text style={[styles.pillText, { color: palette.primaryDark }]} numberOfLines={1}>
            {STAGE_LABELS[user.stagePreference] ?? user.stagePreference}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/plans')}
          accessibilityRole="button"
          accessibilityLabel={`Plano atual: ${tierLabel}. Abrir planos fictícios`}
          style={[styles.pill, { backgroundColor: palette.infoSoft, borderColor: palette.info }]}
        >
          <Text style={[styles.pillText, { color: palette.info }]}>{tierLabel}</Text>
        </Pressable>
      </View>

      <View style={styles.rightGroup}>
        <View
          accessible
          accessibilityLabel={`Ofensiva atual: ${user.currentStreak} dias`}
          style={[styles.statPill, { backgroundColor: palette.accentSoft }]}
        >
          <AppIcon name="flame" size={16} color={palette.accent} />
          <Text style={[styles.statText, { color: palette.accent }]}>{user.currentStreak}</Text>
        </View>

        <Pressable
          onPress={() => router.push('/shop')}
          accessibilityRole="button"
          accessibilityLabel={`Saldo: ${user.gemsSmt} Sementes SMT. Abrir loja`}
          style={[styles.statPill, { backgroundColor: palette.goldSoft }]}
        >
          <AppIcon name="seed" size={16} color={palette.gold} />
          <Text style={[styles.statText, { color: palette.gold }]}>{user.gemsSmt} SMT</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/shop')}
          accessibilityRole="button"
          accessibilityLabel={
            unlimited
              ? 'Corações ilimitados ativos'
              : `Corações: ${hearts} de ${heartsState?.maxHearts ?? 5}`
          }
          style={[styles.statPill, { backgroundColor: palette.dangerSoft }]}
        >
          <AppIcon name={unlimited ? 'shield' : 'heart'} size={16} color={palette.danger} />
          <Text style={[styles.statText, { color: palette.danger }]}>
            {unlimited ? '∞' : hearts}
          </Text>
          {!unlimited && regenSec !== null && hearts < (heartsState?.maxHearts ?? 5) ? (
            <Text style={[styles.regenText, { color: palette.danger }]}>
              {formatDurationSeconds(regenSec)}
            </Text>
          ) : null}
        </Pressable>

        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel={
            simulatedOffline
              ? `Modo offline ativo com ${pendingSyncCount} itens na fila`
              : `Configurações e ${unreadCount} notificações não lidas`
          }
          style={[
            styles.iconButton,
            {
              backgroundColor: simulatedOffline ? palette.warningSoft : palette.surfaceMuted,
              borderColor: simulatedOffline ? palette.warning : palette.border,
            },
          ]}
        >
          <AppIcon
            name={simulatedOffline ? 'offline' : unreadCount > 0 ? 'bell' : 'settings'}
            size={17}
            color={simulatedOffline ? palette.warning : palette.text}
          />
          {pendingSyncCount > 0 ? (
            <Text style={[styles.badgeCount, { color: palette.warning }]}>{pendingSyncCount}</Text>
          ) : unreadCount > 0 ? (
            <Text style={[styles.badgeCount, { color: palette.danger }]}>{unreadCount}</Text>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  statText: {
    fontSize: 13,
    fontWeight: '800',
  },
  regenText: {
    fontSize: 11,
    fontWeight: '700',
  },
  iconButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  badgeCount: {
    fontSize: 11,
    fontWeight: '800',
  },
});
