import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAppStore } from '../../state/app-store';
import { TopStatusBar } from '../TopStatusBar';

interface ScreenShellProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  showTopBar?: boolean;
  scrollable?: boolean;
  children: React.ReactNode;
}

export const ScreenShell: React.FC<ScreenShellProps> = ({
  title,
  subtitle,
  showBack = false,
  showTopBar = true,
  scrollable = true,
  children,
}) => {
  const router = useRouter();
  const { palette, simulatedOffline, pendingSyncCount, statusBanner, clearStatusBanner } =
    useAppStore();

  const inner = (
    <View style={styles.contentWrap}>
      {simulatedOffline && (
        <View
          style={[
            styles.offlineBar,
            { backgroundColor: palette.warningSoft, borderColor: palette.warning },
          ]}
        >
          <Text style={[styles.offlineText, { color: palette.warning }]}>
            Modo Sertão Offline ativo • {pendingSyncCount} operação(ões) aguardando sincronização
          </Text>
        </View>
      )}

      {statusBanner ? (
        <View
          style={[
            styles.statusBar,
            { backgroundColor: palette.infoSoft, borderColor: palette.info },
          ]}
        >
          <Text style={[styles.statusText, { color: palette.info }]}>{statusBanner}</Text>
          <Pressable
            onPress={clearStatusBanner}
            accessibilityRole="button"
            accessibilityLabel="Dispensar aviso"
          >
            <Text style={[styles.dismissText, { color: palette.info }]}>OK</Text>
          </Pressable>
        </View>
      ) : null}

      {(showBack || title) && (
        <View style={styles.header}>
          {showBack && (
            <Pressable
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace('/(tabs)/learn');
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Voltar para a tela anterior"
              style={[styles.backBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Text style={[styles.backText, { color: palette.text }]}>← Voltar</Text>
            </Pressable>
          )}
          <View style={styles.headerTitles}>
            {title ? <Text style={[styles.title, { color: palette.text }]}>{title}</Text> : null}
            {subtitle ? (
              <Text style={[styles.subtitle, { color: palette.textSecondary }]}>{subtitle}</Text>
            ) : null}
          </View>
        </View>
      )}

      {children}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top', 'left', 'right']}>
      {showTopBar && <TopStatusBar />}
      {scrollable ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
        >
          {inner}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.scrollContainer]}>{inner}</View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContainer: {
    alignItems: 'center',
    padding: 16,
    paddingBottom: 36,
  },
  contentWrap: {
    width: '100%',
    maxWidth: 760,
    gap: 14,
  },
  offlineBar: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  offlineText: { fontSize: 12, fontWeight: '700' },
  statusBar: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusText: { flex: 1, fontSize: 12, fontWeight: '700' },
  dismissText: { fontSize: 12, fontWeight: '800' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  backText: { fontSize: 13, fontWeight: '700' },
  headerTitles: { flex: 1, gap: 2 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 18 },
});
