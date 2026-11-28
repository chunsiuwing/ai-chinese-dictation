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
import Svg, { Path, Circle } from 'react-native-svg';
import { loadActiveLesson, loadStudentProfile, type StudentProfile } from '../lib/storage';
import type { DictationLesson } from '../lib/types';
import { AppNavBar } from '../components/AppNavBar';

export default function HomeScreen() {
  const [activeLesson, setActiveLesson] = useState<DictationLesson | null>(null);
  const [profile, setProfile] = useState<StudentProfile>({ name: '樂樂', grade: '小三' });
  const [activeTab, setActiveTab] = useState<'默書' | '筆順' | '溫習筆記'>('默書');
  const [isParentMode, setIsParentMode] = useState<boolean>(true);

  useEffect(() => {
    async function loadData() {
      const current = await loadActiveLesson();
      const stProfile = await loadStudentProfile();
      setActiveLesson(current);
      setProfile(stProfile);
    }
    loadData();
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          {/* AI中文老師 Logo Icon */}
          <View style={styles.logoBadge}>
            <Text style={styles.logoBadgeText}>AI</Text>
          </View>
          <Text style={styles.brandTitle}>AI中文老師</Text>
        </View>

        <View style={styles.topRightIcons}>
          {/* Mode Switcher Badge */}
          <TouchableOpacity
            style={[styles.roleBadge, isParentMode ? styles.parentBadge : styles.studentBadge]}
            onPress={() => setIsParentMode((prev) => !prev)}
          >
            <Text
              style={[
                styles.roleBadgeText,
                isParentMode ? styles.parentBadgeText : styles.studentBadgeText,
              ]}
            >
              {isParentMode ? '家長' : '學生'}
            </Text>
          </TouchableOpacity>

          {/* Search Icon */}
          <TouchableOpacity style={styles.iconBtn}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#222" strokeWidth={2}>
              <Circle cx={11} cy={11} r={8} />
              <Path d="m21 21-4.3-4.3" strokeLinecap="round" />
            </Svg>
          </TouchableOpacity>

          {/* More Menu Icon */}
          <TouchableOpacity style={styles.iconBtn}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#222" strokeWidth={2}>
              <Circle cx={12} cy={12} r={1.5} fill="#222" />
              <Circle cx={6} cy={12} r={1.5} fill="#222" />
              <Circle cx={18} cy={12} r={1.5} fill="#222" />
            </Svg>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Main Hero Banner: 抄十題，不如識一題 */}
        <View style={styles.heroBanner}>
          <View style={styles.heroCenterLogo}>
            <View style={styles.largeLogoBox}>
              <Text style={styles.largeLogoLetter}>AI</Text>
            </View>
            <Text style={styles.largeBrandName}>AI中文老師</Text>
          </View>

          <Text style={styles.sloganPrimary}>抄十題，不如識一題</Text>
          <Text style={styles.sloganSubtitle}>陪小朋友溫書嘅 AI，家長睇得見</Text>

          {/* Student Profile Pill */}
          <View style={styles.profileChip}>
            <Text style={styles.profileChipText}>
              👦 {profile.name} · {profile.grade}
            </Text>
          </View>
        </View>

        {/* 3 Feature Pills: 默書 | 筆順 | 溫習筆記 */}
        <View style={styles.pillContainer}>
          {(['默書', '筆順', '溫習筆記'] as const).map((tab) => {
            const isCurrent = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.featurePill, isCurrent && styles.featurePillActive]}
                onPress={() => {
                  setActiveTab(tab);
                  if (tab === '默書') router.push('/dictation-setup' as any);
                  if (tab === '筆順') router.push('/stroke-order' as any);
                  if (tab === '溫習筆記') router.push('/revision-notes' as any);
                }}
              >
                <Text style={[styles.featurePillText, isCurrent && styles.featurePillTextActive]}>
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Feature 1 Card: 默書？影低課本就得 */}
        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.badgeParent}>
              <Text style={styles.badgeParentText}>家長</Text>
            </View>
            <Text style={styles.cardHeaderTitle}>新增默書</Text>
          </View>

          <Text style={styles.featureHeadline}>默書？影低課本就得</Text>
          <Text style={styles.featureDesc}>AI 讀出生字，你剔選要默邊啲</Text>

          {/* Textbook Preview Component */}
          <TouchableOpacity
            style={styles.textbookBox}
            activeOpacity={0.85}
            onPress={() => router.push('/dictation-setup' as any)}
          >
            <View style={styles.textbookLeft}>
              <Text style={styles.tbLessonTitle}>{activeLesson?.title ?? '第五課 春天來了'}</Text>
              <View style={styles.tbLines}>
                <View style={styles.tbLine1} />
                <View style={styles.tbLine2} />
              </View>
              <View style={styles.tbVocabGrid}>
                {(activeLesson?.words ?? []).slice(0, 8).map((w) => (
                  <Text key={w.id} style={styles.tbWordItem}>
                    {w.word}
                  </Text>
                ))}
              </View>
            </View>

            <View style={styles.textbookRight}>
              <Text style={styles.tbTitle}>{activeLesson?.sourceImageTitle ?? '課本相片 1'}</Text>
              <Text style={styles.tbSub}>讀到 {activeLesson?.words.length ?? 8} 個詞語</Text>
              <View style={styles.actionPill}>
                <Text style={styles.actionPillText}>開始設定 ➔</Text>
              </View>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.primaryBlackBtn}
            onPress={() => router.push('/dictation-setup' as any)}
          >
            <Text style={styles.primaryBlackBtnText}>進入默書設定</Text>
          </TouchableOpacity>
        </View>

        {/* Feature 2 Card: AI中文老師 讀，佢寫喺紙上 */}
        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.badgeStudent}>
              <Text style={styles.badgeStudentText}>學生</Text>
            </View>
            <Text style={styles.cardHeaderTitle}>即時默書練習</Text>
          </View>

          <Text style={styles.featureHeadline}>AI中文老師 讀，佢寫喺紙上</Text>
          <Text style={styles.featureDesc}>廣東話讀出詞語、例句，再讀一次</Text>

          <View style={styles.dictationTeaser}>
            <View style={styles.miniSpeakerBox}>
              <Svg width={24} height={24} viewBox="0 0 24 24" fill="#FFFFFF">
                <Path d="M11 5L6 9H2V15H6L11 19V5Z" fill="#FFFFFF" />
                <Path
                  d="M15.54 8.46C16.48 9.4 17 10.66 17 12C17 13.34 16.48 14.6 15.54 15.54"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </Svg>
            </View>
            <View style={styles.dictationTeaserText}>
              <Text style={styles.teaserSample}>🔊 「溫暖。春天的陽光很溫暖。溫暖。」</Text>
              <Text style={styles.teaserHint}>標準粵語朗讀 · 支援慢速重複</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryBlackBtn}
            onPress={() => router.push('/dictation' as any)}
          >
            <Text style={styles.primaryBlackBtnText}>開始真人默書模式</Text>
          </TouchableOpacity>
        </View>

        {/* Feature 3 Card: 默書嘅字，一筆一筆學 */}
        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.badgeStudent}>
              <Text style={styles.badgeStudentText}>學生</Text>
            </View>
            <Text style={styles.cardHeaderTitle}>筆順教學</Text>
          </View>

          <Text style={styles.featureHeadline}>默書嘅字，一筆一筆學</Text>
          <Text style={styles.featureDesc}>睇清楚每一筆，再用手指寫一次</Text>

          <View style={styles.strokePreviewRow}>
            {['春', '天', '溫', '暖', '花', '園', '蝴', '蝶'].map((char, i) => (
              <TouchableOpacity
                key={char}
                style={[styles.charBubble, char === '暖' && styles.charBubbleActive]}
                onPress={() => router.push('/stroke-order' as any)}
              >
                <Text style={[styles.charBubbleText, char === '暖' && styles.charBubbleTextActive]}>
                  {char}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={styles.primaryBlackBtn}
            onPress={() => router.push('/stroke-order' as any)}
          >
            <Text style={styles.primaryBlackBtnText}>練習生字筆順</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Persistent In-App Bottom Navigation Bar */}
      <AppNavBar currentRoute="home" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F8FA',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoBadge: {
    width: 32,
    height: 32,
    backgroundColor: '#111111',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoBadgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    fontFamily: 'System',
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111111',
    letterSpacing: -0.5,
  },
  topRightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  parentBadge: {
    backgroundColor: '#FFF1EC',
  },
  studentBadge: {
    backgroundColor: '#EEF4FF',
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  parentBadgeText: {
    color: '#D94824',
  },
  studentBadgeText: {
    color: '#2563EB',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingBottom: 30,
  },
  heroBanner: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  heroCenterLogo: {
    alignItems: 'center',
    marginBottom: 16,
  },
  largeLogoBox: {
    width: 58,
    height: 58,
    backgroundColor: '#111111',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 4,
  },
  largeLogoLetter: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
  },
  largeBrandName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#4B5563',
  },
  sloganPrimary: {
    fontSize: 27,
    fontWeight: '900',
    color: '#111111',
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  sloganSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 12,
  },
  profileChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
  },
  profileChipText: {
    fontSize: 12,
    color: '#4B5563',
    fontWeight: '600',
  },
  pillContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 16,
    marginVertical: 18,
    gap: 8,
  },
  featurePill: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000000',
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  featurePillActive: {
    backgroundColor: '#111111',
    borderColor: '#111111',
  },
  featurePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4B5563',
  },
  featurePillTextActive: {
    color: '#FFFFFF',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#EDEDF2',
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  badgeParent: {
    backgroundColor: '#FFF1ED',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeParentText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D94824',
  },
  badgeStudent: {
    backgroundColor: '#EEF4FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeStudentText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  cardHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
  featureHeadline: {
    fontSize: 22,
    fontWeight: '900',
    color: '#111111',
    marginBottom: 4,
  },
  featureDesc: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 16,
  },
  textbookBox: {
    flexDirection: 'row',
    backgroundColor: '#FCFAF6',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EFE9DE',
    padding: 12,
    marginBottom: 16,
    alignItems: 'center',
  },
  textbookLeft: {
    width: 140,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#E5DFD4',
  },
  tbLessonTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#292524',
    marginBottom: 4,
  },
  tbLines: {
    gap: 2,
    marginBottom: 6,
  },
  tbLine1: {
    height: 2.5,
    backgroundColor: '#E7E2D5',
    width: '90%',
  },
  tbLine2: {
    height: 2.5,
    backgroundColor: '#E7E2D5',
    width: '70%',
  },
  tbVocabGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
  },
  tbWordItem: {
    fontSize: 7.5,
    color: '#44403C',
    fontWeight: '600',
    backgroundColor: '#FAF7EE',
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 2,
  },
  textbookRight: {
    flex: 1,
    paddingLeft: 14,
  },
  tbTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
  },
  tbSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
    marginBottom: 10,
  },
  actionPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  dictationTeaser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#EEEEEE',
  },
  miniSpeakerBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#111111',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dictationTeaserText: {
    flex: 1,
  },
  teaserSample: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 2,
  },
  teaserHint: {
    fontSize: 11,
    color: '#6B7280',
  },
  strokePreviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  charBubble: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  charBubbleActive: {
    backgroundColor: '#111111',
    borderColor: '#111111',
  },
  charBubbleText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
  },
  charBubbleTextActive: {
    color: '#FFFFFF',
  },
  primaryBlackBtn: {
    backgroundColor: '#111111',
    borderRadius: 28,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  primaryBlackBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
