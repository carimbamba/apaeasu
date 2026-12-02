import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type TermMatchChallenge = Extract<ChallengeDefinition, { challengeType: 'TERM_MATCH' }>;

interface Props {
  challenge: TermMatchChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

const PAIR_COLORS = ['#167956', '#1C5D99', '#D96B1B', '#7B4FA3', '#B57B00'];

export const TermMatchView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});

  useEffect(() => {
    setSelectedLeftId(null);
    setMatches({});
  }, [challenge.id, challenge.indicatorType]);

  const rightDefinitions = useMemo(() => {
    const arr = [...challenge.payload.pairs];
    // Deterministic rotation so definitions don't sit straight across from their terms
    if (arr.length > 1) {
      const first = arr.shift()!;
      arr.push(first);
    }
    return arr;
  }, [challenge.payload.pairs]);

  const handleSelectRight = (rightId: string) => {
    if (!selectedLeftId) return;
    setMatches((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v !== rightId) {
          next[k] = v;
        }
      }
      next[selectedLeftId] = rightId;
      return next;
    });
    setSelectedLeftId(null);
  };

  const allPaired = challenge.payload.pairs.every((p) => Boolean(matches[p.id]));

  const getPairIndexForLeft = (leftId: string) =>
    challenge.payload.pairs.findIndex((p) => p.id === leftId);

  const getMatchedLeftForRight = (rightId: string): string | null => {
    for (const [leftId, mappedRight] of Object.entries(matches)) {
      if (mappedRight === rightId) return leftId;
    }
    return null;
  };

  return (
    <View style={styles.root}>
      <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>
      <Text style={[styles.hint, { color: palette.textMuted }]}>
        Toque primeiro em um termo à esquerda e depois na definição correspondente à direita.
      </Text>

      <View style={styles.columns}>
        <View style={styles.col}>
          <Text style={[styles.colHeader, { color: palette.textSecondary }]}>Termos</Text>
          {challenge.payload.pairs.map((pair, idx) => {
            const isSelected = selectedLeftId === pair.id;
            const isMatched = Boolean(matches[pair.id]);
            const pairColor = PAIR_COLORS[idx % PAIR_COLORS.length]!;
            return (
              <Pressable
                key={pair.id}
                disabled={disabled}
                onPress={() => {
                  if (isMatched && !isSelected) {
                    const copy = { ...matches };
                    delete copy[pair.id];
                    setMatches(copy);
                  }
                  setSelectedLeftId(isSelected ? null : pair.id);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Termo ${idx + 1}: ${pair.term}`}
                style={[
                  styles.itemCard,
                  {
                    backgroundColor: isSelected
                      ? palette.primarySoft
                      : isMatched
                        ? palette.surfaceMuted
                        : palette.surface,
                    borderColor: isSelected ? palette.primary : isMatched ? pairColor : palette.border,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: pairColor }]} />
                <Text style={[styles.termText, { color: palette.text }]}>{pair.term}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.col}>
          <Text style={[styles.colHeader, { color: palette.textSecondary }]}>Definições</Text>
          {rightDefinitions.map((pair) => {
            const matchedLeft = getMatchedLeftForRight(pair.id);
            const leftIdx = matchedLeft ? getPairIndexForLeft(matchedLeft) : -1;
            const pairColor = leftIdx >= 0 ? PAIR_COLORS[leftIdx % PAIR_COLORS.length]! : palette.border;
            return (
              <Pressable
                key={pair.id}
                disabled={disabled}
                onPress={() => handleSelectRight(pair.id)}
                accessibilityRole="button"
                accessibilityLabel={`Definição: ${pair.definition}`}
                style={[
                  styles.itemCard,
                  {
                    backgroundColor: matchedLeft ? palette.surfaceMuted : palette.surface,
                    borderColor: matchedLeft ? pairColor : selectedLeftId ? palette.info : palette.border,
                  },
                ]}
              >
                {matchedLeft ? <View style={[styles.dot, { backgroundColor: pairColor }]} /> : null}
                <Text style={[styles.defText, { color: palette.text }]}>{pair.definition}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        disabled={disabled || !allPaired}
        onPress={() => onSubmit({ challengeType: 'TERM_MATCH', matches })}
        accessibilityRole="button"
        accessibilityLabel="Confirmar associações"
        style={[
          styles.submitBtn,
          { backgroundColor: allPaired && !disabled ? palette.primary : palette.surfaceMuted },
        ]}
      >
        <Text
          style={[
            styles.submitBtnText,
            { color: allPaired && !disabled ? palette.primaryContrast : palette.textMuted },
          ]}
        >
          Verificar associações ({Object.keys(matches).length}/{challenge.payload.pairs.length})
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 14 },
  prompt: { fontSize: 18, fontWeight: '800', lineHeight: 25 },
  hint: { fontSize: 13 },
  columns: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 8 },
  colHeader: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderRadius: 12,
    padding: 10,
    minHeight: 54,
  },
  dot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  termText: { flex: 1, fontSize: 13, fontWeight: '700' },
  defText: { flex: 1, fontSize: 12, lineHeight: 17 },
  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { fontSize: 15, fontWeight: '800' },
});
