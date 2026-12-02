import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { evaluateSimulatedAds } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';
import { AppIcon } from '../ui/AppIcon';

interface SimulatedAdBannerProps {
  slot: 'TREE' | 'SESSION_END';
}

/**
 * Local-only simulated educational banner & House Ad component respecting hasPlus,
 * trial users, schoolsMode, ads_sim_disable_test experiment, and cooldown rules.
 */
export const SimulatedAdBanner: React.FC<SimulatedAdBannerProps> = ({ slot }) => {
  const router = useRouter();
  const {
    user,
    entitlements,
    experiments,
    adCounters,
    recordAdShown,
    palette,
  } = useAppStore();
  const [dismissed, setDismissed] = useState(false);

  const evaluation = useMemo(() => {
    if (!user) return null;
    const adsCond = experiments.ads_sim_disable_test?.condition ?? 'control';
    return evaluateSimulatedAds({
      slot,
      adsSimDisableCondition: adsCond,
      isTrialUser: user.isTrialUser,
      hasPlus: Boolean(entitlements?.hasPlus),
      schoolsMode: user.schoolsMode,
      ageRestricted: user.ageRestricted,
      familySafeUnit: true,
      accountCreatedAtMs: Date.parse(user.createdAt) || Date.now(),
      nowMs: Date.now(),
      currentStreak: user.currentStreak,
      bannerShowCount: adCounters.bannerShowCount,
      bannerLastShowMs: adCounters.bannerLastShowMs,
      practicePromoShowCount: adCounters.practicePromoShowCount,
      practicePromoLastShowMs: adCounters.practicePromoLastShowMs,
    });
  }, [
    adCounters.bannerLastShowMs,
    adCounters.bannerShowCount,
    adCounters.practicePromoLastShowMs,
    adCounters.practicePromoShowCount,
    entitlements?.hasPlus,
    experiments.ads_sim_disable_test?.condition,
    slot,
    user,
  ]);

  useEffect(() => {
    if (!dismissed && evaluation?.houseAd) {
      void recordAdShown(evaluation.houseAd.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluation?.houseAd?.id]);

  if (!user || dismissed || !evaluation || (!evaluation.showBannerAd && !evaluation.houseAd)) {
    return null;
  }

  const houseAd = evaluation.houseAd;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={houseAd ? houseAd.title : 'Banner educativo simulado Ape-Açu'}
      style={[
        styles.banner,
        {
          backgroundColor: palette.infoSoft,
          borderColor: palette.info,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <AppIcon name="sparkles" size={16} color={palette.info} />
          <Text style={[styles.eyebrow, { color: palette.info }]}>
            DIVULGAÇÃO INTERNA SIMULADA (SEM REDE EXTERNA)
          </Text>
        </View>
        <Pressable
          onPress={() => setDismissed(true)}
          accessibilityRole="button"
          accessibilityLabel="Fechar aviso simulado"
        >
          <Text style={[styles.dismissText, { color: palette.textMuted }]}>Fechar</Text>
        </Pressable>
      </View>

      <Text style={[styles.title, { color: palette.text }]}>
        {houseAd ? houseAd.title : 'Apoie a memória histórica cearense na trilha Ape-Açu'}
      </Text>
      <Text style={[styles.body, { color: palette.textSecondary }]}>
        {houseAd
          ? houseAd.body
          : 'Experimente o plano fictício Ape-Açu Pesquisador para explorar notas documentais aprofundadas e corações ilimitados.'}
      </Text>

      <Pressable
        onPress={() => router.push((houseAd?.targetRoute ?? '/plans') as '/plans')}
        accessibilityRole="button"
        accessibilityLabel={houseAd ? houseAd.ctaLabel : 'Ver planos fictícios'}
        style={[styles.ctaBtn, { backgroundColor: palette.info }]}
      >
        <Text style={[styles.ctaText, { color: palette.infoContrast }]}>
          {houseAd ? houseAd.ctaLabel : 'Conhecer Planos Fictícios'}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  dismissText: {
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
  },
  ctaBtn: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  ctaText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
