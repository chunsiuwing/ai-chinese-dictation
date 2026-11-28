import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../lib/theme';
import type { Hint } from '../lib/types';
import { Badge } from './ui';

/** The escalating hint (levels 1→4), AI-worded when a coach is configured. */
export function HintCard({ hint }: { hint: Hint }) {
  return (
    <View style={[styles.card, hint.level === 4 && styles.cardReveal]}>
      <View style={styles.head}>
        <Badge color={hint.level === 4 ? colors.warn : colors.primary}>
          💡 HINT {hint.level} of 4
        </Badge>
        {hint.fromAi && <Badge color={colors.accent}>🤖 AI COACH</Badge>}
      </View>
      <Text style={styles.text}>{hint.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderLeftWidth: 5,
    borderLeftColor: colors.primary,
    gap: 8,
  },
  cardReveal: {
    backgroundColor: colors.warnSoft,
    borderLeftColor: colors.warn,
  },
  head: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  text: { fontSize: 16, lineHeight: 24, color: colors.text, fontWeight: '600' },
});
