import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  applyAnswerToLessonState,
  createInitialLessonState,
  type ChallengeDefinition,
  type ChallengeSubmission,
  type CompleteSessionResponse,
  type GradingResult,
  type LessonSessionRuntimeState,
} from '@ape-acu/shared';
import { MascotJandaia } from '../../src/components/MascotJandaia';
import { ChallengeRenderer } from '../../src/components/exercises/ChallengeRenderer';
import { EmptyHeartsModal } from '../../src/components/modals/EmptyHeartsModal';
import { SimulatedAdBanner } from '../../src/components/modals/SimulatedAdBanner';
import { SourceExplainModal } from '../../src/components/modals/SourceExplainModal';
import { AppIcon } from '../../src/components/ui/AppIcon';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { useAppStore } from '../../src/state/app-store';

interface PendingFeedback {
  grading: GradingResult;
  recycled: boolean;
  challenge: ChallengeDefinition;
  nextState: LessonSessionRuntimeState;
}

export default function LessonScreen() {
  const router = useRouter();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const {
    user,
    entitlements,
    activeSessionDraft,
    setActiveSessionDraft,
    removeHeartInSession,
    completeLessonSession,
    trackTelemetry,
    palette,
  } = useAppStore();

  const [runtime, setRuntime] = useState<LessonSessionRuntimeState | null>(null);
  const [feedback, setFeedback] = useState<PendingFeedback | null>(null);
  const [summary, setSummary] = useState<{
    res: CompleteSessionResponse | null;
    queuedOffline: boolean;
    failed: boolean;
  } | null>(null);
  const [submittingFinish, setSubmittingFinish] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);
  const [emptyHeartsOpen, setEmptyHeartsOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activeSessionDraft || activeSessionDraft.session.id !== sessionId) return;
    const s = activeSessionDraft.session;
    const initial = createInitialLessonState({
      sessionId: s.id,
      sessionType: s.sessionType,
      challenges: s.challenges,
      userHearts: s.heartsLeft,
      hasPlus: Boolean(entitlements?.hasPlus),
      unlimitedHeartsShieldOff: Boolean(user?.unlimitedHeartsShieldOff),
      schoolsMode: Boolean(user?.schoolsMode),
    });
    setRuntime(initial);
    setFeedback(null);
    setSummary(null);
  }, [activeSessionDraft, entitlements?.hasPlus, sessionId, user?.schoolsMode, user?.unlimitedHeartsShieldOff]);

  if (!activeSessionDraft || !runtime) {
    return (
      <ScreenShell title="Sessão de Estudo" showBack showTopBar={false}>
        <MascotJandaia
          expression="neutral"
          speechTitle="Sessão não carregada"
          speechText="Retorne à trilha para iniciar ou retomar um nível."
        />
        <Pressable
          onPress={() => router.replace('/(tabs)/learn')}
          style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
            Ir para a Trilha
          </Text>
        </Pressable>
      </ScreenShell>
    );
  }

  const session = activeSessionDraft.session;
  const activeChallenge = runtime.queue[runtime.currentIndex] ?? null;

  const finalizeSession = async (finalState: LessonSessionRuntimeState, endedEarly: boolean) => {
    setSubmittingFinish(true);
    setErrorMsg(null);
    try {
      const { response, queuedOffline } = await completeLessonSession(
        session.id,
        session.nodeId,
        {
          results: finalState.results,
          maxInLessonStreak: finalState.maxInLessonStreak,
          endedEarly,
          failed: finalState.failed,
          completedAt: new Date().toISOString(),
        },
      );
      await trackTelemetry('session_completed', {
        sessionType: session.sessionType,
        failed: finalState.failed,
        queuedOffline,
      });
      setSummary({ res: response, queuedOffline, failed: finalState.failed });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao finalizar sessão.');
    } finally {
      setSubmittingFinish(false);
    }
  };

  const handleAnswer = (submission: ChallengeSubmission) => {
    if (!activeChallenge || feedback) return;

    const transition = applyAnswerToLessonState(runtime, submission);
    if (transition.shouldRemoveUserHeart) {
      void removeHeartInSession(session.id, activeChallenge.id);
    }
    if (transition.state.emptyHeartsInterrupted) {
      setEmptyHeartsOpen(true);
    }
    setFeedback({
      grading: transition.grading,
      recycled: transition.recycled,
      challenge: activeChallenge,
      nextState: transition.state,
    });
  };

  const handleContinue = () => {
    if (!feedback) return;
    const next = feedback.nextState;
    setRuntime(next);
    setFeedback(null);

    if (next.completed || next.failed) {
      void finalizeSession(next, false);
    }
  };

  if (summary) {
    return (
      <ScreenShell
        title={summary.failed ? 'Sessão encerrada' : 'Lição Concluída!'}
        showTopBar={false}
      >
        <MascotJandaia
          expression={summary.failed ? 'encouraging' : 'happy'}
          speechTitle={
            summary.failed
              ? 'Vamos revisar e tentar novamente'
              : summary.queuedOffline
                ? 'Progresso salvo no Modo Sertão Offline'
                : `Excelente! +${summary.res?.xpGain ?? 10} XP conquistados`
          }
          speechText={
            summary.failed
              ? 'Seus erros foram salvos na Oficina de Prática para você revisar com calma.'
              : summary.queuedOffline
                ? 'Sua lição entrou na fila de sincronização idempotente e atualizará o servidor ao reconectar.'
                : `Combo máximo: ${runtime.maxInLessonStreak} • Ofensiva: ${summary.res?.streakData.currentStreak ?? user?.currentStreak ?? 1} dias.`
          }
        />

        {summary.res && (
          <View style={[styles.summaryCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.summaryRow, { color: palette.text }]}>
              XP Base: {summary.res.baseXp} XP • Bônus de Combo: +{summary.res.bonusXp} XP
              {summary.res.boostApplied ? ' (Impulso 2x aplicado!)' : ''}
            </Text>
            {summary.res.rewardsSmt > 0 && (
              <Text style={[styles.summaryRow, { color: palette.gold }]}>
                Recompensa em Sementes: +{summary.res.rewardsSmt} SMT
              </Text>
            )}
            {summary.res.unlockedAchievements.length > 0 && (
              <Text style={[styles.summaryRow, { color: palette.primary }]}>
                Conquistas avançadas: {summary.res.unlockedAchievements.map((a) => a.name).join(', ')}
              </Text>
            )}
          </View>
        )}

        <SimulatedAdBanner slot="SESSION_END" />

        <Pressable
          onPress={() => {
            setActiveSessionDraft(null);
            router.replace('/(tabs)/learn');
          }}
          accessibilityRole="button"
          accessibilityLabel="Voltar para a trilha principal"
          style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
            Voltar para a Trilha
          </Text>
        </Pressable>
      </ScreenShell>
    );
  }

  const progressPct = Math.round(
    (runtime.currentIndex / Math.max(1, runtime.queue.length)) * 100,
  );

  return (
    <ScreenShell showTopBar={false}>
      <View style={styles.lessonTop}>
        <Pressable
          onPress={() => {
            setActiveSessionDraft(null);
            router.replace('/(tabs)/learn');
          }}
          accessibilityRole="button"
          accessibilityLabel="Sair da lição"
          style={[styles.exitBtn, { borderColor: palette.borderStrong }]}
        >
          <Text style={[styles.exitText, { color: palette.text }]}>Sair</Text>
        </Pressable>

        <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
          <View
            style={[styles.progressFill, { backgroundColor: palette.primary, width: `${progressPct}%` }]}
          />
        </View>

        <View style={[styles.heartsPill, { backgroundColor: palette.dangerSoft }]}>
          <AppIcon
            name={runtime.heartsType === 'unlimitedHearts' ? 'shield' : 'heart'}
            size={16}
            color={palette.danger}
          />
          <Text style={[styles.heartsText, { color: palette.danger }]}>
            {runtime.heartsType === 'unlimitedHearts' ? '∞' : runtime.heartsLeft}
          </Text>
        </View>
      </View>

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
          <Text style={[styles.errorText, { color: palette.danger }]}>{errorMsg}</Text>
        </View>
      ) : null}

      {activeChallenge && (
        <View style={styles.challengeWrap}>
          <View style={styles.metaRow}>
            <View style={[styles.metaChip, { backgroundColor: palette.infoSoft }]}>
              <Text style={[styles.metaChipText, { color: palette.info }]}>
                {activeChallenge.bnccCode} • {activeChallenge.claimId}
              </Text>
            </View>
            {activeChallenge.indicatorType === 'PAST_MISTAKE' && (
              <View style={[styles.metaChip, { backgroundColor: palette.warningSoft }]}>
                <Text style={[styles.metaChipText, { color: palette.warning }]}>
                  REVISÃO DE ERRO NA LIÇÃO
                </Text>
              </View>
            )}
            {runtime.currentInLessonStreak >= 2 && (
              <View style={[styles.metaChip, { backgroundColor: palette.accentSoft }]}>
                <Text style={[styles.metaChipText, { color: palette.accent }]}>
                  Combo {runtime.currentInLessonStreak}x
                </Text>
              </View>
            )}
          </View>

          <ChallengeRenderer
            challenge={activeChallenge}
            disabled={Boolean(feedback) || submittingFinish}
            onSubmit={handleAnswer}
          />
        </View>
      )}

      {feedback && (
        <View
          style={[
            styles.feedbackBanner,
            {
              backgroundColor: feedback.grading.correct ? palette.successSoft : palette.dangerSoft,
              borderColor: feedback.grading.correct ? palette.success : palette.danger,
            },
          ]}
        >
          <MascotJandaia
            size={60}
            expression={feedback.grading.correct ? 'happy' : 'encouraging'}
            speechTitle={feedback.grading.correct ? 'Resposta fundamentada!' : 'Vamos ajustar este ponto'}
            speechText={feedback.grading.feedback}
          />

          {feedback.recycled && (
            <Text style={[styles.recycleNote, { color: palette.warning }]}>
              Este item será retomado ao final da subseção para consolidar o conceito.
            </Text>
          )}

          <View style={styles.feedbackActions}>
            <Pressable
              onPress={() => setExplainOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Por que a fonte diz isso?"
              style={[styles.explainBtn, { borderColor: palette.info, backgroundColor: palette.surface }]}
            >
              <Text style={[styles.explainBtnText, { color: palette.info }]}>
                Por que a fonte diz isso?
              </Text>
            </Pressable>

            <Pressable
              disabled={submittingFinish}
              onPress={handleContinue}
              accessibilityRole="button"
              accessibilityLabel="Continuar para o próximo exercício"
              style={[
                styles.continueBtn,
                { backgroundColor: feedback.grading.correct ? palette.success : palette.danger },
              ]}
            >
              <Text
                style={[
                  styles.continueBtnText,
                  {
                    color: feedback.grading.correct
                      ? palette.successContrast
                      : palette.dangerContrast,
                  },
                ]}
              >
                {submittingFinish ? 'Salvando...' : 'Continuar'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      <SourceExplainModal
        visible={explainOpen}
        challenge={feedback?.challenge ?? activeChallenge}
        onClose={() => setExplainOpen(false)}
      />

      <EmptyHeartsModal
        visible={emptyHeartsOpen}
        onClose={() => {
          setEmptyHeartsOpen(false);
          if (feedback?.nextState.emptyHeartsInterrupted) {
            void finalizeSession(feedback.nextState, true);
          }
        }}
        onRecovered={() => {
          setEmptyHeartsOpen(false);
          if (feedback) {
            setRuntime({
              ...feedback.nextState,
              heartsLeft: 5,
              emptyHeartsInterrupted: false,
            });
            setFeedback(null);
          }
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  lessonTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exitBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  exitText: { fontSize: 12, fontWeight: '700' },
  progressTrack: { flex: 1, height: 10, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  heartsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  heartsText: { fontSize: 13, fontWeight: '800' },
  errorBox: { borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, fontWeight: '700' },
  challengeWrap: { gap: 12 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  metaChipText: { fontSize: 11, fontWeight: '800' },
  feedbackBanner: { borderWidth: 2, borderRadius: 16, padding: 14, gap: 10, marginTop: 6 },
  recycleNote: { fontSize: 12, fontWeight: '700' },
  feedbackActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  explainBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  explainBtnText: { fontSize: 13, fontWeight: '700' },
  continueBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  continueBtnText: { fontSize: 14, fontWeight: '800' },
  summaryCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
  summaryRow: { fontSize: 14, fontWeight: '700' },
  primaryBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
});
