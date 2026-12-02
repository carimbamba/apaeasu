import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type HistoriographyChallenge = Extract<
  ChallengeDefinition,
  { challengeType: 'HISTORIOGRAPHY_COMPARE' }
>;

interface Props {
  challenge: HistoriographyChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

export const HistoriographyView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const [assignments, setAssignments] = useState<Record<string, string>>({});

  useEffect(() => {
    setAssignments({});
  }, [challenge.id, challenge.indicatorType]);

  const p = challenge.payload;
  const allAssigned = p.statements.every((st) => Boolean(assignments[st.id]));

  return (
    <View style={styles.root}>
      <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>
      <Text style={[styles.topic, { color: palette.primary }]}>Tema em debate: {p.topic}</Text>

      <View style={styles.perspectivesRow}>
        {p.perspectives.map((persp) => (
          <View
            key={persp.id}
            style={[
              styles.perspCard,
              { backgroundColor: palette.bgSecondary, borderColor: palette.borderStrong },
            ]}
          >
            <Text style={[styles.perspLabel, { color: palette.accent }]}>{persp.label}</Text>
            <Text style={[styles.perspAuthor, { color: palette.text }]}>
              {persp.authorOrSource}
            </Text>
            <Text style={[styles.perspSummary, { color: palette.textSecondary }]}>
              {persp.summary}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.statementsList}>
        <Text style={[styles.stepLabel, { color: palette.textSecondary }]}>
          Atribua cada proposição à vertente ou fonte correspondente:
        </Text>
        {p.statements.map((st) => (
          <View
            key={st.id}
            style={[
              styles.statementCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.statementText, { color: palette.text }]}>{st.text}</Text>
            <View style={styles.choiceRow}>
              {p.perspectives.map((persp) => {
                const selected = assignments[st.id] === persp.id;
                return (
                  <Pressable
                    key={persp.id}
                    disabled={disabled}
                    onPress={() =>
                      setAssignments((prev) => ({
                        ...prev,
                        [st.id]: persp.id,
                      }))
                    }
                    accessibilityRole="radio"
                    accessibilityState={{ selected, disabled }}
                    accessibilityLabel={`Atribuir a ${persp.label}`}
                    style={[
                      styles.choiceChip,
                      {
                        backgroundColor: selected ? palette.primary : palette.surfaceMuted,
                        borderColor: selected ? palette.primaryDark : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.choiceChipText,
                        { color: selected ? palette.primaryContrast : palette.text },
                      ]}
                    >
                      {persp.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <Pressable
        disabled={disabled || !allAssigned}
        onPress={() => onSubmit({ challengeType: 'HISTORIOGRAPHY_COMPARE', assignments })}
        accessibilityRole="button"
        accessibilityLabel="Confirmar comparação historiográfica"
        style={[
          styles.submitBtn,
          { backgroundColor: allAssigned && !disabled ? palette.primary : palette.surfaceMuted },
        ]}
      >
        <Text
          style={[
            styles.submitBtnText,
            { color: allAssigned && !disabled ? palette.primaryContrast : palette.textMuted },
          ]}
        >
          Verificar confronto ({Object.keys(assignments).length}/{p.statements.length})
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 14 },
  prompt: { fontSize: 18, fontWeight: '800', lineHeight: 25 },
  topic: { fontSize: 13, fontWeight: '800' },
  perspectivesRow: { gap: 10 },
  perspCard: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 4 },
  perspLabel: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  perspAuthor: { fontSize: 14, fontWeight: '800' },
  perspSummary: { fontSize: 13, lineHeight: 18 },
  statementsList: { gap: 10 },
  stepLabel: { fontSize: 13, fontWeight: '700' },
  statementCard: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 10 },
  statementText: { fontSize: 14, lineHeight: 20 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  choiceChipText: { fontSize: 12, fontWeight: '700' },
  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { fontSize: 15, fontWeight: '800' },
});
