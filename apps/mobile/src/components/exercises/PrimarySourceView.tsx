import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type PrimarySourceChallenge = Extract<
  ChallengeDefinition,
  { challengeType: 'PRIMARY_SOURCE_ANALYSIS' }
>;

interface Props {
  challenge: PrimarySourceChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

export const PrimarySourceView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedGlossaryTerm, setSelectedGlossaryTerm] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId(null);
    setSelectedGlossaryTerm(null);
  }, [challenge.id, challenge.indicatorType]);

  const p = challenge.payload;
  const activeTerm = p.historicalGlossary.find((g) => g.term === selectedGlossaryTerm);

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.docCard,
          { backgroundColor: palette.bgSecondary, borderColor: palette.borderStrong },
        ]}
      >
        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: palette.primarySoft }]}>
            <Text style={[styles.badgeText, { color: palette.primaryDark }]}>{p.sourceId}</Text>
          </View>
          {p.abstractOnly && (
            <View style={[styles.badge, { backgroundColor: palette.warningSoft }]}>
              <Text style={[styles.badgeText, { color: palette.warning }]}>ABSTRACT-ONLY</Text>
            </View>
          )}
          {p.singleSource && (
            <View style={[styles.badge, { backgroundColor: palette.infoSoft }]}>
              <Text style={[styles.badgeText, { color: palette.info }]}>SINGLE-SOURCE</Text>
            </View>
          )}
        </View>

        <Text style={[styles.docTitle, { color: palette.text }]}>{p.sourceTitle}</Text>
        <Text style={[styles.docMeta, { color: palette.textSecondary }]}>
          {p.author} • {p.dateBr} • {p.supportType}
        </Text>

        <View style={[styles.excerptBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.excerptText, { color: palette.text }]}>
            {p.highlightedExcerpt ?? p.excerpt}
          </Text>
        </View>

        <Text style={[styles.archivalRef, { color: palette.textMuted }]}>
          Referência documental: {p.archivalRef}
        </Text>

        {p.historicalGlossary.length > 0 && (
          <View style={styles.glossaryBox}>
            <Text style={[styles.glossaryLabel, { color: palette.textSecondary }]}>
              Glossário histórico (toque para ler):
            </Text>
            <View style={styles.glossaryChips}>
              {p.historicalGlossary.map((g) => {
                const active = selectedGlossaryTerm === g.term;
                return (
                  <Pressable
                    key={g.term}
                    onPress={() => setSelectedGlossaryTerm(active ? null : g.term)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver significado de ${g.term}`}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.info : palette.surface,
                        borderColor: palette.info,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? palette.infoContrast : palette.info }]}>
                      {g.term}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {activeTerm && (
              <View style={[styles.termDefinition, { backgroundColor: palette.infoSoft }]}>
                <Text style={[styles.termDefinitionText, { color: palette.text }]}>
                  <Text style={{ fontWeight: '800' }}>{activeTerm.term}: </Text>
                  {activeTerm.modernMeaning}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>

      <View style={styles.optionsList}>
        {p.options.map((opt) => {
          const isSelected = selectedId === opt.id;
          return (
            <Pressable
              key={opt.id}
              disabled={disabled}
              onPress={() => setSelectedId(opt.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected, disabled }}
              accessibilityLabel={opt.text}
              style={[
                styles.optionCard,
                {
                  backgroundColor: isSelected ? palette.primarySoft : palette.surface,
                  borderColor: isSelected ? palette.primary : palette.border,
                },
              ]}
            >
              <Text style={[styles.optionText, { color: palette.text }]}>{opt.text}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        disabled={disabled || !selectedId}
        onPress={() => {
          if (selectedId) {
            onSubmit({
              challengeType: 'PRIMARY_SOURCE_ANALYSIS',
              selectedOptionId: selectedId,
            });
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Verificar leitura da fonte"
        style={[
          styles.submitBtn,
          { backgroundColor: selectedId && !disabled ? palette.primary : palette.surfaceMuted },
        ]}
      >
        <Text
          style={[
            styles.submitBtnText,
            { color: selectedId && !disabled ? palette.primaryContrast : palette.textMuted },
          ]}
        >
          Verificar leitura da fonte
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 14 },
  docCard: {
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  docTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  docMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  excerptBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  excerptText: {
    fontSize: 14,
    lineHeight: 21,
    fontStyle: 'italic',
  },
  archivalRef: {
    fontSize: 11,
  },
  glossaryBox: {
    gap: 6,
    marginTop: 4,
  },
  glossaryLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  glossaryChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  termDefinition: {
    borderRadius: 8,
    padding: 9,
  },
  termDefinitionText: {
    fontSize: 12,
    lineHeight: 18,
  },
  prompt: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 24,
  },
  optionsList: { gap: 9 },
  optionCard: {
    borderWidth: 2,
    borderRadius: 14,
    padding: 13,
  },
  optionText: {
    fontSize: 14,
    lineHeight: 20,
  },
  submitBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
