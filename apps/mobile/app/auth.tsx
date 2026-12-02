import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { useAppStore } from '../src/state/app-store';

export default function AuthScreen() {
  const router = useRouter();
  const { user, login, register, loading, palette } = useAppStore();
  const [mode, setMode] = useState<'login' | 'register'>(
    user?.isTrialUser ? 'register' : 'login',
  );
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    try {
      if (mode === 'login') {
        await login({ identifier, password });
      } else {
        await register({
          username,
          displayName,
          email,
          password,
          trialUserId: user?.isTrialUser ? user.id : undefined,
        });
      }
      router.replace('/(tabs)/learn');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha na autenticação local.');
    }
  };

  const fillDemo = () => {
    setMode('login');
    setIdentifier('estudante_ceara');
    setPassword('ceara2026');
  };

  return (
    <ScreenShell
      title="Conta Local Ape-Açu"
      subtitle="Login ou cadastro local em SQLite (sem OAuth externo)."
      showBack
      showTopBar={Boolean(user)}
    >
      <MascotJandaia
        expression="neutral"
        speechTitle={
          user?.isTrialUser
            ? 'Salve seu progresso experimental'
            : 'Acesse sua trilha local'
        }
        speechText={
          user?.isTrialUser
            ? 'Ao cadastrar sua conta agora, todo o seu XP, Sementes (SMT) e nós concluídos serão preservados.'
            : 'Você pode entrar com uma conta existente ou usar o perfil demonstrativo estudante_ceara.'
        }
      />

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => setMode('login')}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'login' }}
          style={[
            styles.tabBtn,
            { backgroundColor: mode === 'login' ? palette.primary : palette.surfaceMuted },
          ]}
        >
          <Text
            style={[
              styles.tabText,
              { color: mode === 'login' ? palette.primaryContrast : palette.text },
            ]}
          >
            Entrar
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setMode('register')}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'register' }}
          style={[
            styles.tabBtn,
            { backgroundColor: mode === 'register' ? palette.primary : palette.surfaceMuted },
          ]}
        >
          <Text
            style={[
              styles.tabText,
              { color: mode === 'register' ? palette.primaryContrast : palette.text },
            ]}
          >
            {user?.isTrialUser ? 'Vincular conta' : 'Cadastrar'}
          </Text>
        </Pressable>
      </View>

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
          <Text style={[styles.errorText, { color: palette.danger }]}>{errorMsg}</Text>
        </View>
      ) : null}

      <View style={[styles.formCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        {mode === 'login' ? (
          <>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Usuário ou e-mail</Text>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              placeholder="estudante_ceara"
              placeholderTextColor={palette.textMuted}
              accessibilityLabel="Usuário ou e-mail"
              style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
            />
          </>
        ) : (
          <>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Nome de usuário (username)</Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              placeholder="pesquisador_cariri"
              placeholderTextColor={palette.textMuted}
              accessibilityLabel="Nome de usuário"
              style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
            />

            <Text style={[styles.label, { color: palette.textSecondary }]}>Nome de exibição</Text>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Maria do Cariri"
              placeholderTextColor={palette.textMuted}
              accessibilityLabel="Nome de exibição"
              style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
            />

            <Text style={[styles.label, { color: palette.textSecondary }]}>E-mail local</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="maria@ape-acu.local"
              placeholderTextColor={palette.textMuted}
              accessibilityLabel="E-mail"
              style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
            />
          </>
        )}

        <Text style={[styles.label, { color: palette.textSecondary }]}>Senha</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••"
          placeholderTextColor={palette.textMuted}
          accessibilityLabel="Senha"
          style={[styles.input, { borderColor: palette.borderStrong, color: palette.text }]}
        />

        <Pressable
          disabled={loading}
          onPress={handleSubmit}
          accessibilityRole="button"
          accessibilityLabel={mode === 'login' ? 'Entrar na conta' : 'Concluir cadastro'}
          style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.primaryContrast }]}>
            {loading
              ? 'Processando...'
              : mode === 'login'
                ? 'Entrar'
                : user?.isTrialUser
                  ? 'Converter perfil experimental'
                  : 'Criar conta local'}
          </Text>
        </Pressable>

        {mode === 'login' && (
          <Pressable
            onPress={fillDemo}
            accessibilityRole="button"
            accessibilityLabel="Preencher usuário demonstrativo estudante_ceara"
            style={[styles.demoBtn, { backgroundColor: palette.infoSoft }]}
          >
            <Text style={[styles.demoBtnText, { color: palette.info }]}>
              Preencher conta demo (estudante_ceara / ceara2026)
            </Text>
          </Pressable>
        )}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', gap: 10 },
  tabBtn: { flex: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  tabText: { fontSize: 14, fontWeight: '800' },
  errorBox: { borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, fontWeight: '700' },
  formCard: { borderWidth: 1.5, borderRadius: 16, padding: 16, gap: 10 },
  label: { fontSize: 13, fontWeight: '700' },
  input: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  primaryBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  demoBtn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' },
  demoBtnText: { fontSize: 12, fontWeight: '700' },
});
