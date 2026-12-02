import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { QuestItem, QuestsResponse } from '@ape-acu/shared';
import { MascotJandaia } from '../../src/components/MascotJandaia';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { apiClient, generateUuid } from '../../src/services/api-client';
import { useAppStore } from '../../src/state/app-store';
import { formatDatePtBr } from '../../src/theme/tokens';

export default function QuestsScreen() {
  const { authToken, simulatedOffline, purchaseShopItem, refreshAll, palette } = useAppStore();
  const [quests, setQuests] = useState<QuestsResponse | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQuests = useCallback(async () => {
    if (!authToken || simulatedOffline) return;
    try {
      const res = await apiClient.getQuests(authToken, false);
      setQuests(res);
    } catch {
      setFeedback('Erro ao carregar missões.');
    }
  }, [authToken, simulatedOffline]);

  useEffect(() => {
    void loadQuests();
  }, [loadQuests]);

  const claimQuest = async (q: QuestItem) => {
    if (!authToken || simulatedOffline) return;
    setBusyId(q.id);
    setFeedback(null);
    try {
      const res = await apiClient.postQuestProgressBatch(
        authToken,
        { metricUpdates: [], claimQuestId: q.id },
        generateUuid(),
        false,
      );
      setQuests(res.quests);
      setFeedback(`Recompensa resgatada: +${res.rewardsGranted.smt} SMT!`);
      await refreshAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Falha ao resgatar recompensa.');
    } finally {
      setBusyId(null);
    }
  };

  const sendPartnerBoostGift = async (partnerBotId: string) => {
    setBusyId('gift');
    setFeedback(null);
    try {
      await purchaseShopItem('xp_boost_15_gift', 1, partnerBotId);
      setFeedback('Presente de Impulso 2x (20 SMT) enviado ao seu parceiro bot!');
      await loadQuests();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível enviar presente.');
    } finally {
      setBusyId(null);
    }
  };

  const renderQuestCard = (q: QuestItem) => {
    const combined = q.questScope === 'friends_weekly' ? q.currentValue + q.partnerValue : q.currentValue;
    const progressPct = Math.min(100, Math.round((combined / Math.max(1, q.targetValue)) * 100));
    const canClaim = !q.rewardClaimed && combined >= q.targetValue;

    return (
      <View
        key={q.id}
        style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
      >
        <View style={styles.cardTop}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>{q.title}</Text>
          <Text style={[styles.rewardTag, { color: palette.gold }]}>
            +{q.rewardSmt} SMT{q.rewardItemId ? ' + Impulso 2x' : ''}
          </Text>
        </View>
        <Text style={[styles.cardDesc, { color: palette.textSecondary }]}>{q.description}</Text>

        {q.questScope === 'friends_weekly' && q.partnerBotName ? (
          <Text style={[styles.partnerLine, { color: palette.info }]}>
            Parceiro(a): {q.partnerBotName} ({q.partnerValue} pts) • Você ({q.currentValue} pts)
          </Text>
        ) : null}

        <View style={[styles.barTrack, { backgroundColor: palette.surfaceMuted }]}>
          <View
            style={[
              styles.barFill,
              { backgroundColor: q.rewardClaimed ? palette.success : palette.primary, width: `${progressPct}%` },
            ]}
          />
        </View>

        <View style={styles.cardBottom}>
          <Text style={[styles.progressText, { color: palette.textMuted }]}>
            {combined}/{q.targetValue} • Expira em {formatDatePtBr(q.expiresAt)}
          </Text>

          {q.rewardClaimed ? (
            <Text style={[styles.claimedText, { color: palette.success }]}>Resgatada</Text>
          ) : canClaim ? (
            <Pressable
              disabled={busyId !== null}
              onPress={() => claimQuest(q)}
              accessibilityRole="button"
              accessibilityLabel={`Resgatar recompensa de ${q.title}`}
              style={[styles.claimBtn, { backgroundColor: palette.gold }]}
            >
              <Text style={[styles.claimBtnText, { color: palette.goldContrast }]}>Resgatar</Text>
            </Pressable>
          ) : null}
        </View>

        {q.questScope === 'friends_weekly' && q.partnerBotId && (
          <Pressable
            disabled={busyId !== null}
            onPress={() => sendPartnerBoostGift(q.partnerBotId!)}
            accessibilityRole="button"
            accessibilityLabel="Enviar presente de impulso de 15 minutos por 20 SMT"
            style={[styles.giftBtn, { backgroundColor: palette.infoSoft, borderColor: palette.info }]}
          >
            <Text style={[styles.giftBtnText, { color: palette.info }]}>
              Enviar Impulso 2x ao Parceiro (20 SMT)
            </Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <ScreenShell
      title="Missões"
      subtitle="3 missões diárias, expedição mensal e missão semanal em dupla."
    >
      <MascotJandaia
        expression="happy"
        speechTitle="Complete metas para ganhar Sementes (SMT)"
        speechText="Cada sessão concluída atualiza suas missões diárias, o desafio mensal e a meta compartilhada com seu parceiro bot."
      />

      {feedback ? (
        <View style={[styles.feedbackBox, { backgroundColor: palette.infoSoft }]}>
          <Text style={[styles.feedbackText, { color: palette.info }]}>{feedback}</Text>
        </View>
      ) : null}

      {quests ? (
        <View style={styles.list}>
          <Text style={[styles.groupTitle, { color: palette.text }]}>Missões Diárias</Text>
          {quests.daily.map(renderQuestCard)}

          {quests.monthly ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>Desafio Mensal</Text>
              {renderQuestCard(quests.monthly)}
            </>
          ) : null}

          {quests.friendsWeekly ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>Missão em Dupla Semanal</Text>
              {renderQuestCard(quests.friendsWeekly)}
            </>
          ) : null}
        </View>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  feedbackBox: { borderRadius: 12, padding: 12 },
  feedbackText: { fontSize: 13, fontWeight: '700' },
  list: { gap: 10 },
  groupTitle: { fontSize: 16, fontWeight: '800', marginTop: 6 },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '800' },
  rewardTag: { fontSize: 12, fontWeight: '800' },
  cardDesc: { fontSize: 13, lineHeight: 18 },
  partnerLine: { fontSize: 12, fontWeight: '700' },
  barTrack: { height: 9, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressText: { fontSize: 12 },
  claimedText: { fontSize: 12, fontWeight: '800' },
  claimBtn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 6 },
  claimBtnText: { fontSize: 12, fontWeight: '800' },
  giftBtn: { borderWidth: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  giftBtnText: { fontSize: 12, fontWeight: '700' },
});
