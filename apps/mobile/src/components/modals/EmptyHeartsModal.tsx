import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CEARA_PILOT_COURSE, ECONOMY_CONSTANTS } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';
import { formatDurationSeconds } from '../../theme/tokens';
import { MascotJandaia } from '../MascotJandaia';

interface EmptyHeartsModalProps {
  visible: boolean;
  onClose: () => void;
  onRecovered?: () => void;
}

export const EmptyHeartsModal: React.FC<EmptyHeartsModalProps> = ({
  visible,
  onClose,
  onRecovered,
}) => {
  const router = useRouter();
  const {
    user,
    heartsState,
    purchaseShopItem,
    startLessonSession,
    palette,
  } = useAppStore();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!user) return null;

  const isFreeRefill = user.sessionCount < 3;
  const refillPrice = isFreeRefill ? 0 : ECONOMY_CONSTANTS.HEALTH_REFILL_REACTIVE_PRICE_SMT;
  const canAffordRefill = user.gemsSmt >= refillPrice;
  const regenSec = heartsState?.secondsUntilNextHeartSegment ?? ECONOMY_CONSTANTS.SECONDS_PER_HEART_SEGMENT;

  const handleRefillSmt = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await purchaseShopItem('health_refill_reactive', 1);
      onRecovered?.();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível recarregar corações.');
    } finally {
      setBusy(false);
    }
  };

  const handleEarnback = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const draft = await startLessonSession({
        courseId: user.currentCourseId || CEARA_PILOT_COURSE.course.id,
        sessionType: 'EARNBACK',
      });
      onClose();
      router.push(`/lesson/${encodeURIComponent(draft.session.id)}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar prática Earnback.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
          ]}
        >
          <MascotJandaia
            expression="encouraging"
            speechTitle="Seus corações chegaram a zero"
            speechText={`Você pode recarregar imediatamente com Sementes (SMT), praticar para ganhar +1 coração gratuito ou explorar o plano fictício Ape-Açu Acervo. Próxima regeneração natural em ${formatDurationSeconds(regenSec)}.`}
          />

          {errorMsg ? (
            <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
              <Text style={[styles.errorText, { color: palette.danger }]}>{errorMsg}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              disabled={busy || !canAffordRefill}
              onPress={handleRefillSmt}
              accessibilityRole="button"
              accessibilityLabel={`Recarregar 5 corações por ${refillPrice} SMT`}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: canAffordRefill ? palette.primary : palette.surfaceMuted,
                },
              ]}
            >
              <Text
                style={[
                  styles.primaryBtnText,
                  { color: canAffordRefill ? palette.primaryContrast : palette.textMuted },
                ]}
              >
                {isFreeRefill
                  ? 'Recarga Gratuita Inicial (5 Corações)'
                  : `Recarregar 5 Corações (${refillPrice} SMT)`}
              </Text>
              <Text
                style={[
                  styles.subBtnText,
                  { color: canAffordRefill ? palette.primarySoft : palette.textMuted },
                ]}
              >
                Seu saldo: {user.gemsSmt} SMT
              </Text>
            </Pressable>

            <Pressable
              disabled={busy}
              onPress={handleEarnback}
              accessibilityRole="button"
              accessibilityLabel="Praticar para ganhar 1 coração grátis"
              style={[styles.secondaryBtn, { borderColor: palette.accent, backgroundColor: palette.accentSoft }]}
            >
              <Text style={[styles.secondaryBtnText, { color: palette.accent }]}>
                Prática de Recuperação (+1 Coração Grátis)
              </Text>
            </Pressable>

            <Pressable
              disabled={busy}
              onPress={() => {
                onClose();
                router.push('/plans');
              }}
              accessibilityRole="button"
              accessibilityLabel="Conhecer plano fictício Ape-Açu Acervo"
              style={[styles.secondaryBtn, { borderColor: palette.info, backgroundColor: palette.infoSoft }]}
            >
              <Text style={[styles.secondaryBtnText, { color: palette.info }]}>
                Conhecer Ape-Açu Acervo (Simulado — Corações ∞)
              </Text>
            </Pressable>

            <Pressable
              disabled={busy}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar aviso de corações"
              style={styles.closeBtn}
            >
              <Text style={[styles.closeBtnText, { color: palette.textMuted }]}>Agora não</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 23, 20, 0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 18,
    gap: 14,
  },
  errorBox: {
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    gap: 10,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 2,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  subBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  closeBtn: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
