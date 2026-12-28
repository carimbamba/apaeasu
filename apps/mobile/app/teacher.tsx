import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TeacherDashboardResponse } from '@ape-acu/shared';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { ApiError, apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';

export default function TeacherDashboardScreen() {
  const { authToken, palette, simulatedOffline, refreshAll } = useAppStore();
  const [dashboard, setDashboard] = useState<TeacherDashboardResponse | null>(null);
  const [schoolCode, setSchoolCode] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [needsTeacherRole, setNeedsTeacherRole] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!authToken || simulatedOffline) return;
    try {
      const data = await apiClient.getTeacherDashboard(authToken, simulatedOffline);
      setDashboard(data);
      setNeedsTeacherRole(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TEACHER_ROLE_REQUIRED') {
        setNeedsTeacherRole(true);
      } else {
        setFeedback(err instanceof Error ? err.message : 'Erro ao carregar painel docente.');
      }
    }
  }, [authToken, simulatedOffline]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleActivate = async () => {
    if (!authToken || !schoolCode.trim()) return;
    setFeedback(null);
    try {
      await apiClient.activateSchoolMembership(
        authToken,
        { schoolCode: schoolCode.trim().toUpperCase(), role: 'teacher' },
        simulatedOffline,
      );
      await refreshAll();
      setFeedback('Vínculo institucional docente verificado com sucesso.');
      await loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Código institucional inválido.');
    }
  };

  return (
    <ScreenShell
      title="Painel Docente BNCC"
      subtitle="Acompanhamento institucional de cobertura curricular, Pesquisa e equipes ONHB."
      showBack
    >
      {feedback ? (
        <View style={[styles.msgBox, { backgroundColor: palette.infoSoft, borderColor: palette.info }]}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: palette.info }}>{feedback}</Text>
        </View>
      ) : null}

      {needsTeacherRole || !dashboard ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Ativar Vínculo Institucional Docente
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            O acesso ao painel docente requer uma conta definitiva e um convite docente exclusivo
            validado no servidor (código de estudante não concede acesso docente). Em ambiente local
            de demonstração, use DOCENTE-CEARA-2026.
          </Text>
          <TextInput
            value={schoolCode}
            onChangeText={setSchoolCode}
            placeholder="Convite docente (ex.: DOCENTE-CEARA-2026)"
            placeholderTextColor={palette.textMuted}
            autoCapitalize="characters"
            style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
          />
          <Pressable
            onPress={() => void handleActivate()}
            style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
              Verificar Vínculo Docente
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.kpiVal, { color: palette.primary }]}>{dashboard.totalStudents}</Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>Estudantes</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.kpiVal, { color: palette.info }]}>{dashboard.activeLast7d}</Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>Ativos (7d)</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.kpiVal, { color: palette.researchAccent }]}>{dashboard.teamsCount}</Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>Equipes ONHB</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.kpiVal, { color: palette.gold }]}>{dashboard.certificatesIssued}</Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>Certificados</Text>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              Métricas de Pesquisa ({dashboard.schoolCode})
            </Text>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Módulos fundacionais concluídos: {dashboard.researchStats.foundationCompletions} •
              Submissões de dossiês: {dashboard.researchStats.dossierSubmissions} • Aprovados:{' '}
              {dashboard.researchStats.dossiersPassed} • Nota média:{' '}
              {dashboard.researchStats.averageScore ?? '—'}
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              Cobertura por Habilidade BNCC ({dashboard.bnccCoverage.length})
            </Text>
            {dashboard.bnccCoverage.length === 0 ? (
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                Ainda não há nós concluídos pelos estudantes vinculados a esta escola.
              </Text>
            ) : (
              dashboard.bnccCoverage.map((item) => (
                <View key={item.code} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: palette.text }}>
                      {item.code} ({item.stage})
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: palette.primary }}>
                      {item.coveragePercent}% ({item.masteredStudents}/{item.totalStudents})
                    </Text>
                  </View>
                  <View style={[styles.barBg, { backgroundColor: palette.surfaceMuted }]}>
                    <View
                      style={[
                        styles.barFill,
                        { backgroundColor: palette.primary, width: `${Math.min(100, item.coveragePercent)}%` },
                      ]}
                    />
                  </View>
                  <Text style={[styles.meta, { color: palette.textMuted }]}>{item.description}</Text>
                </View>
              ))
            )}
          </View>
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  msgBox: { borderWidth: 1, borderRadius: 10, padding: 10 },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 17 },
  input: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  primaryBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flex: 1, minWidth: 120, borderWidth: 1.5, borderRadius: 14, padding: 12, alignItems: 'center' },
  kpiVal: { fontSize: 22, fontWeight: '900' },
  barBg: { height: 8, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
});
