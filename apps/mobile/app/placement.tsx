import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  CEARA_PILOT_COURSE,
  applyAnswerToLessonState,
  createInitialLessonState,
  resolveEasierLessonNudge,
  type ChallengeSubmission,
  type CompleteSessionResponse,
  type GradingResult,
  type LessonSessionRuntimeState,
} from '@ape-acu/shared';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ChallengeRenderer } from '../src/components/exercises/ChallengeRenderer';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { useAppStore } from '../src/state/app-store';

export default function PlacementScreen() {
  const router = useRouter();
  const {
    user,
    startLessonSession,
    completeLessonSession,
    palette,
  } = useAppStore();

  const [runtime, setRuntime] = useState<LessonSessionRuntimeState | null>(null);
  const [lastGrading, setLastGrading] = useState<GradingResult | null>(null);
  const [pendingNext, setPendingNext] = useState<LessonSessionRuntimeState | null>(null);
  const [result, setResult] = useState<CompleteSessionResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const beginPlacement = async () => {
    if (!user) {
      router.replace('/onboarding');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const draft = await startLessonSession({
        courseId: user.currentCourseId || CEARA_PILOT_COURSE.course.id,
        sessionType: 'PLACEMENT',
        stageMode: user.stagePreference,
      });
      const initial = createInitialLessonState({
        sessionId: draft.session.id,
        sessionType: 'PLACEMENT',
        challenges: draft.session.challenges,
        userHearts: 3,
        hasPlus: false,
        unlimitedHeartsShieldOff: false,
        schoolsMode: false,
      });
      setRuntime(initial);
      setResult(null);
      setLastGrading(null);
      setPendingNext(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar nivelamento.');
    } finally {
      setBusy(false);
    }
  };

  const finishPlacement = async (finalState: LessonSessionRuntimeState, endedEarly: boolean) => {
    setBusy(true);
    try {
      const { response } = await completeLessonSession(finalState.sessionId, null, {
        results: finalState.results,
        maxInLessonStreak: finalState.maxInLessonStreak,
        endedEarly,
        failed: finalState.failed,
      });
      setResult(response);
      setRuntime(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao concluir nivelamento.');
    } finally {
      setBusy(false);
    }
  };

  const handleAnswer = (submission: ChallengeSubmission) => {
    if (!runtime || pendingNext) return;
    const transition = applyAnswerToLessonState(runtime, submission);
    setLastGrading(transition.grading);
    setPendingNext(transition.state);
  };

  const handleContinue = () => {
    if (!pendingNext) return;
    const next = pendingNext;
    setPendingNext(null);
    setLastGrading(null);
    setRuntime(next);
    if (next.completed || next.failed) {
      void finishPlacement(next, false);
    }
  };

  const handleNudgeChoice = (simplifyToUnit1: boolean) => {
    if (!runtime) return;
    const resolved = resolveEasierLessonNudge(runtime, simplifyToUnit1);
    setRuntime(resolved);
    if (simplifyToUnit1) {
      void finishPlacement(resolved, true);
    }
  };

  if (result) {
    return (
      <ScreenShell title="Resultado do Nivelamento" showBack>
        <MascotJandaia
          expression="happy"
          speechTitle="Nivelamento concluído!"
          speechText={
            result.unlockedNodeIds.length > 0
              ? `Você desbloqueou ${result.unlockedNodeIds.length} nó(s) na trilha e recebeu +${result.xpGain} XP.`
              : 'Recomendamos iniciar pela Unidade 1 para construir a base completa de fontes e conceitos.'
          }
        />
        <Pressable
          onPress={() => router.replace('/(tabs)/learn')}
          accessibilityRole="button"
          accessibilityLabel="Ir para minha Trilha"
          style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
            Ir para minha Trilha
          </Text>
        </Pressable>
      </ScreenShell>
    );
  }

  if (!runtime) {
    return (
      <ScreenShell
        title="Teste de Nivelamento"
        subtitle="10 questões cobrindo Unidades 1, 2 e 3 com ajuste adaptativo."
        showBack
      >
        <MascotJandaia
          expression="thinking"
          speechTitle="Descubra seu ponto de partida"
          speechText="Se você já domina História do Ceará (1649–1937), este teste avança seu ponto inicial automaticamente. Caso o aproveitamento fique abaixo de 50% após 5 questões, oferecemos o início guiado pela Unidade 1."
        />
        {errorMsg ? (
          <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
            <Text style={[styles.errorText, { color: palette.danger }]}>{errorMsg}</Text>
          </View>
        ) : null}
        <Pressable
          disabled={busy}
          onPress={beginPlacement}
          accessibilityRole="button"
          accessibilityLabel="Iniciar Teste de Nivelamento"
          style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
            {busy ? 'Gerando questões...' : 'Iniciar Teste de Nivelamento'}
          </Text>
        </Pressable>
      </ScreenShell>
    );
  }

  const activeChallenge = runtime.queue[runtime.currentIndex];

  return (
    <ScreenShell
      title={`Nivelamento (${runtime.currentIndex + 1}/${runtime.queue.length})`}
      subtitle={`Vidas da avaliação: ${runtime.heartsLeft}/${runtime.maxHearts}`}
      showTopBar={false}
    >
      {runtime.shouldShowEasierLessonNudge && (
        <View style={[styles.nudgeCard, { backgroundColor: palette.accentSoft, borderColor: palette.accent }]}>
          <Text style={[styles.nudgeTitle, { color: palette.accent }]}>
            Sugestão Adaptativa da Jandaia
          </Text>
          <Text style={[styles.nudgeBody, { color: palette.text }]}>
            Notamos que algumas questões estão mais avançadas neste momento. Deseja migrar para o início guiado da Unidade 1?
          </Text>
          <View style={styles.nudgeRow}>
            <Pressable
              onPress={() => handleNudgeChoice(true)}
              accessibilityRole="button"
              accessibilityLabel="Migrar para o início guiado na Unidade 1"
              style={[styles.nudgeBtn, { backgroundColor: palette.primary }]}
            >
              <Text style={[styles.nudgeBtnText, { color: palette.primaryContrast }]}>
                Ir para Unidade 1
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleNudgeChoice(false)}
              accessibilityRole="button"
              accessibilityLabel="Continuar teste de nivelamento"
              style={[styles.nudgeBtn, { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.borderStrong }]}
            >
              <Text style={[styles.nudgeBtnText, { color: palette.text }]}>Continuar teste</Text>
            </Pressable>
          </View>
        </View>
      )}

      {activeChallenge && (
        <ChallengeRenderer
          challenge={activeChallenge}
          disabled={Boolean(lastGrading) || busy}
          onSubmit={handleAnswer}
        />
      )}

      {lastGrading && (
        <View
          style={[
            styles.feedbackBox,
            {
              backgroundColor: lastGrading.correct ? palette.successSoft : palette.dangerSoft,
              borderColor: lastGrading.correct ? palette.success : palette.danger,
            },
          ]}
        >
          <Text style={[styles.feedbackText, { color: palette.text }]}>{lastGrading.feedback}</Text>
          <Pressable
            onPress={handleContinue}
            accessibilityRole="button"
            accessibilityLabel="Continuar para a próxima questão do nivelamento"
            style={[
              styles.continueBtn,
              { backgroundColor: lastGrading.correct ? palette.success : palette.danger },
            ]}
          >
            <Text
              style={[
                styles.continueText,
                { color: lastGrading.correct ? palette.successContrast : palette.dangerContrast },
              ]}
            >
              Continuar
            </Text>
          </Pressable>
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  errorBox: { borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, fontWeight: '700' },
  primaryBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  nudgeCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
  nudgeTitle: { fontSize: 15, fontWeight: '800' },
  nudgeBody: { fontSize: 13, lineHeight: 19 },
  nudgeRow: { flexDirection: 'row', gap: 10 },
  nudgeBtn: { flex: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  nudgeBtnText: { fontSize: 13, fontWeight: '800' },
  feedbackBox: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 10 },
  feedbackText: { fontSize: 13, lineHeight: 19 },
  continueBtn: { borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  continueText: { fontSize: 14, fontWeight: '800' },
});
