import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';
import { AppIcon } from '../ui/AppIcon';

type ChronologyChallenge = Extract<ChallengeDefinition, { challengeType: 'CHRONOLOGY_ORDER' }>;

interface Props {
  challenge: ChronologyChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

function deterministicShuffle<T extends { id: string }>(
  items: T[],
  expectedIds: string[],
): T[] {
  const reversed = [...items].reverse();
  if (reversed.length >= 2 && reversed.every((it, idx) => it.id === expectedIds[idx])) {
    const swapped = [...reversed];
    const first = swapped[0]!;
    swapped[0] = swapped[1]!;
    swapped[1] = first;
    return swapped;
  }
  if (items.length >= 2 && items.every((it, idx) => it.id === expectedIds[idx])) {
    return reversed;
  }
  return [...items];
}

export const ChronologyOrderView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const [orderedItems, setOrderedItems] = useState(() =>
    deterministicShuffle(challenge.payload.items, challenge.payload.expectedOrderIds),
  );

  useEffect(() => {
    setOrderedItems(
      deterministicShuffle(challenge.payload.items, challenge.payload.expectedOrderIds),
    );
  }, [challenge.id, challenge.indicatorType, challenge.payload.items, challenge.payload.expectedOrderIds]);

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= orderedItems.length) return;
    const next = [...orderedItems];
    const current = next[index]!;
    next[index] = next[target]!;
    next[target] = current;
    setOrderedItems(next);
  };

  return (
    <View style={styles.root}>
      <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>
      <Text style={[styles.hint, { color: palette.textMuted }]}>
        Ordene do marco mais antigo (1º) ao mais recente usando as setas.
      </Text>

      <View style={styles.list}>
        {orderedItems.map((item, idx) => (
          <View
            key={item.id}
            style={[
              styles.rowCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={[styles.orderBadge, { backgroundColor: palette.primarySoft }]}>
              <Text style={[styles.orderNum, { color: palette.primaryDark }]}>{idx + 1}º</Text>
            </View>

            <View style={styles.rowBody}>
              <Text style={[styles.itemLabel, { color: palette.text }]}>{item.label}</Text>
              <Text style={[styles.itemDate, { color: palette.accent }]}>Marco: {item.dateBr}</Text>
            </View>

            <View style={styles.arrows}>
              <Pressable
                disabled={disabled || idx === 0}
                onPress={() => moveItem(idx, -1)}
                accessibilityRole="button"
                accessibilityLabel={`Mover ${item.label} para cima`}
                style={[
                  styles.arrowBtn,
                  {
                    backgroundColor: idx === 0 ? palette.surfaceMuted : palette.infoSoft,
                    opacity: idx === 0 ? 0.45 : 1,
                  },
                ]}
              >
                <AppIcon name="arrow-up" size={16} color={palette.info} />
              </Pressable>

              <Pressable
                disabled={disabled || idx === orderedItems.length - 1}
                onPress={() => moveItem(idx, 1)}
                accessibilityRole="button"
                accessibilityLabel={`Mover ${item.label} para baixo`}
                style={[
                  styles.arrowBtn,
                  {
                    backgroundColor:
                      idx === orderedItems.length - 1 ? palette.surfaceMuted : palette.infoSoft,
                    opacity: idx === orderedItems.length - 1 ? 0.45 : 1,
                  },
                ]}
              >
                <AppIcon name="arrow-down" size={16} color={palette.info} />
              </Pressable>
            </View>
          </View>
        ))}
      </View>

      <Pressable
        disabled={disabled}
        onPress={() =>
          onSubmit({
            challengeType: 'CHRONOLOGY_ORDER',
            submittedIds: orderedItems.map((i) => i.id),
          })
        }
        accessibilityRole="button"
        accessibilityLabel="Confirmar ordem cronológica"
        style={[
          styles.submitBtn,
          { backgroundColor: disabled ? palette.surfaceMuted : palette.primary },
        ]}
      >
        <Text
          style={[
            styles.submitBtnText,
            { color: disabled ? palette.textMuted : palette.primaryContrast },
          ]}
        >
          Confirmar cronologia
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 14 },
  prompt: { fontSize: 18, fontWeight: '800', lineHeight: 25 },
  hint: { fontSize: 13 },
  list: { gap: 10 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
  },
  orderBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderNum: { fontSize: 13, fontWeight: '800' },
  rowBody: { flex: 1, gap: 2 },
  itemLabel: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  itemDate: { fontSize: 12, fontWeight: '700' },
  arrows: { flexDirection: 'row', gap: 6 },
  arrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { fontSize: 15, fontWeight: '800' },
});
