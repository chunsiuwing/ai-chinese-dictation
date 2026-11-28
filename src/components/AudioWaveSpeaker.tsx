import React, { useEffect, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import Svg, { Path } from 'react-native-svg';

interface AudioWaveSpeakerProps {
  isPlaying: boolean;
  onPress: () => void;
  size?: number;
}

export const AudioWaveSpeaker: React.FC<AudioWaveSpeakerProps> = ({
  isPlaying,
  onPress,
  size = 112,
}) => {
  const [pulseAnim1] = useState(() => new Animated.Value(1));
  const [pulseAnim2] = useState(() => new Animated.Value(1));
  const [opacityAnim1] = useState(() => new Animated.Value(0.4));
  const [opacityAnim2] = useState(() => new Animated.Value(0.2));

  useEffect(() => {
    let loopAnimation: Animated.CompositeAnimation | null = null;

    if (isPlaying) {
      loopAnimation = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(pulseAnim1, {
              toValue: 1.35,
              duration: 900,
              easing: Easing.out(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(pulseAnim1, {
              toValue: 1,
              duration: 0,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(opacityAnim1, {
              toValue: 0,
              duration: 900,
              useNativeDriver: true,
            }),
            Animated.timing(opacityAnim1, {
              toValue: 0.45,
              duration: 0,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.delay(350),
            Animated.timing(pulseAnim2, {
              toValue: 1.55,
              duration: 950,
              easing: Easing.out(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(pulseAnim2, {
              toValue: 1,
              duration: 0,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.delay(350),
            Animated.timing(opacityAnim2, {
              toValue: 0,
              duration: 950,
              useNativeDriver: true,
            }),
            Animated.timing(opacityAnim2, {
              toValue: 0.3,
              duration: 0,
              useNativeDriver: true,
            }),
          ]),
        ]),
      );
      loopAnimation.start();
    } else {
      pulseAnim1.setValue(1);
      pulseAnim2.setValue(1);
      opacityAnim1.setValue(0);
      opacityAnim2.setValue(0);
    }

    return () => {
      loopAnimation?.stop();
    };
  }, [isPlaying, pulseAnim1, pulseAnim2, opacityAnim1, opacityAnim2]);

  return (
    <View style={[styles.wrapper, { width: size * 1.6, height: size * 1.6 }]}>
      {/* Outer ripple ring 2 */}
      <Animated.View
        style={[
          styles.waveRing,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: pulseAnim2 }],
            opacity: opacityAnim2,
          },
        ]}
      />

      {/* Inner ripple ring 1 */}
      <Animated.View
        style={[
          styles.waveRing,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: pulseAnim1 }],
            opacity: opacityAnim1,
          },
        ]}
      />

      {/* Main black speaker button */}
      <TouchableOpacity
        style={[styles.btn, { width: size, height: size, borderRadius: size / 2 }]}
        onPress={onPress}
        activeOpacity={0.85}
      >
        <Svg width={size * 0.46} height={size * 0.46} viewBox="0 0 24 24" fill="#FFFFFF">
          <Path d="M11 5L6 9H2V15H6L11 19V5Z" fill="#FFFFFF" />
          <Path
            d="M15.54 8.46C16.48 9.4 17 10.66 17 12C17 13.34 16.48 14.6 15.54 15.54"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Path
            d="M19.07 4.93C20.94 6.8 22 9.34 22 12C22 14.66 20.94 17.2 19.07 19.07"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </Svg>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },
  waveRing: {
    position: 'absolute',
    borderWidth: 2.5,
    borderColor: '#111827',
    backgroundColor: '#F3F4F6',
  },
  btn: {
    backgroundColor: '#111111',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 8,
  },
});
