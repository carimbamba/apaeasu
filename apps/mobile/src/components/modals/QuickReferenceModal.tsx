import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CEARA_PILOT_COURSE, RESEARCH_BUNDLE, normalizePtBrText } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';

type QuickTab = 'glossary' | 'dates' | 'sources' | 'protocols';

interface QuickReferenceModalProps {
  visible: boolean;
  onClose: () => void;
}

export const QuickReferenceModal: React.FC<QuickReferenceModalProps> = ({ visible, onClose }) => {
  const { palette } = useAppStore();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<QuickTab>('glossary');

  const normQ = normalizePtBrText(query);

  const terms = useMemo(
    () =>
      CEARA_PILOT_COURSE.glossaryTerms.filter(
        (t) =>
          !normQ ||
          normalizePtBrText(`${t.termo} ${t.definicao_concisa} ${t.periodo}`).includes(normQ),
      ),
    [normQ],
  );

  const dates = useMemo(
    () =>
      CEARA_PILOT_COURSE.keyDates.filter(
        (d) => !normQ || normalizePtBrText(`${d.data_br} ${d.evento}`).includes(normQ),
      ),
    [normQ],
  );

  const sources = useMemo(
    () =>
      CEARA_PILOT_COURSE.primarySources.filter(
        (s) =>
          !normQ ||
          normalizePtBrText(`${s.id} ${s.title} ${s.dateRangeBr} ${s.supportType} ${s.excerpt}`).includes(normQ),
      ),
    [normQ],
  );

  const protocols = useMemo(
    () =>
      RESEARCH_BUNDLE.supportProtocols.filter(
        (p) =>
          !normQ ||
          normalizePtBrText(`${p.label} ${p.typicalSilences} ${p.commonMistake}`).includes(normQ),
      ),
    [normQ],
  );

  const tabs: Array<{ id: QuickTab; label: string }> = [
    { id: 'glossary', label: `Glossário (${terms.length})` },
    { id: 'dates', label: `Linha do Tempo (${dates.length})` },
    { id: 'sources', label: `Fontes (${sources.length})` },
    { id: 'protocols', label: `Protocolos (${protocols.length})` },
  ];

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.text }]}>
                Caderno de Consulta Rápida
              </Text>
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                Busca instantânea offline (atalho Ctrl+K) sem perder o andamento da lição.
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar caderno de consulta rápida"
              style={[styles.closeBtn, { backgroundColor: palette.surfaceMuted }]}
            >
              <Text style={[styles.closeText, { color: palette.text }]}>Fechar</Text>
            </Pressable>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar conceito, data, fonte (PS-01..PS-09) ou suporte..."
            placeholderTextColor={palette.textMuted}
            accessibilityLabel="Buscar no caderno de consulta rápida"
            style={[
              styles.searchInput,
              {
                backgroundColor: palette.bg,
                borderColor: palette.borderStrong,
                color: palette.text,
              },
            ]}
          />

          <View style={styles.tabsRow}>
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setTab(item.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.tabChip,
                    {
                      backgroundColor: active ? palette.researchAccent : palette.surfaceMuted,
                      borderColor: active ? palette.researchAccent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : palette.text,
                    }}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody}>
            {tab === 'glossary' &&
              terms.map((t) => (
                <View
                  key={t.termo}
                  style={[styles.itemCard, { backgroundColor: palette.bg, borderColor: palette.border }]}
                >
                  <View style={styles.itemHead}>
                    <Text style={[styles.itemTitle, { color: palette.primary }]}>{t.grafia_oficial}</Text>
                    <Text style={[styles.itemMeta, { color: palette.textMuted }]}>{t.periodo}</Text>
                  </View>
                  <Text style={[styles.itemBody, { color: palette.textSecondary }]}>
                    {t.definicao_concisa}
                  </Text>
                </View>
              ))}

            {tab === 'dates' &&
              dates.map((d, idx) => (
                <View
                  key={`${d.data_br}-${idx}`}
                  style={[styles.itemCard, { backgroundColor: palette.bg, borderColor: palette.border }]}
                >
                  <Text style={[styles.itemTitle, { color: palette.accent }]}>{d.data_br}</Text>
                  <Text style={[styles.itemBody, { color: palette.textSecondary }]}>{d.evento}</Text>
                </View>
              ))}

            {tab === 'sources' &&
              sources.map((s) => (
                <View
                  key={s.id}
                  style={[styles.itemCard, { backgroundColor: palette.bg, borderColor: palette.border }]}
                >
                  <View style={styles.itemHead}>
                    <Text style={[styles.itemTitle, { color: palette.researchAccent }]}>
                      {s.id} — {s.title}
                    </Text>
                    <Text style={[styles.itemMeta, { color: palette.textMuted }]}>{s.dateRangeBr}</Text>
                  </View>
                  <Text style={[styles.itemBody, { color: palette.textSecondary }]}>
                    {s.excerpt}
                  </Text>
                  <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                    Suporte: {s.supportType}
                    {s.abstractOnly ? ' • Síntese editorial (abstractOnly)' : ''}
                  </Text>
                </View>
              ))}

            {tab === 'protocols' &&
              protocols.map((p) => (
                <View
                  key={p.id}
                  style={[styles.itemCard, { backgroundColor: palette.bg, borderColor: palette.border }]}
                >
                  <Text style={[styles.itemTitle, { color: palette.researchAccent }]}>{p.label}</Text>
                  <Text style={[styles.itemBody, { color: palette.textSecondary }]}>
                    Silêncios típicos: {p.typicalSilences}
                  </Text>
                  <Text style={[styles.itemMeta, { color: palette.warning }]}>
                    Erro comum: {p.commonMistake}
                  </Text>
                </View>
              ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 18, 24, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '85%',
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  closeBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  closeText: { fontSize: 12, fontWeight: '800' },
  searchInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  tabsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tabChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  scroll: { flexGrow: 0 },
  scrollBody: { gap: 8, paddingBottom: 8 },
  itemCard: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  itemHead: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  itemTitle: { fontSize: 14, fontWeight: '800' },
  itemBody: { fontSize: 13, lineHeight: 18 },
  itemMeta: { fontSize: 11, fontWeight: '600' },
});
