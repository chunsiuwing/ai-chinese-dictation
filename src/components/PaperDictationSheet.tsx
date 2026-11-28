import React from 'react';
import { View, StyleSheet, Text } from 'react-native';

interface PaperDictationSheetProps {
  lessonTitle?: string;
  writtenWords: string[];
  currentWordIndex: number;
}

export const PaperDictationSheet: React.FC<PaperDictationSheetProps> = ({
  lessonTitle = '第五課',
  writtenWords,
  currentWordIndex,
}) => {
  return (
    <View style={styles.sheetContainer}>
      <View style={styles.sheetHeader}>
        <Text style={styles.headerLabel}>默書  {lessonTitle}</Text>
      </View>

      <View style={styles.ruledArea}>
        {writtenWords.slice(0, Math.max(currentWordIndex, 1)).map((w, i) => (
          <View key={`line_${i}`} style={styles.ruledLine}>
            <Text style={styles.indexNum}>{i + 1}.</Text>
            <Text style={styles.handwrittenWord}>{w}</Text>
          </View>
        ))}

        {/* Empty lines below */}
        {Array.from({ length: Math.max(0, 3 - currentWordIndex) }).map((_, i) => (
          <View key={`empty_${i}`} style={styles.ruledLine}>
            <Text style={styles.indexNumFaint}>{currentWordIndex + i + 1}.</Text>
            <View style={styles.emptyLineGuide} />
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 2, height: 4 },
    shadowRadius: 8,
    elevation: 3,
    transform: [{ rotate: '1.2deg' }],
  },
  sheetHeader: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#EF4444',
    paddingBottom: 4,
    marginBottom: 6,
  },
  headerLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  ruledArea: {
    gap: 6,
  },
  ruledLine: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingBottom: 4,
  },
  indexNum: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E3A8A',
    width: 24,
  },
  indexNumFaint: {
    fontSize: 14,
    color: '#D1D5DB',
    width: 24,
  },
  handwrittenWord: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1E3A8A',
    letterSpacing: 2,
  },
  emptyLineGuide: {
    flex: 1,
    height: 1,
  },
});
