import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CEARA_PILOT_COURSE, type GlossaryResponse } from '@ape-acu/shared';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';

type GlossaryTab = 'sources' | 'claims' | 'terms' | 'dates' | 'nouns';

export default function GlossaryScreen() {
  const { simulatedOffline, palette } = useAppStore();
  const [query, setQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState<number | undefined>(undefined);
  const [tab, setTab] = useState<GlossaryTab>('sources');
  const [data, setData] = useState<GlossaryResponse>(() => ({
    terms: CEARA_PILOT_COURSE.glossaryTerms,
    keyDates: CEARA_PILOT_COURSE.keyDates,
    properNouns: CEARA_PILOT_COURSE.properNouns,
    primarySources: CEARA_PILOT_COURSE.primarySources,
    claims: CEARA_PILOT_COURSE.claims,
  }));

  useEffect(() => {
    if (simulatedOffline) return;
    let active = true;
    const timer = setTimeout(() => {
      apiClient
        .getGlossary({ q: query || undefined, unit: unitFilter }, false)
        .then((res) => {
          if (active) setData(res);
        })
        .catch(() => undefined);
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, simulatedOffline, unitFilter]);

  const tabs = useMemo(
    () => [
      { id: 'sources' as const, label: `Fontes (${data.primarySources.length})` },
      { id: 'claims' as const, label: `Afirmações (${data.claims.length})` },
      { id: 'terms' as const, label: `Conceitos (${data.terms.length})` },
      { id: 'dates' as const, label: `Datas (${data.keyDates.length})` },
      { id: 'nouns' as const, label: `Nomes (${data.properNouns.length})` },
    ],
    [data],
  );

  return (
    <ScreenShell
      title="Dossiê de Fontes e Glossário"
      subtitle="Curadoria historiográfica CL-001..CL-045, fontes primárias PS-01..PS-12 e datas dd/mm/aaaa."
      showBack
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Buscar termo, data, fonte ou CL-..."
        placeholderTextColor={palette.textMuted}
        accessibilityLabel="Buscar no dossiê histórico"
        style={[
          styles.searchInput,
          { backgroundColor: palette.surface, borderColor: palette.borderStrong, color: palette.text },
        ]}
      />

      <View style={styles.filterRow}>
        {[undefined, 1, 2, 3, 4].map((u) => {
          const active = unitFilter === u;
          const label = u === undefined ? 'Todas as Unidades' : `Unidade ${u}`;
          return (
            <Pressable
              key={String(u)}
              onPress={() => setUnitFilter(u)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`Filtrar por ${label}`}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? palette.primary : palette.surface,
                  borderColor: active ? palette.primaryDark : palette.border,
                },
              ]}
            >
              <Text style={{ color: active ? palette.primaryContrast : palette.text, fontSize: 12, fontWeight: '700' }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.filterRow}>
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Aba ${t.label}`}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? palette.accent : palette.surfaceMuted,
                  borderColor: active ? palette.accent : palette.border,
                },
              ]}
            >
              <Text style={{ color: active ? palette.accentContrast : palette.text, fontSize: 12, fontWeight: '700' }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.list}>
        {tab === 'sources' &&
          data.primarySources.map((ps) => (
            <View
              key={ps.id}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={styles.badgeRow}>
                <View style={[styles.badge, { backgroundColor: palette.primarySoft }]}>
                  <Text style={[styles.badgeText, { color: palette.primaryDark }]}>
                    {ps.id} • Unidade {ps.unitIndex}
                  </Text>
                </View>
                {ps.abstractOnly && (
                  <View style={[styles.badge, { backgroundColor: palette.warningSoft }]}>
                    <Text style={[styles.badgeText, { color: palette.warning }]}>ABSTRACT-ONLY</Text>
                  </View>
                )}
                {ps.singleSource && (
                  <View style={[styles.badge, { backgroundColor: palette.infoSoft }]}>
                    <Text style={[styles.badgeText, { color: palette.info }]}>SINGLE-SOURCE</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.cardTitle, { color: palette.text }]}>{ps.title}</Text>
              <Text style={[styles.cardMeta, { color: palette.textMuted }]}>
                {ps.dateRangeBr} • {ps.supportType}
              </Text>
              <Text style={[styles.excerpt, { color: palette.textSecondary }]}>{ps.excerpt}</Text>
              <Text style={[styles.focus, { color: palette.primary }]}>
                Foco de leitura: {ps.readingFocus}
              </Text>
            </View>
          ))}

        {tab === 'claims' &&
          data.claims.map((cl) => (
            <View
              key={cl.id}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={styles.badgeRow}>
                <View style={[styles.badge, { backgroundColor: palette.primarySoft }]}>
                  <Text style={[styles.badgeText, { color: palette.primaryDark }]}>
                    {cl.id} • {cl.strength}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: palette.infoSoft }]}>
                  <Text style={[styles.badgeText, { color: palette.info }]}>
                    {cl.bnccCodes.join(', ')}
                  </Text>
                </View>
              </View>
              <Text style={[styles.cardBody, { color: palette.text }]}>{cl.statement}</Text>
              <Text style={[styles.cardMeta, { color: palette.accent }]}>
                Controvérsia: {cl.controversySummary}
              </Text>
            </View>
          ))}

        {tab === 'terms' &&
          data.terms.map((t) => (
            <View
              key={t.termo}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {t.termo} ({t.grafia_oficial})
              </Text>
              <Text style={[styles.cardMeta, { color: palette.primary }]}>
                Período: {t.periodo} • {t.claim_ids.join(', ')}
              </Text>
              <Text style={[styles.cardBody, { color: palette.textSecondary }]}>
                {t.definicao_concisa}
              </Text>
            </View>
          ))}

        {tab === 'dates' &&
          data.keyDates.map((d, idx) => (
            <View
              key={`${d.data_br}-${idx}`}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Text style={[styles.cardTitle, { color: palette.accent }]}>{d.data_br}</Text>
              <Text style={[styles.cardBody, { color: palette.text }]}>{d.evento}</Text>
              <Text style={[styles.cardMeta, { color: palette.textMuted }]}>
                Referências: {d.claim_ids.join(', ')}
              </Text>
            </View>
          ))}

        {tab === 'nouns' &&
          data.properNouns.map((p, idx) => (
            <View
              key={`${p.nome}-${idx}`}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Text style={[styles.cardTitle, { color: palette.text }]}>{p.grafia_oficial}</Text>
              <Text style={[styles.cardMeta, { color: palette.info }]}>
                {p.categoria} • {p.claim_ids.join(', ')}
              </Text>
            </View>
          ))}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  searchInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  list: { gap: 10 },
  card: { borderWidth: 1.5, borderRadius: 14, padding: 13, gap: 6 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardMeta: { fontSize: 12, fontWeight: '600' },
  cardBody: { fontSize: 13, lineHeight: 19 },
  excerpt: { fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  focus: { fontSize: 12, fontWeight: '700' },
});
