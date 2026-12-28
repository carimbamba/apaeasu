import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  CEARA_PILOT_COURSE,
  DAILY_GOAL_PRESETS,
  detectLocalTimezoneOffset,
  type AgeGroup,
  type StageId,
  type XpGoal,
} from '@ape-acu/shared';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { STAGE_OPTIONS, useAppStore } from '../src/state/app-store';

const STORAGE_KEY = 'ape_acu_onboarding_draft_v2';

const MOTIVATIONS = [
  { id: 'escola', label: 'Aulas da escola' },
  { id: 'enem_vestibular', label: 'ENEM / UECE' },
  { id: 'curiosidade_ceara', label: 'Fontes e memória' },
  { id: 'pesquisa_docente', label: 'Docência / BNCC' },
];

const AGE_GROUPS: Array<{ id: AgeGroup; label: string }> = [
  { id: 'under_12', label: 'Menor de 12' },
  { id: 'teen_12_17', label: '12 a 17 anos' },
  { id: 'adult_18_plus', label: '18+ anos' },
];

const GOAL_META: Record<XpGoal, { title: string; subtitle: string }> = {
  10: { title: 'Casual · ~3 min/dia', subtitle: '10 XP/dia · ritmo leve para criar hábito' },
  20: { title: 'Regular · ~5 min/dia (Sugerida)', subtitle: '20 XP/dia · uma lição curta por dia' },
  30: { title: 'Séria · ~10 min/dia', subtitle: '30 XP/dia · ideal para revisão de provas' },
  50: { title: 'Intensa · ~15 min/dia', subtitle: '50 XP/dia · preparo focado para exames' },
};

interface OnboardingDraft {
  step: 1 | 2;
  stagePreference: StageId;
  ageGroup: AgeGroup;
  acquisitionReason: string;
  xpGoal: XpGoal;
}

function readDraft(): Partial<OnboardingDraft> | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<OnboardingDraft>) : null;
  } catch {
    return null;
  }
}

function writeDraft(draft: OnboardingDraft): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

function clearDraft(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function navigateSameTab(path: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.assign(path);
  }
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { courses, startTrial, startLessonSession, palette, loading } = useAppStore();

  const [step, setStep] = useState<1 | 2>(1);
  const [stagePreference, setStagePreference] = useState<StageId>('EM_1_3');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('teen_12_17');
  const [courseId, setCourseId] = useState<string>(CEARA_PILOT_COURSE.course.id);
  const [acquisitionReason, setAcquisitionReason] = useState<string>('escola');
  const [xpGoal, setXpGoal] = useState<XpGoal>(20);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [startingFirstLesson, setStartingFirstLesson] = useState(false);

  const pilotCourse = courses.find((c) => c.isPilot) ?? CEARA_PILOT_COURSE.course;

  useEffect(() => {
    const saved = readDraft();
    if (!saved) return;
    if (saved.step === 1 || saved.step === 2) setStep(saved.step);
    if (saved.stagePreference) setStagePreference(saved.stagePreference);
    if (saved.ageGroup) setAgeGroup(saved.ageGroup);
    if (saved.acquisitionReason) setAcquisitionReason(saved.acquisitionReason);
    if (saved.xpGoal && DAILY_GOAL_PRESETS.includes(saved.xpGoal)) setXpGoal(saved.xpGoal);
  }, []);

  useEffect(() => {
    writeDraft({ step, stagePreference, ageGroup, acquisitionReason, xpGoal });
  }, [step, stagePreference, ageGroup, acquisitionReason, xpGoal]);

  const handleComplete = async (destination: 'first_lesson' | 'map' | 'placement') => {
    setErrorMsg(null);
    setStartingFirstLesson(destination === 'first_lesson');
    try {
      await startTrial({
        stagePreference,
        courseId,
        xpGoal,
        acquisitionReason,
        ageGroup,
        timezoneOffset: detectLocalTimezoneOffset(),
      });
      clearDraft();

      if (destination === 'placement') {
        router.replace('/placement');
        return;
      }

      if (destination === 'first_lesson') {
        const firstNodeId = CEARA_PILOT_COURSE.nodes[0]?.id;
        if (firstNodeId) {
          try {
            const draft = await startLessonSession({
              courseId,
              nodeId: firstNodeId,
              sessionType: 'LESSON',
              stageMode: stagePreference,
            });
            router.replace(`/lesson/${encodeURIComponent(draft.session.id)}`);
            return;
          } catch {
            // Fallback safely to course map if first session cannot be launched right now
          }
        }
      }
      router.replace('/(tabs)/learn');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível preparar sua trilha agora. Tente novamente em instantes.',
      );
    } finally {
      setStartingFirstLesson(false);
    }
  };

  const isBusy = loading || startingFirstLesson;

  return (
    <ScreenShell showTopBar={false} showEnvStrip={false} maxWidth={560}>
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={[styles.brand, { color: palette.primary }]}>
          APE-AÇU
        </Text>
        <Text style={[styles.tagline, { color: palette.textSecondary }]}>
          Aprenda História do Ceará lendo fontes reais em lições curtas
        </Text>
      </View>

      <MascotJandaia
        expression={step === 2 ? 'happy' : 'neutral'}
        speechTitle={`Etapa ${step} de 2 — Boas-vindas da Jandaia`}
        speechText={
          step === 1
            ? 'Escolha sua etapa escolar e faixa etária para ajustarmos linguagem e privacidade. Sem cadastro obrigatório!'
            : 'Defina seu ritmo diário e entre direto na sua primeira questão sobre História do Ceará.'
        }
      />

      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Progresso do onboarding: etapa ${step} de 2`}
        accessibilityValue={{ min: 1, max: 2, now: step }}
        style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}
      >
        <View
          style={[
            styles.progressFill,
            { backgroundColor: palette.primary, width: `${(step / 2) * 100}%` },
          ]}
        />
      </View>

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
          <Text style={[styles.errorText, { color: palette.danger }]}>{errorMsg}</Text>
        </View>
      ) : null}

      {step === 1 && (
        <View style={styles.sectionGap}>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Etapa escolar na BNCC"
            style={styles.cardList}
          >
            <Text accessibilityRole="header" style={[styles.sectionLabel, { color: palette.text }]}>
              Curso piloto: {pilotCourse.title}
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
                  accessibilityState={{ checked: active }}
                  style={[
                    styles.choiceCard,
                    {
                      backgroundColor: active ? palette.primarySoft : palette.surface,
                      borderColor: active ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <View style={styles.choiceHead}>
                    <Text style={[styles.choiceTitle, { color: palette.text }]}>{st.label}</Text>
                    {active ? (
                      <Text style={[styles.selectedBadge, { color: palette.primaryDark }]}>
                        Selecionado ✓
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
                    {st.summary}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Faixa etária para proteção de privacidade"
            style={styles.ageBlock}
          >
            <Text style={[styles.ageLabel, { color: palette.textSecondary }]}>
              Faixa etária (privacidade LGPD Art. 14):
            </Text>
            <View style={styles.ageRow}>
              {AGE_GROUPS.map((ag) => {
                const active = ageGroup === ag.id;
                return (
                  <Pressable
                    key={ag.id}
                    onPress={() => setAgeGroup(ag.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    style={[
                      styles.ageChip,
                      {
                        backgroundColor: active ? palette.infoSoft : palette.surface,
                        borderColor: active ? palette.info : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: active ? palette.info : palette.textSecondary,
                      }}
                    >
                      {active ? `✓ ${ag.label}` : ag.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.privacyNote, { color: palette.textMuted }]}>
              Sem anúncios invasivos nem coleta comercial. Menores de 18 anos recebem proteção
              automática de privacidade.
            </Text>
          </View>
        </View>
      )}

      {step === 2 && (
        <View style={styles.sectionGap}>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Ritmo diário de estudo"
            style={styles.cardList}
          >
            <Text accessibilityRole="header" style={[styles.sectionLabel, { color: palette.text }]}>
              Ritmo diário (Regular já selecionado)
            </Text>
            {DAILY_GOAL_PRESETS.map((goal) => {
              const active = xpGoal === goal;
              const info = GOAL_META[goal];
              return (
                <Pressable
                  key={goal}
                  onPress={() => setXpGoal(goal)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  style={[
                    styles.choiceCard,
                    {
                      backgroundColor: active ? palette.primarySoft : palette.surface,
                      borderColor: active ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <View style={styles.choiceHead}>
                    <Text style={[styles.choiceTitle, { color: palette.text }]}>{info.title}</Text>
                    {active ? (
                      <Text style={[styles.selectedBadge, { color: palette.primaryDark }]}>
                        Selecionado ✓
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
                    {info.subtitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View accessibilityRole="radiogroup" accessibilityLabel="Objetivo opcional" style={styles.ageBlock}>
            <Text style={[styles.ageLabel, { color: palette.textSecondary }]}>
              Objetivo principal (opcional):
            </Text>
            <View style={styles.ageRow}>
              {MOTIVATIONS.map((m) => {
                const active = acquisitionReason === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setAcquisitionReason(m.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    style={[
                      styles.ageChip,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surface,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: active ? palette.primaryDark : palette.textSecondary,
                      }}
                    >
                      {active ? `✓ ${m.label}` : m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.cardList}>
            <Pressable
              disabled={isBusy}
              onPress={() => void handleComplete('first_lesson')}
              accessibilityRole="button"
              style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
                {isBusy ? 'Preparando sua trilha...' : 'Começar primeira lição (Recomendado)'}
              </Text>
            </Pressable>

            <Pressable
              disabled={isBusy}
              onPress={() => void handleComplete('placement')}
              accessibilityRole="button"
              style={[
                styles.secondaryBtn,
                { backgroundColor: palette.accentSoft, borderColor: palette.accent },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: palette.accent }]}>
                Fazer Teste de Nivelamento (10 questões · ~5 min)
              </Text>
            </Pressable>

            <Pressable
              disabled={isBusy}
              onPress={() => void handleComplete('map')}
              accessibilityRole="button"
              style={styles.textLinkBtn}
            >
              <Text style={[styles.textLink, { color: palette.info }]}>
                Explorar o mapa do curso primeiro
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.navRow}>
        {step > 1 ? (
          <Pressable
            onPress={() => setStep(1)}
            accessibilityRole="button"
            style={[styles.navBtn, { borderColor: palette.borderStrong }]}
          >
            <Text style={[styles.navBtnText, { color: palette.text }]}>Anterior</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => router.push('/auth')}
            accessibilityRole="button"
            style={[styles.navBtn, { borderColor: palette.info }]}
          >
            <Text style={[styles.navBtnText, { color: palette.info }]}>Já tenho conta</Text>
          </Pressable>
        )}

        {step === 1 && (
          <Pressable
            onPress={() => setStep(2)}
            accessibilityRole="button"
            style={[styles.nextBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.nextBtnText, { color: palette.primaryContrast }]}>Continuar</Text>
          </Pressable>
        )}
      </View>

      {/* UX-05: Same-tab navigation on Web instead of Linking.openURL */}
      {Platform.OS === 'web' && (
        <View style={styles.publicFooter}>
          <Pressable
            onPress={() => navigateSameTab('/historia-do-ceara')}
            accessibilityRole="link"
          >
            <Text style={[styles.footerLink, { color: palette.textMuted }]}>Sobre o curso</Text>
          </Pressable>
          <Text style={{ color: palette.borderStrong }}>·</Text>
          <Pressable
            onPress={() => navigateSameTab('/glossario')}
            accessibilityRole="link"
          >
            <Text style={[styles.footerLink, { color: palette.textMuted }]}>
              Glossário e Fontes
            </Text>
          </Pressable>
          <Text style={{ color: palette.borderStrong }}>·</Text>
          <Pressable
            onPress={() => navigateSameTab('/professores')}
            accessibilityRole="link"
          >
            <Text style={[styles.footerLink, { color: palette.textMuted }]}>Professores</Text>
          </Pressable>
          <Text style={{ color: palette.borderStrong }}>·</Text>
          <Pressable
            onPress={() => navigateSameTab('/privacidade')}
            accessibilityRole="link"
          >
            <Text style={[styles.footerLink, { color: palette.textMuted }]}>Privacidade</Text>
          </Pressable>
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 8, gap: 4 },
  brand: { fontSize: 30, fontWeight: '900', letterSpacing: 1.5 },
  tagline: { fontSize: 14, fontWeight: '600', textAlign: 'center', lineHeight: 20 },
  progressTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  errorBox: { borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, fontWeight: '700' },
  sectionGap: { gap: 14 },
  sectionLabel: { fontSize: 14, fontWeight: '800', marginBottom: 2 },
  cardList: { gap: 10 },
  choiceCard: { borderWidth: 2, borderRadius: 14, padding: 14, gap: 4 },
  choiceHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  choiceTitle: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  selectedBadge: { fontSize: 11, fontWeight: '800' },
  choiceSub: { fontSize: 12, lineHeight: 17 },
  ageBlock: { gap: 6, paddingTop: 2 },
  ageLabel: { fontSize: 12, fontWeight: '700' },
  ageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ageChip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  privacyNote: { fontSize: 11, lineHeight: 16 },
  primaryBtn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  secondaryBtn: { borderWidth: 1.5, borderRadius: 14, paddingVertical: 14, alignItems: 'center', minHeight: 46, justifyContent: 'center' },
  secondaryBtnText: { fontSize: 14, fontWeight: '800' },
  textLinkBtn: { paddingVertical: 10, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  textLink: { fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  navBtn: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 44, justifyContent: 'center' },
  navBtnText: { fontSize: 14, fontWeight: '700' },
  nextBtn: { borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12, minHeight: 44, justifyContent: 'center' },
  nextBtnText: { fontSize: 14, fontWeight: '800' },
  publicFooter: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingTop: 12 },
  footerLink: { fontSize: 12, fontWeight: '600', textDecorationLine: 'underline' },
});
