import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { colors, radius, spacing, type as typo } from '../lib/theme';
import {
  AI_PRESETS,
  DEFAULT_AI,
  hasCloudAi,
  loadAiSettings,
  saveAiSettings,
  type AiSettings,
} from '../lib/ai/settings';
import { testConnection } from '../lib/ai/client';
import { loadTeacherSettings, saveTeacherSettings } from '../lib/store';
import type { TeacherSettings } from '../lib/types';
import { Badge, BigButton, Card, Chip, SectionTitle } from '../components/ui';

export default function SettingsScreen() {
  const [ai, setAi] = useState<AiSettings>(DEFAULT_AI);
  const [prefs, setPrefs] = useState<TeacherSettings | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const [aiSettings, teacher] = await Promise.all([loadAiSettings(), loadTeacherSettings()]);
      setAi(aiSettings);
      setPrefs(teacher);
      setLoaded(true);
    })();
  }, []);

  const persistAi = async (next: AiSettings) => {
    setAi(next);
    if (loaded) await saveAiSettings(next);
  };

  const persistPrefs = async (next: TeacherSettings) => {
    setPrefs(next);
    if (loaded) await saveTeacherSettings(next);
  };

  const pickProvider = (id: string) => {
    const preset = AI_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    persistAi({
      ...ai,
      provider: id,
      baseUrl: preset.baseUrl || '',
      model: preset.model || '',
    });
    setTestResult(null);
  };

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const msg = await testConnection(ai);
      setTestResult({ ok: true, text: msg });
    } catch (e) {
      setTestResult({ ok: false, text: (e as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const saveVoice = () => {
    if (prefs) void saveTeacherSettings(prefs);
  };

  if (!prefs) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </SafeAreaView>
    );
  }

  const preset = AI_PRESETS.find((p) => p.id === ai.provider);
  const needsKey = preset?.needsKey ?? false;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
        <Text style={typo.h2}>Settings</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* ------------------------------------------------------------ AI */}
        <SectionTitle>AI coach</SectionTitle>
        <Card style={styles.block}>
          <View style={styles.wrapRow}>
            {AI_PRESETS.map((p) => (
              <Chip
                key={p.id}
                label={p.label}
                active={ai.provider === p.id}
                onPress={() => pickProvider(p.id)}
              />
            ))}
          </View>

          {needsKey && (
            <>
              <Field
                label="Base URL"
                value={ai.baseUrl}
                placeholder="https://api.openai.com/v1"
                onChangeText={(baseUrl) => persistAi({ ...ai, baseUrl })}
                autoCapitalize="none"
              />
              <Field
                label="Model"
                value={ai.model}
                placeholder="gpt-4o-mini"
                onChangeText={(model) => persistAi({ ...ai, model })}
                autoCapitalize="none"
              />
              <Field
                label="API key"
                value={ai.apiKey}
                placeholder="sk-…"
                secureTextEntry
                onChangeText={(apiKey) => {
                  setAi({ ...ai, apiKey });
                }}
                onEndEditing={() => saveAiSettings(ai)}
                autoCapitalize="none"
              />
              <BigButton
                label="Test connection"
                variant="soft"
                compact
                loading={testing}
                onPress={runTest}
              />
              {testResult && (
                <Text style={[styles.testLine, { color: testResult.ok ? colors.success : colors.danger }]}>
                  {testResult.ok ? '✅ ' : '⚠️ '}
                  {testResult.text}
                </Text>
              )}
            </>
          )}

          <Text style={typo.muted}>
            {hasCloudAi(ai)
              ? 'The AI verifies the syllable/phonics lesson, words the hints and transcribes voice. Grading (right/wrong) is always decided on this device.'
              : 'Built-in mode: blending lessons and hints run on-device. Voice spelling (mic → letters) needs an OpenAI/Groq-compatible key.'}
          </Text>
        </Card>

        {/* --------------------------------------------------------- voice */}
        <SectionTitle>Reading &amp; voice</SectionTitle>
        <Card style={styles.block}>
          <Text style={styles.fieldLabel}>Reading speed</Text>
          <View style={styles.wrapRow}>
            {[
              { label: '🐢 Slow', value: 0.6 },
              { label: '🚶 Normal', value: 0.75 },
              { label: '🏃 Fast', value: 0.95 },
            ].map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                active={prefs.rate === opt.value}
                onPress={() => persistPrefs({ ...prefs, rate: opt.value })}
              />
            ))}
          </View>

          <Text style={styles.fieldLabel}>Voice language</Text>
          <View style={styles.wrapRow}>
            {[
              { label: '🇺🇸 English (US)', value: 'en-US' },
              { label: '🇬🇧 English (UK)', value: 'en-GB' },
              { label: '🇭🇰 中文 (廣東話)', value: 'zh-HK' },
            ].map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                active={prefs.language === opt.value}
                onPress={() => persistPrefs({ ...prefs, language: opt.value })}
              />
            ))}
          </View>

          <View style={styles.switchRow}>
            <Text style={typo.body}>Show Chinese meaning</Text>
            <Switch
              value={prefs.showZh}
              onValueChange={(showZh) => persistPrefs({ ...prefs, showZh })}
              trackColor={{ true: colors.primary }}
            />
          </View>

          <Field
            label="Student name (on reports)"
            value={prefs.studentName}
            placeholder="e.g. Chan Tai Man"
            onChangeText={(studentName) => setPrefs({ ...prefs, studentName })}
            onEndEditing={saveVoice}
          />
        </Card>

        {/* ------------------------------------------------------- privacy */}
        <SectionTitle>Camera</SectionTitle>
        <Card style={styles.block}>
          <Badge color={colors.primary}>MANDATORY IN LESSONS</Badge>
          <Text style={typo.body}>
            The camera stays on for the whole lesson so attention can be monitored. Frames are
            processed on the device (ML Kit face detection in a development build) and are never
            uploaded or stored — the report only keeps “looked away” events and durations.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({
  label,
  ...input
}: {
  label: string;
} & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ gap: 4, marginTop: spacing.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...input}
        style={styles.input}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  close: { fontSize: 20, color: colors.textMuted, width: 28 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2 },
  block: { gap: 6 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 4 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: spacing.sm,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  testLine: { fontSize: 13, fontWeight: '700', marginTop: 4 },
});
