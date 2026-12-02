import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { ChallengeDefinition } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';
import { MascotJandaia } from '../MascotJandaia';

interface SourceExplainModalProps {
  visible: boolean;
  challenge: ChallengeDefinition | null;
  onClose: () => void;
}

/**
 * Modal "Por que a fonte diz isso?" (destaque do plano fictício Pesquisador + rigor historiográfico).
 */
export const SourceExplainModal: React.FC<SourceExplainModalProps> = ({
  visible,
  challenge,
  onClose,
}) => {
  const router = useRouter();
  const { entitlements, palette } = useAppStore();

  if (!challenge) return null;
  const hasPesquisador = Boolean(entitlements?.hasPesquisador);
  const exp = challenge.explanation;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
          ]}
        >
          <View style={styles.topRow}>
            <Text style={[styles.heading, { color: palette.text }]}>
              Por que a fonte diz isso?
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar explicação da fonte"
            >
              <Text style={[styles.closeLabel, { color: palette.primary }]}>Fechar</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <MascotJandaia
              expression="thinking"
              claimBadge={challenge.claimId}
              bnccBadge={challenge.bnccCode}
              speechTitle={
                hasPesquisador
                  ? 'Análise Documental — Modo Pesquisador'
                  : 'Prévia Educativa — Dossiê de Evidências'
              }
              speechText={exp.whySourceSaysThis}
            />

            {(challenge.abstractOnly || challenge.singleSource) && (
              <View style={styles.flagsRow}>
                {challenge.abstractOnly && (
                  <View style={[styles.flagChip, { backgroundColor: palette.warningSoft }]}>
                    <Text style={[styles.flagText, { color: palette.warning }]}>
                      ABSTRACT-ONLY: análise via resumo curado
                    </Text>
                  </View>
                )}
                {challenge.singleSource && (
                  <View style={[styles.flagChip, { backgroundColor: palette.infoSoft }]}>
                    <Text style={[styles.flagText, { color: palette.info }]}>
                      SINGLE-SOURCE: apoiado em 1 fonte principal
                    </Text>
                  </View>
                )}
              </View>
            )}

            <View style={[styles.block, { backgroundColor: palette.surfaceMuted }]}>
              <Text style={[styles.blockTitle, { color: palette.text }]}>Fato Documentado</Text>
              <Text style={[styles.blockBody, { color: palette.textSecondary }]}>
                {exp.historicalFact}
              </Text>
            </View>

            {exp.controversyNote ? (
              <View style={[styles.block, { backgroundColor: palette.accentSoft }]}>
                <Text style={[styles.blockTitle, { color: palette.accent }]}>
                  Controvérsia Historiográfica
                </Text>
                <Text style={[styles.blockBody, { color: palette.text }]}>
                  {hasPesquisador
                    ? exp.controversyNote
                    : `${exp.controversyNote} (Desbloqueie o modo completo no plano fictício Pesquisador.)`}
                </Text>
              </View>
            ) : null}

            {exp.sensitiveTopicNote ? (
              <View style={[styles.block, { backgroundColor: palette.infoSoft }]}>
                <Text style={[styles.blockTitle, { color: palette.info }]}>
                  Abordagem Ética de Tema Sensível
                </Text>
                <Text style={[styles.blockBody, { color: palette.textSecondary }]}>
                  {exp.sensitiveTopicNote}
                </Text>
              </View>
            ) : null}

            {exp.institutionCredit ? (
              <Text style={[styles.credit, { color: palette.textMuted }]}>
                Acervo e referência institucional: {exp.institutionCredit}
              </Text>
            ) : null}
          </ScrollView>

          <View style={styles.footerRow}>
            <Pressable
              onPress={() => {
                onClose();
                router.push('/glossary');
              }}
              accessibilityRole="button"
              accessibilityLabel="Abrir Dossiê Completo de Fontes"
              style={[styles.secondaryBtn, { borderColor: palette.primary }]}
            >
              <Text style={[styles.secondaryBtnText, { color: palette.primary }]}>
                Abrir Dossiê Completo
              </Text>
            </Pressable>

            {!hasPesquisador ? (
              <Pressable
                onPress={() => {
                  onClose();
                  router.push('/plans');
                }}
                accessibilityRole="button"
                accessibilityLabel="Ver plano Pesquisador simulado"
                style={[styles.primaryBtn, { backgroundColor: palette.gold }]}
              >
                <Text style={[styles.primaryBtnText, { color: palette.goldContrast }]}>
                  Plano Pesquisador
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 23, 20, 0.68)',
    justifyContent: 'flex-end',
  },
  card: {
    maxHeight: '85%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1.5,
    padding: 18,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heading: {
    fontSize: 18,
    fontWeight: '800',
  },
  closeLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  scroll: {
    maxHeight: 420,
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 8,
  },
  flagsRow: {
    gap: 6,
  },
  flagChip: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  flagText: {
    fontSize: 12,
    fontWeight: '700',
  },
  block: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  blockTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  blockBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  credit: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
