import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  CEARA_PILOT_COURSE,
  DEFAULT_TIMEZONE_OFFSET,
  RESEARCH_BUNDLE,
  getDailyArchiveCardForDate,
  getLocalDateKey,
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [archiveExpanded, setArchiveExpanded] = useState(false);
  const [archiveToday, setArchiveToday] = useState<DailyArchiveTodayResponse | null>(null);
  const [archiveFeedback, setArchiveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const todayKey = getLocalDateKey(Date.now(), user.timezoneOffset || DEFAULT_TIMEZONE_OFFSET);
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
    <ScreenShell environment="content" hideEnvPills>
      {/* UX-01: Compact primary action card above the fold so PathTree starts immediately */}
      {activeNode && (
        <View
          style={[
            styles.continueCard,
            { backgroundColor: palette.surface, borderColor: palette.primary },
          ]}
        >
          <View style={styles.continueInfo}>
            <Text style={[styles.continueEyebrow, { color: palette.primary }]}>
              UNIDADE {activeNode.unitIndex} • PRÓXIMO PASSO
            </Text>
            <Text numberOfLines={1} style={[styles.continueTitle, { color: palette.text }]}>
              {activeNode.title}
            </Text>
          </View>
          <Pressable
            disabled={startingNodeId !== null}
            onPress={() => void launchNode(activeNode, false)}
            accessibilityRole="button"
            accessibilityLabel={`Continuar lição ${activeNode.title}`}
            style={[styles.continueBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.continueBtnText, { color: palette.primaryContrast }]}>
              {startingNodeId === activeNode.id ? 'Abrindo...' : 'Continuar →'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Compact contextual bar: only 2 contextual actions + exam filter toggle */}
      <View style={styles.compactToolbar}>
        <Pressable
          onPress={() => setFiltersOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: filtersOpen }}
          accessibilityLabel="Mostrar ou ocultar filtros de prova"
          style={[
            styles.toolbarChip,
            {
              backgroundColor: examFocus !== 'ALL' || filtersOpen ? palette.primarySoft : palette.surface,
              borderColor: examFocus !== 'ALL' || filtersOpen ? palette.primary : palette.border,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: '800',
              color: examFocus !== 'ALL' || filtersOpen ? palette.primaryDark : palette.text,
            }}
          >
            Filtros{examFocus !== 'ALL' ? `: ${examFocus}` : ''} ({nodes.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/glossary')}
          accessibilityRole="button"
          accessibilityLabel="Abrir dossiê e glossário histórico"
          style={[styles.toolbarChip, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.toolbarChipText, { color: palette.text }]}>Glossário</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/sections')}
          accessibilityRole="button"
          accessibilityLabel="Abrir mapa de seções e BNCC"
          style={[styles.toolbarChip, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.toolbarChipText, { color: palette.text }]}>Seções BNCC</Text>
        </Pressable>
      </View>

      {filtersOpen && (
        <View accessibilityRole="radiogroup" accessibilityLabel="Foco de prova" style={styles.filterRow}>
          {EXAM_FILTERS.map((f) => {
            const active = examFocus === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setExamFocus(f.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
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
        </View>
      )}

      {/* UX-01: Daily Archive collapsed to 1 concise row by default */}
      {archiveToday && !archiveExpanded && (
        <Pressable
          onPress={() => setArchiveExpanded(true)}
          accessibilityRole="button"
          accessibilityLabel={`Abrir Arquivo do Dia: ${archiveToday.card.title}`}
          style={[
            styles.archiveCompact,
            { backgroundColor: palette.surface, borderColor: palette.researchBorder },
          ]}
        >
          <Text numberOfLines={1} style={[styles.archiveCompactText, { color: palette.text }]}>
            <Text style={{ color: palette.researchAccent, fontWeight: '900' }}>Arquivo do Dia</Text>
            {' • '}
            {archiveToday.answered ? 'Respondido ✓' : '+5 XP'}
            {' • '}
            {archiveToday.card.title}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '800', color: palette.researchAccent }}>
            {archiveToday.answered ? 'Rever →' : 'Responder →'}
          </Text>
        </Pressable>
      )}

      {archiveToday && archiveExpanded && (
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
            <Pressable
              onPress={() => setArchiveExpanded(false)}
              accessibilityRole="button"
              accessibilityLabel="Recolher Arquivo do Dia"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: palette.textMuted }}>
                Recolher ✕
              </Text>
            </Pressable>
          </View>
          <Text style={[styles.archiveTitle, { color: palette.text }]}>{archiveToday.card.title}</Text>
          <Text style={[styles.archiveBadge, { color: palette.textMuted }]}>
            {archiveToday.card.sourceRefId}
            {archiveToday.card.abstractOnly ? ' • Síntese editorial' : ''}
          </Text>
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

      {feedbackMsg ? (
        <View style={[styles.feedbackBox, { backgroundColor: palette.warningSoft, borderColor: palette.warning }]}>
          <Text style={[styles.feedbackText, { color: palette.warning }]}>{feedbackMsg}</Text>
        </View>
      ) : null}

      <PathTree
        sections={sections}
        nodes={nodes}
        onSelectNode={(n) => launchNode(n, false)}
        onStartLegendary={(n) => launchNode(n, true)}
        onOpenPortal={(dossierId) => router.push(`/research/${dossierId}` as never)}
        onJumpToUnit={handleJumpToUnit}
      />

      <SimulatedAdBanner slot="TREE" />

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
  continueCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  continueInfo: { flex: 1, gap: 2, minWidth: 0 },
  continueEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  continueTitle: { fontSize: 15, fontWeight: '800' },
  continueBtn: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 40,
    justifyContent: 'center',
  },
  continueBtnText: { fontSize: 13, fontWeight: '800' },
  compactToolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  toolbarChip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  toolbarChipText: { fontSize: 12, fontWeight: '700' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  filterChip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  archiveCompact: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  archiveCompactText: { flex: 1, fontSize: 12, fontWeight: '700' },
  archiveCard: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 6 },
  archiveHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  archiveEyebrow: { fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  archiveBadge: { fontSize: 11, fontWeight: '600' },
  archiveTitle: { fontSize: 15, fontWeight: '800' },
  archiveText: { fontSize: 13, lineHeight: 18 },
  archiveQ: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  archiveOpts: { gap: 6, marginTop: 2 },
  archiveOptBtn: { borderWidth: 1.5, borderRadius: 10, padding: 10, minHeight: 42, justifyContent: 'center' },
  archiveOptText: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  archiveFeedback: { fontSize: 12, fontWeight: '700', lineHeight: 17 },
  feedbackBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  feedbackText: { fontSize: 13, fontWeight: '700' },
});
