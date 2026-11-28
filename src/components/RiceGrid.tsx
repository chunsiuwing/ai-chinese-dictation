import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import Svg, { Rect, Line, G, Path } from 'react-native-svg';

interface RiceGridProps {
  size?: number;
  strokes?: string[];
  currentStrokeIndex?: number; // 0-based
  charFallback?: string;
  showGhostOutline?: boolean;
}

export const RiceGrid: React.FC<RiceGridProps> = ({
  size = 280,
  strokes = [],
  currentStrokeIndex = 0,
  charFallback,
  showGhostOutline = true,
}) => {
  const viewBoxSize = 1024;
  const strokeGridColor = '#F2B8B8';
  const gridBorderColor = '#B8332E';

  const hasStrokes = strokes && strokes.length > 0;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}>
        {/* White background */}
        <Rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />

        {/* Outer red boundary */}
        <Rect
          x={12}
          y={12}
          width={viewBoxSize - 24}
          height={viewBoxSize - 24}
          fill="none"
          stroke={gridBorderColor}
          strokeWidth={20}
        />

        {/* Diagonal dashed lines (X) */}
        <Line
          x1={24}
          y1={24}
          x2={viewBoxSize - 24}
          y2={viewBoxSize - 24}
          stroke={strokeGridColor}
          strokeWidth={6}
          strokeDasharray="24, 24"
        />
        <Line
          x1={viewBoxSize - 24}
          y1={24}
          x2={24}
          y2={viewBoxSize - 24}
          stroke={strokeGridColor}
          strokeWidth={6}
          strokeDasharray="24, 24"
        />

        {/* Cross dashed lines (+) */}
        <Line
          x1={viewBoxSize / 2}
          y1={24}
          x2={viewBoxSize / 2}
          y2={viewBoxSize - 24}
          stroke={strokeGridColor}
          strokeWidth={6}
          strokeDasharray="24, 24"
        />
        <Line
          x1={24}
          y1={viewBoxSize / 2}
          x2={viewBoxSize - 24}
          y2={viewBoxSize / 2}
          stroke={strokeGridColor}
          strokeWidth={6}
          strokeDasharray="24, 24"
        />

        {/* Stroke Rendering */}
        {hasStrokes ? (
          <G transform="matrix(1 0 0 -1 0 900)">
            {/* 1. Ghost outline: upcoming strokes rendered in faint grey */}
            {showGhostOutline &&
              strokes.map((pathD, idx) => {
                if (idx > currentStrokeIndex) {
                  return (
                    <Path
                      key={`ghost_${idx}`}
                      d={pathD}
                      fill="#E8E8E8"
                      opacity={0.8}
                    />
                  );
                }
                return null;
              })}

            {/* 2. Finished strokes: solid black */}
            {strokes.map((pathD, idx) => {
              if (idx < currentStrokeIndex) {
                return (
                  <Path
                    key={`stroke_${idx}`}
                    d={pathD}
                    fill="#1A1A1A"
                  />
                );
              }
              return null;
            })}

            {/* 3. Current active stroke: highlighted in bright RED */}
            {currentStrokeIndex >= 0 && currentStrokeIndex < strokes.length && (
              <Path
                key={`active_stroke_${currentStrokeIndex}`}
                d={strokes[currentStrokeIndex]}
                fill="#D32F2F"
              />
            )}
          </G>
        ) : null}
      </Svg>

      {/* Fallback character text if stroke vector is not available */}
      {!hasStrokes && charFallback ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={styles.fallbackCenter}>
            <Text style={[styles.fallbackText, { fontSize: size * 0.72 }]}>
              {charFallback}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    overflow: 'hidden',
    alignSelf: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 3,
  },
  fallbackCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackText: {
    color: '#1A1A1A',
    fontWeight: '400',
    textAlign: 'center',
  },
});
