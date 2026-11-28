import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, syllableColor } from '../lib/theme';
import type { SyllableLesson } from '../lib/types';

/**
 * STEP 1 — the word broken into syllables, each in its own colour:
 *
 *     in · for · ma · tion
 *
 * Tapping a chip (optional) says that syllable aloud.
 */
export function SyllableStrip({
  syllables,
  activeIndex,
  onPressSyllable,
  size = 'lg',
}: {
  syllables: SyllableLesson[];
  activeIndex?: number;
  onPressSyllable?: (index: number) => void;
  size?: 'lg' | 'md';
}) {
  const big = size === 'lg';
  return (
    <View style={styles.row}>
      {syllables.map((syl, i) => {
        const active = activeIndex === i;
        const chip = (
          <View
            style={[
              styles.chip,
              {
                backgroundColor: syllableColor(i),
                opacity: activeIndex === undefined || active ? 1 : 0.45,
                transform: [{ scale: active ? 1.06 : 1 }],
              },
              big ? styles.chipLg : styles.chipMd,
            ]}
          >
            <Text style={[styles.chipText, big ? styles.textLg : styles.textMd]}>{syl.text}</Text>
          </View>
        );
        return (
          <React.Fragment key={`${syl.text}-${i}`}>
            {i > 0 && <Text style={[styles.dot, big && styles.dotLg]}>·</Text>}
            {onPressSyllable ? (
              <Pressable onPress={() => onPressSyllable(i)} hitSlop={8}>
                {chip}
              </Pressable>
            ) : (
              chip
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipLg: { paddingHorizontal: 16, paddingVertical: 10, minWidth: 64 },
  chipMd: { paddingHorizontal: 12, paddingVertical: 7, minWidth: 48 },
  chipText: { color: '#fff', fontWeight: '900' },
  textLg: { fontSize: 30, letterSpacing: 0.5 },
  textMd: { fontSize: 20 },
  dot: { color: colors.textMuted, fontSize: 24, fontWeight: '900', marginHorizontal: 2 },
  dotLg: { fontSize: 30 },
});
