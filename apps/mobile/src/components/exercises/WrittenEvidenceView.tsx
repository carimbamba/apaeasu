import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type WrittenChallenge = Extract<
  ChallengeDefinition,
  { challengeType: 'EVIDENCE_WRITTEN_RESPONSE' }
>;

interface Props {
  challenge: WrittenChallenge;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

export const WrittenEvidenceView: React.FC<Props> = ({ challenge, disabled, onSubmit }) => {
  const { palette } = useAppStore();
  const [responseText, setResponseText] = useState('');
  const [showEvidence, setShowEvidence] = useState(true);

  useEffect(() => {
    setResponseText('');
  }, [challenge.id, challenge.indicatorType]);

  const p = challenge.payload;
  const trimmedLen = responseText.trim().length;
  const ready = trimmedLen >= p.minLength;

  const appendBlock = (block: string) => {
    setResponseText((prev) => {
      const base = prev.trim();
      return base ? `${base} ${block}` : block;
    });
  };

  return (
    <View style={styles.root}>
      <Text style={[styles.prompt, { color: palette.text }]}>{challenge.prompt}</Text>
      <Text style={[styles.guiding, { color: palette.textSecondary }]}>{p.guidingPrompt}</Text>

      {p.focusedHint ? (
        <View style={[styles.hintBox, { backgroundColor: palette.accentSoft, borderColor: palette.accent }]}>
          <Text style={[styles.hintText, { color: palette.accent }]}>
            Dica de retomada: {p.focusedHint}
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => setShowEvidence((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={showEvidence ? 'Ocultar banco de evidências' : 'Exibir banco de evidências'}
        style={[styles.toggleBtn, { backgroundColor: palette.infoSoft }]}
      >
        <Text style={[styles.toggleText, { color: palette.info }]}>
          {showEvidence ? 'Ocultar banco de evidências' : 'Mostrar banco de evidências'} ({p.evidenceBank.length})
        </Text>
      </Pressable>

      {showEvidence && (
        <View style={styles.evidenceList}>
          {p.evidenceBank.map((ev) => (
            <View
              key={ev.id}
              style={[
                styles.evidenceCard,
                { backgroundColor: palette.bgSecondary, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.evidenceSource, { color: palette.primary }]}>
                {ev.sourceOrClaim}
              </Text>
              <Text style={[styles.evidenceExcerpt, { color: palette.text }]}>{ev.excerpt}</Text>
            </View>
          ))}
        </View>
      )}

      {p.suggestedStructuredBlocks.length > 0 && (
        <View style={styles.blocksWrap}>
          <Text style={[styles.blocksLabel, { color: palette.textSecondary }]}>
            Blocos estruturados (toque para inserir na resposta):
          </Text>
          <View style={styles.chipsRow}>
            {p.suggestedStructuredBlocks.map((block, idx) => (
              <Pressable
                key={idx}
                disabled={disabled}
                onPress={() => appendBlock(block)}
                accessibilityRole="button"
                accessibilityLabel={`Inserir bloco: ${block}`}
                style={[styles.blockChip, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}
              >
                <Text style={[styles.blockChipText, { color: palette.text }]}>{block}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <TextInput
        editable={!disabled}
        multiline
        numberOfLines={4}
        value={responseText}
        onChangeText={setResponseText}
        placeholder="Redija sua argumentação histórica citando as evidências acima..."
        placeholderTextColor={palette.textMuted}
        accessibilityLabel="Resposta escrita baseada em evidências"
        style={[
          styles.textarea,
          {
            backgroundColor: palette.surface,
            borderColor: palette.borderStrong,
            color: palette.text,
          },
        ]}
      />

      <Text style={[styles.counter, { color: ready ? palette.success : palette.textMuted }]}>
        {trimmedLen}/{p.minLength} caracteres mínimos • Eixos esperados:{' '}
        {p.requiredConceptGroups.map((g) => g.label).join(', ')}
      </Text>

      <Pressable
        disabled={disabled || !ready}
        onPress={() =>
          onSubmit({
            challengeType: 'EVIDENCE_WRITTEN_RESPONSE',
            responseText,
          })
        }
        accessibilityRole="button"
        accessibilityLabel="Enviar resposta argumentativa"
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
          Avaliar argumentação
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 12 },
  prompt: { fontSize: 18, fontWeight: '800', lineHeight: 25 },
  guiding: { fontSize: 14, lineHeight: 20 },
  hintBox: { borderWidth: 1, borderRadius: 10, padding: 10 },
  hintText: { fontSize: 13, fontWeight: '700' },
  toggleBtn: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  toggleText: { fontSize: 12, fontWeight: '700' },
  evidenceList: { gap: 8 },
  evidenceCard: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 },
  evidenceSource: { fontSize: 12, fontWeight: '800' },
  evidenceExcerpt: { fontSize: 13, lineHeight: 18 },
  blocksWrap: { gap: 6 },
  blocksLabel: { fontSize: 12, fontWeight: '700' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  blockChip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  blockChipText: { fontSize: 12 },
  textarea: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    minHeight: 110,
    textAlignVertical: 'top',
    fontSize: 14,
    lineHeight: 20,
  },
  counter: { fontSize: 12, fontWeight: '600' },
  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { fontSize: 15, fontWeight: '800' },
});
