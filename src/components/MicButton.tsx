import React, { useEffect } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useAnimatedValue } from 'react-native';
import { colors } from '../lib/theme';

export type MicState = 'idle' | 'recording' | 'busy';

/**
 * Big friendly mic button. Pulses red while the student is speaking and
 * shows a spinner while the clip is being transcribed.
 */
export function MicButton({
  state,
  onPress,
  disabled,
}: {
  state: MicState;
  onPress: () => void;
  disabled?: boolean;
}) {
  const pulse = useAnimatedValue(0);

  useEffect(() => {
    if (state !== 'recording') {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [state, pulse]);

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  const bg = state === 'recording' ? colors.danger : state === 'busy' ? colors.textMuted : colors.primary;
  const label =
    state === 'recording' ? 'Tap when you finish' : state === 'busy' ? 'Listening…' : 'Tap & spell aloud';

  return (
    <Pressable onPress={onPress} disabled={disabled || state === 'busy'} style={styles.wrap}>
      {state === 'recording' && (
        <Animated.View style={[styles.ring, { transform: [{ scale: ringScale }], opacity: ringOpacity }]} />
      )}
      <Animated.View style={[styles.button, { backgroundColor: bg }]}>
        <Text style={styles.icon}>{state === 'busy' ? '⏳' : '🎙️'}</Text>
      </Animated.View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8 },
  ring: {
    position: 'absolute',
    top: 0,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.danger,
  },
  button: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  icon: { fontSize: 40 },
  label: { fontSize: 14, fontWeight: '800', color: colors.text },
});
