import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  CEARA_PILOT_COURSE,
  RESEARCH_BUNDLE,
  getDailyArchiveCardForDate,
  type DailyArchiveTodayResponse,
  type ExamFocus,
  type PathNodeWithProgress,
} from '@ape-acu/shared';
import { MascotJandaia } from '../../src/components/MascotJandaia';
import { EmptyHeartsModal } from '../../src/components/modals/EmptyHeartsModal';
import { SimulatedAdBanner } from '../../src/components/modals/SimulatedAdBanner';
import { PathTree } from '../../src/components/PathTree';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { ApiError } from '../../src/services/api-client';
import { useAppStore } from '../../src/state/app-store';

const EXAM_FILTERS: Array<{ id: ExamFocus; label: string }> = [
  { id: 'ALL', label: 'Todos' },
  { id: 'BNCC', label: 'BNCC' },
  { id: 'ENEM', label: 'ENEM' },
  { id: 'UECE', label: 'UECE' },
  { id: 'IFCE', label: 'IFCE' },
];

export default function LearnScreen() {
  const router = useRouter();
  const {
    user,
    coursePath,
    startLessonSession,
    refreshPath,
    jumpToUnit,
    getDailyArchive,
    answerDailyArchive,
    simulatedOffline,
    palette,
  } = useAppStore();
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [emptyHeartsVisible, setEmptyHeartsVisible] = useState(false);
  const [startingNodeId, setStartingNodeId] = useState<string | null>(null);
  const [examFocus, setExamFocus] = useState<ExamFocus>('ALL');
  const [archiveToday, setArchiveToday] = useState<DailyArchiveTodayResponse | null>(null);
  const [archiveFeedback, setArchiveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const todayKey = new Date().toISOString().slice(0, 10);
    const localFallback: DailyArchiveTodayResponse = {
      dateKey: todayKey,
      card: getDailyArchiveCardForDate(RESEARCH_BUNDLE, todayKey),
      answered: false,
      correct: null,
    };
    if (simulatedOffline) {
      setArchiveToday(localFallback);
      return;
    }
    void getDailyArchive()
      .then(setArchiveToday)
      .catch(() => setArchiveToday(localFallback));
  }, [getDailyArchive, simulatedOffline, user]);

  const sections = coursePath?.sections ?? CEARA_PILOT_COURSE.sections;
  const allNodes = useMemo<PathNodeWithProgress[]>(() => {
    if (coursePath?.nodes?.length) return coursePath.nodes;
    return CEARA_PILOT_COURSE.nodes.map((n, idx) => ({
      ...n,
      state: idx === 0 ? 'active' : n.nodeType === 'unit_test' ? 'unit_test' : 'locked',
      finishedSessions: 0,
      crowns: 0,
      strength: 0,
      lastPracticedAt: null,
    }));
  }, [coursePath?.nodes]);

  const nodes = useMemo<PathNodeWithProgress[]>(() => {
    if (examFocus === 'ALL') return allNodes;
    const filtered = allNodes.filter((n) => (n.examTags ?? ['BNCC']).includes(examFocus));
    return filtered.length > 0 ? filtered : allNodes;
  }, [allNodes, examFocus]);

  const activeNode = allNodes.find((n) => n.state === 'active') ?? allNodes[0];

  if (!user) {
    return (
      <ScreenShell title="Trilha Ape-Açu" showTopBar={false}>
        <MascotJandaia
          expression="neutral"
          speechTitle="Inicie sua jornada histórica"
          speechText="Crie um perfil experimental rápido ou entre na sua conta local para desbloquear a trilha de História do Ceará."
        />
        <Pressable
          onPress={() => router.replace('/onboarding')}
          accessibilityRole="button"
          accessibilityLabel="Ir para o onboarding"
          style={[styles.ctaBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.ctaBtnText, { color: palette.primaryContrast }]}>
            Começar Onboarding
          </Text>
        </Pressable>
      </ScreenShell>
    );
  }

  const launchNode = async (node: PathNodeWithProgress, forceLegendary = false) => {
    if (startingNodeId) return;
    setFeedbackMsg(null);

    if (node.state === 'locked' && node.nodeType !== 'unit_test') {
      setFeedbackMsg(
        `O nível "${node.title}" ainda está bloqueado. Conclua o nível anterior ou realize o Teste de Unidade.`,
      );
      return;
    }

    const sessionType = forceLegendary
      ? 'LEGENDARY'
      : node.nodeType === 'unit_test'
        ? 'UNIT_TEST'
        : node.nodeType === 'unit_review'
          ? 'UNIT_REVIEW'
          : 'LESSON';

    setStartingNodeId(node.id);
    try {
      const draft = await startLessonSession({
        courseId: user.currentCourseId || CEARA_PILOT_COURSE.course.id,
        nodeId: node.id,
        sessionType,
        stageMode: user.stagePreference,
      });
      router.push(`/lesson/${encodeURIComponent(draft.session.id)}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMPTY_HEARTS') {
        setEmptyHeartsVisible(true);
      } else {
        setFeedbackMsg(
          err instanceof Error ? err.message : 'Não foi possível iniciar a sessão agora.',
        );
      }
    } finally {
      setStartingNodeId(null);
    }
  };

  const handleJumpToUnit = async (unitIndex: number) => {
    setFeedbackMsg(null);
    try {
      const res = await jumpToUnit(unitIndex);
      setFeedbackMsg(
        `Unidade ${unitIndex} liberada por salto voluntário. Pré-requisitos pendentes sinalizados: ${res.pendingPrerequisitesCount}.`,
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Não foi possível pular para a unidade.');
    }
  };

  const handleAnswerArchive = async (optionId: string) => {
    if (!archiveToday) return;
    if (simulatedOffline) {
      const ok = optionId === archiveToday.card.correctOptionId;
      setArchiveToday({ ...archiveToday, answered: true, correct: ok });
      setArchiveFeedback(
        `${ok ? 'Leitura crítica correta (modo offline)!' : 'Releia o contexto da fonte:'} ${archiveToday.card.explanation}`,
      );
      return;
    }
    try {
      const res = await answerDailyArchive(optionId);
      setArchiveToday({ ...archiveToday, answered: true, correct: res.correct });
      setArchiveFeedback(
        `${res.correct ? `Acertou${res.xpAwarded > 0 ? ` (+${res.xpAwarded} XP)` : ''}!` : 'Releia o contexto:'} ${res.explanation}`,
      );
    } catch (err) {
      setArchiveFeedback(err instanceof Error ? err.message : 'Erro ao registrar resposta.');
    }
  };

  return (
    <ScreenShell environment="content">
      <MascotJandaia
        expression="neutral"
        claimBadge={activeNode?.claimIds?.[0]}
        bnccBadge={activeNode?.bnccCodes?.[0]}
        speechTitle={activeNode ? `Próximo passo: ${activeNode.title}` : 'Trilha Ape-Açu'}
        speechText={
          activeNode?.jandaiaIntro ??
          'Explore as fontes primárias e os marcos históricos do Ceará passo a passo.'
        }
      />

      <View style={styles.filterRow}>
        <Text style={[styles.filterLabel, { color: palette.textSecondary }]}>Foco de prova:</Text>
        {EXAM_FILTERS.map((f) => {
          const active = examFocus === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setExamFocus(f.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? palette.primary : palette.surface,
                  borderColor: active ? palette.primaryDark : palette.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '800',
                  color: active ? palette.primaryContrast : palette.text,
                }}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
        <Text style={[styles.filterCount, { color: palette.textMuted }]}>
          {nodes.length}/{allNodes.length} nós
        </Text>
      </View>

      {archiveToday && (
        <View
          style={[
            styles.archiveCard,
            { backgroundColor: palette.surface, borderColor: palette.researchBorder },
          ]}
        >
          <View style={styles.archiveHead}>
            <Text style={[styles.archiveEyebrow, { color: palette.researchAccent }]}>
              ARQUIVO DO DIA • {archiveToday.card.dateLabel}
            </Text>
            <Text style={[styles.archiveBadge, { color: palette.textMuted }]}>
              {archiveToday.card.sourceRefId}
              {archiveToday.card.abstractOnly ? ' • Síntese editorial' : ''}
            </Text>
          </View>
          <Text style={[styles.archiveTitle, { color: palette.text }]}>{archiveToday.card.title}</Text>
          <Text style={[styles.archiveText, { color: palette.textSecondary }]}>
            {archiveToday.card.summary}
          </Text>
          <Text style={[styles.archiveQ, { color: palette.text }]}>{archiveToday.card.question}</Text>
          <View style={styles.archiveOpts}>
            {archiveToday.card.options.map((opt) => (
              <Pressable
                key={opt.id}
                onPress={() => void handleAnswerArchive(opt.id)}
                accessibilityRole="button"
                style={[
                  styles.archiveOptBtn,
                  {
                    backgroundColor: palette.bg,
                    borderColor:
                      archiveToday.answered && opt.id === archiveToday.card.correctOptionId
                        ? palette.success
                        : palette.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.archiveOptText, { color: palette.text }]}>{opt.text}</Text>
              </Pressable>
            ))}
          </View>
          {archiveFeedback ? (
            <Text
              style={[
                styles.archiveFeedback,
                { color: archiveToday.correct ? palette.success : palette.warning },
              ]}
            >
              {archiveFeedback}
            </Text>
          ) : null}
          {archiveToday.card.portalDossierId && (
            <Pressable
              onPress={() => router.push(`/research/${archiveToday.card.portalDossierId}` as never)}
              accessibilityRole="button"
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: palette.researchAccent }}>
                Mergulhar neste documento na Pesquisa →
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.quickLinks}>
        <Pressable
          onPress={() => router.push('/(tabs)/research')}
          accessibilityRole="button"
          accessibilityLabel="Abrir ambiente Pesquisa"
          style={[
            styles.quickChip,
            { backgroundColor: palette.researchAccentSoft, borderColor: palette.researchAccent },
          ]}
        >
          <Text style={[styles.quickChipText, { color: palette.researchAccent }]}>
            Ambiente Pesquisa
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/(tabs)/quests')}
          accessibilityRole="button"
          accessibilityLabel="Abrir missões"
          style={[styles.quickChip, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.quickChipText, { color: palette.text }]}>Missões</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/sections')}
          accessibilityRole="button"
          accessibilityLabel="Abrir mapa de seções"
          style={[styles.quickChip, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.quickChipText, { color: palette.text }]}>Seções e BNCC</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/glossary')}
          accessibilityRole="button"
          accessibilityLabel="Abrir dossiê e glossário histórico"
          style={[styles.quickChip, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.quickChipText, { color: palette.text }]}>Dossiê & Glossário</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/placement')}
          accessibilityRole="button"
          accessibilityLabel="Fazer teste de nivelamento"
          style={[styles.quickChip, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.quickChipText, { color: palette.text }]}>Nivelamento</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/social')}
          accessibilityRole="button"
          accessibilityLabel="Ver amigos e comunidade"
          style={[styles.quickChip, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.quickChipText, { color: palette.text }]}>Amigos</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/shop')}
          accessibilityRole="button"
          accessibilityLabel="Abrir loja de Sementes"
          style={[styles.quickChip, { backgroundColor: palette.goldSoft, borderColor: palette.gold }]}
        >
          <Text style={[styles.quickChipText, { color: palette.gold }]}>Loja SMT</Text>
        </Pressable>
      </View>

      {feedbackMsg ? (
        <View style={[styles.feedbackBox, { backgroundColor: palette.warningSoft, borderColor: palette.warning }]}>
          <Text style={[styles.feedbackText, { color: palette.warning }]}>{feedbackMsg}</Text>
        </View>
      ) : null}

      <SimulatedAdBanner slot="TREE" />

      <PathTree
        sections={sections}
        nodes={nodes}
        onSelectNode={(n) => launchNode(n, false)}
        onStartLegendary={(n) => launchNode(n, true)}
        onOpenPortal={(dossierId) => router.push(`/research/${dossierId}` as never)}
        onJumpToUnit={handleJumpToUnit}
      />

      <EmptyHeartsModal
        visible={emptyHeartsVisible}
        onClose={() => setEmptyHeartsVisible(false)}
        onRecovered={() => {
          void refreshPath();
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  ctaBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  ctaBtnText: { fontSize: 15, fontWeight: '800' },
  quickLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChipText: { fontSize: 12, fontWeight: '700' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  filterLabel: { fontSize: 12, fontWeight: '700', marginRight: 2 },
  filterChip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  filterCount: { fontSize: 11, fontWeight: '700', marginLeft: 4 },
  archiveCard: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 6 },
  archiveHead: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  archiveEyebrow: { fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  archiveBadge: { fontSize: 11, fontWeight: '600' },
  archiveTitle: { fontSize: 15, fontWeight: '800' },
  archiveText: { fontSize: 13, lineHeight: 18 },
  archiveQ: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  archiveOpts: { gap: 6, marginTop: 2 },
  archiveOptBtn: { borderWidth: 1.5, borderRadius: 10, padding: 10 },
  archiveOptText: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  archiveFeedback: { fontSize: 12, fontWeight: '700', lineHeight: 17 },
  feedbackBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  feedbackText: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
});
