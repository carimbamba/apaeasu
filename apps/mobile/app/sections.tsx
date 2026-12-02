import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CEARA_PILOT_COURSE, TAXONOMY_MANIFEST } from '@ape-acu/shared';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { STAGE_OPTIONS, useAppStore } from '../src/state/app-store';

export default function SectionsScreen() {
  const router = useRouter();
  const { user, coursePath, updateProfile, palette } = useAppStore();

  const sections = coursePath?.sections ?? CEARA_PILOT_COURSE.sections;
  const nodes = coursePath?.nodes ?? [];

  return (
    <ScreenShell
      title="Seções e Arquitetura BNCC"
      subtitle="Estrutura extensível do Ensino Fundamental II (6º–9º) ao Ensino Médio."
      showBack
    >
      <MascotJandaia
        expression="neutral"
        speechTitle="Currículo modular por etapas"
        speechText="Alterne sua etapa escolar abaixo para adaptar o filtro de controvérsias e o glossário do curso piloto de História do Ceará."
      />

      {user && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Etapa Escolar Ativa ({user.stagePreference})
          </Text>
          <View style={styles.stageGrid}>
            {STAGE_OPTIONS.map((st) => {
              const active = user.stagePreference === st.id;
              return (
                <Pressable
                  key={st.id}
                  onPress={() => void updateProfile({ stagePreference: st.id })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.stageChip,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceMuted,
                      borderColor: active ? palette.primaryDark : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.stageText,
                      { color: active ? palette.primaryContrast : palette.text },
                    ]}
                  >
                    {st.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>
          Seções do Curso Piloto: História do Ceará
        </Text>
        {sections.map((sec) => {
          const secNodes = nodes.filter((n) => n.sectionCode === sec.code);
          const done = secNodes.filter((n) => n.state === 'passed' || n.state === 'legendary').length;
          return (
            <View
              key={sec.code}
              style={[styles.secRow, { backgroundColor: palette.bgSecondary, borderColor: palette.border }]}
            >
              <View style={styles.secTop}>
                <Text style={[styles.secTitle, { color: palette.text }]}>{sec.title}</Text>
                <Text style={[styles.secCount, { color: palette.primary }]}>
                  {done}/{secNodes.length || '?'} nós
                </Text>
              </View>
              <Text style={[styles.secDesc, { color: palette.textSecondary }]}>
                {sec.description}
              </Text>
            </View>
          );
        })}
        <Pressable
          onPress={() => router.replace('/(tabs)/learn')}
          style={[styles.goBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.goBtnText, { color: palette.primaryContrast }]}>
            Voltar para a Trilha
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>
          Eixos Temáticos e Expansão Futura ({TAXONOMY_MANIFEST.bnccSkills.length} códigos BNCC)
        </Text>
        {TAXONOMY_MANIFEST.axes.map((axis) => (
          <View key={axis.axisId} style={styles.axisRow}>
            <Text style={[styles.axisTitle, { color: palette.primaryDark }]}>{axis.label}</Text>
            <Text style={[styles.axisDesc, { color: palette.textSecondary }]}>
              {axis.description}
            </Text>
          </View>
        ))}

        <Text style={[styles.subHeading, { color: palette.text }]}>Cursos no Catálogo</Text>
        {TAXONOMY_MANIFEST.extensibleCourseSlots.map((slot) => (
          <View key={slot.courseId} style={[styles.slotRow, { borderColor: palette.border }]}>
            <Text style={[styles.slotTitle, { color: palette.text }]}>{slot.title}</Text>
            <Text style={[styles.slotStatus, { color: slot.status === 'pilot_active' ? palette.success : palette.textMuted }]}>
              {slot.status === 'pilot_active' ? 'Ativo' : 'Planejado'} • {slot.stageId}
            </Text>
          </View>
        ))}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  stageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stageChip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  stageText: { fontSize: 12, fontWeight: '700' },
  secRow: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  secTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  secTitle: { flex: 1, fontSize: 14, fontWeight: '800' },
  secCount: { fontSize: 12, fontWeight: '800' },
  secDesc: { fontSize: 12, lineHeight: 18 },
  goBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  goBtnText: { fontSize: 14, fontWeight: '800' },
  axisRow: { gap: 2, paddingVertical: 4 },
  axisTitle: { fontSize: 13, fontWeight: '800' },
  axisDesc: { fontSize: 12, lineHeight: 17 },
  subHeading: { fontSize: 14, fontWeight: '800', marginTop: 6 },
  slotRow: { borderTopWidth: 1, paddingTop: 8, gap: 2 },
  slotTitle: { fontSize: 13, fontWeight: '700' },
  slotStatus: { fontSize: 11, fontWeight: '700' },
});
