import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../lib/theme';
import type { LetterCheck } from '../lib/types';

/**
 * Per-letter feedback boxes.
 *
 *   ✓ green  — right letter in the right place
 *   ✗ red    — wrong (the expected letter is shown underneath)
 *   ▢ grey   — missing / not heard
 */
export function LetterBoxes({ checks }: { checks: LetterCheck[] }) {
  return (
    <View style={styles.row}>
      {checks.map((check, i) => (
        <View key={`${check.target}-${i}`} style={styles.cell}>
          <View
            style={[
              styles.box,
              check.correct ? styles.ok : check.heard ? styles.bad : styles.missing,
            ]}
          >
            <Text style={[styles.letter, !check.correct && check.heard && styles.letterBad]}>
              {(check.correct ? check.target : check.heard ?? '').toUpperCase() || '·'}
            </Text>
          </View>
          {!check.correct && check.heard && (
            <Text style={styles.expect}>expect {check.target.toUpperCase()}</Text>
          )}
          {!check.correct && !check.heard && <Text style={styles.expect}>missing</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  cell: { alignItems: 'center', width: 44 },
  box: {
    width: 40,
    height: 46,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  ok: { backgroundColor: colors.successSoft, borderColor: colors.success },
  bad: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  missing: { backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderStyle: 'dashed' },
  letter: { fontSize: 22, fontWeight: '900', color: colors.text },
  letterBad: { color: colors.danger },
  expect: { fontSize: 9, color: colors.textMuted, marginTop: 3, fontWeight: '700' },
});
