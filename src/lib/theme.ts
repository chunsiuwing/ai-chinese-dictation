import { Platform, StyleSheet } from 'react-native';

/**
 * Design system for Blend & Spell.
 * Kid-friendly, high contrast, big touch targets — tuned for HK primary
 * students (ages 6–12) holding a phone in portrait.
 */

export const colors = {
  bg: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F9',

  text: '#0F172A',
  textMuted: '#64748B',
  textOnColor: '#FFFFFF',

  primary: '#4F46E5',
  primaryDark: '#4338CA',
  primarySoft: '#E0E7FF',

  accent: '#06B6D4',
  success: '#10B981',
  successSoft: '#D1FAE5',
  warn: '#F59E0B',
  warnSoft: '#FEF3C7',
  danger: '#EF4444',
  dangerSoft: '#FEE2E2',

  border: '#E2E8F0',
  chip: '#E2E8F0',
} as const;

/**
 * Syllable palette — one color per syllable position, cycled for long words.
 * Solid backgrounds with white text keeps every chip legible.
 */
export const syllablePalette = [
  '#6366F1', // indigo
  '#F59E0B', // amber
  '#10B981', // emerald
  '#EC4899', // pink
  '#0EA5E9', // sky
  '#8B5CF6', // violet
  '#F97316', // orange
  '#14B8A6', // teal
] as const;

export function syllableColor(index: number): string {
  return syllablePalette[index % syllablePalette.length];
}

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const font = Platform.select({
  ios: { rounded: 'ui-rounded', sans: 'system-ui' },
  android: { rounded: 'sans-serif-medium', sans: 'sans-serif' },
  default: { rounded: 'System', sans: 'System' },
})!;

export const shadow = StyleSheet.create({
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  soft: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
});

export const type = StyleSheet.create({
  h1: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  h2: { fontSize: 21, fontWeight: '800', color: colors.text },
  h3: { fontSize: 17, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  muted: { fontSize: 13, lineHeight: 19, color: colors.textMuted },
  label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.6, textTransform: 'uppercase' },
});
