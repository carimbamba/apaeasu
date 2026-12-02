import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  BOTS_CATALOG,
  SHOP_CATALOG,
  type BillingCycle,
  type FamilyInviteResponse,
  type SubscriptionPreviewResponse,
  type SubscriptionTier,
} from '@ape-acu/shared';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';

export default function PlansScreen() {
  const { authToken, entitlements, simulatedOffline, activateMockPlan, palette } = useAppStore();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [couponCode, setCouponCode] = useState('CEARA2026');
  const [preview, setPreview] = useState<SubscriptionPreviewResponse | null>(null);
  const [familyState, setFamilyState] = useState<FamilyInviteResponse | null>(null);
  const [acceptToken, setAcceptToken] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePreview = async (tier: Exclude<SubscriptionTier, 'free'>) => {
    if (!authToken || simulatedOffline) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.previewSubscription(
        authToken,
        {
          tier,
          billingCycle,
          couponCode: couponCode.trim() || undefined,
        },
        false,
      );
      setPreview(res);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao simular prévia.');
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (tier: Exclude<SubscriptionTier, 'free'>) => {
    setBusy(true);
    setFeedback(null);
    try {
      await activateMockPlan(tier, billingCycle, couponCode.trim() || undefined);
      setFeedback(`Plano fictício "${tier}" ativado localmente com sucesso!`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao ativar plano fictício.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFamilyInvite = async (botId?: string) => {
    if (!authToken || simulatedOffline) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.manageFamilyInvite(
        authToken,
        { action: 'create', tokenOrBotId: botId ?? BOTS_CATALOG.socialBots[0]!.botId },
        false,
      );
      setFamilyState(res);
      setFeedback(`Convite familiar local: ${res.familyPlan.familyInviteToken}`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Ative o Acervo Família primeiro.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptFamilyInvite = async () => {
    if (!authToken || simulatedOffline || !acceptToken.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.manageFamilyInvite(
        authToken,
        { action: 'accept', tokenOrBotId: acceptToken.trim() },
        false,
      );
      setFamilyState(res);
      setFeedback('Convite familiar aceito localmente!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Código familiar não encontrado.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenShell
      title="Planos Fictícios Ape-Açu"
      subtitle="Simulação 100% pedagógica e local — nenhuma cobrança real ou gateway externo."
      showBack
    >
      <View style={[styles.notice, { backgroundColor: palette.infoSoft, borderColor: palette.info }]}>
        <Text style={[styles.noticeText, { color: palette.info }]}>
          AVISO: Todos os planos abaixo são simulacros locais sem cobrança real. Status atual:{' '}
          {entitlements?.subscriptionTier ?? 'free'}
        </Text>
      </View>

      <MascotJandaia
        expression="neutral"
        speechTitle="Compare Acervo, Família, Pesquisador e Modo Escola"
        speechText="Use os cupons fictícios CEARA2026 ou ESCOLA100 para testar o fluxo de prévia e ativação local."
      />

      {feedback ? (
        <View style={[styles.msgBox, { backgroundColor: palette.successSoft }]}>
          <Text style={[styles.msgText, { color: palette.success }]}>{feedback}</Text>
        </View>
      ) : null}

      <View style={[styles.controlsCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.cycleRow}>
          {(['monthly', 'annual', 'trial_3d'] as BillingCycle[]).map((c) => {
            const active = billingCycle === c;
            const label = c === 'monthly' ? 'Mensal' : c === 'annual' ? 'Anual' : 'Degustação 3d';
            return (
              <Pressable
                key={c}
                onPress={() => setBillingCycle(c)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Ciclo de plano: ${label}`}
                style={[
                  styles.cycleChip,
                  { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                ]}
              >
                <Text style={{ color: active ? palette.primaryContrast : palette.text, fontSize: 12, fontWeight: '700' }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={couponCode}
          onChangeText={setCouponCode}
          autoCapitalize="characters"
          placeholder="Cupom fictício (CEARA2026 ou ESCOLA100)"
          placeholderTextColor={palette.textMuted}
          accessibilityLabel="Cupom fictício"
          style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
        />
      </View>

      {preview && (
        <View style={[styles.previewBox, { backgroundColor: palette.goldSoft, borderColor: palette.gold }]}>
          <Text style={[styles.previewTitle, { color: palette.goldContrast }]}>
            Prévia: {preview.tier} ({preview.billingCycle}) — {preview.mockPriceLabel}
          </Text>
          {preview.discountLabel ? (
            <Text style={{ color: palette.goldContrast, fontSize: 12 }}>{preview.discountLabel}</Text>
          ) : null}
        </View>
      )}

      <View style={styles.list}>
        {SHOP_CATALOG.plans.map((plan) => {
          const isCurrent = entitlements?.subscriptionTier === plan.tier;
          return (
            <View
              key={plan.tier}
              style={[
                styles.planCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: isCurrent ? palette.primary : palette.border,
                },
              ]}
            >
              <View style={styles.planTop}>
                <Text style={[styles.planName, { color: palette.text }]}>{plan.name}</Text>
                <Text style={[styles.planPrice, { color: palette.primary }]}>
                  {billingCycle === 'annual' ? plan.annualMockPriceLabel : plan.monthlyMockPriceLabel}
                </Text>
              </View>
              <Text style={[styles.planTagline, { color: palette.textSecondary }]}>
                {plan.tagline}
              </Text>
              {plan.benefits.map((b, i) => (
                <Text key={i} style={[styles.benefit, { color: palette.text }]}>
                  • {b}
                </Text>
              ))}

              <View style={styles.planActions}>
                <Pressable
                  disabled={busy}
                  onPress={() => handlePreview(plan.tier)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy }}
                  accessibilityLabel={`Simular prévia de ${plan.name}`}
                  style={[styles.previewBtn, { borderColor: palette.info }]}
                >
                  <Text style={[styles.previewBtnText, { color: palette.info }]}>Simular Prévia</Text>
                </Pressable>

                <Pressable
                  disabled={busy}
                  onPress={() => handleActivate(plan.tier)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy }}
                  accessibilityLabel={`Ativar plano simulado ${plan.name}`}
                  style={[
                    styles.activateBtn,
                    { backgroundColor: isCurrent ? palette.success : palette.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.activateBtnText,
                      { color: isCurrent ? palette.successContrast : palette.primaryContrast },
                    ]}
                  >
                    {isCurrent ? 'Ativo (Reativar)' : 'Ativar Simulado'}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>

      <View style={[styles.controlsCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.planName, { color: palette.text }]}>Plano Acervo Família (Local)</Text>
        <Pressable
          disabled={busy}
          onPress={() => handleCreateFamilyInvite()}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          accessibilityLabel="Gerar convite familiar ou adicionar bot parceiro"
          style={[styles.activateBtn, { backgroundColor: palette.accent }]}
        >
          <Text style={[styles.activateBtnText, { color: palette.accentContrast }]}>
            Gerar Convite / Adicionar Bot Parceiro
          </Text>
        </Pressable>

        {familyState && (
          <View style={styles.familyInfo}>
            <Text style={{ color: palette.primary, fontWeight: '800', fontSize: 13 }}>
              Token Familiar: {familyState.familyPlan.familyInviteToken}
            </Text>
            {familyState.members.map((m) => (
              <Text key={m.id} style={{ color: palette.textSecondary, fontSize: 12 }}>
                • {m.displayName} ({m.role === 'owner' ? 'Responsável' : 'Membro'})
              </Text>
            ))}
          </View>
        )}

        <View style={styles.acceptRow}>
          <TextInput
            value={acceptToken}
            onChangeText={setAcceptToken}
            autoCapitalize="characters"
            placeholder="Código FAM-..."
            placeholderTextColor={palette.textMuted}
            accessibilityLabel="Código de convite familiar"
            style={[styles.acceptInput, { borderColor: palette.borderStrong, color: palette.text }]}
          />
          <Pressable
            disabled={busy}
            onPress={handleAcceptFamilyInvite}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            accessibilityLabel="Aceitar convite familiar"
            style={[styles.acceptBtn, { backgroundColor: palette.info }]}
          >
            <Text style={[styles.activateBtnText, { color: palette.infoContrast }]}>Aceitar</Text>
          </Pressable>
        </View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  notice: { borderWidth: 1.5, borderRadius: 12, padding: 12 },
  noticeText: { fontSize: 12, fontWeight: '800' },
  msgBox: { borderRadius: 10, padding: 10 },
  msgText: { fontSize: 13, fontWeight: '700' },
  controlsCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  cycleRow: { flexDirection: 'row', gap: 8 },
  cycleChip: { flex: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  input: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  previewBox: { borderWidth: 1.5, borderRadius: 12, padding: 12, gap: 4 },
  previewTitle: { fontSize: 13, fontWeight: '800' },
  list: { gap: 12 },
  planCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 6 },
  planTop: { gap: 2 },
  planName: { fontSize: 16, fontWeight: '800' },
  planPrice: { fontSize: 13, fontWeight: '800' },
  planTagline: { fontSize: 12, lineHeight: 18 },
  benefit: { fontSize: 13, lineHeight: 19 },
  planActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  previewBtn: { flex: 1, borderWidth: 1.5, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  previewBtnText: { fontSize: 13, fontWeight: '700' },
  activateBtn: { flex: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' },
  activateBtnText: { fontSize: 13, fontWeight: '800' },
  familyInfo: { gap: 4, paddingVertical: 4 },
  acceptRow: { flexDirection: 'row', gap: 8 },
  acceptInput: { flex: 1, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  acceptBtn: { borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
});
