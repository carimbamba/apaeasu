import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SocialFeedResponse } from '@ape-acu/shared';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';
import { formatDatePtBr } from '../src/theme/tokens';

export default function SocialScreen() {
  const { authToken, simulatedOffline, palette } = useAppStore();
  const [data, setData] = useState<SocialFeedResponse | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadFeed = useCallback(async () => {
    if (!authToken || simulatedOffline) return;
    try {
      const res = await apiClient.getSocialFeed(authToken, false);
      setData(res);
    } catch {
      setFeedback('Não foi possível carregar o feed social.');
    }
  }, [authToken, simulatedOffline]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const handleAction = async (
    action: 'follow' | 'unfollow' | 'kudos' | 'nudge',
    targetId: string,
    label: string,
  ) => {
    if (!authToken || simulatedOffline) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.postSocialAction(authToken, { action, targetId }, false);
      setFeedback(label);
      await loadFeed();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro na interação social.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenShell
      title="Comunidade Local"
      subtitle="Amigos bots simulados, Ofensiva Compartilhada e kudos no SQLite local."
      showBack
    >
      <MascotJandaia
        expression="happy"
        speechTitle="Estude em rede com estudantes cearenses simulados"
        speechText="Envie incentivos na Ofensiva Compartilhada e aplauda marcos históricos da turma sem exposição de dados externos."
      />

      {feedback ? (
        <View style={[styles.msgBox, { backgroundColor: palette.infoSoft }]}>
          <Text style={[styles.msgText, { color: palette.info }]}>{feedback}</Text>
        </View>
      ) : null}

      {data && (
        <>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Ofensiva Compartilhada e Conexões
          </Text>
          <View style={styles.list}>
            {data.connections.map((conn) => (
              <View
                key={conn.botId}
                style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <View style={styles.rowTop}>
                  <View style={styles.flex}>
                    <Text style={[styles.name, { color: palette.text }]}>{conn.botName}</Text>
                    {conn.bio ? (
                      <Text style={[styles.sub, { color: palette.textSecondary }]}>{conn.bio}</Text>
                    ) : null}
                    <Text style={[styles.streak, { color: palette.accent }]}>
                      Ofensiva compartilhada: {conn.friendsStreakDays} dias
                    </Text>
                  </View>
                  <View style={styles.btnCol}>
                    {conn.isFollowing && (
                      <Pressable
                        disabled={busy}
                        onPress={() =>
                          handleAction('nudge', conn.botId, `Você incentivou ${conn.botName}!`)
                        }
                        accessibilityRole="button"
                        accessibilityState={{ disabled: busy }}
                        accessibilityLabel={`Incentivar ${conn.botName} na Ofensiva Compartilhada`}
                        style={[styles.smallBtn, { backgroundColor: palette.accent }]}
                      >
                        <Text style={[styles.smallBtnText, { color: palette.accentContrast }]}>
                          Incentivar
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        handleAction(
                          conn.isFollowing ? 'unfollow' : 'follow',
                          conn.botId,
                          conn.isFollowing
                            ? `Deixou de seguir ${conn.botName}.`
                            : `Seguindo ${conn.botName}!`,
                        )
                      }
                      accessibilityRole="button"
                      accessibilityState={{ disabled: busy }}
                      accessibilityLabel={
                        conn.isFollowing ? `Deixar de seguir ${conn.botName}` : `Seguir ${conn.botName}`
                      }
                      style={[
                        styles.smallBtn,
                        { backgroundColor: conn.isFollowing ? palette.surfaceMuted : palette.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.smallBtnText,
                          { color: conn.isFollowing ? palette.text : palette.primaryContrast },
                        ]}
                      >
                        {conn.isFollowing ? 'Seguindo' : 'Seguir'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>

          {data.suggestions.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Sugestões da Turma</Text>
              <View style={styles.list}>
                {data.suggestions.map((bot) => (
                  <View
                    key={bot.botId}
                    style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
                  >
                    <View style={styles.rowTop}>
                      <View style={styles.flex}>
                        <Text style={[styles.name, { color: palette.text }]}>{bot.displayName}</Text>
                        <Text style={[styles.sub, { color: palette.textSecondary }]}>
                          {bot.specialty} • {bot.bio}
                        </Text>
                      </View>
                      <Pressable
                        disabled={busy}
                        onPress={() =>
                          handleAction('follow', bot.botId, `Agora você segue ${bot.displayName}!`)
                        }
                        accessibilityRole="button"
                        accessibilityState={{ disabled: busy }}
                        accessibilityLabel={`Seguir ${bot.displayName}`}
                        style={[styles.smallBtn, { backgroundColor: palette.primary }]}
                      >
                        <Text style={[styles.smallBtnText, { color: palette.primaryContrast }]}>
                          Seguir
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}

          <Text style={[styles.sectionTitle, { color: palette.text }]}>Feed de Marcos</Text>
          <View style={styles.list}>
            {data.feed.map((ev) => (
              <View
                key={ev.id}
                style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Text style={[styles.name, { color: palette.text }]}>{ev.actorName}</Text>
                <Text style={[styles.sub, { color: palette.textSecondary }]}>{ev.summaryText}</Text>
                <View style={styles.feedBottom}>
                  <Text style={[styles.date, { color: palette.textMuted }]}>
                    {formatDatePtBr(ev.createdAt)} • {ev.kudosCount} aplauso(s)
                  </Text>
                  <Pressable
                    disabled={busy || ev.userGaveKudos}
                    onPress={() => handleAction('kudos', ev.id, 'Aplauso enviado!')}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy || ev.userGaveKudos }}
                    accessibilityLabel={
                      ev.userGaveKudos
                        ? `Evento de ${ev.actorName} já aplaudido`
                        : `Aplaudir marco de ${ev.actorName}`
                    }
                    style={[
                      styles.smallBtn,
                      { backgroundColor: ev.userGaveKudos ? palette.surfaceMuted : palette.info },
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallBtnText,
                        { color: ev.userGaveKudos ? palette.textMuted : palette.infoContrast },
                      ]}
                    >
                      {ev.userGaveKudos ? 'Aplaudido' : 'Aplaudir'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  msgBox: { borderRadius: 10, padding: 10 },
  msgText: { fontSize: 13, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  list: { gap: 8 },
  card: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 6 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, gap: 3 },
  name: { fontSize: 14, fontWeight: '800' },
  sub: { fontSize: 12, lineHeight: 17 },
  streak: { fontSize: 12, fontWeight: '800' },
  btnCol: { gap: 6 },
  smallBtn: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, alignItems: 'center' },
  smallBtnText: { fontSize: 12, fontWeight: '800' },
  feedBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { fontSize: 11 },
});
