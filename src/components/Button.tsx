import type { ComponentType, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, fonts, radius, touch } from "@/theme";
import { Text } from "./Text";

type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
export type ButtonVariant = "primary" | "secondary" | "destructive" | "destructiveSolid" | "ghost";

const look: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primary900, fg: "#FFFFFF", border: colors.primary900 },
  secondary: { bg: colors.surface, fg: colors.ink, border: colors.borderStrong },
  destructive: { bg: colors.surface, fg: colors.dangerDark, border: colors.dangerBorder },
  destructiveSolid: { bg: colors.dangerDark, fg: "#FFFFFF", border: colors.dangerDark },
  ghost: { bg: "transparent", fg: colors.primary700, border: "transparent" },
};

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconType;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  testID?: string;
  accessibilityHint?: string;
};

/** Primary / Secondary / Destructive / Disabled (p.04). Disabled while loading so nothing is sent twice. */
export function Button({ label, onPress, variant = "primary", disabled, loading, icon: Icon, style, compact, testID, accessibilityHint }: ButtonProps) {
  const off = disabled || loading;
  const l = off ? { bg: colors.disabledBg, fg: colors.disabledFg, border: colors.disabledBg } : look[variant];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.base, compact && styles.compact, { backgroundColor: l.bg, borderColor: l.border, opacity: pressed ? 0.85 : 1 }, style]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === "primary" ? colors.subtle : l.fg} />
      ) : Icon ? (
        <Icon size={18} color={l.fg} strokeWidth={2} />
      ) : null}
      <Text style={{ fontFamily: fonts.bold, fontSize: compact ? 13 : 15, color: l.fg }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Round icon button with a 48 dp hit area (app bar icons, close buttons). */
export function IconButton({
  icon: Icon,
  onPress,
  label,
  color = colors.ink,
  badge,
  testID,
}: {
  icon: IconType;
  onPress?: () => void;
  label: string;
  color?: string;
  badge?: number | boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.icon, pressed && { backgroundColor: "rgba(0,0,0,0.06)" }]}
    >
      <Icon size={22} color={color} strokeWidth={2} />
      {badge ? <View style={styles.badge}>{typeof badge === "number" ? <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text> : null}</View> : null}
    </Pressable>
  );
}

/** Text link styled as the design's green links ("Forgot password?", "Show users →"). */
export function LinkText({
  label,
  onPress,
  color = colors.primary700,
  children,
}: {
  label?: string;
  onPress?: () => void;
  color?: string;
  children?: ReactNode;
}) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={12} style={{ minHeight: 32, justifyContent: "center" }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color }}>{children ?? label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touch,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  compact: { minHeight: 40, paddingHorizontal: 12 },
  icon: { width: touch, height: touch, borderRadius: touch / 2, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: 8,
    right: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    backgroundColor: colors.critical,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  badgeText: { color: "#FFFFFF", fontSize: 9, fontFamily: fonts.bold, lineHeight: 11 },
});
