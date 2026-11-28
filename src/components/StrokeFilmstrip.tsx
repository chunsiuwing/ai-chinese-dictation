import React from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Text } from 'react-native';
import Svg, { Rect, G, Path } from 'react-native-svg';

interface StrokeFilmstripProps {
  strokes: string[];
  currentIndex: number;
  onSelectIndex: (index: number) => void;
}

export const StrokeFilmstrip: React.FC<StrokeFilmstripProps> = ({
  strokes,
  currentIndex,
  onSelectIndex,
}) => {
  if (!strokes || strokes.length === 0) return null;

  const boxSize = 44;
  const viewBoxSize = 1024;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {strokes.map((_, stepIdx) => {
          const isActive = stepIdx === currentIndex;

          return (
            <TouchableOpacity
              key={`film_${stepIdx}`}
              style={[
                styles.miniBox,
                isActive && styles.activeMiniBox,
              ]}
              onPress={() => onSelectIndex(stepIdx)}
              activeOpacity={0.7}
            >
              <Svg width={boxSize - 8} height={boxSize - 8} viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}>
                <Rect width={viewBoxSize} height={viewBoxSize} fill="transparent" />
                <G transform="matrix(1 0 0 -1 0 900)">
                  {/* Prior strokes in black */}
                  {strokes.slice(0, stepIdx).map((d, sIdx) => (
                    <Path key={`prev_${sIdx}`} d={d} fill="#333333" />
                  ))}
                  {/* Current step stroke in red */}
                  <Path d={strokes[stepIdx]} fill="#D32F2F" />
                </G>
              </Svg>
              <Text style={[styles.stepNum, isActive && styles.activeStepNum]}>
                {stepIdx + 1}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 14,
    height: 64,
  },
  scrollContent: {
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  miniBox: {
    width: 44,
    height: 56,
    borderRadius: 8,
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 2,
  },
  activeMiniBox: {
    borderColor: '#D32F2F',
    borderWidth: 2,
    backgroundColor: '#FFF5F5',
  },
  stepNum: {
    fontSize: 10,
    fontWeight: '600',
    color: '#6B7280',
    marginTop: 2,
  },
  activeStepNum: {
    color: '#D32F2F',
    fontWeight: '700',
  },
});
