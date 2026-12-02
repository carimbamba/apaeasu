import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LeaderboardCurrentResponse, LeagueReactionCode } from '@ape-acu/shared';
import { MascotJandaia } from '../../src/components/MascotJandaia';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { apiClient } from '../../src/services/api-client';
import { useAppStore } from '../../src/state/app-store';
import { formatDatePtBr } from '../../src/theme/tokens';

const REACTIONS: Array<{ code: LeagueReactionCode; label: string }> = [
  { code: 'aplauso', label: 'Aplauso' },
  { code: 'fogo', label: 'Ritmo' },
  { code: 'lupa', label: 'Lupa' },
  { code: 'livro', label: 'Acervo' },
  { code: 'forca', label: 'Força' },
];

export default function LeaderboardScreen() {
  const { authToken, simulatedOffline, palette } = useAppStore();
  const [data, setData] = useState<LeaderboardCurrentResponse | null>(null);
  const [selectedReaction, setSelectedReaction] = useState<LeagueReactionCode | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    if (!authToken || simulatedOffline) return;
    try {
      const res = await apiClient.getLeaderboard(authToken, false);
      setData(res);
      const me = res.rankings.find((r) => r.isCurrentUser);
      if (me?.reactionCode) setSelectedReaction(me.reactionCode);
    } catch {
      setStatusMsg('Não foi possível carregar o ranking agora.');
    }
  }, [authToken, simulatedOffline]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const sendReaction = async (code: LeagueReactionCode) => {
    if (!authToken || simulatedOffline) return;
    setSelectedReaction(code);
    try {
      await apiClient.setLeaderboardReaction(authToken, code, false);
      setStatusMsg(`Reação "${REACTIONS.find((r) => r.code === code)?.label}" publicada na coorte.`);
      await loadLeaderboard();
    } catch {
      setStatusMsg('Erro ao enviar reação.');
    }
  };

  if (!data) {
    return (
      <ScreenShell title="Ligas Semanais" subtitle="10 ligas com coortes locais de 30 participantes.">
        <MascotJandaia
          expression="neutral"
          speechTitle={simulatedOffline ? 'Ligas indisponíveis offline' : 'Carregando coorte...'}
          speechText={
            simulatedOffline
              ? 'Reconecte para visualizar a classificação semanal dos 29 bots locais.'
              : 'Buscando a tabela determinística da semana atual.'
          }
        />
      </ScreenShell>
    );
  }

  if (!data.unlocked) {
    return (
      <ScreenShell title="Ligas Semanais" subtitle={data.ruleset.tierName}>
        <MascotJandaia
          expression="encouraging"
          speechTitle={`Faltam ${data.sessionsRemainingToUnlock} sessão(ões) para desbloquear as Ligas`}
          speechText="Conclua pelo menos 3 sessões na trilha para ingressar na liga Sertão Bronze com 29 estudantes simulados."
        />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      title={`Liga ${data.ruleset.tierName}`}
      subtitle={`Semana ${data.cohort?.weekKey ?? ''} • Fecha em ${formatDatePtBr(data.cohort?.endsAt)}`}
    >
      <View
        style={[
          styles.rulesCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.rulesTitle, { color: palette.text }]}>
          Coorte de {data.ruleset.cohortSize} lugares (1 estudante + 29 bots locais)
        </Text>
        <Text style={[styles.rulesSub, { color: palette.textSecondary }]}>
          Top {data.ruleset.numPromoted} sobem de liga • Últimos {data.ruleset.numDemoted} descem •
          Prêmios Top 3: {data.ruleset.rewardsSmt.join(' / ')} SMT
        </Text>

        <View style={styles.reactionRow}>
          {REACTIONS.map((r) => {
            const active = selectedReaction === r.code;
            return (
              <Pressable
                key={r.code}
                onPress={() => sendReaction(r.code)}
                accessibilityRole="button"
                accessibilityLabel={`Enviar reação ${r.label}`}
                style={[
                  styles.reactionChip,
                  {
                    backgroundColor: active ? palette.primary : palette.surfaceMuted,
                    borderColor: active ? palette.primaryDark : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.reactionText,
                    { color: active ? palette.primaryContrast : palette.text },
                  ]}
                >
                  {r.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {statusMsg ? <Text style={[styles.statusMsg, { color: palette.info }]}>{statusMsg}</Text> : null}
      </View>

      <View style={styles.list}>
        {data.rankings.map((member) => {
          const zoneColor =
            member.zone === 'promotion'
              ? palette.success
              : member.zone === 'demotion'
                ? palette.danger
                : palette.textMuted;

          return (
            <View
              key={member.memberId}
              style={[
                styles.row,
                {
                  backgroundColor: member.isCurrentUser ? palette.primarySoft : palette.surface,
                  borderColor: member.isCurrentUser ? palette.primary : palette.border,
                },
              ]}
            >
              <Text style={[styles.rank, { color: zoneColor }]}>#{member.rank}</Text>
              <View style={styles.memberInfo}>
                <Text style={[styles.memberName, { color: palette.text }]}>
                  {member.displayName} {member.isCurrentUser ? '(Você)' : ''}
                </Text>
                <Text style={[styles.memberZone, { color: zoneColor }]}>
                  {member.zone === 'promotion'
                    ? 'Zona de promoção'
                    : member.zone === 'demotion'
                      ? 'Zona de rebaixamento'
                      : 'Zona segura'}
                  {member.reactionCode ? ` • Reação: ${member.reactionCode}` : ''}
                </Text>
              </View>
              <Text style={[styles.score, { color: palette.text }]}>{member.scoreXp} XP</Text>
            </View>
          );
        })}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  rulesCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
  rulesTitle: { fontSize: 15, fontWeight: '800' },
  rulesSub: { fontSize: 12, lineHeight: 18 },
  reactionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  reactionChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  reactionText: { fontSize: 12, fontWeight: '700' },
  statusMsg: { fontSize: 12, fontWeight: '700' },
  list: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
  },
  rank: { width: 34, fontSize: 15, fontWeight: '900' },
  memberInfo: { flex: 1, gap: 2 },
  memberName: { fontSize: 14, fontWeight: '800' },
  memberZone: { fontSize: 11, fontWeight: '700' },
  score: { fontSize: 14, fontWeight: '800' },
});
