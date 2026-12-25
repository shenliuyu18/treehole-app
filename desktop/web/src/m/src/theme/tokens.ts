export interface ThemeColors {
  dark: boolean;
  bg: string;
  card: string;
  cardBorder: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  badgeBg: string;
  badgeText: string;
  inputBg: string;
  separator: string;
  headerBg: string;
  danger: string;
  star: string;
  beer: string;
  overlay: string;
  gradientStart: string;
  gradientEnd: string;
  info: string;
  success: string;
  warning: string;
  // derived aliases kept for shared components
  primarySoft: string;
  dangerSoft: string;
  cardAlt: string;
  textFaint: string;
  border: string;
  onPrimary: string;
  tabBar: string;
}

const lightBase = {
  dark: false,
  bg: '#ffffff',
  card: '#ffffff',
  cardBorder: '#e2e8f0',
  text: '#1a202c',
  textSecondary: '#4a5568',
  textMuted: '#a0aec0',
  primary: '#6366f1',
  primaryText: '#ffffff',
  badgeBg: '#edf2f7',
  badgeText: '#4a5568',
  inputBg: '#f7fafc',
  separator: '#edf2f7',
  headerBg: '#ffffff',
  danger: '#e53e3e',
  star: '#d69e2e',
  beer: '#dd6b20',
  overlay: 'rgba(0,0,0,0.5)',
  gradientStart: '#818cf8',
  gradientEnd: '#5b21b6',
  info: '#3182ce',
  success: '#38a169',
  warning: '#dd6b20',
};

const darkBase = {
  dark: true,
  bg: '#1a202c',
  card: '#1a202c',
  cardBorder: '#2d3748',
  text: '#f7fafc',
  textSecondary: '#cbd5e0',
  textMuted: '#718096',
  primary: '#818cf8',
  primaryText: '#1a202c',
  badgeBg: '#2d3748',
  badgeText: '#cbd5e0',
  inputBg: '#2d3748',
  separator: '#2d3748',
  headerBg: '#1a202c',
  danger: '#fc8181',
  star: '#f6e05e',
  beer: '#f6ad55',
  overlay: 'rgba(0,0,0,0.7)',
  gradientStart: '#818cf8',
  gradientEnd: '#5b21b6',
  info: '#3182ce',
  success: '#38a169',
  warning: '#dd6b20',
};

function withAliases(base: typeof lightBase, dark: boolean): ThemeColors {
  return {
    ...base,
    primarySoft: dark ? 'rgba(129,140,248,0.18)' : 'rgba(99,102,241,0.12)',
    dangerSoft: dark ? 'rgba(252,129,129,0.18)' : 'rgba(229,62,62,0.12)',
    cardAlt: base.badgeBg,
    textFaint: base.textMuted,
    border: base.cardBorder,
    onPrimary: base.primaryText,
    tabBar: base.headerBg,
  };
}

export const lightColors: ThemeColors = withAliases(lightBase, false);
export const darkColors: ThemeColors = withAliases(darkBase, true);

export const radius = { sm: 6, md: 10, lg: 12, pill: 16 };
