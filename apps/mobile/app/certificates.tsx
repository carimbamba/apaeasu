import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  RESEARCH_BUNDLE,
  type CertificateScope,
  type CertificateVerificationResponse,
  type VerifiableCertificate,
} from '@ape-acu/shared';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';
import { formatDatePtBr } from '../src/theme/tokens';

export default function CertificatesScreen() {
  const { authToken, palette, simulatedOffline } = useAppStore();
  const [certs, setCerts] = useState<VerifiableCertificate[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<CertificateVerificationResponse | null>(null);

  const loadCerts = useCallback(async () => {
    if (!authToken || simulatedOffline) return;
    try {
      const res = await apiClient.getCertificates(authToken, simulatedOffline);
      setCerts(res.certificates);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao carregar certificados.');
    }
  }, [authToken, simulatedOffline]);

  useEffect(() => {
    void loadCerts();
  }, [loadCerts]);

  const handleIssue = async (scope: CertificateScope, targetId: string) => {
    if (!authToken) return;
    setFeedback(null);
    try {
      const res = await apiClient.issueCertificate(authToken, { scope, targetId }, simulatedOffline);
      setFeedback(
        res.created
          ? `Certificado emitido: ${res.certificate.verificationCode}`
          : `Certificado já emitido anteriormente: ${res.certificate.verificationCode}`,
      );
      await loadCerts();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Ainda não elegível para este certificado.');
    }
  };

  const handleVerify = async () => {
    if (!verifyCode.trim()) return;
    try {
      const res = await apiClient.verifyCertificate(verifyCode.trim(), simulatedOffline);
      setVerifyResult(res);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Falha ao consultar código.');
    }
  };

  return (
    <ScreenShell
      title="Certificados Verificáveis"
      subtitle="Comprovantes com código público APE-... e assinatura HMAC-SHA256 prontos para impressão/PDF."
      showBack
    >
      {feedback ? (
        <View style={[styles.msgBox, { backgroundColor: palette.infoSoft, borderColor: palette.info }]}>
          <Text style={[styles.msgText, { color: palette.info }]}>{feedback}</Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Emitir Certificado</Text>
        <Text style={[styles.meta, { color: palette.textSecondary }]}>
          A elegibilidade é validada exclusivamente no servidor com base no seu progresso real.
        </Text>
        <View style={styles.chipRow}>
          {(['1', '2', '3', '4'] as const).map((unit) => (
            <Pressable
              key={unit}
              onPress={() => void handleIssue('content_unit', unit)}
              style={[styles.chipBtn, { backgroundColor: palette.primary }]}
            >
              <Text style={[styles.chipBtnText, { color: palette.primaryContrast }]}>
                Unidade {unit} (Conteúdo)
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => void handleIssue('research_foundations', 'foundations')}
            style={[styles.chipBtn, { backgroundColor: palette.researchAccent }]}
          >
            <Text style={[styles.chipBtnText, { color: '#FFFFFF' }]}>
              Caixa de Ferramentas (4 módulos)
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.label, { color: palette.textSecondary }]}>Por dossiê aprovado:</Text>
        <View style={styles.chipRow}>
          {RESEARCH_BUNDLE.dossiers.filter((d) => d.isFreePilot).slice(0, 4).map((d) => (
            <Pressable
              key={d.id}
              onPress={() => void handleIssue('research_dossier', d.id)}
              style={[styles.outlineChip, { borderColor: palette.researchBorder }]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: palette.researchAccent }}>
                {d.title}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>
          Meus Certificados Emitidos ({certs.length})
        </Text>
        {certs.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Nenhum certificado emitido ainda. Conclua uma unidade ou dossiê para desbloquear.
          </Text>
        ) : (
          certs.map((cert) => (
            <View
              key={cert.id}
              style={[styles.certRow, { backgroundColor: palette.bg, borderColor: palette.border }]}
            >
              <Text style={[styles.certTitle, { color: palette.text }]}>{cert.title}</Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                Código: {cert.verificationCode} • Emissão: {formatDatePtBr(cert.issuedAt)}
              </Text>
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                BNCC: {cert.bnccCodes.join(', ')} • HMAC: {cert.verificationHash.slice(0, 16)}…
              </Text>
              <Pressable
                onPress={() => void Linking.openURL(apiClient.getCertificateHtmlUrl(cert.verificationCode))}
                style={[styles.chipBtn, { backgroundColor: palette.researchAccent, alignSelf: 'flex-start' }]}
              >
                <Text style={[styles.chipBtnText, { color: '#FFFFFF' }]}>
                  Abrir Comprovante A4 / PDF
                </Text>
              </Pressable>
            </View>
          ))
        )}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>Validador Público</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={verifyCode}
            onChangeText={setVerifyCode}
            placeholder="Ex.: APE-2026-AB12CD34"
            placeholderTextColor={palette.textMuted}
            autoCapitalize="characters"
            style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
          />
          <Pressable
            onPress={() => void handleVerify()}
            style={[styles.chipBtn, { backgroundColor: palette.primary, justifyContent: 'center' }]}
          >
            <Text style={[styles.chipBtnText, { color: palette.primaryContrast }]}>Validar</Text>
          </Pressable>
        </View>
        {verifyResult && (
          <View
            style={[
              styles.msgBox,
              {
                backgroundColor: verifyResult.valid ? palette.successSoft : palette.dangerSoft,
                borderColor: verifyResult.valid ? palette.success : palette.danger,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: '800',
                color: verifyResult.valid ? palette.success : palette.danger,
              }}
            >
              {verifyResult.valid && verifyResult.certificate
                ? `Válido • ${verifyResult.certificate.holderName} — ${verifyResult.certificate.title}`
                : 'Código inválido ou certificado não encontrado.'}
            </Text>
          </View>
        )}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  msgBox: { borderWidth: 1, borderRadius: 10, padding: 10 },
  msgText: { fontSize: 13, fontWeight: '700' },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700' },
  meta: { fontSize: 12, lineHeight: 17 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  chipBtnText: { fontSize: 12, fontWeight: '800' },
  outlineChip: { borderWidth: 1.2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  certRow: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  certTitle: { fontSize: 14, fontWeight: '800' },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
});
