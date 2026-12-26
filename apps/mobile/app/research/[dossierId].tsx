import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  RESEARCH_BUNDLE,
  evaluateResearchDossier,
  type DossierEvaluationResult,
  type DossierSubmissionRequest,
  type ResearchDossier,
} from '@ape-acu/shared';
import { DocumentAnalysisDesk } from '../../src/components/research/DocumentAnalysisDesk';
import { ScreenShell } from '../../src/components/ui/ScreenShell';
import { ApiError } from '../../src/services/api-client';
import { useAppStore } from '../../src/state/app-store';

export default function ResearchDossierScreen() {
  const router = useRouter();
  const { dossierId } = useLocalSearchParams<{ dossierId: string }>();
  const {
    user,
    palette,
    simulatedOffline,
    getResearchDossier,
    submitResearchDossier,
  } = useAppStore();

  const [dossier, setDossier] = useState<ResearchDossier | null>(null);
  const [lastEvaluation, setLastEvaluation] = useState<DossierEvaluationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockedByTier, setLockedByTier] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  useEffect(() => {
    const id = typeof dossierId === 'string' ? dossierId : '';
    if (!id) return;
    setErrorMsg(null);
    setLockedByTier(false);

    const localDossier = RESEARCH_BUNDLE.dossiers.find((d) => d.id === id) ?? null;

    if (!user || simulatedOffline) {
      if (localDossier && localDossier.isFreePilot) {
        setDossier(localDossier);
      } else if (localDossier) {
        setLockedByTier(true);
      } else {
        setErrorMsg('Dossiê não encontrado.');
      }
      return;
    }

    void getResearchDossier(id)
      .then((res) => {
        setDossier(res.dossier);
        setLastEvaluation(res.lastEvaluation);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.code === 'RESEARCH_TIER_REQUIRED') {
          setLockedByTier(true);
          setErrorMsg(err.message);
        } else if (localDossier?.isFreePilot) {
          setDossier(localDossier);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Não foi possível carregar o dossiê.');
        }
      });
  }, [dossierId, getResearchDossier, simulatedOffline, user]);

  const handleSubmit = async (submission: DossierSubmissionRequest) => {
    if (!dossier) return;
    setSubmitting(true);
    setRewardBanner(null);
    try {
      if (!user || simulatedOffline) {
        const evalLocal = evaluateResearchDossier(dossier, submission);
        setLastEvaluation(evalLocal);
        setRewardBanner('Avaliação determinística realizada localmente (modo offline).');
        return;
      }
      const res = await submitResearchDossier(dossier.id, submission);
      setLastEvaluation(res.evaluation);
      if (res.xpAwarded > 0 || res.smtAwarded > 0) {
        setRewardBanner(`Dossiê aprovado! +${res.xpAwarded} XP e +${res.smtAwarded} SMT concedidos.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar parecer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenShell
      environment="research"
      showBack
      maxWidth={1120}
      title={dossier?.title ?? 'Mesa de Análise Documental'}
      subtitle={dossier ? `${dossier.periodBr} • ${dossier.historiographicalDebate}` : undefined}
    >
      {lockedByTier ? (
        <View
          style={[
            styles.infoBox,
            { backgroundColor: palette.goldSoft, borderColor: palette.gold },
          ]}
        >
          <Text style={[styles.infoTitle, { color: palette.gold }]}>Acervo Estendido</Text>
          <Text style={{ fontSize: 13, color: palette.textSecondary, lineHeight: 19 }}>
            {errorMsg ??
              'Este laboratório documental integra os planos Pesquisador, Acervo Família ou vínculo institucional verificado (Modo Escola).'}
          </Text>
          <Pressable
            onPress={() => router.push('/plans')}
            style={[styles.ctaBtn, { backgroundColor: palette.gold }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>Ver Planos</Text>
          </Pressable>
        </View>
      ) : errorMsg ? (
        <View
          style={[
            styles.infoBox,
            { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
          ]}
        >
          <Text style={{ fontSize: 13, color: palette.danger, fontWeight: '700' }}>{errorMsg}</Text>
        </View>
      ) : !dossier ? (
        <Text style={{ fontSize: 13, color: palette.textMuted }}>Carregando documentos do acervo...</Text>
      ) : (
        <>
          {rewardBanner && (
            <View
              style={[
                styles.infoBox,
                { backgroundColor: palette.successSoft, borderColor: palette.success },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: palette.success }}>
                {rewardBanner}
              </Text>
            </View>
          )}
          <DocumentAnalysisDesk
            dossier={dossier}
            initialVoiceMode={user?.jandaiaVoiceMode ?? 'escolar'}
            lastEvaluation={lastEvaluation}
            submitting={submitting}
            onSubmit={handleSubmit}
          />
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  infoBox: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 8 },
  infoTitle: { fontSize: 16, fontWeight: '800' },
  ctaBtn: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
});
