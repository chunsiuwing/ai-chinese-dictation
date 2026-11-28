import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { colors, radius, shadow, spacing } from '../lib/theme';

export type AttentionTone = 'ok' | 'away' | 'unknown';

/**
 * The always-on camera panel (mandatory for this mode).
 *
 * Shows the front camera preview with a live attention pill. Gaze tracking
 * itself runs on-device in a development build (ML Kit face detector);
 * in Expo Go the preview still runs and the pill reports "camera only".
 */
export function CameraPanel({
  attention,
  attentionLabel,
  gazeMode,
}: {
  attention: AttentionTone;
  attentionLabel: string;
  gazeMode: 'device' | 'preview';
}) {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission?.granted) {
    return (
      <View style={[styles.wrap, styles.permission]}>
        <Text style={styles.permIcon}>📷</Text>
        <Text style={styles.permTitle}>Camera needed</Text>
        <Text style={styles.permBody}>
          This lesson runs with the camera on so the teacher can see that the student is attending.
        </Text>
        <Text style={styles.permLink} onPress={() => requestPermission()}>
          Allow camera
        </Text>
      </View>
    );
  }

  const tone =
    attention === 'ok' ? colors.success : attention === 'away' ? colors.warn : colors.textMuted;

  return (
    <View style={styles.wrap}>
      <CameraView style={styles.camera} facing="front" />
      <View style={styles.overlay}>
        <View style={[styles.pill, { backgroundColor: `${tone}E6` }]}>
          <View style={[styles.dot, { backgroundColor: tone }]} />
          <Text style={styles.pillText}>{attentionLabel}</Text>
        </View>
        <View style={styles.modePill}>
          <Text style={styles.modeText}>
            {gazeMode === 'device' ? '👀 gaze tracking' : '📷 camera on · gaze in dev build'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 132,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    ...shadow.soft,
  },
  camera: { flex: 1 },
  permission: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.surfaceAlt,
    gap: 4,
  },
  permIcon: { fontSize: 26 },
  permTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  permBody: { fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 17 },
  permLink: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '900',
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.sm,
    justifyContent: 'space-between',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modePill: {
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(15,23,42,0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  modeText: { color: '#E2E8F0', fontSize: 10, fontWeight: '700' },
});
