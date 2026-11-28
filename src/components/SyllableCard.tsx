import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow, spacing, syllableColor } from '../lib/theme';
import type { SyllableLesson } from '../lib/types';

/**
 * STEP 2 — phonics + blending for ONE syllable:
 *
 *   2nd syllable: for
 *   Sounds: /f/ + /ôr/          Blend: /fôr/ → "for"
 *   r-controlled vowel — the r changes the vowel sound
 */
export function SyllableCard({
  syllable,
  index,
  total,
  active,
  onPlay,
}: {
  syllable: SyllableLesson;
  index: number;
  total: number;
  active?: boolean;
  onPlay?: () => void;
}) {
  const tint = syllableColor(index);
  const ordinals = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];

  return (
    <View
      style={[
        styles.card,
        { borderLeftColor: tint },
        active && { transform: [{ scale: 1.015 }], ...shadow.card },
      ]}
    >
      <View style={styles.head}>
        <Text style={styles.headLabel}>
          {ordinals[index] ?? `${index + 1}th`} syllable:
        </Text>
        <View style={[styles.sylBadge, { backgroundColor: tint }]}>
          <Text style={styles.sylBadgeText}>{syllable.text}</Text>
        </View>
        <View style={{ flex: 1 }} />
        {onPlay && (
          <Pressable onPress={onPlay} hitSlop={10} style={styles.playBtn}>
            <Text style={styles.playText}>▶</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.soundRow}>
        <Text style={styles.kicker}>Sounds</Text>
        <View style={styles.chips}>
          {syllable.sounds.map((s, i) => (
            <View key={`${s.symbol}-${i}`} style={styles.soundChip}>
              <Text style={styles.soundText}>{s.symbol}</Text>
              {i < syllable.sounds.length - 1 && <Text style={styles.plus}>+</Text>}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.blendRow}>
        <Text style={styles.kicker}>Blend</Text>
        <Text style={styles.blend}>
          {syllable.blend} → “{syllable.spoken}”
        </Text>
      </View>

      {syllable.chunkRule ? (
        <View style={styles.ruleCallout}>
          <Text style={styles.ruleCalloutText}>📏 {syllable.chunkRule}</Text>
        </View>
      ) : (
        syllable.rule && <Text style={styles.rule}>{syllable.rule}</Text>
      )}

      {syllable.sounds.some((s) => s.note) && (
        <Text style={styles.note}>
          {syllable.sounds.filter((s) => s.note).map((s) => s.note).join(' · ')}
        </Text>
      )}

      <Text style={styles.position}>
        Syllable {index + 1} of {total}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderLeftWidth: 6,
    ...shadow.soft,
    gap: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headLabel: { fontSize: 15, fontWeight: '800', color: colors.textMuted },
  sylBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  sylBadgeText: { color: '#fff', fontSize: 19, fontWeight: '900' },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playText: { color: colors.primaryDark, fontSize: 15, marginLeft: 2 },
  soundRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  soundChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  soundText: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  plus: { fontSize: 15, fontWeight: '900', color: colors.textMuted },
  blendRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  blend: { fontSize: 17, fontWeight: '800', color: colors.primaryDark },
  kicker: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.textMuted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  rule: { fontSize: 13, lineHeight: 19, color: colors.textMuted, fontStyle: 'italic' },
  ruleCallout: {
    backgroundColor: colors.warnSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  ruleCalloutText: { fontSize: 14, lineHeight: 20, color: '#92400E', fontWeight: '600' },
  note: { fontSize: 12, color: colors.accent, fontWeight: '600' },
  position: { fontSize: 11, color: colors.textMuted, fontWeight: '700', textAlign: 'right' },
});
