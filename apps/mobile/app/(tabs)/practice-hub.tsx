import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CEARA_PILOT_COURSE, type QuestsResponse, type SessionType, type UserMistakeRecord } from '@ape-acu/shared';
import { MascotJandaia } from '../../src/components/MascotJandaia';
import { EmptyHeartsModal } from '../../src/components/modals/EmptyHeartsModal';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { ApiError, apiClient } from '../../src/services/api-client';
import { useAppStore } from '../../src/state/app-store';

interface PracticeModeCard {
  id: string;
  sessionType: SessionType;
  title: string;
  description: string;
  xpLabel: string;
  requiresUnlock: boolean;
}

const PRACTICE_MODES: PracticeModeCard[] = [
  {
    id: 'mistakes',
    sessionType: 'MISTAKES_REVIEW',
    title: 'Revisão de Erros (SM-2)',
    description: 'Retome questões erradas nos últimos 28 dias com agendamento espaçado.',
    xpLabel: '20 XP',
    requiresUnlock: true,
  },
  {
    id: 'target',
    sessionType: 'TARGET_PRACTICE',
    title: 'Prática Alvo por Habilidades',
    description: 'Treine conceitos-chave das habilidades BNCC trabalhadas recentemente.',
    xpLabel: '20 XP',
    requiresUnlock: true,
  },
  {
    id: 'rewind',
    sessionType: 'UNIT_REWIND',
    title: 'Rebobinar Unidade',
    description: 'Revise marcos das unidades anteriores para evitar esquecimento.',
    xpLabel: '20 XP',
    requiresUnlock: true,
  },
  {
    id: 'sources',
    sessionType: 'PRIMARY_SOURCE_PRACTICE',
    title: 'Oficina de Fontes Primárias',
    description: 'Leitura crítica guiada dos documentos PS-01..PS-09 com glossário histórico.',
    xpLabel: '20 XP',
    requiresUnlock: true,
  },
  {
    id: 'glossary',
    sessionType: 'GLOSSARY_MATCH',
    title: 'Glossário Ativo do Ceará',
    description: 'Fixação de termos e datas históricas (10 XP na 1ª do dia, 5 XP depois).',
    xpLabel: '10 / 5 XP',
    requiresUnlock: false,
  },
  {
    id: 'earnback',
    sessionType: 'EARNBACK',
    title: 'Prática de Recuperação (+1 Coração)',
    description: 'Sessão curta aberta mesmo com 0 corações para recuperar energia.',
    xpLabel: '10 XP + 1 Coração',
    requiresUnlock: false,
  },
];

export default function PracticeHubScreen() {
  const router = useRouter();
  const {
    authToken,
    user,
    entitlements,
    simulatedOffline,
    startLessonSession,
    palette,
  } = useAppStore();
  const [mistakes, setMistakes] = useState<UserMistakeRecord[]>([]);
  const [totalOpenMistakes, setTotalOpenMistakes] = useState(0);
  const [quests, setQuests] = useState<QuestsResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emptyHeartsVisible, setEmptyHeartsVisible] = useState(false);
  const [busyMode, setBusyMode] = useState<string | null>(null);

  useEffect(() => {
    if (!authToken || simulatedOffline) return;
    apiClient
      .getMistakes(authToken, 10, false)
      .then((res) => {
        setMistakes(res.mistakes);
        setTotalOpenMistakes(res.totalOpen);
      })
      .catch(() => undefined);
    apiClient
      .getQuests(authToken, false)
      .then(setQuests)
      .catch(() => undefined);
  }, [authToken, simulatedOffline]);

  const unlocked = Boolean(entitlements?.practiceHubUnlocked);
  const dailyDone = quests ? quests.daily.filter((q) => q.currentValue >= q.targetValue).length : 0;
  const dailyTotal = quests ? quests.daily.length : 0;
  const claimableCount = quests
    ? [...quests.daily, quests.monthly, quests.friendsWeekly].filter(
        (q) => q.currentValue >= q.targetValue && !q.rewardClaimed,
      ).length
    : 0;

  const launchMode = async (mode: PracticeModeCard) => {
    if (!user) return;
    setErrorMsg(null);
    if (mode.requiresUnlock && !unlocked) {
      router.push('/plans');
      return;
    }
    setBusyMode(mode.id);
    try {
      const draft = await startLessonSession({
        courseId: user.currentCourseId || CEARA_PILOT_COURSE.course.id,
        sessionType: mode.sessionType,
        stageMode: user.stagePreference,
      });
      router.push(`/lesson/${encodeURIComponent(draft.session.id)}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMPTY_HEARTS') {
        setEmptyHeartsVisible(true);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar prática.');
      }
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <ScreenShell
      hideEnvPills
      title="Oficina de Prática"
      subtitle="Revisão espaçada SM-2, fontes primárias e glossário histórico."
    >
      {/* UX-08: Fast review hero (no heart loss) */}
      <Pressable
        disabled={busyMode !== null}
        onPress={() => void launchMode(PRACTICE_MODES[0]!)}
        accessibilityRole="button"
        accessibilityLabel="Iniciar revisão rápida de 2 minutos sem perder corações"
        style={[
          styles.fastReviewCard,
          { backgroundColor: palette.primarySoft, borderColor: palette.primary },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.fastEyebrow, { color: palette.primaryDark }]}>
            REVISÃO RÁPIDA • 0 CORAÇÕES CONSUMIDOS
          </Text>
          <Text style={[styles.fastTitle, { color: palette.text }]}>
            {totalOpenMistakes > 0
              ? `Revisar ${totalOpenMistakes} conceito(s) pendente(s) (~2 min)`
              : 'Revisão espaçada livre (~2 min)'}
          </Text>
        </View>
        <Text style={[styles.fastCta, { color: palette.primaryDark }]}>Praticar →</Text>
      </Pressable>

      {/* UX-07: Compact Missões shortcut with live progress/claimable badge */}
      <View style={styles.shortcutRow}>
        <Pressable
          onPress={() => router.push('/(tabs)/quests')}
          accessibilityRole="button"
          accessibilityLabel="Abrir missões do dia"
          style={[
            styles.shortcutBtn,
            {
              backgroundColor: claimableCount > 0 ? palette.goldSoft : palette.surface,
              borderColor: claimableCount > 0 ? palette.gold : palette.border,
            },
          ]}
        >
          <Text style={[styles.shortcutTitle, { color: claimableCount > 0 ? palette.gold : palette.text }]}>
            Missões do Dia{dailyTotal > 0 ? ` (${dailyDone}/${dailyTotal})` : ''}
          </Text>
          <Text style={[styles.shortcutSub, { color: palette.textSecondary }]}>
            {claimableCount > 0
              ? `${claimableCount} recompensa(s) pronta(s)!`
              : 'Ver metas e dupla semanal →'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/placement')}
          accessibilityRole="button"
          accessibilityLabel="Fazer teste de nivelamento"
          style={[styles.shortcutBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.shortcutTitle, { color: palette.text }]}>Nivelamento</Text>
          <Text style={[styles.shortcutSub, { color: palette.textSecondary }]}>
            Diagnosticar unidades →
          </Text>
        </Pressable>
      </View>

      <MascotJandaia
        expression="thinking"
        speechTitle={
          unlocked
            ? `Você tem ${totalOpenMistakes} erro(s) aberto(s) para revisar`
            : 'Oficina em modo limitado'
        }
        speechText={
          unlocked
            ? 'Erros cometidos nas lições ficam salvos por 28 dias com intervalo SM-2 para consolidar a memória histórica.'
            : 'Ative um plano fictício (Acervo ou Pesquisador) para liberar todas as modalidades ou use o Glossário Ativo e Earnback.'
        }
      />

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
          <Text style={[styles.errorText, { color: palette.danger }]}>{errorMsg}</Text>
        </View>
      ) : null}

      <View style={styles.cards}>
        {PRACTICE_MODES.map((mode) => {
          const locked = mode.requiresUnlock && !unlocked;
          return (
            <Pressable
              key={mode.id}
              disabled={busyMode !== null}
              onPress={() => launchMode(mode)}
              accessibilityRole="button"
              accessibilityLabel={`${mode.title}, ${mode.xpLabel}`}
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor: locked ? palette.border : palette.primary,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>{mode.title}</Text>
                <View
                  style={[
                    styles.xpBadge,
                    { backgroundColor: locked ? palette.surfaceMuted : palette.primarySoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.xpBadgeText,
                      { color: locked ? palette.textMuted : palette.primaryDark },
                    ]}
                  >
                    {locked ? 'Acervo (Simulado)' : mode.xpLabel}
                  </Text>
                </View>
              </View>
              <Text style={[styles.cardDesc, { color: palette.textSecondary }]}>
                {mode.description}
              </Text>
              {mode.id === 'mistakes' && mistakes.length > 0 && (
                <Text style={[styles.mistakeHint, { color: palette.accent }]}>
                  {mistakes.length} card(s) prontos na fila de revisão SM-2
                </Text>
              )}
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => router.push('/glossary')}
          accessibilityRole="button"
          accessibilityLabel="Abrir Dossiê Completo de Fontes e Glossário"
          style={[
            styles.dossierBtn,
            { backgroundColor: palette.infoSoft, borderColor: palette.info },
          ]}
        >
          <Text style={[styles.dossierTitle, { color: palette.info }]}>
            Abrir Dossiê Completo (CL-001..CL-030 e PS-01..PS-09)
          </Text>
          <Text style={[styles.dossierSub, { color: palette.textSecondary }]}>
            Consulte datas dd/mm/aaaa, termos históricos e controvérsias historiográficas.
          </Text>
        </Pressable>
      </View>

      <EmptyHeartsModal visible={emptyHeartsVisible} onClose={() => setEmptyHeartsVisible(false)} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  errorBox: { borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, fontWeight: '700' },
  cards: { gap: 10 },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 6 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '800' },
  xpBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  xpBadgeText: { fontSize: 11, fontWeight: '800' },
  cardDesc: { fontSize: 13, lineHeight: 19 },
  mistakeHint: { fontSize: 12, fontWeight: '700' },
  dossierBtn: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 4 },
  dossierTitle: { fontSize: 15, fontWeight: '800' },
  dossierSub: { fontSize: 13 },
  fastReviewCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  fastEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  fastTitle: { fontSize: 14, fontWeight: '800' },
  fastCta: { fontSize: 13, fontWeight: '900' },
  shortcutRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  shortcutBtn: {
    flex: 1,
    minWidth: 150,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    minHeight: 56,
    gap: 2,
    justifyContent: 'center',
  },
  shortcutTitle: { fontSize: 13, fontWeight: '800' },
  shortcutSub: { fontSize: 11, fontWeight: '600' },
});
