import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  RESEARCH_BUNDLE,
  type HistoriographyAreaId,
  type JandaiaVoiceMode,
  type ResearchOverviewResponse,
} from '@ape-acu/shared';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { useAppStore } from '../../src/state/app-store';

function buildLocalFallbackOverview(): ResearchOverviewResponse {
  return {
    foundationModules: RESEARCH_BUNDLE.foundationModules.map((m) => ({
      ...m,
      completed: false,
      completedAt: null,
    })),
    supportProtocols: RESEARCH_BUNDLE.supportProtocols,
    areas: RESEARCH_BUNDLE.areas,
    dossiers: RESEARCH_BUNDLE.dossiers.map((d) => ({
      id: d.id,
      areaId: d.areaId,
      title: d.title,
      subtitle: d.subtitle,
      periodBr: d.periodBr,
      onhbRelevance: d.onhbRelevance,
      isFreePilot: d.isFreePilot,
      lockedByPlan: !d.isFreePilot,
      supportTypes: d.documents.map((doc) => doc.supportType),
      recommendedFoundationIds: d.recommendedFoundationIds,
      linkedClaimIds: d.linkedClaimIds,
      linkedBnccCodes: d.linkedBnccCodes,
      bestScore: null,
      passed: false,
      submissionCount: 0,
    })),
    hasExtendedResearchAccess: false,
  };
}

const VOICE_OPTIONS: Array<{ id: JandaiaVoiceMode; label: string }> = [
  { id: 'escolar', label: 'Escolar' },
  { id: 'vestibular', label: 'Vestibular' },
  { id: 'historiador', label: 'Historiador' },
];

export default function ResearchScreen() {
  const router = useRouter();
  const {
    user,
    palette,
    simulatedOffline,
    getResearchOverview,
    completeResearchFoundation,
    updateProfile,
  } = useAppStore();

  const [overview, setOverview] = useState<ResearchOverviewResponse>(() => buildLocalFallbackOverview());
  const [selectedArea, setSelectedArea] = useState<HistoriographyAreaId | 'ALL'>('ALL');
  const [openModuleId, setOpenModuleId] = useState<string | null>(
    RESEARCH_BUNDLE.foundationModules[0]?.id ?? null,
  );
  const [openSupportId, setOpenSupportId] = useState<string | null>(null);
  const [moduleFeedback, setModuleFeedback] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [voiceMode, setVoiceMode] = useState<JandaiaVoiceMode>(user?.jandaiaVoiceMode ?? 'escolar');

  useEffect(() => {
    if (user?.jandaiaVoiceMode) setVoiceMode(user.jandaiaVoiceMode);
  }, [user?.jandaiaVoiceMode]);

  useEffect(() => {
    if (!user || simulatedOffline) return;
    void getResearchOverview()
      .then(setOverview)
      .catch(() => {
        setOverview(buildLocalFallbackOverview());
      });
  }, [getResearchOverview, simulatedOffline, user]);

  const filteredDossiers = useMemo(() => {
    if (selectedArea === 'ALL') return overview.dossiers;
    return overview.dossiers.filter((d) => d.areaId === selectedArea);
  }, [overview.dossiers, selectedArea]);

  const handleVoiceChange = (next: JandaiaVoiceMode) => {
    setVoiceMode(next);
    if (user && !simulatedOffline) {
      void updateProfile({ jandaiaVoiceMode: next });
    }
  };

  const handleAnswerFoundation = async (moduleId: string, optionId: string) => {
    const mod = overview.foundationModules.find((m) => m.id === moduleId);
    if (!mod) return;
    if (!user || simulatedOffline) {
      const ok = optionId === mod.miniCase.correctOptionId;
      setModuleFeedback((prev) => ({
        ...prev,
        [moduleId]: { ok, text: mod.miniCase.feedbackByVoice[voiceMode] },
      }));
      if (ok) {
        setOverview((prev) => ({
          ...prev,
          foundationModules: prev.foundationModules.map((m) =>
            m.id === moduleId ? { ...m, completed: true } : m,
          ),
        }));
      }
      return;
    }

    try {
      const res = await completeResearchFoundation(moduleId, optionId, voiceMode);
      setModuleFeedback((prev) => ({
        ...prev,
        [moduleId]: {
          ok: res.correct,
          text: `${res.correct && res.xpAwarded > 0 ? `+${res.xpAwarded} XP • ` : ''}${res.feedback}`,
        },
      }));
      if (res.completed) {
        setOverview((prev) => ({
          ...prev,
          foundationModules: prev.foundationModules.map((m) =>
            m.id === moduleId ? { ...m, completed: true } : m,
          ),
        }));
      }
    } catch (err) {
      setModuleFeedback((prev) => ({
        ...prev,
        [moduleId]: { ok: false, text: err instanceof Error ? err.message : 'Erro ao validar módulo.' },
      }));
    }
  };

  const completedCount = overview.foundationModules.filter((m) => m.completed).length;

  return (
    <ScreenShell
      environment="research"
      hideEnvPills
      title="Ambiente Pesquisa"
      subtitle="Camada submersa do iceberg: ofício de historiador, Olimpíadas (ONHB) e crítica de fontes primárias."
    >
      <View
        style={[
          styles.banner,
          { backgroundColor: palette.researchSurface, borderColor: palette.researchAccent },
        ]}
      >
        <Text style={[styles.bannerTitle, { color: palette.researchAccent }]}>
          Diferente da trilha de provas (Conteúdo)
        </Text>
        <Text style={[styles.bannerBody, { color: palette.textSecondary }]}>
          Enquanto o ambiente Conteúdo cobre o currículo necessário para BNCC, ENEM, UECE e IFCE, a
          Pesquisa convida você a investigar documentos reais com base em Marc Bloch, Jacques Le
          Goff, Reinhart Koselleck, Carlo Ginzburg e Arlette Farge.
        </Text>
        <View style={styles.voiceRow}>
          <Text style={[styles.voiceLabel, { color: palette.text }]}>Registro da Jandaia:</Text>
          {VOICE_OPTIONS.map((v) => {
            const active = voiceMode === v.id;
            return (
              <Pressable
                key={v.id}
                onPress={() => handleVoiceChange(v.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={[
                  styles.voiceChip,
                  {
                    backgroundColor: active ? palette.researchAccent : palette.surface,
                    borderColor: active ? palette.researchAccent : palette.researchBorder,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : palette.text }}>
                  {v.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.chipRow}>
          <Pressable
            onPress={() => router.push('/teams' as never)}
            accessibilityRole="button"
            style={[styles.voiceChip, { backgroundColor: palette.surface, borderColor: palette.researchAccent }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: palette.researchAccent }}>
              Equipes ONHB (3+1)
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/certificates' as never)}
            accessibilityRole="button"
            style={[styles.voiceChip, { backgroundColor: palette.surface, borderColor: palette.primary }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: palette.primaryDark }}>
              Certificados Verificáveis
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/teacher' as never)}
            accessibilityRole="button"
            style={[styles.voiceChip, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: palette.text }}>
              Painel Docente BNCC
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.sectionBlock}>
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Camada 1 — Caixa de Ferramentas do Historiador
          </Text>
          <Text style={[styles.sectionMeta, { color: palette.researchAccent }]}>
            {completedCount}/{overview.foundationModules.length} concluídos
          </Text>
        </View>

        {overview.foundationModules.map((mod) => {
          const isOpen = openModuleId === mod.id;
          const fb = moduleFeedback[mod.id];
          return (
            <View
              key={mod.id}
              style={[
                styles.card,
                {
                  backgroundColor: palette.researchSurface,
                  borderColor: mod.completed ? palette.success : palette.researchBorder,
                },
              ]}
            >
              <Pressable
                onPress={() => setOpenModuleId(isOpen ? null : mod.id)}
                accessibilityRole="button"
                style={styles.moduleHead}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.eyebrow, { color: palette.researchAccent }]}>
                    MÓDULO {mod.order} • {mod.universityChair}
                    {mod.completed ? ' • Concluído' : ''}
                  </Text>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>{mod.title}</Text>
                  <Text style={[styles.meta, { color: palette.textMuted }]}>
                    Referências: {mod.theorists.join(' · ')}
                  </Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: palette.researchAccent }}>
                  {isOpen ? '−' : '+'}
                </Text>
              </Pressable>

              {isOpen && (
                <View style={styles.moduleBody}>
                  <Text style={[styles.bodyText, { color: palette.textSecondary }]}>{mod.summary}</Text>
                  <View style={styles.tagWrap}>
                    {mod.keyConcepts.map((c) => (
                      <View
                        key={c}
                        style={[styles.tag, { backgroundColor: palette.researchAccentSoft }]}
                      >
                        <Text style={[styles.tagText, { color: palette.researchAccent }]}>{c}</Text>
                      </View>
                    ))}
                  </View>

                  <View
                    style={[
                      styles.caseBox,
                      { backgroundColor: palette.bg, borderColor: palette.borderStrong },
                    ]}
                  >
                    <Text style={[styles.caseTitle, { color: palette.text }]}>
                      Mini-oficina prática: {mod.miniCase.documentTitle}
                    </Text>
                    <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
                      {mod.miniCase.prompt}
                    </Text>
                    <Text style={[styles.excerpt, { color: palette.text, borderColor: palette.researchAccent }]}>
                      {mod.miniCase.excerpt}
                    </Text>
                    <Text style={[styles.question, { color: palette.text }]}>
                      {mod.miniCase.question}
                    </Text>
                    <View style={{ gap: 6 }}>
                      {mod.miniCase.options.map((opt) => (
                        <Pressable
                          key={opt.id}
                          onPress={() => void handleAnswerFoundation(mod.id, opt.id)}
                          accessibilityRole="button"
                          style={[
                            styles.optBtn,
                            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
                          ]}
                        >
                          <Text style={[styles.optText, { color: palette.text }]}>{opt.text}</Text>
                        </Pressable>
                      ))}
                    </View>
                    {fb && (
                      <Text
                        style={[
                          styles.feedbackText,
                          { color: fb.ok ? palette.success : palette.warning },
                        ]}
                      >
                        {fb.text}
                      </Text>
                    )}
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </View>

      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Guia de Protocolos por Suporte Documental (6 Suportes)
        </Text>
        <View style={styles.chipRow}>
          {overview.supportProtocols.map((sp) => {
            const active = openSupportId === sp.id;
            return (
              <Pressable
                key={sp.id}
                onPress={() => setOpenSupportId(active ? null : sp.id)}
                accessibilityRole="button"
                style={[
                  styles.voiceChip,
                  {
                    backgroundColor: active ? palette.researchAccent : palette.researchSurface,
                    borderColor: active ? palette.researchAccent : palette.researchBorder,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : palette.text }}>
                  {sp.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {openSupportId && (() => {
          const sp = overview.supportProtocols.find((p) => p.id === openSupportId);
          if (!sp) return null;
          return (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.researchSurface, borderColor: palette.researchAccent },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.researchAccent }]}>{sp.label}</Text>
              <Text style={[styles.question, { color: palette.text }]}>Crítica externa:</Text>
              {sp.externalCritique.map((item) => (
                <Text key={item} style={[styles.meta, { color: palette.textSecondary }]}>• {item}</Text>
              ))}
              <Text style={[styles.question, { color: palette.text, marginTop: 4 }]}>Crítica interna:</Text>
              {sp.internalCritique.map((item) => (
                <Text key={item} style={[styles.meta, { color: palette.textSecondary }]}>• {item}</Text>
              ))}
              <Text style={[styles.meta, { color: palette.text, marginTop: 4 }]}>
                Silêncios típicos: {sp.typicalSilences}
              </Text>
              <Text style={[styles.meta, { color: palette.warning }]}>
                Erro comum: {sp.commonMistake}
              </Text>
            </View>
          );
        })()}
      </View>

      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Camada 2 — Mapa Constelar por Áreas Historiográficas
        </Text>
        <View style={styles.chipRow}>
          <Pressable
            onPress={() => setSelectedArea('ALL')}
            accessibilityRole="radio"
            accessibilityState={{ checked: selectedArea === 'ALL' }}
            style={[
              styles.voiceChip,
              {
                backgroundColor: selectedArea === 'ALL' ? palette.researchAccent : palette.researchSurface,
                borderColor: palette.researchBorder,
              },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: selectedArea === 'ALL' ? '#FFFFFF' : palette.text }}>
              Todas ({overview.dossiers.length})
            </Text>
          </Pressable>
          {overview.areas.map((area) => {
            const active = selectedArea === area.id;
            return (
              <Pressable
                key={area.id}
                onPress={() => setSelectedArea(area.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={[
                  styles.voiceChip,
                  {
                    backgroundColor: active ? palette.researchAccent : palette.researchSurface,
                    borderColor: palette.researchBorder,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : palette.text }}>
                  {area.shortTitle}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.dossierList}>
          {filteredDossiers.map((dos) => {
            const area = overview.areas.find((a) => a.id === dos.areaId);
            return (
              <View
                key={dos.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.researchSurface,
                    borderColor: dos.passed ? palette.success : palette.researchBorder,
                  },
                ]}
              >
                <View style={styles.dossierHead}>
                  <Text style={[styles.eyebrow, { color: palette.researchAccent }]}>
                    {area?.shortTitle ?? dos.areaId} • {dos.periodBr}
                  </Text>
                  <View
                    style={[
                      styles.planBadge,
                      {
                        backgroundColor: dos.isFreePilot
                          ? palette.primarySoft
                          : dos.lockedByPlan
                            ? palette.goldSoft
                            : palette.researchAccentSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '800',
                        color: dos.isFreePilot
                          ? palette.primaryDark
                          : dos.lockedByPlan
                            ? palette.gold
                            : palette.researchAccent,
                      }}
                    >
                      {dos.isFreePilot
                        ? 'PILOTO GRATUITO'
                        : dos.lockedByPlan
                          ? 'ACERVO ESTENDIDO'
                          : 'LIBERADO'}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.cardTitle, { color: palette.text }]}>{dos.title}</Text>
                <Text style={[styles.bodyText, { color: palette.textSecondary }]}>{dos.subtitle}</Text>
                <Text style={[styles.meta, { color: palette.textMuted }]}>{dos.onhbRelevance}</Text>
                <Text style={[styles.meta, { color: palette.textMuted }]}>
                  Suportes: {dos.supportTypes.join(' + ')}
                  {dos.bestScore !== null ? ` • Melhor nota: ${dos.bestScore}/100` : ''}
                </Text>

                <Pressable
                  onPress={() => {
                    if (dos.lockedByPlan) {
                      router.push('/plans');
                    } else {
                      router.push(`/research/${dos.id}` as never);
                    }
                  }}
                  accessibilityRole="button"
                  style={[
                    styles.openBtn,
                    {
                      backgroundColor: dos.lockedByPlan ? palette.gold : palette.researchAccent,
                    },
                  ]}
                >
                  <Text style={[styles.openBtnText, { color: '#FFFFFF' }]}>
                    {dos.lockedByPlan
                      ? 'Conhecer planos para liberar Acervo Estendido'
                      : 'Abrir Mesa de Análise Documental →'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      <Text style={[styles.disclaimer, { color: palette.textMuted }]}>
        {RESEARCH_BUNDLE.editorialDisclaimer}
      </Text>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  banner: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
  bannerTitle: { fontSize: 15, fontWeight: '800' },
  bannerBody: { fontSize: 13, lineHeight: 19 },
  voiceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  voiceLabel: { fontSize: 12, fontWeight: '700' },
  voiceChip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  sectionBlock: { gap: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  sectionMeta: { fontSize: 12, fontWeight: '800' },
  card: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 8 },
  moduleHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 17 },
  moduleBody: { gap: 10, marginTop: 4 },
  bodyText: { fontSize: 13, lineHeight: 19 },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  tagText: { fontSize: 11, fontWeight: '700' },
  caseBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  caseTitle: { fontSize: 13, fontWeight: '800' },
  excerpt: { borderLeftWidth: 3, paddingLeft: 10, fontSize: 13, fontStyle: 'italic', lineHeight: 19 },
  question: { fontSize: 13, fontWeight: '700' },
  optBtn: { borderWidth: 1.5, borderRadius: 10, padding: 10 },
  optText: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  feedbackText: { fontSize: 12, fontWeight: '700', lineHeight: 17 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dossierList: { gap: 10 },
  dossierHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  planBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  openBtn: { borderRadius: 10, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center', marginTop: 4 },
  openBtnText: { fontSize: 13, fontWeight: '800' },
  disclaimer: { fontSize: 11, lineHeight: 16, fontStyle: 'italic' },
});
