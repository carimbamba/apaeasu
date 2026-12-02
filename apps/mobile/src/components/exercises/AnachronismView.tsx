import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type AnachronismChallenge = Extract<ChallengeDefinition, { challengeType: 'ANACHRONISM_DETECTOR' }>;

interface Props {
  challenge: AnachronismChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

export const AnachronismView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [selectedRefutationId, setSelectedRefutationId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSegmentId(null);
    setSelectedRefutationId(null);
  }, [challenge.id, challenge.indicatorType]);

  const p = challenge.payload;
  const ready = Boolean(selectedSegmentId && selectedRefutationId);

  return (
    <View style={styles.root}>
      <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>

      <View style={[styles.quoteBox, { backgroundColor: palette.warningSoft, borderColor: palette.warning }]}>
        <Text style={[styles.quoteLabel, { color: palette.warning }]}>
          Tese / Afirmação em análise crítica:
        </Text>
        <Text style={[styles.quoteText, { color: palette.text }]}>“{p.flawedStatement}”</Text>
      </View>

      <View style={styles.section}>
        <Text style={[styles.stepTitle, { color: palette.textSecondary }]}>
          1. Qual segmento apresenta mito ou anacronismo?
        </Text>
        {p.segments.map((seg) => {
          const active = selectedSegmentId === seg.id;
          return (
            <Pressable
              key={seg.id}
              disabled={disabled}
              onPress={() => setSelectedSegmentId(seg.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled }}
              accessibilityLabel={`Segmento: ${seg.text}`}
              style={[
                styles.optionCard,
                {
                  backgroundColor: active ? palette.dangerSoft : palette.surface,
                  borderColor: active ? palette.danger : palette.border,
                },
              ]}
            >
              <Text style={[styles.optionText, { color: palette.text }]}>{seg.text}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.section}>
        <Text style={[styles.stepTitle, { color: palette.textSecondary }]}>
          2. Escolha a refutação historiográfica fundamentada:
        </Text>
        {p.refutations.map((ref) => {
          const active = selectedRefutationId === ref.id;
          return (
            <Pressable
              key={ref.id}
              disabled={disabled}
              onPress={() => setSelectedRefutationId(ref.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled }}
              accessibilityLabel={`Refutação: ${ref.text}`}
              style={[
                styles.optionCard,
                {
                  backgroundColor: active ? palette.primarySoft : palette.surface,
                  borderColor: active ? palette.primary : palette.border,
                },
              ]}
            >
              <Text style={[styles.optionText, { color: palette.text }]}>{ref.text}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        disabled={disabled || !ready}
        onPress={() => {
          if (selectedSegmentId && selectedRefutationId) {
            onSubmit({
              challengeType: 'ANACHRONISM_DETECTOR',
              selectedSegmentId,
              selectedRefutationId,
            });
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Desmontar anacronismo"
        style={[
          styles.submitBtn,
          { backgroundColor: ready && !disabled ? palette.primary : palette.surfaceMuted },
        ]}
      >
        <Text
          style={[
            styles.submitBtnText,
            { color: ready && !disabled ? palette.primaryContrast : palette.textMuted },
          ]}
        >
          Verificar análise crítica
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 14 },
  prompt: { fontSize: 18, fontWeight: '800', lineHeight: 25 },
  quoteBox: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 4 },
  quoteLabel: { fontSize: 12, fontWeight: '800' },
  quoteText: { fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  section: { gap: 8 },
  stepTitle: { fontSize: 13, fontWeight: '800' },
  optionCard: { borderWidth: 2, borderRadius: 12, padding: 12 },
  optionText: { fontSize: 14, lineHeight: 20 },
  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { fontSize: 15, fontWeight: '800' },
});
