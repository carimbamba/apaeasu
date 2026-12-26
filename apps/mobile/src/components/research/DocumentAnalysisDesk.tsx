import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type {
  DossierEvaluationResult,
  DossierSubmissionRequest,
  JandaiaVoiceMode,
  ResearchDossier,
} from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

interface DocumentAnalysisDeskProps {
  dossier: ResearchDossier;
  initialVoiceMode: JandaiaVoiceMode;
  lastEvaluation: DossierEvaluationResult | null;
  submitting: boolean;
  onSubmit: (submission: DossierSubmissionRequest) => Promise<void>;
}

type MobilePane = 'doc1' | 'doc2' | 'notebook';

export const DocumentAnalysisDesk: React.FC<DocumentAnalysisDeskProps> = ({
  dossier,
  initialVoiceMode,
  lastEvaluation,
  submitting,
  onSubmit,
}) => {
  const { width } = useWindowDimensions();
  const { palette } = useAppStore();
  const isSplitDesktop = width >= 880;

  const [mobilePane, setMobilePane] = useState<MobilePane>('doc1');
  const [activeDocIdx, setActiveDocIdx] = useState<0 | 1>(0);
  const [selectedGlossaryTerm, setSelectedGlossaryTerm] = useState<string | null>(null);

  const [selectedOptionStep1, setSelectedOptionStep1] = useState('');
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<string[]>([]);
  const [selectedOptionStep3, setSelectedOptionStep3] = useState('');
  const [opinionText, setOpinionText] = useState('');
  const [voiceMode, setVoiceMode] = useState<JandaiaVoiceMode>(initialVoiceMode);
  const [showSocraticHint, setShowSocraticHint] = useState(false);

  const allSegments = useMemo(
    () =>
      dossier.documents.flatMap((doc) =>
        doc.highlightSegments.map((seg) => ({ ...seg, docTitle: doc.title, docRole: doc.role })),
      ),
    [dossier.documents],
  );

  const toggleSegment = (segId: string) => {
    setSelectedSegmentIds((prev) =>
      prev.includes(segId) ? prev.filter((id) => id !== segId) : [...prev, segId],
    );
  };

  const currentDoc = dossier.documents[activeDocIdx];
  const currentGlossary = currentDoc.glossary.find((g) => g.term === selectedGlossaryTerm);

  const renderDocumentPane = (docIdx: 0 | 1) => {
    const doc = dossier.documents[docIdx];
    const glossaryMatch = doc.glossary.find((g) => g.term === selectedGlossaryTerm);

    return (
      <View
        style={[
          styles.paneCard,
          { backgroundColor: palette.researchSurface, borderColor: palette.researchBorder },
        ]}
      >
        <View style={styles.docTabs}>
          {dossier.documents.map((d, idx) => {
            const active = idx === docIdx;
            return (
              <Pressable
                key={d.id}
                onPress={() => {
                  const next = idx === 0 ? 0 : 1;
                  setActiveDocIdx(next);
                  setSelectedGlossaryTerm(null);
                  if (!isSplitDesktop) setMobilePane(next === 0 ? 'doc1' : 'doc2');
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: active ? palette.researchAccent : palette.surface,
                    borderColor: active ? palette.researchAccent : palette.researchBorder,
                  },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: active ? '#FFFFFF' : palette.text }}>
                  {d.role === 'principal' ? 'Fonte 1 (Principal)' : 'Fonte 2 (Confronto)'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.docTitle, { color: palette.text }]}>{doc.title}</Text>
        <View style={[styles.metaBox, { backgroundColor: palette.bg, borderColor: palette.border }]}>
          <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
            Autor/Emissor: {doc.author}
          </Text>
          <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
            Data: {doc.dateBr} • Suporte: {doc.supportType}
          </Text>
          <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
            Acervo: {doc.archive}
          </Text>
          <Text style={[styles.badgeLine, { color: palette.researchAccent }]}>
            {doc.abstractOnly ? 'ABSTRACT-ONLY (síntese editorial)' : 'Transcrição verificada'}
            {doc.singleSource ? ' • SINGLE-SOURCE' : ''}
          </Text>
        </View>

        <Text style={[styles.helperText, { color: palette.textMuted }]}>
          Toque nos trechos abaixo para grifá-los como evidências no seu Caderno do Historiador:
        </Text>

        <View style={{ gap: 8 }}>
          {doc.highlightSegments.map((seg) => {
            const marked = selectedSegmentIds.includes(seg.id);
            return (
              <Pressable
                key={seg.id}
                onPress={() => toggleSegment(seg.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: marked }}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: marked ? palette.goldSoft : palette.surface,
                    borderColor: marked ? palette.gold : palette.border,
                  },
                ]}
              >
                <Text style={[styles.segmentText, { color: palette.text }]}>{seg.text}</Text>
                <Text style={[styles.segmentTag, { color: marked ? palette.gold : palette.textMuted }]}>
                  {marked ? '✓ Grifado como evidência (toque para desmarcar)' : 'Toque para grifar'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {doc.glossary.length > 0 && (
          <View style={styles.glossaryBox}>
            <Text style={[styles.helperText, { color: palette.textSecondary, fontWeight: '700' }]}>
              Glossário de época (toque para consultar):
            </Text>
            <View style={styles.chipRow}>
              {doc.glossary.map((g) => (
                <Pressable
                  key={g.term}
                  onPress={() =>
                    setSelectedGlossaryTerm(selectedGlossaryTerm === g.term ? null : g.term)
                  }
                  style={[
                    styles.smallChip,
                    {
                      backgroundColor:
                        selectedGlossaryTerm === g.term
                          ? palette.researchAccentSoft
                          : palette.surface,
                      borderColor: palette.researchBorder,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: palette.researchAccent }}>
                    {g.term}
                  </Text>
                </Pressable>
              ))}
            </View>
            {(glossaryMatch ?? currentGlossary) && (
              <Text style={[styles.glossaryMeaning, { color: palette.textSecondary }]}>
                {(glossaryMatch ?? currentGlossary)!.meaning}
              </Text>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderNotebookPane = () => {
    const markedSegments = allSegments.filter((s) => selectedSegmentIds.includes(s.id));

    return (
      <View
        style={[
          styles.paneCard,
          { backgroundColor: palette.surface, borderColor: palette.researchBorder },
        ]}
      >
        <Text style={[styles.notebookTitle, { color: palette.researchAccent }]}>
          Caderno do Historiador (4 Etapas)
        </Text>

        {/* Etapa 1 */}
        <View style={styles.stepBox}>
          <Text style={[styles.stepHeading, { color: palette.text }]}>
            1. Crítica externa e intencionalidade (20 pts)
          </Text>
          <Text style={[styles.stepPrompt, { color: palette.textSecondary }]}>
            {dossier.step1ExternalCritique.question}
          </Text>
          {dossier.step1ExternalCritique.options.map((opt) => {
            const active = selectedOptionStep1 === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setSelectedOptionStep1(opt.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[
                  styles.optBtn,
                  {
                    backgroundColor: active ? palette.researchAccentSoft : palette.bg,
                    borderColor: active ? palette.researchAccent : palette.border,
                  },
                ]}
              >
                <Text style={[styles.optText, { color: palette.text }]}>{opt.text}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Etapa 2 */}
        <View style={styles.stepBox}>
          <Text style={[styles.stepHeading, { color: palette.text }]}>
            2. Evidências grifadas nas fontes (25 pts)
          </Text>
          <Text style={[styles.stepPrompt, { color: palette.textSecondary }]}>
            {markedSegments.length === 0
              ? 'Nenhum trecho marcado ainda. Grife evidências relevantes na Fonte 1 e na Fonte 2.'
              : `${markedSegments.length} trecho(s) selecionado(s):`}
          </Text>
          {markedSegments.map((seg) => (
            <View
              key={seg.id}
              style={[styles.markedChip, { backgroundColor: palette.goldSoft, borderColor: palette.gold }]}
            >
              <Text style={{ fontSize: 11, color: palette.text }}>
                [{seg.docRole === 'principal' ? 'F1' : 'F2'}] {seg.text}
              </Text>
            </View>
          ))}
        </View>

        {/* Etapa 3 */}
        <View style={styles.stepBox}>
          <Text style={[styles.stepHeading, { color: palette.text }]}>
            3. Confronto documental (20 pts)
          </Text>
          <Text style={[styles.stepPrompt, { color: palette.textSecondary }]}>
            {dossier.step3Comparison.question}
          </Text>
          {dossier.step3Comparison.options.map((opt) => {
            const active = selectedOptionStep3 === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setSelectedOptionStep3(opt.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[
                  styles.optBtn,
                  {
                    backgroundColor: active ? palette.researchAccentSoft : palette.bg,
                    borderColor: active ? palette.researchAccent : palette.border,
                  },
                ]}
              >
                <Text style={[styles.optText, { color: palette.text }]}>{opt.text}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Etapa 4 */}
        <View style={styles.stepBox}>
          <Text style={[styles.stepHeading, { color: palette.text }]}>
            4. Hipótese / Parecer Final (35 pts)
          </Text>
          <Text style={[styles.stepPrompt, { color: palette.textSecondary }]}>
            {dossier.researchQuestion}
          </Text>

          <View style={styles.chipRow}>
            {(['escolar', 'vestibular', 'historiador'] as JandaiaVoiceMode[]).map((v) => (
              <Pressable
                key={v}
                onPress={() => setVoiceMode(v)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: voiceMode === v ? palette.researchAccent : palette.surfaceMuted,
                    borderColor: palette.researchBorder,
                  },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: voiceMode === v ? '#FFFFFF' : palette.text }}>
                  Tom: {v}
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setShowSocraticHint((s) => !s)}
              style={[
                styles.smallChip,
                { backgroundColor: palette.primarySoft, borderColor: palette.primary },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: palette.primaryDark }}>
                Pergunta socrática da Jandaia
              </Text>
            </Pressable>
          </View>

          {showSocraticHint && (
            <View
              style={[
                styles.hintBox,
                { backgroundColor: palette.primarySoft, borderColor: palette.primary },
              ]}
            >
              <Text style={{ fontSize: 12, color: palette.primaryDark, fontWeight: '700' }}>
                Jandaia ({voiceMode}): “{dossier.socraticHints[voiceMode]}”
              </Text>
            </View>
          )}

          <TextInput
            value={opinionText}
            onChangeText={setOpinionText}
            multiline
            numberOfLines={5}
            placeholder={`Redija seu parecer baseado nas evidências (mínimo ${dossier.minOpinionLength} caracteres)...`}
            placeholderTextColor={palette.textMuted}
            accessibilityLabel="Parecer final baseado nas fontes"
            style={[
              styles.textArea,
              {
                backgroundColor: palette.bg,
                borderColor: palette.borderStrong,
                color: palette.text,
              },
            ]}
          />
          <Text style={[styles.helperText, { color: palette.textMuted }]}>
            Critérios da rubrica: {dossier.rubric.map((r) => `${r.label} (${r.maxPoints} pts)`).join(' · ')}
          </Text>
        </View>

        <Pressable
          disabled={submitting}
          onPress={() =>
            void onSubmit({
              selectedOptionStep1,
              selectedSegmentIds,
              selectedOptionStep3,
              opinionText,
              voiceMode,
            })
          }
          accessibilityRole="button"
          style={[
            styles.submitBtn,
            { backgroundColor: submitting ? palette.surfaceMuted : palette.researchAccent },
          ]}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
            {submitting ? 'Avaliando pela rubrica...' : 'Avaliar Parecer Documental'}
          </Text>
        </Pressable>

        {lastEvaluation && (
          <View
            style={[
              styles.evalCard,
              {
                backgroundColor: lastEvaluation.passed ? palette.successSoft : palette.warningSoft,
                borderColor: lastEvaluation.passed ? palette.success : palette.warning,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: '900',
                color: lastEvaluation.passed ? palette.success : palette.warning,
              }}
            >
              Nota Final: {lastEvaluation.totalScore}/100 ({lastEvaluation.passed ? 'Aprovado!' : 'Em revisão'})
            </Text>
            <Text style={[styles.metaLine, { color: palette.text }]}>
              Etapa 1: {lastEvaluation.step1Score}/20 • Etapa 2: {lastEvaluation.step2Score}/25 • Etapa 3:{' '}
              {lastEvaluation.step3Score}/20 • Rubrica: {lastEvaluation.step4Score}/35
            </Text>
            <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
              {lastEvaluation.step1Feedback}
            </Text>
            <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
              {lastEvaluation.step2Feedback}
            </Text>
            <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
              {lastEvaluation.step3Feedback}
            </Text>
            <View style={{ gap: 4, marginTop: 4 }}>
              {lastEvaluation.rubricBreakdown.map((item) => (
                <Text
                  key={item.criterionId}
                  style={{ fontSize: 12, fontWeight: '700', color: item.met ? palette.success : palette.warning }}
                >
                  {item.met ? '✓' : '○'} {item.label}: {item.points}/{item.maxPoints}
                </Text>
              ))}
            </View>
            <View style={[styles.synthesisBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: palette.researchAccent }}>
                SÍNTESE HISTORIOGRÁFICA DE REFERÊNCIA
              </Text>
              <Text style={{ fontSize: 12, color: palette.textSecondary, lineHeight: 17 }}>
                {lastEvaluation.modelSynthesis}
              </Text>
            </View>
          </View>
        )}
      </View>
    );
  };

  if (isSplitDesktop) {
    return (
      <View style={styles.splitRow}>
        <View style={styles.splitCol}>{renderDocumentPane(activeDocIdx)}</View>
        <View style={styles.splitCol}>{renderNotebookPane()}</View>
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.chipRow}>
        {(
          [
            { id: 'doc1', label: 'Fonte 1' },
            { id: 'doc2', label: 'Fonte 2' },
            { id: 'notebook', label: `Caderno (${selectedSegmentIds.length} grifos)` },
          ] as Array<{ id: MobilePane; label: string }>
        ).map((tab) => {
          const active = mobilePane === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                setMobilePane(tab.id);
                if (tab.id === 'doc1') setActiveDocIdx(0);
                if (tab.id === 'doc2') setActiveDocIdx(1);
              }}
              style={[
                styles.smallChip,
                {
                  backgroundColor: active ? palette.researchAccent : palette.surface,
                  borderColor: palette.researchBorder,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFFFFF' : palette.text }}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {mobilePane === 'doc1' && renderDocumentPane(0)}
      {mobilePane === 'doc2' && renderDocumentPane(1)}
      {mobilePane === 'notebook' && renderNotebookPane()}
    </View>
  );
};

const styles = StyleSheet.create({
  splitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  splitCol: { flex: 1, minWidth: 0 },
  paneCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  docTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  smallChip: { borderWidth: 1.2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  docTitle: { fontSize: 16, fontWeight: '800' },
  metaBox: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 3 },
  metaLine: { fontSize: 12, lineHeight: 17 },
  badgeLine: { fontSize: 11, fontWeight: '800', marginTop: 2 },
  helperText: { fontSize: 11, lineHeight: 16 },
  segmentBtn: { borderWidth: 1.5, borderRadius: 10, padding: 10, gap: 4 },
  segmentText: { fontSize: 13, lineHeight: 19 },
  segmentTag: { fontSize: 10, fontWeight: '800' },
  glossaryBox: { gap: 6, marginTop: 4 },
  glossaryMeaning: { fontSize: 12, lineHeight: 17, fontStyle: 'italic' },
  notebookTitle: { fontSize: 16, fontWeight: '900' },
  stepBox: { gap: 6 },
  stepHeading: { fontSize: 13, fontWeight: '800' },
  stepPrompt: { fontSize: 12, lineHeight: 17 },
  optBtn: { borderWidth: 1.5, borderRadius: 10, padding: 9 },
  optText: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  markedChip: { borderWidth: 1, borderRadius: 8, padding: 8 },
  hintBox: { borderWidth: 1, borderRadius: 10, padding: 10 },
  textArea: { borderWidth: 1.5, borderRadius: 12, padding: 10, minHeight: 110, textAlignVertical: 'top', fontSize: 13 },
  submitBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  evalCard: { borderWidth: 1.5, borderRadius: 12, padding: 12, gap: 6 },
  synthesisBox: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4, marginTop: 4 },
});
