export interface ThemePalette {
  mode: 'light' | 'dark';
  bg: string;
  bgSecondary: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primaryContrast: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  accentContrast: string;
  gold: string;
  goldSoft: string;
  goldContrast: string;
  danger: string;
  dangerSoft: string;
  dangerContrast: string;
  success: string;
  successSoft: string;
  successContrast: string;
  warning: string;
  warningSoft: string;
  warningContrast: string;
  info: string;
  infoSoft: string;
  infoContrast: string;
  researchBg: string;
  researchSurface: string;
  researchAccent: string;
  researchAccentSoft: string;
  researchBorder: string;
  tabBarBg: string;
  shadow: string;
}

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#FAF6EE',
  bgSecondary: '#F2EBD9',
  surface: '#FFFFFF',
  surfaceMuted: '#F5EFE2',
  border: '#DFD5C0',
  borderStrong: '#BFB094',
  text: '#1B231E',
  textSecondary: '#3E4C43',
  textMuted: '#515E55',
  primary: '#167956',
  primaryDark: '#0F5A3F',
  primaryContrast: '#FFFFFF',
  primarySoft: '#E2F4EC',
  accent: '#C45A11',
  accentSoft: '#FCEAD9',
  accentContrast: '#FFFFFF',
  gold: '#734A00',
  goldSoft: '#FFF3D1',
  goldContrast: '#FFFFFF',
  danger: '#C6362B',
  dangerSoft: '#FDE7E5',
  dangerContrast: '#FFFFFF',
  success: '#167956',
  successSoft: '#E2F4EC',
  successContrast: '#FFFFFF',
  warning: '#7A3E00',
  warningSoft: '#FFF0D6',
  warningContrast: '#FFFFFF',
  info: '#1C5D99',
  infoSoft: '#E3EFFA',
  infoContrast: '#FFFFFF',
  researchBg: '#EEF3F7',
  researchSurface: '#F8FBFD',
  researchAccent: '#134B6B',
  researchAccentSoft: '#D9E8F2',
  researchBorder: '#B9CFDE',
  tabBarBg: '#FFFFFF',
  shadow: 'rgba(27, 35, 30, 0.08)',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#101714',
  bgSecondary: '#18231E',
  surface: '#1A2520',
  surfaceMuted: '#223029',
  border: '#2E4037',
  borderStrong: '#466154',
  text: '#F2F6F3',
  textSecondary: '#CBD8CF',
  textMuted: '#99ADA0',
  primary: '#2BB67E',
  primaryDark: '#1E8D60',
  primaryContrast: '#071B12',
  primarySoft: '#16382B',
  accent: '#F59342',
  accentSoft: '#3B2512',
  accentContrast: '#1C1005',
  gold: '#F5B82E',
  goldSoft: '#382B0E',
  goldContrast: '#1B1402',
  danger: '#F26B60',
  dangerSoft: '#3D1A18',
  dangerContrast: '#1F0605',
  success: '#2BB67E',
  successSoft: '#16382B',
  successContrast: '#071B12',
  warning: '#F5B041',
  warningSoft: '#38280E',
  warningContrast: '#1B1304',
  info: '#5CA4EA',
  infoSoft: '#162C42',
  infoContrast: '#081C2E',
  researchBg: '#0D1821',
  researchSurface: '#132431',
  researchAccent: '#63B3ED',
  researchAccentSoft: '#1A3447',
  researchBorder: '#284B63',
  tabBarBg: '#151F1B',
  shadow: 'rgba(0, 0, 0, 0.35)',
};

export function getPalette(darkMode: boolean): ThemePalette {
  return darkMode ? DARK_PALETTE : LIGHT_PALETTE;
}

export const STAGE_LABELS: Record<string, string> = {
  EF2_6: 'EF II — 6º ano',
  EF2_7: 'EF II — 7º ano',
  EF2_8: 'EF II — 8º ano',
  EF2_9: 'EF II — 9º ano',
  EM_1_3: 'Ensino Médio (1ª–3ª série)',
};

export const AVATAR_PRESETS: Array<{ id: string; label: string; badge: string; color: string }> = [
  { id: 'jandaia-carnauba', label: 'Jandaia da Carnaúba', badge: 'JC', color: '#167956' },
  { id: 'dragao-do-mar', label: 'Jangada do Mucuripe', badge: 'JM', color: '#1C5D99' },
  { id: 'barbara-alencar', label: 'Estrela do Cariri', badge: 'EC', color: '#8C5E00' },
  { id: 'araripe-fossil', label: 'Expedição Araripe', badge: 'EA', color: '#B55008' },
  { id: 'caldeirao-mutirao', label: 'Semente do Caldeirão', badge: 'SC', color: '#6E479E' },
];

export function formatDurationSeconds(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDatePtBr(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}
