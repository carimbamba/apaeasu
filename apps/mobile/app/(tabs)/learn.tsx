import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CEARA_PILOT_COURSE, type PathNodeWithProgress } from '@ape-acu/shared';
import { MascotJandaia } from '../../src/components/MascotJandaia';
import { EmptyHeartsModal } from '../../src/components/modals/EmptyHeartsModal';
import { SimulatedAdBanner } from '../../src/components/modals/SimulatedAdBanner';
import { PathTree } from '../../src/components/PathTree';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { ApiError } from '../../src/services/api-client';
import { useAppStore } from '../../src/state/app-store';

export default function LearnScreen() {
  const router = useRouter();
  const {
    user,
    coursePath,
    startLessonSession,
    refreshPath,
    palette,
  } = useAppStore();
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [emptyHeartsVisible, setEmptyHeartsVisible] = useState(false);
  const [startingNodeId, setStartingNodeId] = useState<string | null>(null);

  const sections = coursePath?.sections ?? CEARA_PILOT_COURSE.sections;
  const nodes = useMemo<PathNodeWithProgress[]>(() => {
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

  const activeNode = nodes.find((n) => n.state === 'active') ?? nodes[0];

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

  return (
    <ScreenShell>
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

      <View style={styles.quickLinks}>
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
  feedbackBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  feedbackText: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
});
