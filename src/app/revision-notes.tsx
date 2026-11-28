import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Svg, { Polyline } from 'react-native-svg';
import { loadActiveLesson, getRevisionNoteForLesson, loadCustomRevisionNotes } from '../lib/storage';
import { speakSingle, stopSpeech } from '../lib/ttsService';
import type { DictationLesson, RevisionNote } from '../lib/types';

export default function RevisionNotesScreen() {
  const [lesson, setLesson] = useState<DictationLesson | null>(null);
  const [note, setNote] = useState<RevisionNote | null>(null);
  const [isPlayingPassage, setIsPlayingPassage] = useState(false);

  useEffect(() => {
    async function init() {
      const current = await loadActiveLesson();
      setLesson(current);
      const customNotes = await loadCustomRevisionNotes();
      const revNote = customNotes[current.id] || getRevisionNoteForLesson(current.id);
      setNote(revNote);
    }
    init();

    return () => {
      stopSpeech();
    };
  }, []);

  const handleReadPassage = () => {
    if (!note) return;
    if (isPlayingPassage) {
      stopSpeech();
      setIsPlayingPassage(false);
      return;
    }
    setIsPlayingPassage(true);
    speakSingle(note.samplePassage, {
      language: 'zh-HK',
      rate: 0.82,
      onDone: () => setIsPlayingPassage(false),
    });
  };

  if (!lesson || !note) return null;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header Bar */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth={2.5}>
            <Polyline points="15 18 9 12 15 6" />
          </Svg>
        </TouchableOpacity>

        <View style={styles.headerTitleGroup}>
          <View style={styles.badgeNote}>
            <Text style={styles.badgeNoteText}>筆記</Text>
          </View>
          <Text style={styles.headerTitleText}>溫習筆記</Text>
        </View>

        <Text style={styles.headerRightTag}>{lesson.title}</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Main Banner */}
        <View style={styles.titleSection}>
          <Text style={styles.bigTitle}>{note.title}</Text>
          <Text style={styles.subtitle}>{note.grade} · 課文精讀與生字重點</Text>
        </View>

        {/* Lesson Summary Card */}
        <View style={styles.summaryCard}>
          <Text style={styles.cardHeaderTitle}>📖 課文主題大意</Text>
          <Text style={styles.summaryText}>{note.summary}</Text>
        </View>

        {/* Audio Read-Aloud Card */}
        {note.samplePassage ? (
          <View style={styles.passageCard}>
            <View style={styles.passageHeader}>
              <Text style={styles.cardHeaderTitle}>🎧 課文範讀（廣東話朗讀）</Text>
              <TouchableOpacity
                style={[styles.audioBtn, isPlayingPassage && styles.audioBtnActive]}
                onPress={handleReadPassage}
              >
                <Text style={[styles.audioBtnText, isPlayingPassage && styles.audioBtnTextActive]}>
                  {isPlayingPassage ? '暫停朗讀 ⏸️' : '聽全文朗讀 🔊'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.passageContent}>{note.samplePassage}</Text>
          </View>
        ) : null}

        {/* Stroke Traps / Common Mistakes */}
        {note.strokeTraps && note.strokeTraps.length > 0 && (
          <View style={styles.trapsCard}>
            <Text style={styles.trapsHeaderTitle}>⚠️ 易錯筆順與字形防錯提示</Text>
            {note.strokeTraps.map((trap, idx) => (
              <View key={`trap_${idx}`} style={styles.trapItem}>
                <View style={styles.trapCharBox}>
                  <Text style={styles.trapChar}>{trap.char}</Text>
                </View>
                <View style={styles.trapInfo}>
                  <Text style={styles.trapWarning}>{trap.warning}</Text>
                  <Text style={styles.trapRule}>{trap.correctRule}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Vocabulary Breakdown List */}
        <View style={styles.vocabSection}>
          <Text style={styles.sectionTitle}>📚 默書生字詞語詳解</Text>
          {note.vocabulary.map((v, idx) => (
            <View key={`voc_${idx}`} style={styles.vocabCard}>
              <View style={styles.vocabCardTop}>
                <Text style={styles.vocabWord}>{v.word}</Text>
                <TouchableOpacity
                  style={styles.vocabListenBtn}
                  onPress={() => speakSingle(v.word, { language: 'zh-HK' })}
                >
                  <Text style={styles.vocabListenText}>🔊 聽音</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.vocabPinyinRow}>
                <Text style={styles.pinyinChip}>粵: {v.jyutping}</Text>
                <Text style={styles.pinyinChip}>普: {v.pinyin}</Text>
                <Text style={styles.pinyinChip}>部首: {v.radical}</Text>
                <Text style={styles.pinyinChip}>筆畫: {v.strokes} 畫</Text>
              </View>

              <Text style={styles.vocabMeaning}>【字義】{v.meaning}</Text>
              <Text style={styles.vocabCollocation}>【搭配】{v.collocation}</Text>

              {v.commonErrorNote && (
                <View style={styles.errorNoteBox}>
                  <Text style={styles.errorNoteText}>❗ 提醒：{v.commonErrorNote}</Text>
                </View>
              )}
            </View>
          ))}
        </View>

        {/* Bottom Actions */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.primaryBlackBtn}
            onPress={() => router.push('/stroke-order' as any)}
          >
            <Text style={styles.primaryBlackBtnText}>練習這課筆順 ✍️</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => router.push('/dictation' as any)}
          >
            <Text style={styles.secondaryBtnText}>進入默書練習 🎧</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAFC',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
  },
  backBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badgeNote: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeNoteText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
  },
  headerTitleText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111111',
  },
  headerRightTag: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '600',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  titleSection: {
    alignItems: 'center',
    marginVertical: 10,
  },
  bigTitle: {
    fontSize: 23,
    fontWeight: '900',
    color: '#111111',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#ECECF0',
  },
  cardHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
  },
  summaryText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#374151',
  },
  passageCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#ECECF0',
  },
  passageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  audioBtn: {
    backgroundColor: '#111111',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  audioBtnActive: {
    backgroundColor: '#DC2626',
  },
  audioBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  audioBtnTextActive: {
    color: '#FFFFFF',
  },
  passageContent: {
    fontSize: 14,
    lineHeight: 24,
    color: '#1F2937',
  },
  trapsCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  trapsHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
    marginBottom: 12,
  },
  trapItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 10,
  },
  trapCharBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  trapChar: {
    fontSize: 18,
    fontWeight: '800',
    color: '#78350F',
  },
  trapInfo: {
    flex: 1,
  },
  trapWarning: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B45309',
    marginBottom: 2,
  },
  trapRule: {
    fontSize: 12,
    color: '#4B5563',
    lineHeight: 18,
  },
  vocabSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111111',
    marginBottom: 12,
  },
  vocabCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#ECECF0',
  },
  vocabCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  vocabWord: {
    fontSize: 18,
    fontWeight: '900',
    color: '#111827',
  },
  vocabListenBtn: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  vocabListenText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  vocabPinyinRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  pinyinChip: {
    fontSize: 11,
    color: '#6B7280',
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  vocabMeaning: {
    fontSize: 13,
    lineHeight: 20,
    color: '#374151',
    marginBottom: 4,
  },
  vocabCollocation: {
    fontSize: 13,
    lineHeight: 20,
    color: '#374151',
    marginBottom: 4,
  },
  errorNoteBox: {
    backgroundColor: '#FEF2F2',
    padding: 8,
    borderRadius: 8,
    marginTop: 6,
  },
  errorNoteText: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '600',
  },
  actionRow: {
    gap: 10,
  },
  primaryBlackBtn: {
    backgroundColor: '#111111',
    borderRadius: 28,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBlackBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: '#F3F4F6',
    borderRadius: 28,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#4B5563',
    fontSize: 14,
    fontWeight: '700',
  },
});
