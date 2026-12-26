import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PathNodeWithProgress, PathSection } from '@ape-acu/shared';
import { useAppStore } from '../state/app-store';
import { AppIcon, type AppIconName } from './ui/AppIcon';

interface PathTreeProps {
  sections: PathSection[];
  nodes: PathNodeWithProgress[];
  onSelectNode: (node: PathNodeWithProgress) => void;
  onStartLegendary: (node: PathNodeWithProgress) => void;
  onOpenPortal?: (dossierId: string) => void;
  onJumpToUnit?: (unitIndex: number) => void;
}

const NODE_TYPE_LABEL: Record<PathNodeWithProgress['nodeType'], string> = {
  skill: 'Conceitos',
  primary_source_reading: 'Fonte Primária',
  historiography_debate: 'Historiografia',
  chest: 'Baú de Sementes',
  unit_review: 'Revisão da Unidade',
  unit_test: 'Teste de Unidade',
};

function getNodeIcon(node: PathNodeWithProgress): AppIconName {
  if (node.state === 'locked') return 'lock';
  if (node.state === 'legendary') return 'crown';
  switch (node.nodeType) {
    case 'chest':
      return 'chest';
    case 'primary_source_reading':
      return 'scroll';
    case 'historiography_debate':
      return 'book';
    case 'unit_review':
      return 'target';
    case 'unit_test':
      return 'trophy';
    default:
      return node.state === 'passed' ? 'check' : 'sparkles';
  }
}

export const PathTree: React.FC<PathTreeProps> = ({
  sections,
  nodes,
  onSelectNode,
  onStartLegendary,
  onOpenPortal,
  onJumpToUnit,
}) => {
  const { palette } = useAppStore();

  const unitGroups = React.useMemo(() => {
    const map = new Map<number, { unitTitle: string; section?: PathSection; nodes: PathNodeWithProgress[] }>();
    for (const node of nodes) {
      const existing = map.get(node.unitIndex);
      if (existing) {
        existing.nodes.push(node);
      } else {
        const sec = sections.find((s) => s.unitIndexes.includes(node.unitIndex));
        map.set(node.unitIndex, {
          unitTitle: node.unitTitle,
          section: sec,
          nodes: [node],
        });
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [nodes, sections]);

  const ZIG_ZAG_OFFSETS = [0, -34, -48, -34, 0, 34, 48, 34];

  return (
    <View style={styles.root}>
      {unitGroups.map(([unitIndex, group]) => {
        const passedCount = group.nodes.filter(
          (n) => n.state === 'passed' || n.state === 'legendary',
        ).length;

        return (
          <View key={unitIndex} style={styles.unitSection}>
            <View
              style={[
                styles.unitHeader,
                {
                  backgroundColor: palette.primary,
                  borderColor: palette.primaryDark,
                },
              ]}
            >
              <View style={styles.unitHeaderTop}>
                <Text style={[styles.unitEyebrow, { color: palette.primarySoft }]}>
                  UNIDADE {unitIndex} {group.section ? `• ${group.section.title}` : ''}
                </Text>
                <Text style={[styles.unitProgress, { color: palette.primaryContrast }]}>
                  {passedCount}/{group.nodes.length} nós
                </Text>
              </View>
              <Text style={[styles.unitTitle, { color: palette.primaryContrast }]}>
                {group.unitTitle}
              </Text>
              {group.section ? (
                <Text style={[styles.unitDesc, { color: palette.primarySoft }]}>
                  {group.section.description}
                </Text>
              ) : null}
              {onJumpToUnit && group.nodes.every((n) => n.state === 'locked' || n.state === 'unit_test') && (
                <Pressable
                  onPress={() => onJumpToUnit(unitIndex)}
                  accessibilityRole="button"
                  accessibilityLabel={`Pular voluntariamente para a Unidade ${unitIndex}`}
                  style={[styles.jumpBtn, { backgroundColor: palette.surface }]}
                >
                  <Text style={[styles.jumpBtnText, { color: palette.primaryDark }]}>
                    Salto voluntário: começar Unidade {unitIndex} →
                  </Text>
                </Pressable>
              )}
            </View>

            <View style={styles.nodesTrack}>
              {group.nodes.map((node, idx) => {
                const offset = ZIG_ZAG_OFFSETS[idx % ZIG_ZAG_OFFSETS.length] ?? 0;
                const isLocked = node.state === 'locked';
                const isLegendary = node.state === 'legendary';
                const isPassed = node.state === 'passed';
                const isActive = node.state === 'active';
                const isUnitTest = node.state === 'unit_test' || node.nodeType === 'unit_test';

                const circleBg = isLocked
                  ? palette.surfaceMuted
                  : isLegendary
                    ? palette.gold
                    : isPassed
                      ? palette.primary
                      : isUnitTest
                        ? palette.info
                        : node.nodeType === 'chest'
                          ? palette.goldSoft
                          : palette.accent;

                const circleBorder = isLocked
                  ? palette.border
                  : isLegendary
                    ? palette.goldContrast
                    : isPassed
                      ? palette.primaryDark
                      : isActive
                        ? palette.text
                        : palette.borderStrong;

                const iconColor = isLocked
                  ? palette.textMuted
                  : isLegendary
                    ? palette.goldContrast
                    : isPassed
                      ? palette.primaryContrast
                      : isUnitTest
                        ? palette.infoContrast
                        : node.nodeType === 'chest'
                          ? palette.gold
                          : palette.accentContrast;

                return (
                  <View
                    key={node.id}
                    style={[styles.nodeRow, { transform: [{ translateX: offset }] }]}
                  >
                    {isActive && (
                      <View
                        style={[
                          styles.startTag,
                          { backgroundColor: palette.surface, borderColor: palette.accent },
                        ]}
                      >
                        <Text style={[styles.startTagText, { color: palette.accent }]}>
                          COMEÇAR
                        </Text>
                      </View>
                    )}

                    <Pressable
                      onPress={() => onSelectNode(node)}
                      accessibilityRole="button"
                      accessibilityLabel={`${node.title}, ${NODE_TYPE_LABEL[node.nodeType]}, estado ${node.state}`}
                      style={({ pressed }) => [
                        styles.nodeCircle,
                        {
                          backgroundColor: circleBg,
                          borderColor: circleBorder,
                          opacity: pressed ? 0.85 : isLocked ? 0.72 : 1,
                        },
                      ]}
                    >
                      <AppIcon name={getNodeIcon(node)} size={28} color={iconColor} />
                    </Pressable>

                    <View
                      style={[
                        styles.nodeCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: isActive ? palette.accent : palette.border,
                        },
                      ]}
                    >
                      <View style={styles.nodeMetaRow}>
                        <Text style={[styles.nodeType, { color: palette.primary }]}>
                          {NODE_TYPE_LABEL[node.nodeType]}
                          {node.isCapstoneDossier ? ' • Capítulo-Dossiê' : ''}
                        </Text>
                        <Text style={[styles.nodeSessions, { color: palette.textMuted }]}>
                          {node.nodeType === 'chest'
                            ? `+${node.chestSmtReward ?? 30} SMT`
                            : `${node.finishedSessions}/${node.totalSessions} lições`}
                        </Text>
                      </View>
                      <Text style={[styles.nodeTitle, { color: palette.text }]}>{node.title}</Text>
                      {node.bnccCodes.length > 0 && (
                        <Text style={[styles.nodeBncc, { color: palette.textMuted }]}>
                          BNCC: {node.bnccCodes.slice(0, 3).join(', ')}
                          {node.examTags?.length ? ` • ${node.examTags.join('/')}` : ''}
                        </Text>
                      )}

                      {node.icebergPortal && onOpenPortal && (
                        <Pressable
                          onPress={() => onOpenPortal(node.icebergPortal!.dossierId)}
                          accessibilityRole="button"
                          accessibilityLabel={`Abrir portal de pesquisa ${node.icebergPortal.label}`}
                          style={[
                            styles.portalCard,
                            {
                              backgroundColor: palette.researchAccentSoft,
                              borderColor: palette.researchAccent,
                            },
                          ]}
                        >
                          <Text style={[styles.portalTitle, { color: palette.researchAccent }]}>
                            ↓ {node.icebergPortal.label}
                          </Text>
                          <Text style={[styles.portalText, { color: palette.textSecondary }]}>
                            {node.icebergPortal.questionTeaser}
                          </Text>
                        </Pressable>
                      )}

                      {isPassed && node.nodeType !== 'chest' && (
                        <View style={styles.nodeActions}>
                          <Pressable
                            onPress={() => onSelectNode(node)}
                            accessibilityRole="button"
                            accessibilityLabel={`Revisar ${node.title}`}
                            style={[styles.miniBtn, { backgroundColor: palette.primarySoft }]}
                          >
                            <Text style={[styles.miniBtnText, { color: palette.primaryDark }]}>
                              Revisar (5 XP)
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => onStartLegendary(node)}
                            accessibilityRole="button"
                            accessibilityLabel={`Iniciar desafio Lendário em ${node.title}`}
                            style={[styles.miniBtn, { backgroundColor: palette.goldSoft }]}
                          >
                            <Text style={[styles.miniBtnText, { color: palette.gold }]}>
                              Lendário (40 XP)
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: 24,
  },
  unitSection: {
    gap: 16,
  },
  unitHeader: {
    borderRadius: 16,
    borderBottomWidth: 4,
    padding: 16,
    gap: 4,
  },
  unitHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  unitEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  unitProgress: {
    fontSize: 12,
    fontWeight: '800',
  },
  unitTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  unitDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  nodesTrack: {
    alignItems: 'center',
    gap: 18,
    paddingVertical: 6,
  },
  nodeRow: {
    alignItems: 'center',
    gap: 8,
    maxWidth: 320,
    width: '100%',
  },
  startTag: {
    borderWidth: 2,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  startTagText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  nodeCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeCard: {
    width: '100%',
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  nodeMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nodeType: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  nodeSessions: {
    fontSize: 11,
    fontWeight: '700',
  },
  nodeTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  nodeBncc: {
    fontSize: 12,
  },
  nodeActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  miniBtn: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  jumpBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  jumpBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  portalCard: {
    marginTop: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  portalTitle: {
    fontSize: 11,
    fontWeight: '800',
  },
  portalText: {
    fontSize: 11,
    lineHeight: 15,
  },
});
