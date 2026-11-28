import React, { useState, useMemo } from 'react';
import {
  View,
  StyleSheet,
  PanResponder,
  TouchableOpacity,
  Text,
} from 'react-native';
import Svg, { Rect, Line, Polyline, G, Path } from 'react-native-svg';

interface HandwritingCanvasProps {
  size?: number;
  strokes?: string[];
  charFallback?: string;
}

export const HandwritingCanvas: React.FC<HandwritingCanvasProps> = ({
  size = 280,
  strokes = [],
  charFallback,
}) => {
  const [paths, setPaths] = useState<string[]>([]);
  const [currentPoints, setCurrentPoints] = useState<{ x: number; y: number }[]>([]);
  const [showGuide, setShowGuide] = useState(true);

  const viewBoxSize = 1024;
  const gridBorderColor = '#B8332E';
  const strokeGridColor = '#F2B8B8';

  // Gesture responder created with useMemo
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          setCurrentPoints([{ x: locationX, y: locationY }]);
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          setCurrentPoints((prev) => [...prev, { x: locationX, y: locationY }]);
        },
        onPanResponderRelease: () => {
          setCurrentPoints((latest) => {
            if (latest.length > 1) {
              const pointsStr = latest.map((p) => `${p.x},${p.y}`).join(' ');
              setPaths((prev) => [...prev, pointsStr]);
            }
            return [];
          });
        },
      }),
    [],
  );

  const handleClear = () => {
    setPaths([]);
    setCurrentPoints([]);
  };

  const handleUndo = () => {
    setPaths((prev) => prev.slice(0, -1));
  };

  return (
    <View style={styles.container}>
      <View
        style={[styles.canvasBox, { width: size, height: size }]}
        {...panResponder.panHandlers}
      >
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Background */}
          <Rect width={size} height={size} fill="#FFFFFF" />

          {/* Grid lines */}
          <Line
            x1={0}
            y1={0}
            x2={size}
            y2={size}
            stroke={strokeGridColor}
            strokeWidth={1.5}
            strokeDasharray="6, 6"
          />
          <Line
            x1={size}
            y1={0}
            x2={0}
            y2={size}
            stroke={strokeGridColor}
            strokeWidth={1.5}
            strokeDasharray="6, 6"
          />
          <Line
            x1={size / 2}
            y1={0}
            x2={size / 2}
            y2={size}
            stroke={strokeGridColor}
            strokeWidth={1.5}
            strokeDasharray="6, 6"
          />
          <Line
            x1={0}
            y1={size / 2}
            x2={size}
            y2={size / 2}
            stroke={strokeGridColor}
            strokeWidth={1.5}
            strokeDasharray="6, 6"
          />

          {/* Border */}
          <Rect
            x={2}
            y={2}
            width={size - 4}
            height={size - 4}
            fill="none"
            stroke={gridBorderColor}
            strokeWidth={4}
          />
        </Svg>

        {/* Faint ghost guide in 1024 viewBox behind user ink */}
        {showGuide && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width={size} height={size} viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}>
              <G transform="matrix(1 0 0 -1 0 900)">
                {strokes.map((d, i) => (
                  <Path key={`guide_${i}`} d={d} fill="#D1D5DB" opacity={0.65} />
                ))}
              </G>
            </Svg>
            {strokes.length === 0 && charFallback ? (
              <View style={styles.centerText}>
                <Text style={[styles.guideText, { fontSize: size * 0.7 }]}>
                  {charFallback}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        {/* User drawn strokes */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width={size} height={size}>
            {paths.map((p, i) => (
              <Polyline
                key={`p_${i}`}
                points={p}
                fill="none"
                stroke="#111827"
                strokeWidth={7}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {currentPoints.length > 1 && (
              <Polyline
                points={currentPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#111827"
                strokeWidth={7}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </Svg>
        </View>
      </View>

      {/* Action tool bar */}
      <View style={styles.toolBar}>
        <TouchableOpacity
          style={[styles.toolBtn, showGuide && styles.toolBtnActive]}
          onPress={() => setShowGuide((prev) => !prev)}
        >
          <Text style={[styles.toolText, showGuide && styles.toolTextActive]}>
            {showGuide ? '底字：開' : '底字：關'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={handleUndo}>
          <Text style={styles.toolText}>撤銷 ↩</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={handleClear}>
          <Text style={styles.toolText}>清除 🗑️</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 12,
  },
  canvasBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
  centerText: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  guideText: {
    color: '#D1D5DB',
  },
  toolBar: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  toolBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  toolBtnActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#6366F1',
  },
  toolText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  toolTextActive: {
    color: '#4F46E5',
  },
});
