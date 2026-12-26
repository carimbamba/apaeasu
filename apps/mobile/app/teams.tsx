import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { OnhbTeam, OnhbTeamRole } from '@ape-acu/shared';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';

export default function TeamsScreen() {
  const { authToken, palette, simulatedOffline } = useAppStore();
  const [teams, setTeams] = useState<OnhbTeam[]>([]);
  const [teamName, setTeamName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [createRole, setCreateRole] = useState<OnhbTeamRole>('student');
  const [inviteCode, setInviteCode] = useState('');
  const [joinRole, setJoinRole] = useState<OnhbTeamRole>('student');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadTeams = useCallback(async () => {
    if (!authToken || simulatedOffline) return;
    try {
      const res = await apiClient.getTeams(authToken, simulatedOffline);
      setTeams(res.teams);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao carregar equipes.');
    }
  }, [authToken, simulatedOffline]);

  useEffect(() => {
    void loadTeams();
  }, [loadTeams]);

  const handleCreate = async () => {
    if (!authToken || teamName.trim().length < 3) return;
    setFeedback(null);
    try {
      const res = await apiClient.createTeam(
        authToken,
        { name: teamName.trim(), schoolName: schoolName.trim() || undefined, role: createRole },
        simulatedOffline,
      );
      setTeamName('');
      setSchoolName('');
      setFeedback(`Equipe criada! Código de convite: ${res.team.inviteCode}`);
      await loadTeams();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível criar a equipe.');
    }
  };

  const handleJoin = async () => {
    if (!authToken || !inviteCode.trim()) return;
    setFeedback(null);
    try {
      const res = await apiClient.joinTeam(
        authToken,
        { inviteCode: inviteCode.trim().toUpperCase(), role: joinRole },
        simulatedOffline,
      );
      setInviteCode('');
      setFeedback(`Você entrou na equipe "${res.team.name}".`);
      await loadTeams();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível entrar na equipe.');
    }
  };

  return (
    <ScreenShell
      environment="research"
      title="Equipes Cooperativas ONHB"
      subtitle="Formato olímpico: até 3 estudantes + 1 professor orientador colaborando na leitura de dossiês."
      showBack
    >
      {feedback ? (
        <View style={[styles.msgBox, { backgroundColor: palette.infoSoft, borderColor: palette.info }]}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: palette.info }}>{feedback}</Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: palette.researchSurface, borderColor: palette.researchBorder }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Criar Nova Equipe</Text>
        <TextInput
          value={teamName}
          onChangeText={setTeamName}
          placeholder="Nome da equipe (ex.: Cariri na Fonte)"
          placeholderTextColor={palette.textMuted}
          style={[styles.input, { borderColor: palette.borderStrong, color: palette.text, backgroundColor: palette.surface }]}
        />
        <TextInput
          value={schoolName}
          onChangeText={setSchoolName}
          placeholder="Escola (opcional)"
          placeholderTextColor={palette.textMuted}
          style={[styles.input, { borderColor: palette.borderStrong, color: palette.text, backgroundColor: palette.surface }]}
        />
        <View style={styles.chipRow}>
          {(['student', 'advisor'] as OnhbTeamRole[]).map((r) => (
            <Pressable
              key={r}
              onPress={() => setCreateRole(r)}
              style={[
                styles.chip,
                {
                  backgroundColor: createRole === r ? palette.researchAccent : palette.surface,
                  borderColor: palette.researchBorder,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: createRole === r ? '#FFFFFF' : palette.text }}>
                {r === 'student' ? 'Entrar como Estudante' : 'Entrar como Orientador'}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={() => void handleCreate()}
          style={[styles.primaryBtn, { backgroundColor: palette.researchAccent }]}
        >
          <Text style={styles.primaryBtnText}>Criar Equipe ONHB</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.researchSurface, borderColor: palette.researchBorder }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Entrar por Código</Text>
        <TextInput
          value={inviteCode}
          onChangeText={setInviteCode}
          placeholder="Ex.: ONHB-A1B2C3"
          placeholderTextColor={palette.textMuted}
          autoCapitalize="characters"
          style={[styles.input, { borderColor: palette.borderStrong, color: palette.text, backgroundColor: palette.surface }]}
        />
        <View style={styles.chipRow}>
          {(['student', 'advisor'] as OnhbTeamRole[]).map((r) => (
            <Pressable
              key={r}
              onPress={() => setJoinRole(r)}
              style={[
                styles.chip,
                {
                  backgroundColor: joinRole === r ? palette.primary : palette.surface,
                  borderColor: palette.borderStrong,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: joinRole === r ? '#FFFFFF' : palette.text }}>
                {r === 'student' ? 'Estudante' : 'Orientador'}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => void handleJoin()} style={[styles.primaryBtn, { backgroundColor: palette.primary }]}>
          <Text style={styles.primaryBtnText}>Entrar na Equipe</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.researchSurface, borderColor: palette.researchBorder }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Minhas Equipes ({teams.length})</Text>
        {teams.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Você ainda não integra nenhuma equipe cooperativa.
          </Text>
        ) : (
          teams.map((t) => (
            <View
              key={t.id}
              style={[styles.teamBox, { backgroundColor: palette.surface, borderColor: palette.researchBorder }]}
            >
              <Text style={[styles.teamName, { color: palette.researchAccent }]}>{t.name}</Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                Convite: {t.inviteCode} • Nível coletivo {t.seasonLevel} • Dossiês: {t.collectiveDossiersCompleted}/{t.collectiveTarget}
              </Text>
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                Estudantes: {t.studentCount}/3 • Orientador: {t.advisorCount}/1
                {t.schoolName ? ` • ${t.schoolName}` : ''}
              </Text>
              {t.members.map((m) => (
                <Text key={m.userId} style={{ fontSize: 12, color: palette.text }}>
                  • {m.displayName} ({m.role === 'advisor' ? 'Orientador' : 'Estudante'})
                </Text>
              ))}
            </View>
          ))
        )}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  msgBox: { borderWidth: 1, borderRadius: 10, padding: 10 },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  input: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  primaryBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 17 },
  teamBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  teamName: { fontSize: 15, fontWeight: '800' },
});
