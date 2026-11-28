import React, { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, shadow, spacing, type as typo } from '../lib/theme';

/* ------------------------------------------------------------------ card */

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/* --------------------------------------------------------------- button */

type Variant = 'primary' | 'success' | 'soft' | 'ghost' | 'danger';

export function BigButton({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  compact,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        variantStyles[variant],
        pressed && !isDisabled && styles.buttonPressed,
        isDisabled && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'soft' || variant === 'ghost' ? colors.primary : '#fff'} />
      ) : (
        <Text style={[styles.buttonLabel, labelStyles[variant]]}>
          {icon ? `${icon}  ${label}` : label}
        </Text>
      )}
    </Pressable>
  );
}

const variantStyles: Record<Variant, ViewStyle> = {
  primary: { backgroundColor: colors.primary },
  success: { backgroundColor: colors.success },
  soft: { backgroundColor: colors.primarySoft },
  ghost: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.border },
  danger: { backgroundColor: colors.dangerSoft },
};

const labelStyles: Record<Variant, { color: string }> = {
  primary: { color: '#fff' },
  success: { color: '#fff' },
  soft: { color: colors.primaryDark },
  ghost: { color: colors.text },
  danger: { color: '#B91C1C' },
};

/* ----------------------------------------------------------------- chip */

export function Chip({
  label,
  active,
  onPress,
  color,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  const tint = color ?? colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={[
        styles.chip,
        active && { backgroundColor: tint, borderColor: tint },
      ]}
    >
      <Text style={[styles.chipLabel, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------- progress */

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={styles.progressTrack}>
      <View
        style={[
          styles.progressFill,
          { width: `${pct * 100}%`, backgroundColor: color ?? colors.primary },
        ]}
      />
    </View>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={typo.label}>{children}</Text>
      {right}
    </View>
  );
}

export function Badge({
  children,
  color = colors.primary,
  soft = true,
}: {
  children: ReactNode;
  color?: string;
  soft?: boolean;
}) {
  return (
    <View
      style={{
        backgroundColor: soft ? `${color}1A` : color,
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 4,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ color: soft ? color : '#fff', fontSize: 11, fontWeight: '800' }}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadow.card,
  },
  button: {
    minHeight: 56,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    ...shadow.soft,
  },
  buttonCompact: { minHeight: 44, borderRadius: radius.md, paddingHorizontal: spacing.lg },
  buttonPressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  buttonDisabled: { opacity: 0.45 },
  buttonLabel: { fontSize: 17, fontWeight: '800', letterSpacing: 0.2 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    marginTop: spacing.lg,
  },
});
