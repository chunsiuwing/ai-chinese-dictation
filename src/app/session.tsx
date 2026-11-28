import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useCameraPermissions } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useAudioRecorder, RecordingPresets, type AudioRecorder } from 'expo-audio';

import { colors, radius, shadow, spacing, syllableColor, type as typo } from '../lib/theme';
import {
  DEFAULT_SETTINGS,
  loadLists,
  loadTeacherSettings,
  saveSession,
  uid,
} from '../lib/store';
import { DEFAULT_AI, loadAiSettings, type AiSettings } from '../lib/ai/settings';
import { getWordLesson, verifyWordLesson } from '../lib/ai/lesson';
import { coachHint, interpretTranscript } from '../lib/ai/hints';
import {
  buildLocalHint,
  checkLetters,
  errorCounts,
  isCorrect,
} from '../lib/grading';
import { speak, speakSequence, stopSpeaking } from '../lib/tts';
import { ensureMicPermission, startRecording, stopRecording, transcribeClip, voiceAvailable } from '../lib/stt';
import { stitchReading } from '../lib/phonics/lesson';
import type {
  AttentionEvent,
  Hint,
  LetterCheck,
  TeacherSettings,
  WordAttempt,
  WordEntry,
  WordLesson,
} from '../lib/types';
import { CameraPanel } from '../components/CameraPanel';
import { SyllableStrip } from '../components/SyllableStrip';
import { SyllableCard } from '../components/SyllableCard';
import { LetterBoxes } from '../components/LetterBoxes';
import { HintCard } from '../components/HintCard';
import { MicButton, type MicState } from '../components/MicButton';
import { Badge, BigButton, Card, ProgressBar } from '../components/ui';

type Phase = 'read' | 'step1' | 'step2' | 'step3' | 'spell' | 'wrong' | 'correct' | 'reveal';
const MAX_ATTEMPTS = 4;

export default function SessionScreen() {
  // Keep the phone screen on for the whole lesson. Mobile only: the desktop
  // web preview has no reliable wake lock and throws on effect cleanup.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const tag = 'dictation-lesson';
    try {
      activateKeepAwakeAsync(tag).catch(() => {});
    } catch {
      // wake lock unavailable — non-fatal
    }
    return () => {
      try {
        deactivateKeepAwake(tag).catch(() => {});
      } catch {
        // tag was never activated (e.g. hot refresh) — safe to ignore
      }
    };
  }, []);
  const params = useLocalSearchParams<{ listId?: string; words?: string }>();
  const [cameraPermission, requestCamera] = useCameraPermissions();
  const recorder: AudioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  /* ------------------------------------------------------------ config */
  const [ready, setReady] = useState(false);
  const [queue, setQueue] = useState<WordEntry[]>([]);
  const [listName, setListName] = useState('Lesson');
  const [ai, setAi] = useState<AiSettings>(DEFAULT_AI);
  const [prefs, setPrefs] = useState<TeacherSettings>(DEFAULT_SETTINGS);

  /* ----------------------------------------------------------- session */
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('read');
  const [lesson, setLesson] = useState<WordLesson | null>(null);
  const [attempt, setAttempt] = useState(1);
  const [heard, setHeard] = useState('');
  const [checks, setChecks] = useState<LetterCheck[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [mic, setMic] = useState<MicState>('idle');
  const [typed, setTyped] = useState('');
  const [typedMode, setTypedMode] = useState(false);
  const [processing, setProcessing] = useState(false);
  // Desktop-web preview only: the browser may hard-deny camera access, and
  // this secondary surface must not brick the demo. On phones the gate stays.
  const [cameraBypass, setCameraBypass] = useState(false);

  const logRef = useRef<WordAttempt[]>([]);
  const micRef = useRef<MicState>('idle');
  const wordStartRef = useRef(0);
  const sessionStartRef = useRef(0);
  const bgMsRef = useRef(0);
  const bgAtRef = useRef<number | null>(null);
  const eventsRef = useRef<AttentionEvent[]>([]);
  const doneRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const word = queue[index]?.word ?? '';
  const zh = queue[index]?.zh;
  const canVoice = voiceAvailable(ai);

  /** Single source of truth for the mic button (state for UI, ref for timers). */
  const setMicBoth = (next: MicState) => {
    micRef.current = next;
    setMic(next);
  };

  /* --------------------------------------------------------- boot */
  useEffect(() => {
    let alive = true;
    const timers = timersRef.current;
    (async () => {
      const [lists, teacher, aiSettings] = await Promise.all([
        loadLists(),
        loadTeacherSettings(),
        loadAiSettings(),
      ]);
      let words: WordEntry[] = [];
      let name = 'Lesson';

      if (params.words) {
        words = String(params.words)
          .split(',')
          .map((w) => w.trim().toLowerCase())
          .filter(Boolean)
          .map((word) => ({ word }));
        name = 'Practice again 再練';
      } else {
        const list = lists.find((l) => l.id === params.listId) ?? lists[0];
        words = list?.words ?? [];
        name = list?.name ?? 'Lesson';
      }

      if (!alive) return;
      setQueue(words);
      setListName(name);
      setPrefs(teacher);
      setAi(aiSettings);
      setTypedMode(!voiceAvailable(aiSettings));
      setReady(true);
      sessionStartRef.current = Date.now();
    })();
    return () => {
      alive = false;
      stopSpeaking();
      timers.forEach(clearTimeout);
    };
  }, [params.listId, params.words]);

  /* --------------------------------------------------- app focus events */
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        if (bgAtRef.current == null) {
          bgAtRef.current = Date.now();
          eventsRef.current.push({
            kind: 'app-background',
            label: '📱 Left the app',
            at: bgAtRef.current,
          });
        }
      } else if (bgAtRef.current != null) {
        const durationMs = Date.now() - bgAtRef.current;
        bgMsRef.current += durationMs;
        bgAtRef.current = null;
        const last = eventsRef.current[eventsRef.current.length - 1];
        if (last && last.kind === 'app-background') last.durationMs = durationMs;
      }
    });
    return () => sub.remove();
  }, []);

  /* ----------------------------------------------- load lesson for word */
  useEffect(() => {
    if (!word) return;
    let alive = true;
    wordStartRef.current = Date.now();

    (async () => {
      const { lesson: local } = await getWordLesson(word, ai);
      if (alive) setLesson(local);
      if (ai.provider !== 'builtin') {
        const verified = await verifyWordLesson(word, ai);
        if (alive && verified) setLesson(verified);
      }
    })();
    return () => {
      alive = false;
    };
    // Per-word UI resets happen in nextWord() (an event handler) rather than
    // here, so this effect never sets state synchronously.
    // ai is intentionally excluded: settings changes shouldn't restart a word
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word]);

  /* --------------------------------------------------- read the word out */
  useEffect(() => {
    if (
      !ready ||
      !word ||
      phase !== 'read' ||
      (cameraPermission?.granted !== true && !cameraBypass)
    )
      return;
    const id = setTimeout(() => speak(word, { language: prefs.language, rate: prefs.rate }), 350);
    return () => clearTimeout(id);
  }, [phase, word, ready, cameraPermission?.granted, cameraBypass, prefs.language, prefs.rate]);

  /* ------------------------------------------------------------ speak UI */
  const playWord = () => speak(word, { language: prefs.language, rate: prefs.rate });

  const playSyllables = () => {
    if (!lesson) return;
    speakSequence(
      lesson.syllables.map((s) => s.spoken),
      { language: prefs.language, rate: 0.62, gapMs: 450 },
    );
  };

  const playStitch = () => {
    if (!lesson) return;
    speakSequence(
      [...lesson.stitch, lesson.word],
      { language: prefs.language, rate: 0.62, gapMs: 520 },
    );
  };

  /* ----------------------------------------------------------- recording */
  const submitVoice = async () => {
    if (!canVoice) {
      Alert.alert('Voice spelling needs a key', 'Add an OpenAI/Groq key in Settings, or type the spelling below.', [
        { text: 'OK' },
        { text: 'Open Settings', onPress: () => router.push('/settings') },
      ]);
      return;
    }
    const granted = await ensureMicPermission();
    if (!granted) {
      Alert.alert('Microphone needed', 'Voice spelling needs microphone permission.');
      return;
    }
    stopSpeaking();
    setMicBoth('recording');
    try {
      await startRecording(recorder);
      // safety: never record forever
      const stopTimer = setTimeout(() => {
        void finishRecording();
      }, 12000);
      timersRef.current.push(stopTimer);
    } catch (e) {
      setMicBoth('idle');
      Alert.alert('Could not record', (e as Error).message);
    }
  };

  const finishRecording = async () => {
    if (micRef.current !== 'recording') return;
    setMicBoth('busy');
    const uri = await stopRecording(recorder);
    if (!uri) {
      setMicBoth('idle');
      return;
    }
    try {
      const raw = await transcribeClip(
        { uri, name: 'answer.m4a', type: 'audio/m4a' },
        ai,
        'A child is spelling an English word letter by letter, for example: a p p l e.',
      );
      const letters = await interpretTranscript(raw, ai);
      grade(raw, letters);
    } catch (e) {
      setMicBoth('idle');
      Alert.alert('Could not hear that', (e as Error).message, [
        { text: 'Try again', style: 'default' },
        { text: 'Type instead', onPress: () => setTypedMode(true) },
      ]);
    }
  };

  /* ------------------------------------------------------------- grading */
  const grade = async (rawTranscript: string, letters: string) => {
    if (!lesson) return;
    setMicBoth('idle');
    setProcessing(true);
    const ok = isCorrect(word, letters);
    const result = checkLetters(word, letters);
    setHeard(letters || rawTranscript);
    setChecks(result);

    if (ok) {
      finishWord(true, result, letters || rawTranscript);
      setPhase('correct');
      setProcessing(false);
      return;
    }

    const failedLevel = Math.min(attempt, MAX_ATTEMPTS) as 1 | 2 | 3 | 4;
    const base = buildLocalHint({ lesson, heard: letters, checks: result, attempt: failedLevel });
    const smart = await coachHint(
      { lesson, heard: letters, checks: result, attempt: failedLevel, transcript: rawTranscript },
      ai,
    );
    setHint(smart ?? base);
    setProcessing(false);

    if (failedLevel >= MAX_ATTEMPTS) {
      finishWord(false, result, letters || rawTranscript);
      setPhase('reveal');
    } else {
      setAttempt(failedLevel + 1);
      setPhase('wrong');
    }
  };

  const finishWord = (correct: boolean, result: LetterCheck[], transcript: string) => {
    const entry: WordAttempt = {
      word,
      zh,
      transcript,
      attempts: attempt,
      correct,
      checks: result,
      letterErrors: errorCounts(result),
      durationMs: Date.now() - wordStartRef.current,
    };
    logRef.current = [...logRef.current, entry];
  };

  const submitTyped = () => {
    const letters = typed.toLowerCase().replace(/[^a-z]/g, '');
    if (!letters) return;
    grade(letters, letters);
    setTyped('');
  };

  /* ------------------------------------------------------------- moving on */
  const nextWord = () => {
    stopSpeaking();
    if (index + 1 >= queue.length) {
      void finishSession();
      return;
    }
    // Per-word reset lives here (user event), keeping effects setState-free.
    setPhase('read');
    setAttempt(1);
    setHeard('');
    setChecks([]);
    setHint(null);
    setTyped('');
    setLesson(null);
    setProcessing(false);
    setMicBoth('idle');
    setIndex((i) => i + 1);
  };

  const finishSession = async () => {
    if (doneRef.current) return;
    doneRef.current = true;
    stopSpeaking();

    const total = Math.max(1, Date.now() - sessionStartRef.current);
    const attentionPct = Math.round((1 - Math.min(1, bgMsRef.current / total)) * 100);
    const attemptsLog = logRef.current;
    const firstPass = attemptsLog.filter((a) => a.correct).length;
    const ratio = attemptsLog.length ? firstPass / attemptsLog.length : 0;
    const stars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio > 0 ? 1 : 0;

    const id = uid();
    await saveSession({
      id,
      listId: params.listId ?? 'retry',
      listName,
      startedAt: sessionStartRef.current,
      endedAt: Date.now(),
      attempts: attemptsLog,
      attentionPct: queue.length ? attentionPct : null,
      attentionEvents: eventsRef.current,
      gazeMode: 'preview',
      stars,
    });
    router.replace({ pathname: '/report', params: { id } });
  };

  const exitLesson = () => {
    Alert.alert('End lesson?', 'Progress from this session will be saved.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'End & save', onPress: () => void finishSession() },
    ]);
  };

  /* ------------------------------------------------------------- derived */
  const lessonReady = Boolean(lesson);
  const progress = queue.length ? (index + 1) / queue.length : 0;

  const blankSyllables = useMemo(
    () =>
      lesson?.syllables.map((s) => '_ '.repeat(s.text.length).trim()) ?? [],
    [lesson],
  );

  /* -------------------------------------------------------- camera gate */
  if (!cameraPermission) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <Text style={typo.muted}>Preparing camera…</Text>
      </SafeAreaView>
    );
  }

  if (!cameraPermission.granted && !cameraBypass) {
    return (
      <SafeAreaView style={[styles.safe, styles.gate]} edges={['top', 'left', 'right']}>
        <Text style={styles.gateIcon}>📷</Text>
        <Text style={[typo.h1, { textAlign: 'center' }]}>Camera is required</Text>
        <Text style={[typo.body, { textAlign: 'center', color: colors.textMuted }]}>
          AI Camera Dictation keeps the camera on during the lesson so attention can be tracked. The
          video stays on the phone — it is never recorded or uploaded.
        </Text>
        <BigButton label="Allow camera" icon="📷" onPress={() => requestCamera()} />
        {Platform.OS === 'web' && (
          <BigButton
            label="Continue without camera (desktop preview)"
            variant="ghost"
            compact
            onPress={() => setCameraBypass(true)}
          />
        )}
        <BigButton label="Back" variant="ghost" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  if (!ready || !queue.length) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <Text style={typo.muted}>{ready ? 'This list is empty' : 'Loading lesson…'}</Text>
        {ready && <BigButton label="Back" variant="ghost" onPress={() => router.back()} />}
      </SafeAreaView>
    );
  }

  /* ------------------------------------------------------------- render */
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* header */}
      <View style={styles.header}>
        <Pressable onPress={exitLesson} hitSlop={10} style={styles.exit}>
          <Text style={styles.exitText}>✕</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {listName}
            </Text>
            <Text style={styles.headerCount}>
              {index + 1}/{queue.length}
            </Text>
          </View>
          <ProgressBar value={progress} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* camera stays visible for the whole lesson */}
        {cameraBypass ? (
          <View style={styles.camOff}>
            <Text style={styles.camOffText}>
              📷 Camera off — desktop preview · attention tracked via app focus only
            </Text>
          </View>
        ) : (
          <CameraPanel
            attention="unknown"
            attentionLabel="📷 camera on · watching"
            gazeMode="preview"
          />
        )}

        {/* ------------------------------------------------------- STEP 0 */}
        {phase === 'read' && (
          <Card style={styles.hero}>
            <Badge color={colors.accent}>LISTEN FIRST 🔊</Badge>
            <Text style={styles.heroHidden}>? ? ? ? ?</Text>
            {prefs.showZh && zh ? <Text style={styles.heroZh}>意思：{zh}</Text> : null}
            <Pressable onPress={playWord} style={styles.speaker}>
              <Text style={styles.speakerIcon}>🔊</Text>
              <Text style={styles.speakerLabel}>Hear the word</Text>
            </Pressable>
            <Text style={typo.muted}>Listen carefully — you will spell it out loud.</Text>
            <BigButton
              label="I'm ready — show syllables"
              onPress={() => setPhase('step1')}
              disabled={!lessonReady}
            />
            {!lessonReady && <Text style={typo.muted}>Preparing the blending lesson…</Text>}
          </Card>
        )}

        {/* ------------------------------------------------------- STEP 1 */}
        {phase === 'step1' && lesson && (
          <Card style={styles.hero}>
            <Badge color={colors.primary}>STEP 1 · BREAK INTO SYLLABLES</Badge>
            <Text style={styles.stepTitle}>Long words are easier in beats (syllables)</Text>
            <SyllableStrip
              syllables={lesson.syllables}
              onPressSyllable={(i) =>
                speak(lesson.syllables[i].spoken, { language: prefs.language, rate: 0.6 })
              }
            />
            <Text style={styles.hintLine}>
              {lesson.syllables.length} beats · tap any colour to hear it
            </Text>
            <BigButton label="Play all beats" icon="🔊" variant="soft" onPress={playSyllables} />
            <BigButton label="Next: sounds &amp; blending" onPress={() => setPhase('step2')} />
          </Card>
        )}

        {/* ------------------------------------------------------- STEP 2 */}
        {phase === 'step2' && lesson && (
          <View style={{ gap: spacing.md }}>
            <Card style={styles.stepHeader}>
              <Badge color={colors.primary}>STEP 2 · PHONICS &amp; BLENDING</Badge>
              <Text style={styles.stepTitle}>Sound out and blend each syllable</Text>
              <BigButton
                label="▶ Play every syllable"
                variant="soft"
                compact
                onPress={playSyllables}
              />
            </Card>
            {lesson.syllables.map((syl, i) => (
              <SyllableCard
                key={`${syl.text}-${i}`}
                syllable={syl}
                index={i}
                total={lesson.syllables.length}
                onPlay={() => speak(syl.spoken, { language: prefs.language, rate: 0.6 })}
              />
            ))}
            <BigButton label="Next: put it together" onPress={() => setPhase('step3')} />
          </View>
        )}

        {/* ------------------------------------------------------- STEP 3 */}
        {phase === 'step3' && lesson && (
          <Card style={styles.hero}>
            <Badge color={colors.primary}>STEP 3 · PUT THE PARTS TOGETHER</Badge>
            <Text style={styles.stepTitle}>Say each part slowly, then speed up</Text>

            <View style={styles.stitchRow}>
              {lesson.syllables.map((syl, i) => (
                <React.Fragment key={`${syl.spoken}-${i}`}>
                  {i > 0 && <Text style={styles.stitchPlus}>+</Text>}
                  <View style={[styles.stitchChip, { backgroundColor: syllableColor(i) }]}>
                    <Text style={styles.stitchChipText}>“{syl.spoken}”</Text>
                  </View>
                </React.Fragment>
              ))}
              <Text style={styles.stitchArrow}>→</Text>
              <View style={styles.stitchWord}>
                <Text style={styles.stitchWordText}>{lesson.word}</Text>
              </View>
            </View>

            <Text style={styles.stitchRead}>{stitchReading(lesson)}</Text>

            <Pressable onPress={playStitch} style={styles.speaker}>
              <Text style={styles.speakerIcon}>🔊</Text>
              <Text style={styles.speakerLabel}>Play: beats → whole word</Text>
            </Pressable>

            <BigButton label="I'm ready to spell 🎙️" onPress={() => setPhase('spell')} />
          </Card>
        )}

        {/* --------------------------------------------------------- SPELL */}
        {(phase === 'spell' || phase === 'wrong' || phase === 'reveal') && lesson && (
          <View style={{ gap: spacing.md }}>
            <Card style={styles.hero}>
              <Badge color={phase === 'reveal' ? colors.warn : colors.success}>
                {phase === 'reveal' ? 'REVEAL · SAY IT WITH ME' : 'YOUR TURN · SPELL IT ALOUD'}
              </Badge>

              {phase === 'reveal' ? (
                <>
                  <Text style={styles.revealWord}>{lesson.word}</Text>
                  <SyllableStrip syllables={lesson.syllables} size="md" />
                </>
              ) : (
                <View style={styles.blankRow}>
                  {blankSyllables.map((blank, i) => (
                    <View
                      key={i}
                      style={[styles.blankChip, { backgroundColor: syllableColor(i) }]}
                    >
                      <Text style={styles.blankText}>{phase === 'wrong' ? lesson.syllables[i].text : blank}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.attemptRow}>
                {[1, 2, 3, 4].map((n) => (
                  <View
                    key={n}
                    style={[
                      styles.attemptDot,
                      (phase === 'reveal' || n < attempt) && { backgroundColor: colors.primary },
                    ]}
                  />
                ))}
                <Text style={typo.muted}>attempt {Math.min(attempt, MAX_ATTEMPTS)} of {MAX_ATTEMPTS}</Text>
              </View>

              {phase !== 'reveal' &&
                (typedMode || !canVoice ? (
                  <View style={{ gap: 8, width: '100%' }}>
                    {!canVoice && (
                      <Text style={styles.voiceNote}>
                        Voice spelling needs an AI key — type the letters for now.{' '}
                        <Text style={styles.link} onPress={() => router.push('/settings')}>
                          Settings
                        </Text>
                      </Text>
                    )}
                    <TextInput
                      value={typed}
                      onChangeText={setTyped}
                      placeholder="type the letters, e.g. information"
                      placeholderTextColor={colors.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.input}
                      onSubmitEditing={submitTyped}
                    />
                    <BigButton label="Check spelling" onPress={submitTyped} disabled={processing || !typed} />
                  </View>
                ) : (
                  <View style={{ alignItems: 'center', gap: 6 }}>
                    <MicButton
                      state={processing ? 'busy' : mic}
                      onPress={() => {
                        if (mic === 'recording') void finishRecording();
                        else void submitVoice();
                      }}
                      disabled={processing}
                    />
                    <Pressable onPress={() => setTypedMode(true)}>
                      <Text style={styles.link}>⌨️ Type instead</Text>
                    </Pressable>
                  </View>
                ))}

              {phase !== 'spell' && phase !== 'reveal' && heard ? (
                <Text style={styles.heard}>We heard: “{heard}”</Text>
              ) : null}
            </Card>

            {phase === 'wrong' && hint && <HintCard hint={hint} />}
            {phase === 'wrong' && checks.length > 0 && <LetterBoxes checks={checks} />}

            {phase === 'wrong' && (
              <BigButton
                label={`Try again (attempt ${Math.min(attempt, MAX_ATTEMPTS)} of ${MAX_ATTEMPTS})`}
                variant="success"
                onPress={() => {
                  setChecks([]);
                  setPhase('spell');
                }}
              />
            )}

            {phase === 'reveal' && hint && <HintCard hint={hint} />}
            {phase === 'reveal' && checks.length > 0 && <LetterBoxes checks={checks} />}

            {phase === 'reveal' && (
              <BigButton label={index + 1 >= queue.length ? 'Finish lesson 🏁' : 'Next word ▶'} onPress={nextWord} />
            )}
          </View>
        )}

        {/* ------------------------------------------------------ CORRECT */}
        {phase === 'correct' && (
          <Card style={styles.hero}>
            <Text style={styles.celebrate}>🎉</Text>
            <Text style={styles.celebrateText}>Correct!</Text>
            <Text style={styles.revealWord}>{word}</Text>
            <BigButton
              label={index + 1 >= queue.length ? 'Finish lesson 🏁' : 'Next word ▶'}
              variant="success"
              onPress={nextWord}
            />
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  gate: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
  },
  gateIcon: { fontSize: 48 },
  camOff: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  camOffText: { ...typo.muted, textAlign: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  exit: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.soft,
  },
  exitText: { fontSize: 16, color: colors.textMuted, fontWeight: '700' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { fontSize: 14, fontWeight: '800', color: colors.text, flex: 1, marginRight: 8 },
  headerCount: { fontSize: 13, fontWeight: '800', color: colors.primary },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2, gap: spacing.md },
  hero: { alignItems: 'center', gap: spacing.md },
  heroHidden: { fontSize: 34, fontWeight: '900', color: colors.textMuted, letterSpacing: 6 },
  heroZh: { fontSize: 18, fontWeight: '700', color: colors.text },
  speaker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: radius.pill,
  },
  speakerIcon: { fontSize: 20 },
  speakerLabel: { fontSize: 16, fontWeight: '800', color: colors.primaryDark },
  stepTitle: { fontSize: 17, fontWeight: '800', color: colors.text, textAlign: 'center' },
  stepHeader: { alignItems: 'center', gap: spacing.sm },
  hintLine: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  stitchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stitchChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md },
  stitchChipText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  stitchPlus: { fontSize: 16, fontWeight: '900', color: colors.textMuted },
  stitchArrow: { fontSize: 20, fontWeight: '900', color: colors.textMuted, marginHorizontal: 4 },
  stitchWord: {
    backgroundColor: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  stitchWordText: { color: '#fff', fontWeight: '900', fontSize: 18 },
  stitchRead: { fontSize: 14, fontWeight: '700', color: colors.textMuted, textAlign: 'center' },
  blankRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  blankChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md },
  blankText: { color: '#fff', fontWeight: '900', fontSize: 20, letterSpacing: 2 },
  attemptRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  attemptDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.border },
  input: {
    width: '100%',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 17,
    color: colors.text,
  },
  voiceNote: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  link: { color: colors.primary, fontWeight: '800', textDecorationLine: 'underline' },
  heard: { fontSize: 14, color: colors.textMuted, fontStyle: 'italic' },
  celebrate: { fontSize: 56 },
  celebrateText: { fontSize: 26, fontWeight: '900', color: colors.success },
  revealWord: { fontSize: 38, fontWeight: '900', color: colors.text, letterSpacing: 1 },
});
