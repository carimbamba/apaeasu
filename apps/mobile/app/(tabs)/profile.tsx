import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CEARA_PILOT_COURSE, TAXONOMY_MANIFEST, type QuestsResponse } from '@ape-acu/shared';
import { MascotJandaia } from '../../src/components/MascotJandaia';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { apiClient } from '../../src/services/api-client';
import { useAppStore } from '../../src/state/app-store';
import { AVATAR_PRESETS, STAGE_LABELS, formatDatePtBr } from '../../src/theme/tokens';

export default function ProfileScreen() {
  const router = useRouter();
  const {
    authToken,
    simulatedOffline,
    user,
    streakData,
    xpSummaries7d,
    achievements,
    coursePath,
    updateProfile,
    purchaseShopItem,
    palette,
  } = useAppStore();
  const [msg, setMsg] = useState<string | null>(null);
  const [quests, setQuests] = useState<QuestsResponse | null>(null);

  useEffect(() => {
    if (!authToken || simulatedOffline) return;
    apiClient
      .getQuests(authToken, false)
      .then(setQuests)
      .catch(() => undefined);
  }, [authToken, simulatedOffline]);

  const unlockedSources = useMemo(() => {
    const passedUnits = new Set(
      (coursePath?.nodes ?? [])
        .filter((n) => n.state === 'passed' || n.state === 'legendary')
        .map((n) => n.unitIndex),
    );
    return CEARA_PILOT_COURSE.primarySources.map((src) => ({
      ...src,
      unlocked: passedUnits.has(src.unitIndex),
    }));
  }, [coursePath?.nodes]);

  const unlockedSourceCount = unlockedSources.filter((s) => s.unlocked).length;
  const dailyDone = quests ? quests.daily.filter((q) => q.currentValue >= q.targetValue).length : 0;
  const dailyTotal = quests ? quests.daily.length : 0;
  const claimableCount = quests
    ? [...quests.daily, quests.monthly, quests.friendsWeekly].filter(
        (q) => q.currentValue >= q.targetValue && !q.rewardClaimed,
      ).length
    : 0;

  const bnccStats = useMemo(() => {
    const nodes = coursePath?.nodes ?? [];
    const passedCodes = new Set<string>();
    const allCodes = new Set<string>();
    for (const n of nodes) {
      for (const c of n.bnccCodes) {
        allCodes.add(c);
        if (n.state === 'passed' || n.state === 'legendary') {
          passedCodes.add(c);
        }
      }
    }
    return {
      coveredCount: passedCodes.size,
      totalCourseCodes: allCodes.size || TAXONOMY_MANIFEST.bnccSkills.length,
      previewCodes: Array.from(passedCodes).slice(0, 8),
    };
  }, [coursePath?.nodes]);

  if (!user) {
    return (
      <ScreenShell title="Perfil">
        <Pressable
          onPress={() => router.replace('/onboarding')}
          accessibilityRole="button"
          accessibilityLabel="Criar perfil Ape-Açu"
          style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
            Criar perfil Ape-Açu
          </Text>
        </Pressable>
      </ScreenShell>
    );
  }

  const currentAvatar =
    AVATAR_PRESETS.find((a) => a.id === user.avatarPreset) ?? AVATAR_PRESETS[0]!;
  const maxDayXp = Math.max(user.xpGoal, ...xpSummaries7d.map((d) => d.gainedXp), 20);

  const handleAvatarSelect = async (presetId: string) => {
    try {
      await updateProfile({ avatarPreset: presetId });
      setMsg('Insígnia de perfil atualizada.');
    } catch {
      setMsg('Não foi possível alterar o avatar offline.');
    }
  };

  const handleRepairStreak = async () => {
    try {
      await purchaseShopItem('streak_repair_gems', 1);
      setMsg('Ofensiva reparada com sucesso!');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Não foi possível reparar a ofensiva.');
    }
  };

  return (
    <ScreenShell hideEnvPills title={user.displayName} subtitle={`${STAGE_LABELS[user.stagePreference] ?? user.stagePreference} • Desde ${formatDatePtBr(user.createdAt)}`}>
      <View style={[styles.heroCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={[styles.avatarCircle, { backgroundColor: currentAvatar.color }]}>
          <Text style={styles.avatarBadge}>{currentAvatar.badge}</Text>
        </View>
        <View style={styles.heroInfo}>
          <Text style={[styles.heroTitle, { color: palette.text }]}>{user.displayName}</Text>
          <Text style={[styles.heroSub, { color: palette.textSecondary }]}>
            {user.isTrialUser ? 'Perfil experimental local' : `@${user.username ?? 'estudante'}`} • {user.totalXp} XP totais
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Abrir configurações"
          style={[styles.gearBtn, { borderColor: palette.borderStrong }]}
        >
          <Text style={[styles.gearText, { color: palette.text }]}>Ajustes</Text>
        </Pressable>
      </View>

      {user.isTrialUser && (
        <MascotJandaia
          expression="encouraging"
          speechTitle="Vincule sua conta local"
          speechText="Seu progresso está salvo como visitante experimental. Crie um login local para não perder suas Sementes e conquistas."
        />
      )}

      {msg ? (
        <View style={[styles.msgBox, { backgroundColor: palette.infoSoft }]}>
          <Text style={[styles.msgText, { color: palette.info }]}>{msg}</Text>
        </View>
      ) : null}

      <View style={styles.navActions}>
        {user.isTrialUser && (
          <Pressable
            onPress={() => router.push('/auth')}
            accessibilityRole="button"
            accessibilityLabel="Salvar conta local"
            style={[styles.actionChip, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.actionChipText, { color: palette.primaryContrast }]}>
              Salvar Conta Local
            </Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => router.push('/social')}
          accessibilityRole="button"
          accessibilityLabel="Abrir amigos bots"
          style={[styles.actionChip, { backgroundColor: palette.infoSoft }]}
        >
          <Text style={[styles.actionChipText, { color: palette.info }]}>Amigos Bots</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/shop')}
          accessibilityRole="button"
          accessibilityLabel="Abrir loja de Sementes"
          style={[styles.actionChip, { backgroundColor: palette.goldSoft }]}
        >
          <Text style={[styles.actionChipText, { color: palette.gold }]}>Loja SMT</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/plans')}
          accessibilityRole="button"
          accessibilityLabel="Abrir planos fictícios"
          style={[styles.actionChip, { backgroundColor: palette.surfaceMuted }]}
        >
          <Text style={[styles.actionChipText, { color: palette.text }]}>Planos Fictícios</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/certificates' as never)}
          accessibilityRole="button"
          accessibilityLabel="Abrir certificados verificáveis"
          style={[styles.actionChip, { backgroundColor: palette.researchAccentSoft }]}
        >
          <Text style={[styles.actionChipText, { color: palette.researchAccent }]}>Certificados</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/teams' as never)}
          accessibilityRole="button"
          accessibilityLabel="Abrir equipes ONHB"
          style={[styles.actionChip, { backgroundColor: palette.primarySoft }]}
        >
          <Text style={[styles.actionChipText, { color: palette.primaryDark }]}>Equipes ONHB</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/teacher' as never)}
          accessibilityRole="button"
          accessibilityLabel="Abrir painel docente BNCC"
          style={[styles.actionChip, { backgroundColor: palette.surfaceMuted }]}
        >
          <Text style={[styles.actionChipText, { color: palette.text }]}>Painel Docente</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Avatar e Insígnia</Text>
        <View style={styles.avatarRow}>
          {AVATAR_PRESETS.map((preset) => {
            const active = preset.id === user.avatarPreset;
            return (
              <Pressable
                key={preset.id}
                onPress={() => handleAvatarSelect(preset.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={preset.label}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surfaceMuted,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text style={[styles.presetText, { color: palette.text }]}>
                  {preset.badge} • {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.statVal, { color: palette.accent }]}>{user.currentStreak} dias</Text>
          <Text style={[styles.statLabel, { color: palette.textSecondary }]}>
            Ofensiva atual (Recorde: {user.longestStreak})
          </Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.statVal, { color: palette.primary }]}>
            {bnccStats.coveredCount}/{bnccStats.totalCourseCodes}
          </Text>
          <Text style={[styles.statLabel, { color: palette.textSecondary }]}>
            Habilidades BNCC dominadas
          </Text>
        </View>
      </View>

      {streakData?.repairOffer.eligible && (
        <View style={[styles.repairCard, { backgroundColor: palette.warningSoft, borderColor: palette.warning }]}>
          <Text style={[styles.repairTitle, { color: palette.warning }]}>
            Oferta de Reparo de Ofensiva ({streakData.previousStreak} dias)
          </Text>
          <Text style={[styles.repairSub, { color: palette.text }]}>
            Recupere com {streakData.repairOffer.gemsCostSmt} SMT ou conclua{' '}
            {streakData.repairOffer.requiredEarnbackSessions} sessões.
          </Text>
          <Pressable
            onPress={handleRepairStreak}
            accessibilityRole="button"
            accessibilityLabel={`Reparar ofensiva agora por ${streakData.repairOffer.gemsCostSmt} SMT`}
            style={[styles.repairBtn, { backgroundColor: palette.warning }]}
          >
            <Text style={[styles.repairBtnText, { color: palette.warningContrast }]}>
              Reparar agora ({streakData.repairOffer.gemsCostSmt} SMT)
            </Text>
          </Pressable>
        </View>
      )}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>XP dos Últimos 7 Dias (Meta: {user.xpGoal} XP)</Text>
        <View style={styles.chartRow}>
          {xpSummaries7d.map((day) => {
            const heightPct = Math.max(8, Math.round((day.gainedXp / maxDayXp) * 100));
            return (
              <View key={day.summaryDate} style={styles.barCol}>
                <Text style={[styles.barXp, { color: palette.textMuted }]}>{day.gainedXp}</Text>
                <View style={[styles.barBg, { backgroundColor: palette.surfaceMuted }]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${heightPct}%`,
                        backgroundColor: day.frozen
                          ? palette.info
                          : day.gainedXp >= day.dailyGoalXp
                            ? palette.primary
                            : palette.accent,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.barDate, { color: palette.textMuted }]}>
                  {day.summaryDate.slice(8, 10)}/{day.summaryDate.slice(5, 7)}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* UX-07: Live Missões do Dia card in 1 tap */}
      <Pressable
        onPress={() => router.push('/(tabs)/quests')}
        accessibilityRole="button"
        accessibilityLabel="Abrir missões do dia e recompensas"
        style={[
          styles.questsBanner,
          {
            backgroundColor: claimableCount > 0 ? palette.goldSoft : palette.surface,
            borderColor: claimableCount > 0 ? palette.gold : palette.border,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.cardTitle, { color: claimableCount > 0 ? palette.gold : palette.text }]}>
            Missões do Dia{dailyTotal > 0 ? ` • ${dailyDone}/${dailyTotal} concluídas` : ''}
          </Text>
          <Text style={[styles.achDesc, { color: palette.textSecondary }]}>
            {claimableCount > 0
              ? `${claimableCount} recompensa(s) pronta(s) para resgatar em SMT.`
              : 'Acompanhe suas metas diárias, mensal e dupla semanal com bot.'}
          </Text>
        </View>
        <Text style={{ fontSize: 13, fontWeight: '800', color: claimableCount > 0 ? palette.gold : palette.primary }}>
          Abrir →
        </Text>
      </Pressable>

      {/* UX-08: Meu Acervo — Linha do Tempo do Ceará */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.researchBorder }]}>
        <Text style={[styles.cardTitle, { color: palette.researchAccent }]}>
          Meu Acervo • Linha do Tempo do Ceará ({unlockedSourceCount}/{unlockedSources.length} fontes)
        </Text>
        <Text style={[styles.achDesc, { color: palette.textSecondary }]}>
          Conclua níveis da trilha para desbloquear as fontes primárias catalogadas em ordem cronológica.
        </Text>
        <View style={styles.timelineList}>
          {unlockedSources.map((src) => (
            <View
              key={src.id}
              style={[
                styles.timelineItem,
                {
                  backgroundColor: src.unlocked ? palette.researchAccentSoft : palette.bg,
                  borderColor: src.unlocked ? palette.researchAccent : palette.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: src.unlocked ? palette.researchAccent : palette.textMuted }}>
                {src.unlocked ? '✓ Desbloqueada' : 'Bloqueada'} • {src.dateRangeBr} • Unidade {src.unitIndex}
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '700', color: palette.text }}>
                {src.id} — {src.title}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>
          Conquistas ({achievements.length})
        </Text>
        <View style={styles.achList}>
          {achievements.map((ach) => {
            const target = ach.nextTierTarget ?? ach.tierCounts[ach.tierCounts.length - 1] ?? 1;
            const pct = Math.min(100, Math.round((ach.progressCount / Math.max(1, target)) * 100));
            return (
              <View key={ach.achievementId} style={[styles.achRow, { borderColor: palette.border }]}>
                <View style={styles.achTop}>
                  <Text style={[styles.achName, { color: palette.text }]}>{ach.name}</Text>
                  <Text style={[styles.achTier, { color: palette.gold }]}>
                    Nível {ach.currentTier}/{ach.maxTier}
                  </Text>
                </View>
                <Text style={[styles.achDesc, { color: palette.textSecondary }]}>
                  {ach.description}
                </Text>
                <View style={[styles.achBarTrack, { backgroundColor: palette.surfaceMuted }]}>
                  <View
                    style={[styles.achBarFill, { backgroundColor: palette.gold, width: `${pct}%` }]}
                  />
                </View>
                <Text style={[styles.achMeta, { color: palette.textMuted }]}>
                  Progresso: {ach.progressCount}/{target}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  primaryBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBadge: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  heroInfo: { flex: 1, gap: 2 },
  heroTitle: { fontSize: 17, fontWeight: '800' },
  heroSub: { fontSize: 12 },
  gearBtn: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  gearText: { fontSize: 12, fontWeight: '700' },
  msgBox: { borderRadius: 10, padding: 10 },
  msgText: { fontSize: 13, fontWeight: '700' },
  navActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionChip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  actionChipText: { fontSize: 12, fontWeight: '800' },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  avatarRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  presetText: { fontSize: 12, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', gap: 10 },
  statBox: { flex: 1, borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 4 },
  statVal: { fontSize: 20, fontWeight: '900' },
  statLabel: { fontSize: 12 },
  repairCard: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 6 },
  repairTitle: { fontSize: 14, fontWeight: '800' },
  repairSub: { fontSize: 12 },
  repairBtn: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  repairBtnText: { fontSize: 12, fontWeight: '800' },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 120, paddingTop: 10 },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  barXp: { fontSize: 10, fontWeight: '700' },
  barBg: { flex: 1, width: '70%', borderRadius: 8, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 8 },
  barDate: { fontSize: 10, fontWeight: '700' },
  achList: { gap: 10 },
  achRow: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 },
  achTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  achName: { fontSize: 14, fontWeight: '800' },
  achTier: { fontSize: 12, fontWeight: '800' },
  achDesc: { fontSize: 12 },
  achBarTrack: { height: 6, borderRadius: 999, overflow: 'hidden', marginTop: 4 },
  achBarFill: { height: '100%', borderRadius: 999 },
  achMeta: { fontSize: 11 },
  questsBanner: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  timelineList: { gap: 8 },
  timelineItem: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 2 },
});
