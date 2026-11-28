import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { ArrowLeft, ShieldCheck } from "lucide-react-native";
import { IconButton, Text } from "@/components";
import { colors, fonts, spacing } from "@/theme";

/** M-DESK emblem (leaf mark) drawn in SVG, so no raster brand asset is needed. */
export function Emblem({ size = 40, light }: { size?: number; light?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityLabel="M-DESK">
      <Circle cx={20} cy={20} r={19} fill={light ? "#FFFFFF" : colors.primary50} stroke={colors.primary700} strokeWidth={1.5} />
      <Path d="M20 30c-6-2-9-7-8-13 5 1 8 5 8 13z" fill={colors.primary700} />
      <Path d="M20 30c6-2 9-7 8-13-5 1-8 5-8 13z" fill={colors.primary500} />
      <Path d="M20 22c-2-3-2-7 0-10 2 3 2 7 0 10z" fill="#D9442B" />
    </Svg>
  );
}

export function Wordmark({ light }: { light?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Emblem size={34} light={light} />
      <View>
        <Text style={{ fontFamily: fonts.extrabold, fontSize: 18, color: light ? "#FFFFFF" : colors.primary900, letterSpacing: 0.5 }}>M-DESK</Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 7, letterSpacing: 1.5, color: light ? "rgba(255,255,255,0.8)" : colors.primary700 }}>
          CUSTOM PLATFORM
        </Text>
      </View>
    </View>
  );
}

/** Eyebrow with the gold rule ("— M-DESK · SUPER ADMIN"). */
export function Eyebrow({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ width: 22, height: 2, backgroundColor: colors.gold }} />
      <Text variant="eyebrow">{label}</Text>
    </View>
  );
}

/** Cream sign-in layout (A-02 … A-08, A-11): logo, eyebrow, serif heading, body, footer. */
export function AuthScaffold({
  eyebrow = "M-DESK · SUPER ADMIN",
  title,
  subtitle,
  children,
  footer,
  onBack,
  hero,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onBack?: () => void;
  hero?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + (hero ? 0 : 12), paddingBottom: insets.bottom + 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {hero ? <Hero /> : null}
        <View style={styles.body}>
          {onBack ? (
            <View style={{ marginLeft: -12, marginBottom: 4 }}>
              <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
            </View>
          ) : null}
          <Wordmark />
          <View style={{ gap: 6, marginTop: 14 }}>
            <Eyebrow label={eyebrow} />
            <Text variant="display">{title}</Text>
            {typeof subtitle === "string" ? <Text color={colors.ink2}>{subtitle}</Text> : subtitle}
          </View>
          <View style={{ gap: spacing.md, marginTop: spacing.lg }}>{children}</View>
          <View style={{ flex: 1 }} />
          {footer}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Line-art farm hero for the sign-in screen (stand-in for the web's illustration). */
function Hero() {
  return (
    <View style={{ height: 120, backgroundColor: "#F1EFE4", overflow: "hidden" }}>
      <Svg width="100%" height={120} viewBox="0 0 390 120" preserveAspectRatio="xMidYMid slice">
        <Path d="M0 95 Q 80 70 160 92 T 390 85 L390 120 L0 120 Z" fill="#E6E3D3" />
        <Path d="M60 90 L60 50 L200 35 L330 50 L330 90" stroke="#6B7A5E" strokeWidth={1.4} fill="none" />
        <Path d="M50 52 L200 30 L340 52" stroke="#6B7A5E" strokeWidth={1.4} fill="none" />
        {[90, 130, 170, 210, 250, 290].map((x) => (
          <Path key={x} d={`M${x} 90 L${x} ${48 - (x - 200) * 0.02}`} stroke="#8A977B" strokeWidth={1} />
        ))}
        <Circle cx={355} cy={40} r={22} fill="none" stroke="#8A977B" strokeWidth={1} />
        <Path d="M355 62 L355 95" stroke="#8A977B" strokeWidth={1.2} />
      </Svg>
    </View>
  );
}

export function AuditFooter({ breakGlass = true }: { breakGlass?: boolean }) {
  return (
    <View style={{ alignItems: "center", gap: 4, marginTop: 24 }}>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <ShieldCheck size={13} color={colors.muted} />
        <Text variant="caption">Every sign-in is recorded in the audit log.</Text>
      </View>
      {breakGlass ? (
        <Text variant="caption">
          Locked out?{" "}
          <Text variant="captionStrong" color={colors.primary700}>
            Use the break-glass process
          </Text>{" "}
          (OD-03)
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.md },
});
