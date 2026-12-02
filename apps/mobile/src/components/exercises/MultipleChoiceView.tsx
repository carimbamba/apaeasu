import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type MultipleChoiceChallenge = Extract<
  ChallengeDefinition,
  { challengeType: 'MULTIPLE_CHOICE_CONCEPT' }
>;

interface Props {
  challenge: MultipleChoiceChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

export const MultipleChoiceView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId(null);
  }, [challenge.id, challenge.indicatorType]);

  return (
    <View style={styles.root}>
      <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>

      <View style={styles.optionsList}>
        {challenge.payload.options.map((opt, idx) => {
          const isSelected = selectedId === opt.id;
          return (
            <Pressable
              key={opt.id}
              disabled={disabled}
              onPress={() => setSelectedId(opt.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected, disabled }}
              accessibilityLabel={`Alternativa ${OPTION_LETTERS[idx] ?? idx + 1}: ${opt.text}`}
              style={[
                styles.optionCard,
                {
                  backgroundColor: isSelected ? palette.primarySoft : palette.surface,
                  borderColor: isSelected ? palette.primary : palette.border,
                },
              ]}
            >
              <View
                style={[
                  styles.letterBadge,
                  {
                    backgroundColor: isSelected ? palette.primary : palette.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.letterText,
                    { color: isSelected ? palette.primaryContrast : palette.textSecondary },
                  ]}
                >
                  {OPTION_LETTERS[idx] ?? String(idx + 1)}
                </Text>
              </View>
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
              challengeType: 'MULTIPLE_CHOICE_CONCEPT',
              selectedOptionId: selectedId,
            });
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Verificar resposta"
        style={[
          styles.submitBtn,
          {
            backgroundColor: selectedId && !disabled ? palette.primary : palette.surfaceMuted,
          },
        ]}
      >
        <Text
          style={[
            styles.submitBtnText,
            { color: selectedId && !disabled ? palette.primaryContrast : palette.textMuted },
          ]}
        >
          Verificar resposta
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: 16,
  },
  prompt: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 25,
  },
  optionsList: {
    gap: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 2,
    borderRadius: 14,
    padding: 13,
  },
  letterBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  letterText: {
    fontSize: 13,
    fontWeight: '800',
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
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
