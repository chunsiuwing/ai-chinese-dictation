import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity } from 'react-native';

interface TextbookCardProps {
  title?: string;
  wordCount?: number;
  lessonName?: string;
  onPress?: () => void;
  words?: string[];
}

export const TextbookCard: React.FC<TextbookCardProps> = ({
  title = '課本相片 1',
  wordCount = 8,
  lessonName = '第五課 春天來了',
  onPress,
  words = ['春天', '溫暖', '花園', '蝴蝶', '微風', '唱歌', '柳樹', '燕子'],
}) => {
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={onPress ? 0.8 : 1}
    >
      {/* Textbook thumbnail illustration */}
      <View style={styles.thumbnail}>
        <View style={styles.thumbHeader}>
          <Text style={styles.thumbLessonTitle}>{lessonName}</Text>
        </View>
        <View style={styles.placeholderLines}>
          <View style={styles.line1} />
          <View style={styles.line2} />
        </View>

        {/* Vocabulary box */}
        <View style={styles.vocabBox}>
          <View style={styles.vocabTag}>
            <Text style={styles.vocabTagText}>生字</Text>
          </View>
          <View style={styles.vocabGrid}>
            {words.slice(0, 8).map((w, i) => (
              <Text key={`tw_${i}`} style={styles.vocabItemText}>
                {w}
              </Text>
            ))}
          </View>
        </View>
      </View>

      {/* Info text */}
      <View style={styles.info}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>讀到 {wordCount} 個詞語</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>AI 已識別生字</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderWidth: 1,
    borderColor: '#EFEFEF',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
    marginVertical: 8,
  },
  thumbnail: {
    width: 140,
    backgroundColor: '#FAF8F2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EAE5D9',
    padding: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 4,
  },
  thumbHeader: {
    marginBottom: 4,
  },
  thumbLessonTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#292524',
  },
  placeholderLines: {
    gap: 3,
    marginBottom: 6,
  },
  line1: {
    height: 3,
    backgroundColor: '#E7E2D5',
    borderRadius: 2,
    width: '90%',
  },
  line2: {
    height: 3,
    backgroundColor: '#E7E2D5',
    borderRadius: 2,
    width: '75%',
  },
  vocabBox: {
    borderWidth: 1,
    borderColor: '#D4CBB8',
    borderRadius: 5,
    padding: 4,
    backgroundColor: '#FFFDF9',
  },
  vocabTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#FAF5EA',
    paddingHorizontal: 3,
    borderRadius: 2,
    marginBottom: 2,
  },
  vocabTagText: {
    fontSize: 7,
    color: '#92400E',
    fontWeight: '700',
  },
  vocabGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 2,
  },
  vocabItemText: {
    fontSize: 8,
    color: '#44403C',
    fontWeight: '600',
    width: '24%',
    textAlign: 'center',
  },
  info: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 8,
  },
  badge: {
    backgroundColor: '#F3F4F6',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 11,
    color: '#4B5563',
    fontWeight: '600',
  },
});
