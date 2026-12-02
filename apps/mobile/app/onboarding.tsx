import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CEARA_PILOT_COURSE, DAILY_GOAL_PRESETS, type StageId, type XpGoal } from '@ape-acu/shared';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { STAGE_OPTIONS, useAppStore } from '../src/state/app-store';

const MOTIVATIONS = [
  { id: 'escola', label: 'Aulas da escola (EF II / Ensino Médio)' },
  { id: 'enem_vestibular', label: 'ENEM e vestibulares regionais' },
  { id: 'curiosidade_ceara', label: 'Explorar fontes e memória do Ceará' },
  { id: 'pesquisa_docente', label: 'Planejamento docente e BNCC' },
];

const GOAL_LABELS: Record<XpGoal, string> = {
  10: 'Casual (10 XP/dia)',
  20: 'Regular (20 XP/dia)',
  30: 'Séria (30 XP/dia)',
  50: 'Intensa (50 XP/dia)',
};

export default function OnboardingScreen() {
  const router = useRouter();
  const { courses, startTrial, palette, loading } = useAppStore();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [stagePreference, setStagePreference] = useState<StageId>('EM_1_3');
  const [courseId, setCourseId] = useState<string>(CEARA_PILOT_COURSE.course.id);
  const [acquisitionReason, setAcquisitionReason] = useState<string>('escola');
  const [xpGoal, setXpGoal] = useState<XpGoal>(20);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pilotCourse = courses.find((c) => c.isPilot) ?? CEARA_PILOT_COURSE.course;

  const handleComplete = async (goToPlacement: boolean) => {
    setErrorMsg(null);
    try {
      await startTrial({
        stagePreference,
        courseId,
        xpGoal,
        acquisitionReason,
        timezoneOffset: '-300',
      });
      if (goToPlacement) {
        router.replace('/placement');
      } else {
        router.replace('/(tabs)/learn');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar perfil experimental. Verifique se a API local está ativa.',
      );
    }
  };

  return (
    <ScreenShell showTopBar={false}>
      <View style={styles.hero}>
        <Text style={[styles.brand, { color: palette.primary }]}>APE-AÇU</Text>
        <Text style={[styles.tagline, { color: palette.textSecondary }]}>
          Caminho grande da História do Brasil e do Ceará
        </Text>
      </View>

      <MascotJandaia
        expression={step === 4 ? 'happy' : 'neutral'}
        speechTitle={`Etapa ${step} de 4 — Boas-vindas da Jandaia`}
        speechText={
          step === 1
            ? 'Escolha sua etapa escolar na BNCC para ajustar a profundidade historiográfica e o glossário das fontes.'
            : step === 2
              ? 'Conte o seu principal objetivo de estudo para organizarmos seu ritmo na trilha.'
              : step === 3
                ? 'Defina uma meta diária sustentável de XP para manter sua ofensiva saudável.'
                : 'Tudo pronto! Você pode começar pela Unidade 1 ou fazer um Teste de Nivelamento de 10 questões.'
        }
      />

      <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
        <View
          style={[
            styles.progressFill,
            { backgroundColor: palette.primary, width: `${(step / 4) * 100}%` },
          ]}
        />
      </View>

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
          <Text style={[styles.errorText, { color: palette.danger }]}>{errorMsg}</Text>
        </View>
      ) : null}

      {step === 1 && (
        <View style={styles.cardList}>
          <Text style={[styles.sectionLabel, { color: palette.text }]}>
            Curso piloto selecionado: {pilotCourse.title}
          </Text>
          {STAGE_OPTIONS.map((st) => {
            const active = stagePreference === st.id;
            return (
              <Pressable
                key={st.id}
                onPress={() => {
                  setStagePreference(st.id);
                  setCourseId(pilotCourse.id);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[
                  styles.choiceCard,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text style={[styles.choiceTitle, { color: palette.text }]}>{st.label}</Text>
                <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
                  {st.summary}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {step === 2 && (
        <View style={styles.cardList}>
          {MOTIVATIONS.map((m) => {
            const active = acquisitionReason === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => setAcquisitionReason(m.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[
                  styles.choiceCard,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text style={[styles.choiceTitle, { color: palette.text }]}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {step === 3 && (
        <View style={styles.cardList}>
          {DAILY_GOAL_PRESETS.map((goal) => {
            const active = xpGoal === goal;
            return (
              <Pressable
                key={goal}
                onPress={() => setXpGoal(goal)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[
                  styles.choiceCard,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text style={[styles.choiceTitle, { color: palette.text }]}>
                  {GOAL_LABELS[goal]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {step === 4 && (
        <View style={styles.cardList}>
          <Pressable
            disabled={loading}
            onPress={() => handleComplete(false)}
            accessibilityRole="button"
            accessibilityLabel="Iniciar trilha pela Unidade 1"
            style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
              {loading ? 'Criando perfil local...' : 'Começar da Unidade 1 (Recomendado)'}
            </Text>
          </Pressable>

          <Pressable
            disabled={loading}
            onPress={() => handleComplete(true)}
            accessibilityRole="button"
            accessibilityLabel="Fazer Teste de Nivelamento"
            style={[
              styles.secondaryBtn,
              { backgroundColor: palette.accentSoft, borderColor: palette.accent },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: palette.accent }]}>
              Fazer Teste de Nivelamento (10 questões)
            </Text>
          </Pressable>
        </View>
      )}

      <View style={styles.navRow}>
        {step > 1 ? (
          <Pressable
            onPress={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
            accessibilityRole="button"
            accessibilityLabel="Voltar etapa"
            style={[styles.navBtn, { borderColor: palette.borderStrong }]}
          >
            <Text style={[styles.navBtnText, { color: palette.text }]}>Anterior</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => router.push('/auth')}
            accessibilityRole="button"
            accessibilityLabel="Já tenho conta local"
            style={[styles.navBtn, { borderColor: palette.info }]}
          >
            <Text style={[styles.navBtnText, { color: palette.info }]}>Já tenho conta local</Text>
          </Pressable>
        )}

        {step < 4 && (
          <Pressable
            onPress={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
            accessibilityRole="button"
            accessibilityLabel="Avançar etapa"
            style={[styles.nextBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.nextBtnText, { color: palette.primaryContrast }]}>Continuar</Text>
          </Pressable>
        )}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 8, gap: 4 },
  brand: { fontSize: 30, fontWeight: '900', letterSpacing: 1.5 },
  tagline: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  progressTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  errorBox: { borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, fontWeight: '700' },
  sectionLabel: { fontSize: 14, fontWeight: '800', marginBottom: 4 },
  cardList: { gap: 10 },
  choiceCard: { borderWidth: 2, borderRadius: 14, padding: 14, gap: 4 },
  choiceTitle: { fontSize: 15, fontWeight: '800' },
  choiceSub: { fontSize: 12 },
  primaryBtn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  secondaryBtn: { borderWidth: 1.5, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  secondaryBtnText: { fontSize: 14, fontWeight: '800' },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  navBtn: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12 },
  navBtnText: { fontSize: 14, fontWeight: '700' },
  nextBtn: { borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 },
  nextBtnText: { fontSize: 14, fontWeight: '800' },
});
