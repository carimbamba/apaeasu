import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DAILY_GOAL_PRESETS, type JandaiaVoiceMode, type XpGoal } from '@ape-acu/shared';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';
import { formatDatePtBr } from '../src/theme/tokens';

const TIMEZONES = [
  { offset: '-300', label: 'UTC-3 (Brasília / Ceará)' },
  { offset: '-400', label: 'UTC-4 (Manaus)' },
  { offset: '-200', label: 'UTC-2 (Fernando de Noronha)' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const {
    authToken,
    user,
    notifications,
    experiments,
    simulatedOffline,
    pendingSyncCount,
    lastSyncSummary,
    updateProfile,
    toggleSimulatedOffline,
    flushOfflineQueue,
    ackNotifications,
    treatExperiment,
    exportUserData,
    deleteAccount,
    logout,
    palette,
  } = useAppStore();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!user) {
    return (
      <ScreenShell title="Configurações" showBack showTopBar={false}>
        <Pressable
          onPress={() => router.replace('/onboarding')}
          style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
            Ir para Onboarding
          </Text>
        </Pressable>
      </ScreenShell>
    );
  }

  const saveDisplayName = async () => {
    if (!displayName.trim()) return;
    try {
      await updateProfile({ displayName: displayName.trim() });
      setFeedback('Nome de exibição atualizado.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao atualizar nome.');
    }
  };

  const handleSyncNow = async () => {
    const res = await flushOfflineQueue(true);
    setFeedback(
      res.flushedCount > 0
        ? `Sincronização concluída: ${res.flushedCount} operação(ões).`
        : res.errors[0] ?? 'Nenhuma operação pendente para sincronizar.',
    );
  };

  const unreadIds = notifications.filter((n) => !n.acknowledged).map((n) => n.id);

  return (
    <ScreenShell
      title="Configurações & Central"
      subtitle="Preferências locais, Modo Sertão Offline, notificações e experimentos."
      showBack
    >
      {feedback ? (
        <View style={[styles.msgBox, { backgroundColor: palette.infoSoft }]}>
          <Text style={[styles.msgText, { color: palette.info }]}>{feedback}</Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Perfil e Meta Diária</Text>
        <View style={styles.nameRow}>
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Seu nome"
            placeholderTextColor={palette.textMuted}
            accessibilityLabel="Nome de exibição"
            style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
          />
          <Pressable
            onPress={saveDisplayName}
            accessibilityRole="button"
            accessibilityLabel="Salvar nome de exibição"
            style={[styles.saveBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.saveBtnText, { color: palette.primaryContrast }]}>Salvar</Text>
          </Pressable>
        </View>

        <Text style={[styles.label, { color: palette.textSecondary }]}>Meta diária de XP:</Text>
        <View style={styles.chipRow}>
          {DAILY_GOAL_PRESETS.map((goal: XpGoal) => {
            const active = user.xpGoal === goal;
            return (
              <Pressable
                key={goal}
                onPress={() => void updateProfile({ xpGoal: goal })}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={`Meta diária ${goal} XP`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.primary : palette.surfaceMuted,
                    borderColor: active ? palette.primaryDark : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.primaryContrast : palette.text, fontWeight: '700', fontSize: 12 }}>
                  {goal} XP
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: palette.textSecondary }]}>Fuso horário da ofensiva:</Text>
        <View style={styles.chipRow}>
          {TIMEZONES.map((tz) => {
            const active = user.timezoneOffset === tz.offset;
            return (
              <Pressable
                key={tz.offset}
                onPress={() => void updateProfile({ timezoneOffset: tz.offset })}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={`Fuso horário ${tz.label}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.info : palette.surfaceMuted,
                    borderColor: active ? palette.info : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.infoContrast : palette.text, fontWeight: '700', fontSize: 12 }}>
                  {tz.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Preferências e Acessibilidade</Text>

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: palette.text }]}>Tema Escuro</Text>
          <Switch
            value={user.darkMode}
            onValueChange={(val) => void updateProfile({ darkMode: val })}
            accessibilityLabel="Alternar tema escuro"
          />
        </View>

        <View style={[styles.notifRow, { backgroundColor: palette.surfaceMuted, borderColor: palette.border }]}>
          <Text style={[styles.switchLabel, { color: palette.text }]}>
            Modo Escola: {user.schoolsMode ? 'Ativo (vínculo institucional verificado)' : 'Inativo'}
          </Text>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Por segurança, o Modo Escola não pode ser autoativado no perfil; ele é derivado apenas de vínculo institucional verificado no servidor.
          </Text>
        </View>

        <Text style={[styles.label, { color: palette.textSecondary }]}>Registro da Jandaia Orientadora:</Text>
        <View style={styles.chipRow}>
          {(
            [
              { id: 'escolar', label: 'Escolar' },
              { id: 'vestibular', label: 'Vestibular' },
              { id: 'historiador', label: 'Historiador' },
            ] as Array<{ id: JandaiaVoiceMode; label: string }>
          ).map((voice) => {
            const active = (user.jandaiaVoiceMode ?? 'escolar') === voice.id;
            return (
              <Pressable
                key={voice.id}
                onPress={() => void updateProfile({ jandaiaVoiceMode: voice.id })}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.researchAccent : palette.surfaceMuted,
                    borderColor: active ? palette.researchAccent : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : palette.text, fontWeight: '700', fontSize: 12 }}>
                  {voice.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: palette.text }]}>
            Desativar escudo de corações ilimitados
          </Text>
          <Switch
            value={user.unlimitedHeartsShieldOff}
            onValueChange={(val) => void updateProfile({ unlimitedHeartsShieldOff: val })}
            accessibilityLabel="Alternar escudo de corações ilimitados"
          />
        </View>

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: palette.text }]}>Lembretes e Notificações</Text>
          <Switch
            value={user.notificationsEnabled}
            onValueChange={(val) => void updateProfile({ notificationsEnabled: val })}
            accessibilityLabel="Alternar notificações"
          />
        </View>

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: palette.text }]}>
            Privacidade: Não rastrear telemetria (DNT)
          </Text>
          <Switch
            value={user.adsPersonalizedOptOut}
            onValueChange={(val) => void updateProfile({ adsPersonalizedOptOut: val })}
            accessibilityLabel="Alternar privacidade DNT"
          />
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.warning }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Modo Sertão Offline & Fila</Text>
        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: palette.text }]}>
            Simular dispositivo offline
          </Text>
          <Switch
            value={simulatedOffline}
            onValueChange={(val) => void toggleSimulatedOffline(val)}
            accessibilityLabel="Simular modo offline"
          />
        </View>
        <Text style={[styles.meta, { color: palette.textSecondary }]}>
          Operações pendentes na fila idempotente: {pendingSyncCount}
          {lastSyncSummary ? ` • ${lastSyncSummary}` : ''}
        </Text>
        <Pressable
          disabled={simulatedOffline}
          onPress={handleSyncNow}
          accessibilityRole="button"
          accessibilityState={{ disabled: simulatedOffline }}
          accessibilityLabel="Sincronizar fila offline agora"
          style={[
            styles.primaryBtn,
            { backgroundColor: simulatedOffline ? palette.surfaceMuted : palette.primary },
          ]}
        >
          <Text
            style={[
              styles.primaryBtnText,
              { color: simulatedOffline ? palette.textMuted : palette.primaryContrast },
            ]}
          >
            Sincronizar Fila Agora
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.notifHeader}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Notificações ({notifications.length})
          </Text>
          {unreadIds.length > 0 && (
            <Pressable
              onPress={() => void ackNotifications(unreadIds)}
              accessibilityRole="button"
              accessibilityLabel="Marcar todas as notificações como lidas"
            >
              <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '800' }}>
                Marcar todas como lidas
              </Text>
            </Pressable>
          )}
        </View>

        {notifications.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textMuted }]}>Nenhuma notificação local.</Text>
        ) : (
          notifications.slice(0, 8).map((n) => (
            <View
              key={n.id}
              style={[
                styles.notifRow,
                {
                  backgroundColor: n.acknowledged ? palette.surfaceMuted : palette.primarySoft,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.notifTitle, { color: palette.text }]}>{n.title}</Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>{n.body}</Text>
              <Text style={[styles.date, { color: palette.textMuted }]}>
                {formatDatePtBr(n.createdAt)} • {n.acknowledged ? 'Lida' : 'Nova'}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>
          Feature Flags e Experimentos Locais
        </Text>
        {Object.values(experiments).map((exp) => (
          <View key={exp.key} style={[styles.expRow, { borderColor: palette.border }]}>
            <Text style={[styles.notifTitle, { color: palette.text }]}>{exp.key}</Text>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Tipo: {exp.kind} • Condição: {exp.condition}
            </Text>
            <View style={styles.chipRow}>
              {exp.conditions.map((cond) => {
                const selected = exp.condition === cond;
                return (
                  <Pressable
                    key={cond}
                    onPress={() => void treatExperiment(exp.key, cond, 'settings_screen')}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Experimento ${exp.key}: condição ${cond}`}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? palette.accent : palette.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? palette.accentContrast : palette.text,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      {cond}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Privacidade & LGPD</Text>
        <Text style={[styles.meta, { color: palette.textSecondary }]}>
          Faixa etária: {user.ageGroup ?? 'adult_18_plus'} • Proteção de menores: {user.ageRestricted ? 'Ativa' : 'Padrão'}
        </Text>
        <View style={styles.accountRow}>
          <Pressable
            onPress={async () => {
              try {
                const exp = await exportUserData();
                setFeedback(
                  `Dados exportados (${exp.sessionsCount} sessões, ${exp.researchSubmissionsCount} pareceres de pesquisa).`,
                );
              } catch (err) {
                setFeedback(err instanceof Error ? err.message : 'Erro ao exportar dados.');
              }
            }}
            accessibilityRole="button"
            style={[styles.secondaryBtn, { borderColor: palette.primary }]}
          >
            <Text style={[styles.secondaryBtnText, { color: palette.primary }]}>Exportar meus dados</Text>
          </Pressable>
          <Pressable
            onPress={async () => {
              if (!confirmDelete) {
                setConfirmDelete(true);
                return;
              }
              try {
                await deleteAccount();
                router.replace('/onboarding');
              } catch (err) {
                setFeedback(err instanceof Error ? err.message : 'Erro ao excluir conta.');
              }
            }}
            accessibilityRole="button"
            style={[styles.secondaryBtn, { borderColor: palette.danger }]}
          >
            <Text style={[styles.secondaryBtnText, { color: palette.danger }]}>
              {confirmDelete ? 'Confirmar exclusão' : 'Excluir conta'}
            </Text>
          </Pressable>
          <Pressable
            onPress={async () => {
              if (!authToken) return;
              try {
                await apiClient.logoutAll(authToken);
                await logout();
                router.replace('/onboarding');
              } catch (err) {
                setFeedback(err instanceof Error ? err.message : 'Erro ao encerrar sessões.');
              }
            }}
            accessibilityRole="button"
            style={[styles.secondaryBtn, { borderColor: palette.warning }]}
          >
            <Text style={[styles.secondaryBtnText, { color: palette.warning }]}>
              Sair de todos os aparelhos
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.accountRow}>
        <Pressable
          onPress={() => router.push('/auth')}
          accessibilityRole="button"
          accessibilityLabel="Trocar ou vincular conta local"
          style={[styles.secondaryBtn, { borderColor: palette.info }]}
        >
          <Text style={[styles.secondaryBtnText, { color: palette.info }]}>Trocar / Vincular Conta</Text>
        </Pressable>
        <Pressable
          onPress={async () => {
            await logout();
            router.replace('/onboarding');
          }}
          accessibilityRole="button"
          accessibilityLabel="Sair da conta atual"
          style={[styles.secondaryBtn, { borderColor: palette.danger }]}
        >
          <Text style={[styles.secondaryBtnText, { color: palette.danger }]}>Sair da Conta</Text>
        </Pressable>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  msgBox: { borderRadius: 10, padding: 10 },
  msgText: { fontSize: 13, fontWeight: '700' },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  nameRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  saveBtn: { borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
  saveBtnText: { fontSize: 13, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  switchLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  meta: { fontSize: 12, lineHeight: 17 },
  primaryBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
  notifHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  notifRow: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 3 },
  notifTitle: { fontSize: 13, fontWeight: '800' },
  date: { fontSize: 11 },
  expRow: { borderTopWidth: 1, paddingTop: 8, gap: 5 },
  accountRow: { flexDirection: 'row', gap: 10 },
  secondaryBtn: { flex: 1, borderWidth: 1.5, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  secondaryBtnText: { fontSize: 13, fontWeight: '800' },
});
