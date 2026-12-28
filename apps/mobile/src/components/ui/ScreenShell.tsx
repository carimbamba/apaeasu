import React, { useEffect } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { PlatformEnvironment } from '@ape-acu/shared';
import { useAppStore } from '../../state/app-store';
import { QuickReferenceModal } from '../modals/QuickReferenceModal';
import { TopStatusBar } from '../TopStatusBar';

interface ScreenShellProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  showTopBar?: boolean;
  showEnvStrip?: boolean;
  hideEnvPills?: boolean;
  scrollable?: boolean;
  environment?: PlatformEnvironment;
  maxWidth?: number;
  children: React.ReactNode;
}

export const ScreenShell: React.FC<ScreenShellProps> = ({
  title,
  subtitle,
  showBack = false,
  showTopBar = true,
  showEnvStrip,
  hideEnvPills = false,
  scrollable = true,
  environment = 'content',
  maxWidth,
  children,
}) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const shouldShowEnvStrip = showEnvStrip ?? showTopBar;
  const {
    palette,
    simulatedOffline,
    pendingSyncCount,
    statusBanner,
    clearStatusBanner,
    quickRefVisible,
    setQuickRefVisible,
  } = useAppStore();

  const isResearch = environment === 'research';
  const bgColor = isResearch ? palette.researchBg : palette.bg;
  const resolvedMaxWidth = maxWidth ?? (width >= 1024 ? 1040 : 880);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setQuickRefVisible(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setQuickRefVisible]);

  const inner = (
    <View style={[styles.contentWrap, { maxWidth: resolvedMaxWidth }]}>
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

      {shouldShowEnvStrip && (
      <View style={[styles.envStrip, hideEnvPills && { justifyContent: 'flex-end' }]}>
        {!hideEnvPills && (
        <View style={styles.envPills}>
          <Pressable
            onPress={() => router.replace('/(tabs)/learn')}
            accessibilityRole="button"
            accessibilityLabel="Superfície: Conteúdo"
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            style={[
              styles.envPill,
              {
                backgroundColor: !isResearch ? palette.primary : palette.surface,
                borderColor: !isResearch ? palette.primaryDark : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.envPillText,
                { color: !isResearch ? palette.primaryContrast : palette.textSecondary },
              ]}
            >
              Superfície: Conteúdo
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.replace('/(tabs)/research')}
            accessibilityRole="button"
            accessibilityLabel="Submerso: Pesquisa"
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            style={[
              styles.envPill,
              {
                backgroundColor: isResearch ? palette.researchAccent : palette.surface,
                borderColor: isResearch ? palette.researchAccent : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.envPillText,
                { color: isResearch ? '#FFFFFF' : palette.textSecondary },
              ]}
            >
              Submerso: Pesquisa
            </Text>
          </Pressable>
        </View>
        )}

        <Pressable
          onPress={() => setQuickRefVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Consulta Rápida"
          hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          style={[
            styles.quickRefBtn,
            {
              backgroundColor: isResearch ? palette.researchSurface : palette.surface,
              borderColor: isResearch ? palette.researchBorder : palette.borderStrong,
            },
          ]}
        >
          <Text
            style={[
              styles.quickRefText,
              { color: isResearch ? palette.researchAccent : palette.text },
            ]}
          >
            Consulta Rápida{Platform.OS === 'web' && width >= 768 ? ' (Ctrl+K)' : ''}
          </Text>
        </Pressable>
      </View>
      )}

      {(showBack || title) && (
        <View style={styles.header}>
          {showBack && (
            <Pressable
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace(isResearch ? '/(tabs)/research' : '/(tabs)/learn');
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
            {title ? (
              <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                {title}
              </Text>
            ) : null}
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
    <SafeAreaView style={[styles.safe, { backgroundColor: bgColor }]} edges={['top', 'left', 'right']}>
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
      <QuickReferenceModal visible={quickRefVisible} onClose={() => setQuickRefVisible(false)} />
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
  envStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  envPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  envPill: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  envPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  quickRefBtn: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  quickRefText: {
    fontSize: 12,
    fontWeight: '700',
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
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  backText: { fontSize: 13, fontWeight: '700' },
  headerTitles: { flex: 1, gap: 2 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 18 },
});
