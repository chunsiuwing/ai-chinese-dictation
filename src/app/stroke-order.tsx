import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Svg, { Polyline, Path } from 'react-native-svg';
import { loadActiveLesson, loadWrongWords } from '../lib/storage';
import { getCharacterStrokeData, getCharacterMeta, getStrokeName, type CharStrokeData } from '../lib/strokeService';
import { speakSingle } from '../lib/ttsService';
import { RiceGrid } from '../components/RiceGrid';
import { StrokeFilmstrip } from '../components/StrokeFilmstrip';
import { HandwritingCanvas } from '../components/HandwritingCanvas';
import { AppNavBar } from '../components/AppNavBar';

export default function StrokeOrderScreen() {
  const [charList, setCharList] = useState<string[]>([
    '春', '天', '溫', '暖', '花', '園', '蝴', '蝶', '微', '風', '唱', '歌', '柳', '樹', '燕', '子'
  ]);
  const [selectedChar, setSelectedChar] = useState<string>('暖');
  const [strokeData, setStrokeData] = useState<CharStrokeData | null>(null);
  const [currentStrokeIndex, setCurrentStrokeIndex] = useState<number>(7); // Default to 8th stroke like frame 13
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [mode, setMode] = useState<'learn' | 'write'>('learn');
  const [searchText, setSearchText] = useState<string>('');
  const [searchedWord, setSearchedWord] = useState<string>('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isLoadingStroke, setIsLoadingStroke] = useState<boolean>(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadChar = async (char: string) => {
    setSelectedChar(char);
    if (timerRef.current) clearInterval(timerRef.current);
    setIsAutoPlaying(false);

    setIsLoadingStroke(true);
    const data = await getCharacterStrokeData(char);
    setStrokeData(data);
    setIsLoadingStroke(false);
    // If '暖', start at 8th stroke (index 7) as in video frame 13, else start at index 0
    if (char === '暖' && data && data.strokes.length >= 8) {
      setCurrentStrokeIndex(7);
    } else {
      setCurrentStrokeIndex(0);
    }
  };

  /**
   * 輸入字詞查筆順：抽出中文字，逐字顯示筆順
   */
  const handleSearchWord = async () => {
    const raw = searchText.trim();
    const chars = Array.from(raw).filter((ch) => /[\u3400-\u9FFF\uF900-\uFAFF]/.test(ch));

    if (chars.length === 0) {
      setSearchError('請輸入中文字，例如：溫暖');
      return;
    }

    const uniqueChars = Array.from(new Set(chars));
    setSearchError(null);
    setSearchedWord(raw);

    // 查詢的字放最前，其餘課文生字保留在後面方便切換
    setCharList((prev) => [
      ...uniqueChars,
      ...prev.filter((c) => !uniqueChars.includes(c)),
    ]);

    await loadChar(uniqueChars[0]);
  };

  useEffect(() => {
    async function init() {
      const lesson = await loadActiveLesson();
      const wrong = await loadWrongWords();

      let chars: string[] = [];
      if (lesson && lesson.words.length > 0) {
        chars = lesson.words.flatMap((w) => Array.from(w.word));
      }
      if (wrong && wrong.length > 0) {
        chars = Array.from(new Set([...wrong, ...chars]));
      }

      if (chars.length > 0) {
        setCharList(chars);
        // Default to '暖' if available, as in the video
        const initialChar = chars.includes('暖') ? '暖' : chars[0];
        setSelectedChar(initialChar);
        loadChar(initialChar);
      } else {
        loadChar('暖');
      }
    }
    init();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const handlePrevStroke = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsAutoPlaying(false);
    setCurrentStrokeIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNextStroke = () => {
    if (!strokeData) return;
    if (timerRef.current) clearInterval(timerRef.current);
    setIsAutoPlaying(false);
    setCurrentStrokeIndex((prev) => Math.min(strokeData.strokes.length, prev + 1));
  };

  const handleToggleAutoPlay = () => {
    if (!strokeData || strokeData.strokes.length === 0) return;

    if (isAutoPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      setIsAutoPlaying(false);
      return;
    }

    setIsAutoPlaying(true);
    setCurrentStrokeIndex(0);

    let idx = 0;
    const total = strokeData.strokes.length;

    timerRef.current = setInterval(() => {
      idx += 1;
      if (idx > total) {
        if (timerRef.current) clearInterval(timerRef.current);
        setIsAutoPlaying(false);
      } else {
        setCurrentStrokeIndex(idx);
      }
    }, 850);
  };

  const handleSpeakChar = () => {
    speakSingle(selectedChar, { language: 'zh-HK' });
  };

  const strokes = strokeData?.strokes || [];
  const totalStrokes = strokes.length;
  const isFinished = currentStrokeIndex >= totalStrokes;
  const meta = getCharacterMeta(selectedChar);
  const strokeName = getStrokeName(selectedChar, Math.min(currentStrokeIndex, totalStrokes - 1));
  const searchedChars = Array.from(
    new Set(Array.from(searchedWord).filter((ch) => /[\u3400-\u9FFF\uF900-\uFAFF]/.test(ch)))
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header Bar (Frame 11) */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth={2.5}>
            <Polyline points="15 18 9 12 15 6" />
          </Svg>
        </TouchableOpacity>

        <View style={styles.headerTitleGroup}>
          <Text style={styles.headerTitleText}>筆順</Text>
        </View>

        <Text style={styles.headerRightTag}>默書的字</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Main Title Banner (Frame 10) */}
        <View style={styles.titleSection}>
          <Text style={styles.bigTitle}>默書嘅字，一筆一筆學</Text>
          <Text style={styles.subtitle}>睇清楚每一筆，再用手指寫一次</Text>
        </View>

        {/* 輸入字詞查筆順 */}
        <View style={styles.searchCard}>
          <Text style={styles.searchLabel}>🔍 想查邊個字？輸入字詞即睇筆順</Text>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              value={searchText}
              onChangeText={(text) => {
                setSearchText(text);
                if (searchError) setSearchError(null);
              }}
              placeholder="例如：溫暖、蝴蝶、春天"
              placeholderTextColor="#9CA3AF"
              returnKeyType="search"
              onSubmitEditing={handleSearchWord}
              maxLength={12}
            />
            <TouchableOpacity
              style={styles.searchBtn}
              onPress={handleSearchWord}
              activeOpacity={0.85}
            >
              <Text style={styles.searchBtnText}>查筆順</Text>
            </TouchableOpacity>
          </View>

          {searchError ? (
            <Text style={styles.searchErrorText}>{searchError}</Text>
          ) : searchedChars.length > 0 ? (
            <Text style={styles.searchResultText}>
              正在顯示「{searchedWord}」
              {searchedChars.length > 1 ? '，逐字點選下方睇筆順' : ''}
            </Text>
          ) : (
            <Text style={styles.searchHintText}>支援單字或詞語，每個字都可以獨立睇筆順</Text>
          )}
        </View>

        {/* Character Selector Horizontal Strip (Frame 11 & 13) */}
        <View style={styles.charStripWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.charStripContent}
          >
            {charList.map((char) => {
              const isSelected = char === selectedChar;
              return (
                <TouchableOpacity
                  key={`cs_${char}`}
                  style={[styles.charPill, isSelected && styles.charPillActive]}
                  onPress={() => loadChar(char)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.charPillText,
                      isSelected && styles.charPillTextActive,
                    ]}
                  >
                    {char}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Pronunciation & Radical Info Bar */}
        <View style={styles.charMetaRow}>
          <TouchableOpacity style={styles.audioPronounceBtn} onPress={handleSpeakChar}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="#111111">
              <Path d="M11 5L6 9H2V15H6L11 19V5Z" />
              <Path
                d="M15.54 8.46C16.48 9.4 17 10.66 17 12C17 13.34 16.48 14.6 15.54 15.54"
                stroke="#111111"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </Svg>
            <Text style={styles.audioPronounceText}>
              {meta.jyutping || meta.pinyin
                ? `粵語: ${meta.jyutping || '—'} · 國語: ${meta.pinyin || '—'}`
                : `點擊朗讀「${selectedChar}」`}
            </Text>
          </TouchableOpacity>

          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>
              {meta.radical !== '—'
                ? `部首: ${meta.radical} · 共 ${totalStrokes || meta.strokes} 畫`
                : `共 ${totalStrokes || meta.strokes} 畫`}
            </Text>
          </View>
        </View>

        {/* Display Canvas: Mode Switch (Learn vs Write Myself) */}
        {mode === 'learn' ? (
          <View style={styles.gridSection}>
            {/* The Rice Grid (米字格) Component */}
            <RiceGrid
              size={290}
              strokes={strokes}
              currentStrokeIndex={isFinished ? totalStrokes : currentStrokeIndex}
              charFallback={selectedChar}
              showGhostOutline={!isFinished}
            />

            {/* Stroke Status Label (Frame 11, 13, 15) */}
            <View style={styles.strokeStatusBox}>
              {isLoadingStroke ? (
                <Text style={styles.strokeStatusText}>正在載入筆順資料……</Text>
              ) : !strokeData ? (
                <Text style={styles.notFoundText}>
                  暫時搵唔到「{selectedChar}」嘅筆順資料，請檢查網絡後再試。
                </Text>
              ) : isFinished ? (
                <Text style={styles.strokeStatusTextFinished}>
                  寫完了 · 共 {totalStrokes} 筆
                </Text>
              ) : (
                <Text style={styles.strokeStatusText}>
                  第 <Text style={styles.highlightRed}>{currentStrokeIndex + 1}</Text> 筆（
                  {strokeName}），共 {totalStrokes} 筆
                </Text>
              )}
            </View>

            {/* Stroke Timeline / Filmstrip (Frames 11, 13, 15) */}
            <StrokeFilmstrip
              strokes={strokes}
              currentIndex={currentStrokeIndex}
              onSelectIndex={(idx) => {
                if (timerRef.current) clearInterval(timerRef.current);
                setIsAutoPlaying(false);
                setCurrentStrokeIndex(idx);
              }}
            />
          </View>
        ) : (
          <View style={styles.gridSection}>
            <HandwritingCanvas
              size={290}
              strokes={strokes}
              charFallback={selectedChar}
            />
          </View>
        )}

        {/* Bottom Control Buttons (Frames 11, 13, 15):
            [示範]  [上一筆]  [下一筆]  [自己寫] */}
        <View style={styles.controlRow}>
          <TouchableOpacity
            style={[styles.btnAction, isAutoPlaying && styles.btnActionActive]}
            onPress={handleToggleAutoPlay}
            activeOpacity={0.8}
          >
            <Text style={[styles.btnActionText, isAutoPlaying && styles.btnActionTextActive]}>
              {isAutoPlaying ? '暫停 ⏸️' : '示範 ▶️'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnAction}
            onPress={handlePrevStroke}
            activeOpacity={0.8}
          >
            <Text style={styles.btnActionText}>上一筆</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnAction}
            onPress={handleNextStroke}
            activeOpacity={0.8}
          >
            <Text style={styles.btnActionText}>下一筆</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btnActionBlack, mode === 'write' && styles.btnActionWriteActive]}
            onPress={() => setMode((prev) => (prev === 'learn' ? 'write' : 'learn'))}
            activeOpacity={0.85}
          >
            <Text style={styles.btnActionBlackText}>
              {mode === 'write' ? '看筆順' : '自己寫 ✍️'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Persistent In-App Bottom Navigation Bar */}
      <AppNavBar currentRoute="stroke" />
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
    paddingTop: 12,
  },
  titleSection: {
    alignItems: 'center',
    marginVertical: 10,
  },
  bigTitle: {
    fontSize: 25,
    fontWeight: '900',
    color: '#111111',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
  },
  searchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    marginTop: 6,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000000',
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  searchLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#111111',
    marginBottom: 8,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: 44,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#111111',
    backgroundColor: '#FAFAFC',
  },
  searchBtn: {
    backgroundColor: '#111111',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  searchHintText: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 8,
  },
  searchResultText: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '700',
    marginTop: 8,
  },
  searchErrorText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '700',
    marginTop: 8,
  },
  notFoundText: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },
  charStripWrapper: {
    marginVertical: 12,
  },
  charStripContent: {
    paddingHorizontal: 4,
    gap: 8,
    alignItems: 'center',
  },
  charPill: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 1,
  },
  charPillActive: {
    backgroundColor: '#111111',
    borderColor: '#111111',
  },
  charPillText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#374151',
  },
  charPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  charMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 8,
    paddingHorizontal: 4,
  },
  audioPronounceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  audioPronounceText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
  },
  metaChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  metaChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  gridSection: {
    alignItems: 'center',
    marginVertical: 10,
  },
  strokeStatusBox: {
    marginTop: 14,
    alignItems: 'center',
  },
  strokeStatusText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
  },
  highlightRed: {
    color: '#D32F2F',
    fontWeight: '900',
  },
  strokeStatusTextFinished: {
    fontSize: 15,
    fontWeight: '800',
    color: '#15803D',
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 4,
  },
  btnAction: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 1,
  },
  btnActionActive: {
    backgroundColor: '#FFF7ED',
    borderColor: '#EA580C',
  },
  btnActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  btnActionTextActive: {
    color: '#EA580C',
  },
  btnActionBlack: {
    flex: 1.15,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: '#111111',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 3,
  },
  btnActionWriteActive: {
    backgroundColor: '#4F46E5',
  },
  btnActionBlackText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
