import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Svg, { Polyline } from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';
import { loadActiveLesson, saveImportedLesson, saveCurrentPassageText } from '../lib/storage';
import {
  extractTextFromDocx,
  extractTextFromPdf,
  analyzeChinesePassage,
  decodeUtf8Text,
  readUriAsArrayBuffer,
  type RecognizedPassage,
} from '../lib/passageParser';
import {
  getCharacterStrokeData,
  getCharacterMeta,
  getStrokeName,
  type CharStrokeData,
} from '../lib/strokeService';
import { speakSingle } from '../lib/ttsService';
import type { DictationLesson, WordItem } from '../lib/types';
import { RiceGrid } from '../components/RiceGrid';
import { StrokeFilmstrip } from '../components/StrokeFilmstrip';
import { AppNavBar } from '../components/AppNavBar';

const SAMPLE_PASSAGES = [
  {
    title: '《大自然的音樂》',
    content:
      '第五課《大自然的音樂》\n大自然是一位神奇的音樂家。微風輕輕拂過森林，樹葉發出沙沙的聲響，好像在輕聲說話。小鳥在枝頭快樂地唱歌，聲音清脆動聽。清澈的小溪嘩啦啦地流淌，彈奏著歡快的樂曲。當暴風雨來臨時，雷聲隆隆，雨點敲打在窗戶上，演奏出雄壯的交響樂。我們應該用心聆聽大自然的聲音，感受生命的美好與神奇。\n\n生字詞語：\n1. 微風 2. 唱歌 3. 清脆 4. 動聽 5. 流淌 6. 聆聽 7. 神奇 8. 交響樂',
  },
  {
    title: '《美麗的維多利亞港》',
    content:
      '第三課《美麗的維多利亞港》\n每當夜幕低垂，維多利亞港兩岸便亮起了五彩繽紛的燈火。高聳入雲的摩天大樓倒映在海面上，宛如繁星閃爍。渡輪緩緩在海面穿梭，微風吹拂，令人心曠神怡。\n\n生字詞語：\n1. 低垂 2. 摩天大樓 3. 繁星 4. 閃爍 5. 穿梭 6. 心曠神怡',
  },
  {
    title: '《秋天的果園》',
    content:
      '秋天到了，果園裡飄來陣陣果香。紅通通的蘋果掛滿了枝頭，像一個個紅燈籠。農夫們辛勤地在田間收穫，臉上露出了燦爛的笑容。我們珍惜糧食，懂得感恩。\n\n生字詞語：\n1. 果園 2. 果香 3. 蘋果 4. 枝頭 5. 辛勤 6. 收穫 7. 燦爛 8. 感恩',
  },
];

const DEFAULT_PASSAGE_TEXT =
  '春天來了，大自然充滿生機。溫暖的陽光照耀著大地，花園裡開滿了五顏六色的鮮花。美麗的蝴蝶在花叢中翩翩起舞，微風輕輕吹拂著湖水。小鳥在樹枝上快樂地唱歌，河邊的柳樹抽出了嫩綠的新芽。成群結隊的燕子從南方飛回來了。';

export default function DictationSetupScreen() {
  const [lesson, setLesson] = useState<DictationLesson | null>(null);
  const [selectedWords, setSelectedWords] = useState<Record<string, boolean>>({});
  const [currentPassageText, setCurrentPassageText] = useState(DEFAULT_PASSAGE_TEXT);
  const [newWordText, setNewWordText] = useState('');
  const [newWordSentence, setNewWordSentence] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [recognizedResult, setRecognizedResult] = useState<RecognizedPassage | null>(null);
  const [lang, setLang] = useState<'zh-HK' | 'zh-CN'>('zh-HK');

  // Passage View Tab: 'passage' (段落選詞) | 'allWords' (所有詞語) | 'allChars' (所有漢字)
  const [passageViewTab, setPassageViewTab] = useState<'passage' | 'allWords' | 'allChars'>('passage');

  // Word-level Stroke Modal State
  const [showStrokeModal, setShowStrokeModal] = useState(false);
  const [chosenWord, setChosenWord] = useState<string>('溫暖');
  const [chosenWordChars, setChosenWordChars] = useState<string[]>(['溫', '暖']);
  const [activeCharIndex, setActiveCharIndex] = useState<number>(0);
  const [inspectChar, setInspectChar] = useState<string>('溫');
  const [inspectStrokeData, setInspectStrokeData] = useState<CharStrokeData | null>(null);
  const [inspectStrokeIndex, setInspectStrokeIndex] = useState(0);
  const [isAutoPlayingStroke, setIsAutoPlayingStroke] = useState(false);

  const strokeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    async function init() {
      const current = await loadActiveLesson();
      setLesson(current);
      const initialMap: Record<string, boolean> = {};
      current.words.forEach((w) => {
        initialMap[w.id] = true;
      });
      setSelectedWords(initialMap);
    }
    init();

    return () => {
      if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);
    };
  }, []);

  /**
   * Opens the Stroke Order view for ANY chosen word from the passage
   */
  const openWordStrokeChecker = async (word: string) => {
    if (!word || !word.trim()) return;
    const cleanWord = word.trim();
    const chars = Array.from(cleanWord).filter((c) => /[\u4e00-\u9fa5]/.test(c));
    if (chars.length === 0) return;

    setChosenWord(cleanWord);
    setChosenWordChars(chars);
    setActiveCharIndex(0);
    setInspectChar(chars[0]);
    setShowStrokeModal(true);
    setIsAutoPlayingStroke(false);
    if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);

    const data = await getCharacterStrokeData(chars[0]);
    setInspectStrokeData(data);
    setInspectStrokeIndex(0);
  };

  /**
   * Switch character within the chosen word (e.g. from 微 to 風)
   */
  const selectWordCharacter = async (charIndex: number) => {
    if (charIndex < 0 || charIndex >= chosenWordChars.length) return;
    const char = chosenWordChars[charIndex];
    setActiveCharIndex(charIndex);
    setInspectChar(char);
    setIsAutoPlayingStroke(false);
    if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);

    const data = await getCharacterStrokeData(char);
    setInspectStrokeData(data);
    setInspectStrokeIndex(0);
  };

  const toggleStrokeAutoPlay = () => {
    if (!inspectStrokeData || inspectStrokeData.strokes.length === 0) return;
    if (isAutoPlayingStroke) {
      if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);
      setIsAutoPlayingStroke(false);
      return;
    }
    setIsAutoPlayingStroke(true);
    setInspectStrokeIndex(0);

    let idx = 0;
    const total = inspectStrokeData.strokes.length;
    strokeTimerRef.current = setInterval(() => {
      idx += 1;
      if (idx > total) {
        if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);
        setIsAutoPlayingStroke(false);
      } else {
        setInspectStrokeIndex(idx);
      }
    }, 850);
  };

  /**
   * Quick toggle of the chosen word in the dictation checklist
   */
  const toggleChosenWordInDictation = () => {
    if (!lesson) return;
    // Check if word is already in lesson
    const existing = lesson.words.find((w) => w.word === chosenWord);
    if (existing) {
      toggleWord(existing.id);
    } else {
      // Add word as custom item
      const newItem: WordItem = {
        id: 'w_picked_' + chosenWord,
        word: chosenWord,
        pinyin: '',
        jyutping: '',
        sentence: `課文中有「${chosenWord}」。`,
        speechText: `${chosenWord}。課文中有「${chosenWord}」。${chosenWord}。`,
        characters: chosenWordChars,
        selected: true,
      };
      setLesson({
        ...lesson,
        words: [...lesson.words, newItem],
      });
      setSelectedWords((prev) => ({ ...prev, [newItem.id]: true }));
      Alert.alert('已加入默書清單', `已將「${chosenWord}」加入默書溫習！`);
    }
  };

  const toggleWord = (id: string) => {
    setSelectedWords((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleSelectAll = (select: boolean) => {
    if (!lesson) return;
    const newMap: Record<string, boolean> = {};
    lesson.words.forEach((w) => {
      newMap[w.id] = select;
    });
    setSelectedWords(newMap);
  };

  const handleAddCustomWord = () => {
    if (!newWordText.trim() || !lesson) return;
    const word = newWordText.trim();
    const sentence = newWordSentence.trim() || `${word}。`;
    const newItem: WordItem = {
      id: 'custom_' + Date.now(),
      word,
      pinyin: '',
      jyutping: '',
      sentence,
      speechText: `${word}。${sentence}。${word}。`,
      characters: Array.from(word),
      selected: true,
    };
    const updated = {
      ...lesson,
      words: [...lesson.words, newItem],
    };
    setLesson(updated);
    setSelectedWords((prev) => ({ ...prev, [newItem.id]: true }));
    setNewWordText('');
    setNewWordSentence('');
    setShowAddModal(false);
  };

  /**
   * Main function to pick & parse PDF or Word (.docx) files
   */
  const handleUploadDocument = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        // Accept every file so Android providers that report
        // `application/octet-stream` do not grey out valid documents.
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (res.canceled || !res.assets?.[0]) return;

      const asset = res.assets[0];
      const fileName = (asset.name || 'document').toLowerCase();
      const mimeType = (asset.mimeType || '').toLowerCase();
      setIsAnalyzing(true);

      const isPdf = fileName.endsWith('.pdf') || mimeType === 'application/pdf';
      const isWord =
        /\.(docx|docm|dotx|dotm)$/.test(fileName) ||
        fileName.endsWith('.doc') ||
        mimeType.includes('wordprocessingml') ||
        mimeType === 'application/msword';
      const isText =
        fileName.endsWith('.txt') ||
        fileName.endsWith('.md') ||
        mimeType.startsWith('text/');

      if (!isPdf && !isWord && !isText) {
        throw new Error(
          '只支援 PDF、Word（.docx / .doc）或純文字檔。請揀選正確嘅課文檔案。',
        );
      }

      let extractedText = '';
      const buffer = await readUriAsArrayBuffer(asset.uri, (asset as any).file);

      if (isWord) {
        extractedText = await extractTextFromDocx(buffer);
      } else if (isPdf) {
        extractedText = await extractTextFromPdf(buffer);
      } else {
        extractedText = decodeUtf8Text(buffer);
      }

      if (!extractedText.trim()) {
        throw new Error('文檔中未提取到有效中文文字，請確認文檔格式。');
      }

      // Analyze Chinese passage
      const recognized = analyzeChinesePassage(extractedText, asset.name);
      setCurrentPassageText(extractedText);
      saveCurrentPassageText(extractedText);
      setRecognizedResult(recognized);
    } catch (err) {
      console.error('[upload] failed:', err);
      Alert.alert('上載失敗', (err as Error).message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  /**
   * Apply recognized passage as active lesson across the app
   */
  const handleApplyRecognized = async (result: RecognizedPassage) => {
    await saveImportedLesson(
      result.generatedLesson,
      result.passageText,
    );
    setLesson(result.generatedLesson);
    setCurrentPassageText(result.passageText);

    const initialMap: Record<string, boolean> = {};
    result.generatedLesson.words.forEach((w) => {
      initialMap[w.id] = true;
    });
    setSelectedWords(initialMap);
    setRecognizedResult(null);

    Alert.alert(
      '🎉 課文識別成功！',
      `已為《${result.title}》提取 ${result.generatedLesson.words.length} 個生字詞語。點擊段落中任意詞語即可查筆順！`,
    );
  };

  const handleApplySamplePassage = (content: string, sampleTitle: string) => {
    setIsAnalyzing(true);
    setTimeout(() => {
      const recognized = analyzeChinesePassage(content, sampleTitle);
      setIsAnalyzing(false);
      handleApplyRecognized(recognized);
    }, 400);
  };

  const handleApplyPasteText = () => {
    if (!pasteText.trim()) return;
    setIsAnalyzing(true);
    setShowPasteModal(false);
    setTimeout(() => {
      const recognized = analyzeChinesePassage(pasteText.trim(), '貼上之課文段落');
      setIsAnalyzing(false);
      handleApplyRecognized(recognized);
      setPasteText('');
    }, 400);
  };

  const handleStartDictation = () => {
    const chosenCount = Object.values(selectedWords).filter(Boolean).length;
    if (chosenCount === 0) {
      Alert.alert('請選擇詞語', '請至少剔選 1 個詞語放進默書。');
      return;
    }
    router.push('/dictation' as any);
  };

  if (!lesson) return null;

  const words = lesson.words;
  const vocabWordsList = words.map((w) => w.word);

  // Extract ALL unique Chinese characters from the passage
  const allPassageChars = Array.from(
    new Set(Array.from(currentPassageText).filter((c) => /[\u4e00-\u9fa5]/.test(c))),
  );

  // Extract ALL recognized 2-4 character Chinese words from the passage
  const allPassageWords = Array.from(
    new Set([
      ...vocabWordsList,
      ...(currentPassageText.match(/[\u4e00-\u9fa5]{2,4}/g) || []).filter(
        (w) =>
          !['我們', '他們', '因為', '所以', '如果', '但是', '雖然', '而且'].includes(w),
      ),
    ]),
  );

  // Segment passage into interactive clickable tokens
  const sortedVocab = [...allPassageWords].sort((a, b) => b.length - a.length);
  const regexPattern = sortedVocab.length > 0 ? `(${sortedVocab.join('|')})` : '([\\u4e00-\\u9fa5]{2})';
  const passageTokens = currentPassageText.split(new RegExp(regexPattern, 'g')).filter(Boolean);

  const strokes = inspectStrokeData?.strokes || [];
  const inspectMeta = getCharacterMeta(inspectChar);
  const inspectStrokeName = getStrokeName(
    inspectChar,
    Math.min(inspectStrokeIndex, strokes.length - 1),
  );

  const isChosenWordSelected =
    lesson.words.some((w) => w.word === chosenWord && selectedWords[w.id]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header Bar */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth={2.5}>
            <Polyline points="15 18 9 12 15 6" />
          </Svg>
        </TouchableOpacity>

        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle}>新增默書</Text>
        </View>

        <View style={{ width: 32 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Main Title Section */}
        <View style={styles.titleSection}>
          <Text style={styles.bigTitle}>默書？影相或上載文檔就得</Text>
          <Text style={styles.subtitle}>點擊課文中任意詞語，即時觀看該詞筆順分解與示範</Text>
        </View>

        {/* Upload & Import Action Card */}
        <View style={styles.uploadFeatureCard}>
          <View style={styles.uploadHeaderRow}>
            <Text style={styles.uploadTitle}>📄 上載中文課文 / 默書段落</Text>
            <View style={styles.formatTag}>
              <Text style={styles.formatTagText}>PDF / Word / TXT</Text>
            </View>
          </View>
          <Text style={styles.uploadSubtitle}>
            上載 Word / PDF 後，段落中的生字詞語**均可直接點擊查筆順**，並自由挑選溫習！
          </Text>

          <View style={styles.uploadButtonsRow}>
            <TouchableOpacity
              style={styles.mainUploadBtn}
              onPress={handleUploadDocument}
              activeOpacity={0.8}
            >
              <Text style={styles.mainUploadBtnIcon}>📂</Text>
              <View>
                <Text style={styles.mainUploadBtnText}>上載 PDF / Word</Text>
                <Text style={styles.mainUploadBtnSub}>選取手機文檔進行 AI 識別</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pasteBtn}
              onPress={() => setShowPasteModal(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.pasteBtnIcon}>📋</Text>
              <Text style={styles.pasteBtnText}>貼上段落</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Presets */}
          <View style={styles.presetsArea}>
            <Text style={styles.presetsLabel}>快速體驗示範文檔：</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetsScroll}>
              {SAMPLE_PASSAGES.map((sample, i) => (
                <TouchableOpacity
                  key={`sp_${i}`}
                  style={styles.presetChip}
                  onPress={() => handleApplySamplePassage(sample.content, sample.title)}
                >
                  <Text style={styles.presetChipText}>{sample.title}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* Interactive Passage Word Reader Card */}
        <View style={styles.passageReaderCard}>
          <View style={styles.readerHeaderRow}>
            <Text style={styles.readerTitle}>📖 課文段落（點擊任意字詞即查筆順）</Text>
            <TouchableOpacity onPress={() => router.push('/stroke-order' as any)}>
              <Text style={styles.readerActionLink}>筆順主頁 ➔</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.readerInstruction}>
            💡 系統已開放全課文所有字詞！點選段落中**任何詞語或單字**，均可查看每個字的米字格筆順：
          </Text>

          {/* 3 Selection Sub-Tabs */}
          <View style={styles.viewSubTabsRow}>
            <TouchableOpacity
              style={[styles.viewSubTab, passageViewTab === 'passage' && styles.viewSubTabActive]}
              onPress={() => setPassageViewTab('passage')}
            >
              <Text style={[styles.viewSubTabText, passageViewTab === 'passage' && styles.viewSubTabTextActive]}>
                📖 課文原文
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.viewSubTab, passageViewTab === 'allWords' && styles.viewSubTabActive]}
              onPress={() => setPassageViewTab('allWords')}
            >
              <Text style={[styles.viewSubTabText, passageViewTab === 'allWords' && styles.viewSubTabTextActive]}>
                📚 所有詞語 ({allPassageWords.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.viewSubTab, passageViewTab === 'allChars' && styles.viewSubTabActive]}
              onPress={() => setPassageViewTab('allChars')}
            >
              <Text style={[styles.viewSubTabText, passageViewTab === 'allChars' && styles.viewSubTabTextActive]}>
                🔤 所有單字 ({allPassageChars.length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* View 1: Original Passage with clickable tokens */}
          {passageViewTab === 'passage' && (
            <View style={styles.passageContentBox}>
              <View style={styles.passageFlexWrap}>
                {passageTokens.map((token, tIdx) => {
                  const isVocabWord = vocabWordsList.includes(token);
                  const isChineseWord = /^[\u4e00-\u9fa5]{2,}$/.test(token);

                  if (isVocabWord || isChineseWord) {
                    return (
                      <TouchableOpacity
                        key={`pt_${tIdx}`}
                        style={[
                          styles.clickableWordChip,
                          isVocabWord && styles.clickableVocabChip,
                        ]}
                        onPress={() => openWordStrokeChecker(token)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.clickableWordText,
                            isVocabWord && styles.clickableVocabText,
                          ]}
                        >
                          {token}
                        </Text>
                      </TouchableOpacity>
                    );
                  }

                  // Non-word tokens: make single Chinese characters clickable as well!
                  return (
                    <Text key={`pt_${tIdx}`} style={styles.plainTextToken}>
                      {Array.from(token).map((ch, cIdx) => {
                        if (/[\u4e00-\u9fa5]/.test(ch)) {
                          return (
                            <Text
                              key={`tc_${cIdx}`}
                              style={styles.clickableSingleChar}
                              onPress={() => openWordStrokeChecker(ch)}
                            >
                              {ch}
                            </Text>
                          );
                        }
                        return ch;
                      })}
                    </Text>
                  );
                })}
              </View>
            </View>
          )}

          {/* View 2: ALL Words in Passage */}
          {passageViewTab === 'allWords' && (
            <View style={styles.allWordsGridBox}>
              <Text style={styles.gridSectionNote}>點擊任意詞語即可查看該詞所有字的筆順：</Text>
              <View style={styles.allWordsFlexWrap}>
                {allPassageWords.map((pw, idx) => (
                  <TouchableOpacity
                    key={`apw_${idx}`}
                    style={styles.allWordPill}
                    onPress={() => openWordStrokeChecker(pw)}
                  >
                    <Text style={styles.allWordPillText}>{pw}</Text>
                    <Text style={styles.allWordPillSub}>查筆順</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* View 3: ALL Individual Characters in Passage */}
          {passageViewTab === 'allChars' && (
            <View style={styles.allCharsGridBox}>
              <Text style={styles.gridSectionNote}>點擊課文中任何單字直接在米字格看筆順：</Text>
              <View style={styles.allCharsFlexWrap}>
                {allPassageChars.map((ch, idx) => (
                  <TouchableOpacity
                    key={`apc_${idx}`}
                    style={styles.allCharSquare}
                    onPress={() => openWordStrokeChecker(ch)}
                  >
                    <Text style={styles.allCharSquareText}>{ch}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Quick Words Row for 1-Tap Stroke Order */}
          <View style={styles.quickCharsRow}>
            <Text style={styles.quickCharsLabel}>課文詞語查筆順：</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickCharsScroll}>
              {allPassageWords.slice(0, 14).map((pw, i) => (
                <TouchableOpacity
                  key={`qw_${i}`}
                  style={styles.quickWordPill}
                  onPress={() => openWordStrokeChecker(pw)}
                >
                  <Text style={styles.quickWordPillText}>{pw}</Text>
                  <Text style={styles.quickWordPillSub}>✍️查筆順</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* Word Selection Checklist for Dictation */}
        <View style={styles.selectionCard}>
          <View style={styles.selectHeaderRow}>
            <Text style={styles.selectHeaderNote}>剔選要放進默書的詞語（點擊「✍️筆順」直接查字）：</Text>
            <View style={styles.quickSelectRow}>
              <TouchableOpacity onPress={() => handleSelectAll(true)}>
                <Text style={styles.quickLink}>全選</Text>
              </TouchableOpacity>
              <Text style={styles.quickDivider}>·</Text>
              <TouchableOpacity onPress={() => handleSelectAll(false)}>
                <Text style={styles.quickLink}>清除</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* 2-Column Checklist */}
          <View style={styles.twoColumnGrid}>
            {words.map((item) => {
              const checked = !!selectedWords[item.id];
              return (
                <View key={item.id} style={styles.gridItem}>
                  <TouchableOpacity
                    style={styles.gridItemLeft}
                    onPress={() => toggleWord(item.id)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.checkBox, checked && styles.checkBoxChecked]}>
                      {checked && (
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth={3.5}>
                          <Polyline points="20 6 9 17 4 12" />
                        </Svg>
                      )}
                    </View>
                    <Text style={[styles.wordLabel, checked && styles.wordLabelChecked]}>
                      {item.word}
                    </Text>
                  </TouchableOpacity>

                  {/* Direct 筆順 button for the word */}
                  <TouchableOpacity
                    style={styles.checkStrokePill}
                    onPress={() => openWordStrokeChecker(item.word)}
                  >
                    <Text style={styles.checkStrokePillText}>✍️筆順</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>

        {/* Custom Word Input Modal / Box */}
        {showAddModal && (
          <View style={styles.addModalBox}>
            <Text style={styles.addModalTitle}>手動加入生字或詞語</Text>
            <TextInput
              style={styles.inputField}
              placeholder="輸入詞語（例：藍天）"
              placeholderTextColor="#9CA3AF"
              value={newWordText}
              onChangeText={setNewWordText}
            />
            <TextInput
              style={styles.inputField}
              placeholder="輸入例句（例：藍天飄著白雲。）"
              placeholderTextColor="#9CA3AF"
              value={newWordSentence}
              onChangeText={setNewWordSentence}
            />
            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowAddModal(false)}
              >
                <Text style={styles.cancelBtnText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleAddCustomWord}>
                <Text style={styles.confirmBtnText}>加入默書</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Paste Text Modal */}
        <Modal visible={showPasteModal} transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.pasteModalCard}>
              <Text style={styles.pasteModalTitle}>📋 貼上中文默書課文段落</Text>
              <Text style={styles.pasteModalSub}>
                可從 WhatsApp、學校手冊或電郵複製課文段落，AI 會自動識別標題、生字與例句：
              </Text>
              <TextInput
                style={styles.pasteTextArea}
                multiline
                numberOfLines={7}
                placeholder="在此貼上課文文字……"
                placeholderTextColor="#9CA3AF"
                value={pasteText}
                onChangeText={setPasteText}
              />
              <View style={styles.modalBtnsRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setShowPasteModal(false)}
                >
                  <Text style={styles.cancelBtnText}>取消</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={handleApplyPasteText}
                >
                  <Text style={styles.confirmBtnText}>AI 識別段落</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Recognition Review Modal */}
        {recognizedResult && (
          <Modal visible={!!recognizedResult} transparent animationType="fade">
            <View style={styles.modalBackdrop}>
              <View style={styles.recognizedCard}>
                <Text style={styles.recTitle}>✨ AI 已識別課文段落！</Text>
                <Text style={styles.recSub}>
                  課文標題：<Text style={{ fontWeight: '800', color: '#111' }}>{recognizedResult.title}</Text>
                </Text>

                <View style={styles.recPassagePreview}>
                  <Text style={styles.recPassageText} numberOfLines={4}>
                    {recognizedResult.passageText}
                  </Text>
                </View>

                <Text style={styles.recVocabHeader}>
                  識別出 {recognizedResult.words.length} 個生字詞語（點擊詞語直接查筆順）：
                </Text>
                <View style={styles.recVocabWrap}>
                  {recognizedResult.words.map((w, idx) => (
                    <TouchableOpacity
                      key={`rw_${idx}`}
                      style={styles.recVocabChip}
                      onPress={() => openWordStrokeChecker(w.word)}
                    >
                      <Text style={styles.recVocabChipText}>{w.word} ✍️</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.recActionsRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => setRecognizedResult(null)}
                  >
                    <Text style={styles.cancelBtnText}>重新選取</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.confirmBtn}
                    onPress={() => handleApplyRecognized(recognizedResult)}
                  >
                    <Text style={styles.confirmBtnText}>使用並設定默書 ➔</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        )}

        {/* =========================================================
            Word-Level Interactive Stroke Order Modal
            Shows the exact chosen word, its characters tabs, and Rice Grid!
            ========================================================= */}
        <Modal visible={showStrokeModal} transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.strokeModalCard}>
              {/* Word Header */}
              <View style={styles.wordStrokeHeader}>
                <View style={styles.wordStrokeTitleWrap}>
                  <Text style={styles.wordStrokeLabel}>詞語筆順教學</Text>
                  <Text style={styles.wordStrokeName}>【{chosenWord}】</Text>
                </View>
                <TouchableOpacity
                  style={styles.soundBtn}
                  onPress={() => speakSingle(chosenWord, { language: 'zh-HK' })}
                >
                  <Text style={styles.soundBtnText}>🔊 粵讀「{chosenWord}」</Text>
                </TouchableOpacity>
              </View>

              {/* Character Selector Tabs for the chosen word */}
              <View style={styles.wordCharTabsRow}>
                <Text style={styles.wordCharTabsLabel}>生字分解：</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wordCharTabsList}>
                  {chosenWordChars.map((ch, idx) => {
                    const isActive = idx === activeCharIndex;
                    return (
                      <TouchableOpacity
                        key={`wch_${idx}`}
                        style={[styles.wordCharTab, isActive && styles.wordCharTabActive]}
                        onPress={() => selectWordCharacter(idx)}
                      >
                        <Text style={[styles.wordCharTabText, isActive && styles.wordCharTabTextActive]}>
                          第 {idx + 1} 字 · {ch}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Character Meta */}
              <View style={styles.charInfoBar}>
                <Text style={styles.charInfoText}>
                  正在學習：<Text style={{ fontWeight: '900', color: '#111' }}>{inspectChar}</Text> · 部首：{inspectMeta.radical} · 總筆劃：{strokes.length || inspectMeta.strokes} 畫
                </Text>
              </View>

              {/* Rice Grid Component */}
              <View style={styles.gridModalWrapper}>
                <RiceGrid
                  size={230}
                  strokes={strokes}
                  currentStrokeIndex={
                    inspectStrokeIndex >= strokes.length
                      ? strokes.length
                      : inspectStrokeIndex
                  }
                  charFallback={inspectChar}
                  showGhostOutline={inspectStrokeIndex < strokes.length}
                />

                <Text style={styles.modalStrokeStatus}>
                  {inspectStrokeIndex >= strokes.length ? (
                    <Text style={{ color: '#15803D', fontWeight: '800' }}>
                      「{inspectChar}」字寫完了 · 共 {strokes.length} 筆
                    </Text>
                  ) : (
                    <Text>
                      第 <Text style={{ color: '#D32F2F', fontWeight: '900' }}>{inspectStrokeIndex + 1}</Text> 筆（
                      {inspectStrokeName}），共 {strokes.length} 筆
                    </Text>
                  )}
                </Text>

                {/* Filmstrip */}
                <StrokeFilmstrip
                  strokes={strokes}
                  currentIndex={inspectStrokeIndex}
                  onSelectIndex={(idx) => {
                    if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);
                    setIsAutoPlayingStroke(false);
                    setInspectStrokeIndex(idx);
                  }}
                />
              </View>

              {/* Action Buttons */}
              <View style={styles.strokeModalControlRow}>
                <TouchableOpacity
                  style={[styles.modalCtrlBtn, isAutoPlayingStroke && styles.modalCtrlBtnActive]}
                  onPress={toggleStrokeAutoPlay}
                >
                  <Text style={[styles.modalCtrlBtnText, isAutoPlayingStroke && styles.modalCtrlBtnTextActive]}>
                    {isAutoPlayingStroke ? '暫停 ⏸️' : '示範 ▶️'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalCtrlBtn}
                  onPress={() => {
                    if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);
                    setIsAutoPlayingStroke(false);
                    setInspectStrokeIndex((prev) => Math.max(0, prev - 1));
                  }}
                >
                  <Text style={styles.modalCtrlBtnText}>上一筆</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalCtrlBtn}
                  onPress={() => {
                    if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);
                    setIsAutoPlayingStroke(false);
                    setInspectStrokeIndex((prev) => Math.min(strokes.length, prev + 1));
                  }}
                >
                  <Text style={styles.modalCtrlBtnText}>下一筆</Text>
                </TouchableOpacity>
              </View>

              {/* Bottom Buttons: Add to Dictation & Close */}
              <View style={styles.modalBottomBar}>
                <TouchableOpacity
                  style={[styles.toggleDictBtn, isChosenWordSelected && styles.toggleDictBtnActive]}
                  onPress={toggleChosenWordInDictation}
                >
                  <Text style={[styles.toggleDictBtnText, isChosenWordSelected && styles.toggleDictBtnTextActive]}>
                    {isChosenWordSelected ? '✓ 已在默書清單' : '➕ 加進默書溫習'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => {
                    if (strokeTimerRef.current) clearInterval(strokeTimerRef.current);
                    setShowStrokeModal(false);
                  }}
                >
                  <Text style={styles.modalCloseBtnText}>完成</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Dictation Settings */}
        <View style={styles.settingsCard}>
          <Text style={styles.settingsTitle}>默書播放設定</Text>
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>朗讀語音</Text>
            <View style={styles.segmented}>
              <TouchableOpacity
                style={[styles.segBtn, lang === 'zh-HK' && styles.segBtnActive]}
                onPress={() => setLang('zh-HK')}
              >
                <Text style={[styles.segBtnText, lang === 'zh-HK' && styles.segBtnTextActive]}>
                  廣東話 (粵語)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segBtn, lang === 'zh-CN' && styles.segBtnActive]}
                onPress={() => setLang('zh-CN')}
              >
                <Text style={[styles.segBtnText, lang === 'zh-CN' && styles.segBtnTextActive]}>
                  普通話
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>讀法次序</Text>
            <Text style={styles.settingValue}>詞語 ➔ 例句 ➔ 詞語</Text>
          </View>
        </View>

        {/* Big Black Button: 設定默書 */}
        <TouchableOpacity
          style={styles.bigSetBtn}
          onPress={handleStartDictation}
          activeOpacity={0.85}
        >
          <Text style={styles.bigSetBtnText}>設定默書</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Loading Overlay */}
      {isAnalyzing && (
        <View style={styles.loadingBackdrop}>
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#111" />
            <Text style={styles.loadingText}>AI 正在識別文檔段落與生字……</Text>
          </View>
        </View>
      )}
      {/* Persistent In-App Bottom Navigation Bar */}
      <AppNavBar currentRoute="setup" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F7F9',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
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
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111111',
  },
  scrollContent: {
    padding: 20,
  },
  titleSection: {
    alignItems: 'center',
    marginVertical: 12,
  },
  bigTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#111111',
    letterSpacing: 0.5,
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
  uploadFeatureCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#4F46E5',
    shadowColor: '#4F46E5',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
  uploadHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  uploadTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  formatTag: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  formatTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },
  uploadSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 18,
    marginBottom: 12,
  },
  uploadButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  mainUploadBtn: {
    flex: 1.6,
    backgroundColor: '#111111',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mainUploadBtnIcon: {
    fontSize: 22,
  },
  mainUploadBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  mainUploadBtnSub: {
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 1,
  },
  pasteBtn: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  pasteBtnIcon: {
    fontSize: 18,
    marginBottom: 2,
  },
  pasteBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  presetsArea: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
  },
  presetsLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    marginBottom: 6,
  },
  presetsScroll: {
    gap: 8,
  },
  presetChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  passageReaderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECECF0',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
  },
  readerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  readerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111',
  },
  readerActionLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  readerInstruction: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 10,
    lineHeight: 18,
  },
  viewSubTabsRow: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 3,
    gap: 4,
    marginBottom: 10,
  },
  viewSubTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
  },
  viewSubTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
  },
  viewSubTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
  },
  viewSubTabTextActive: {
    color: '#111111',
    fontWeight: '900',
  },
  allWordsGridBox: {
    backgroundColor: '#FAF8F2',
    borderWidth: 1,
    borderColor: '#EFE7DA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  gridSectionNote: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78350F',
    marginBottom: 8,
  },
  allWordsFlexWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  allWordPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2D3BE',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  allWordPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#78350F',
  },
  allWordPillSub: {
    fontSize: 9,
    color: '#4F46E5',
    fontWeight: '700',
  },
  allCharsGridBox: {
    backgroundColor: '#FAF8F2',
    borderWidth: 1,
    borderColor: '#EFE7DA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  allCharsFlexWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  allCharSquare: {
    width: 34,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4C7B5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  allCharSquareText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  clickableSingleChar: {
    color: '#1E3A8A',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  passageContentBox: {
    backgroundColor: '#FAF8F2',
    borderWidth: 1,
    borderColor: '#EFE7DA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  passageFlexWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 6,
  },
  clickableWordChip: {
    backgroundColor: '#F3E8D6',
    borderWidth: 1,
    borderColor: '#E2D3BE',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    marginHorizontal: 2,
  },
  clickableVocabChip: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
  },
  clickableWordText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#78350F',
  },
  clickableVocabText: {
    color: '#4338CA',
  },
  plainTextToken: {
    fontSize: 15,
    color: '#44403C',
    lineHeight: 24,
  },
  quickCharsRow: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
  },
  quickCharsLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    marginBottom: 6,
  },
  quickCharsScroll: {
    gap: 6,
  },
  quickWordPill: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  quickWordPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#111',
  },
  quickWordPillSub: {
    fontSize: 9,
    color: '#4F46E5',
    fontWeight: '700',
  },
  selectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECECF0',
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
  },
  selectHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  selectHeaderNote: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
    flex: 1,
  },
  quickSelectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  quickDivider: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  twoColumnGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  gridItem: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  gridItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#D1D5DB',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkBoxChecked: {
    backgroundColor: '#111111',
    borderColor: '#111111',
  },
  wordLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6B7280',
  },
  wordLabelChecked: {
    color: '#111111',
    fontWeight: '800',
  },
  checkStrokePill: {
    backgroundColor: '#EEF2FF',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  checkStrokePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#4F46E5',
  },
  addModalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  addModalTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  inputField: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
    marginBottom: 10,
  },
  modalBtnsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
  },
  cancelBtnText: {
    fontSize: 13,
    color: '#4B5563',
    fontWeight: '600',
  },
  confirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#111111',
  },
  confirmBtnText: {
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  pasteModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
  },
  pasteModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 4,
  },
  pasteModalSub: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 18,
    marginBottom: 10,
  },
  pasteTextArea: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: '#111',
    height: 140,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  recognizedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
  },
  recTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#111',
    marginBottom: 4,
  },
  recSub: {
    fontSize: 13,
    color: '#4B5563',
    marginBottom: 12,
  },
  recPassagePreview: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  recPassageText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#334155',
  },
  recVocabHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111',
    marginBottom: 8,
  },
  recVocabWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 16,
  },
  recVocabChip: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  recVocabChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4338CA',
  },
  recActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },

  /* Word Stroke Modal */
  strokeModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    maxHeight: '88%',
  },
  wordStrokeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingBottom: 8,
  },
  wordStrokeTitleWrap: {
    flexDirection: 'column',
  },
  wordStrokeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  wordStrokeName: {
    fontSize: 20,
    fontWeight: '900',
    color: '#111827',
  },
  soundBtn: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  soundBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111',
  },
  wordCharTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 8,
  },
  wordCharTabsLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
    marginRight: 6,
  },
  wordCharTabsList: {
    gap: 8,
  },
  wordCharTab: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  wordCharTabActive: {
    backgroundColor: '#111111',
    borderColor: '#111111',
  },
  wordCharTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4B5563',
  },
  wordCharTabTextActive: {
    color: '#FFFFFF',
  },
  charInfoBar: {
    backgroundColor: '#F8FAFC',
    width: '100%',
    padding: 8,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 6,
  },
  charInfoText: {
    fontSize: 12,
    color: '#4B5563',
  },
  gridModalWrapper: {
    alignItems: 'center',
    marginVertical: 4,
  },
  modalStrokeStatus: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  strokeModalControlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 8,
    marginTop: 8,
  },
  modalCtrlBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  modalCtrlBtnActive: {
    backgroundColor: '#FFF7ED',
    borderColor: '#EA580C',
  },
  modalCtrlBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  modalCtrlBtnTextActive: {
    color: '#EA580C',
  },
  modalBottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 10,
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
  },
  toggleDictBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    alignItems: 'center',
  },
  toggleDictBtnActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  toggleDictBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#4338CA',
  },
  toggleDictBtnTextActive: {
    color: '#15803D',
  },
  modalCloseBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  modalCloseBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  settingsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#ECECF0',
  },
  settingsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  settingLabel: {
    fontSize: 13,
    color: '#4B5563',
    fontWeight: '600',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  segBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  segBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 4,
  },
  segBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  segBtnTextActive: {
    color: '#111111',
    fontWeight: '700',
  },
  settingValue: {
    fontSize: 13,
    color: '#111827',
    fontWeight: '600',
  },
  bigSetBtn: {
    backgroundColor: '#111111',
    borderRadius: 30,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 10,
    elevation: 4,
  },
  bigSetBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  loadingBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  loadingBox: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 18,
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111',
  },
});
