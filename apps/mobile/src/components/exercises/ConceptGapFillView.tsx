import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type GapFillChallenge = Extract<ChallengeDefinition, { challengeType: 'CONCEPT_GAP_FILL' }>;

interface Props {
  challenge: GapFillChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

export const ConceptGapFillView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const gaps = challenge.payload.gaps;
  const [answers, setAnswers] = useState<string[]>(() => gaps.map(() => ''));
  const [activeGapIdx, setActiveGapIdx] = useState(0);
  const [typingMode, setTypingMode] = useState(false);

  useEffect(() => {
    setAnswers(challenge.payload.gaps.map(() => ''));
    setActiveGapIdx(0);
    setTypingMode(false);
  }, [challenge.id, challenge.indicatorType, challenge.payload.gaps]);

  const setGapAnswer = (idx: number, val: string) => {
    setAnswers((prev) => prev.map((a, i) => (i === idx ? val : a)));
  };

  const handleSelectChip = (word: string) => {
    setGapAnswer(activeGapIdx, word);
    const nextEmpty = answers.findIndex((a, i) => i !== activeGapIdx && !a.trim());
    if (nextEmpty !== -1) {
      setActiveGapIdx(nextEmpty);
    }
  };

  const allFilled = answers.every((a) => a.trim().length > 0);
  const currentGap = gaps[activeGapIdx];

  return (
    <View style={styles.root}>
      <View style={styles.topRow}>
        <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>
        {challenge.payload.allowTextInput && (
          <Pressable
            disabled={disabled}
            onPress={() => setTypingMode((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={typingMode ? 'Usar banco de fichas' : 'Alternar para digitação livre'}
            style={[styles.modeToggle, { borderColor: palette.info, backgroundColor: palette.infoSoft }]}
          >
            <Text style={[styles.modeToggleText, { color: palette.info }]}>
              {typingMode ? 'Usar fichas' : 'Digitar'}
            </Text>
          </Pressable>
        )}
      </View>

      <View
        style={[
          styles.sentenceBox,
          { backgroundColor: palette.surface, borderColor: palette.borderStrong },
        ]}
      >
        <Text style={[styles.sentenceText, { color: palette.text }]}>
          {challenge.payload.textParts.map((part, idx) => {
            const gapVal = answers[idx];
            const hasGap = idx < gaps.length;
            return (
              <React.Fragment key={idx}>
                {part}
                {hasGap ? (
                  <Text
                    onPress={() => setActiveGapIdx(idx)}
                    style={[
                      styles.inlineGap,
                      {
                        backgroundColor:
                          activeGapIdx === idx ? palette.accentSoft : palette.primarySoft,
                        color: activeGapIdx === idx ? palette.accent : palette.primaryDark,
                      },
                    ]}
                  >
                    {gapVal?.trim() ? ` [${gapVal}] ` : ` [Lacuna ${idx + 1}] `}
                  </Text>
                ) : null}
              </React.Fragment>
            );
          })}
        </Text>
      </View>

      {gaps.length > 1 && (
        <View style={styles.gapSelectorRow}>
          {gaps.map((g, idx) => (
            <Pressable
              key={g.id}
              onPress={() => setActiveGapIdx(idx)}
              accessibilityRole="button"
              accessibilityLabel={`Selecionar lacuna ${idx + 1}`}
              style={[
                styles.gapTab,
                {
                  backgroundColor: activeGapIdx === idx ? palette.accent : palette.surfaceMuted,
                },
              ]}
            >
              <Text
                style={[
                  styles.gapTabText,
                  { color: activeGapIdx === idx ? palette.accentContrast : palette.textSecondary },
                ]}
              >
                Lacuna {idx + 1}: {answers[idx]?.trim() ? answers[idx] : 'vazia'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {typingMode && challenge.payload.allowTextInput ? (
        <View style={styles.inputWrap}>
          <Text style={[styles.inputLabel, { color: palette.textSecondary }]}>
            Digite a resposta para a Lacuna {activeGapIdx + 1}:
          </Text>
          <TextInput
            editable={!disabled}
            value={answers[activeGapIdx] ?? ''}
            onChangeText={(txt) => setGapAnswer(activeGapIdx, txt)}
            placeholder="Digite o termo histórico ou data (dd/mm/aaaa)"
            placeholderTextColor={palette.textMuted}
            accessibilityLabel={`Campo de texto para lacuna ${activeGapIdx + 1}`}
            style={[
              styles.textInput,
              {
                backgroundColor: palette.surface,
                borderColor: palette.primary,
                color: palette.text,
              },
            ]}
          />
        </View>
      ) : currentGap ? (
        <View style={styles.bankWrap}>
          <Text style={[styles.inputLabel, { color: palette.textSecondary }]}>
            Escolha uma ficha para a Lacuna {activeGapIdx + 1}:
          </Text>
          <View style={styles.chipsGrid}>
            {currentGap.wordBankOptions.map((opt) => {
              const selected = answers[activeGapIdx] === opt;
              return (
                <Pressable
                  key={opt}
                  disabled={disabled}
                  onPress={() => handleSelectChip(opt)}
                  accessibilityRole="button"
                  accessibilityLabel={`Ficha ${opt}`}
                  style={[
                    styles.wordChip,
                    {
                      backgroundColor: selected ? palette.primary : palette.surface,
                      borderColor: selected ? palette.primaryDark : palette.borderStrong,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.wordChipText,
                      { color: selected ? palette.primaryContrast : palette.text },
                    ]}
                  >
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <Pressable
        disabled={disabled || !allFilled}
        onPress={() => onSubmit({ challengeType: 'CONCEPT_GAP_FILL', answers })}
        accessibilityRole="button"
        accessibilityLabel="Verificar preenchimento das lacunas"
        style={[
          styles.submitBtn,
          { backgroundColor: allFilled && !disabled ? palette.primary : palette.surfaceMuted },
        ]}
      >
        <Text
          style={[
            styles.submitBtnText,
            { color: allFilled && !disabled ? palette.primaryContrast : palette.textMuted },
          ]}
        >
          Verificar lacunas
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 14 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  prompt: { flex: 1, fontSize: 18, fontWeight: '800', lineHeight: 25 },
  modeToggle: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  modeToggleText: { fontSize: 12, fontWeight: '700' },
  sentenceBox: { borderWidth: 1.5, borderRadius: 16, padding: 14 },
  sentenceText: { fontSize: 16, lineHeight: 26 },
  inlineGap: { fontWeight: '800', borderRadius: 6 },
  gapSelectorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gapTab: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  gapTabText: { fontSize: 12, fontWeight: '700' },
  inputWrap: { gap: 6 },
  inputLabel: { fontSize: 13, fontWeight: '700' },
  textInput: {
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  bankWrap: { gap: 8 },
  chipsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wordChip: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  wordChipText: { fontSize: 14, fontWeight: '700' },
  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { fontSize: 15, fontWeight: '800' },
});
