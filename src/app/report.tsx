import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, radius, spacing, type as typo } from '../lib/theme';
import { loadSession, loadTeacherSettings } from '../lib/store';
import type { SessionReport, TeacherSettings } from '../lib/types';
import { LetterBoxes } from '../components/LetterBoxes';
import { Badge, BigButton, Card, SectionTitle } from '../components/ui';

export default function ReportScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const [report, setReport] = useState<SessionReport | null>(null);
  const [prefs, setPrefs] = useState<TeacherSettings | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    (async () => {
      const [session, teacher] = await Promise.all([
        params.id ? loadSession(params.id) : Promise.resolve(null),
        loadTeacherSettings(),
      ]);
      setPrefs(teacher);
      if (session) setReport(session);
      else setMissing(true);
    })();
  }, [params.id]);

  if (missing) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <Text style={typo.h2}>Report not found</Text>
        <BigButton label="Back home" onPress={() => router.replace('/')} />
      </SafeAreaView>
    );
  }

  if (!report || !prefs) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <Text style={typo.muted}>Loading report…</Text>
      </SafeAreaView>
    );
  }

  const total = report.attempts.length;
  const correct = report.attempts.filter((a) => a.correct).length;
  const firstTry = report.attempts.filter((a) => a.correct && a.attempts === 1).length;
  const needsWork = report.attempts.filter((a) => !a.correct || a.attempts > 1);
  const durationMs = report.endedAt - report.startedAt;
  const wrongWords = Array.from(new Set(needsWork.map((a) => a.word)));

  const retry = () =>
    router.push({
      pathname: '/session',
      params: { words: wrongWords.join(',') },
    });

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.replace('/')} hitSlop={10}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
        <Text style={typo.h2}>Lesson report</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* ------------------------------------------------------- summary */}
        <Card style={styles.summary}>
          <Text style={styles.stars}>{'⭐'.repeat(report.stars) || '—'}</Text>
          <Text style={styles.score}>
            {correct} / {total} spelled correctly
          </Text>
          <Text style={typo.muted}>
            {report.listName}
            {prefs.studentName ? ` · ${prefs.studentName}` : ''} ·{' '}
            {new Date(report.endedAt).toLocaleString()} · {Math.round(durationMs / 60000)} min
          </Text>

          <View style={styles.statRow}>
            <Stat label="First try" value={String(firstTry)} tint={colors.success} />
            <Stat
              label="Needed hints"
              value={String(total - firstTry)}
              tint={colors.warn}
            />
            <Stat
              label="Attention"
              value={report.attentionPct != null ? `${report.attentionPct}%` : '—'}
              tint={colors.primary}
            />
          </View>

          <Badge color={report.gazeMode === 'device' ? colors.success : colors.textMuted}>
            {report.gazeMode === 'device'
              ? '👀 ON-DEVICE GAZE TRACKING'
              : '📷 CAMERA ON · APP FOCUS USED FOR ATTENTION'}
          </Badge>
        </Card>

        {/* ------------------------------------------------------- attention */}
        {report.attentionEvents.length > 0 && (
          <>
            <SectionTitle>Attention log 留意力記錄</SectionTitle>
            <Card>
              {report.attentionEvents.map((ev, i) => (
                <View key={`${ev.at}-${i}`} style={styles.eventRow}>
                  <Text style={styles.eventLabel}>{ev.label}</Text>
                  <Text style={styles.eventTime}>
                    {ev.durationMs ? `${Math.round(ev.durationMs / 1000)}s · ` : ''}
                    {new Date(ev.at).toLocaleTimeString()}
                  </Text>
                </View>
              ))}
            </Card>
          </>
        )}

        {/* ----------------------------------------------------------- words */}
        <SectionTitle>Word by word</SectionTitle>
        <View style={{ gap: spacing.sm }}>
          {report.attempts.map((a, i) => (
            <Card key={`${a.word}-${i}`} style={styles.wordCard}>
              <View style={styles.wordHead}>
                <Text style={styles.wordText}>{a.word}</Text>
                {a.zh ? <Text style={styles.wordZh}>{a.zh}</Text> : null}
                <View style={{ flex: 1 }} />
                <Text style={[styles.verdict, { color: a.correct ? colors.success : colors.danger }]}>
                  {a.correct ? (a.attempts === 1 ? '✅ first try' : `✅ in ${a.attempts}`) : '❌ not yet'}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <Text style={typo.muted}>
                  {a.attempts} attempt{a.attempts > 1 ? 's' : ''} ·{' '}
                  {Math.round(a.durationMs / 1000)}s
                  {Object.keys(a.letterErrors).length > 0 &&
                    ` · tricky: ${Object.entries(a.letterErrors)
                      .map(([letter, count]) => `${letter.toUpperCase()}×${count}`)
                      .join(', ')}`}
                </Text>
              </View>

              {(!a.correct || a.attempts > 1) && a.checks.length > 0 && (
                <LetterBoxes checks={a.checks} />
              )}
            </Card>
          ))}
        </View>

        {/* --------------------------------------------------------- actions */}
        {wrongWords.length > 0 && (
          <BigButton
            label={`Practice ${wrongWords.length} tricky word${wrongWords.length > 1 ? 's' : ''} again`}
            icon="🔁"
            onPress={retry}
            style={{ marginTop: spacing.lg }}
          />
        )}
        <BigButton
          label="Back to home"
          variant="ghost"
          onPress={() => router.replace('/')}
          style={{ marginTop: spacing.sm }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value, tint }: { label: string; value: string; tint: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: `${tint}14` }]}>
      <Text style={[styles.statValue, { color: tint }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  close: { fontSize: 20, color: colors.textMuted, width: 28 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2, gap: spacing.sm },
  summary: { alignItems: 'center', gap: 8 },
  stars: { fontSize: 30, letterSpacing: 4 },
  score: { fontSize: 22, fontWeight: '900', color: colors.text },
  statRow: { flexDirection: 'row', gap: 8, marginTop: spacing.sm, alignSelf: 'stretch' },
  stat: { flex: 1, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 20, fontWeight: '900' },
  statLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  eventRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    gap: spacing.md,
  },
  eventLabel: { fontSize: 14, fontWeight: '700', color: colors.text, flex: 1 },
  eventTime: { fontSize: 12, color: colors.textMuted },
  wordCard: { paddingVertical: spacing.md, gap: 6 },
  wordHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordText: { fontSize: 19, fontWeight: '900', color: colors.text },
  wordZh: { fontSize: 13, color: colors.textMuted },
  verdict: { fontSize: 13, fontWeight: '800' },
  metaRow: { flexDirection: 'row' },
});
