import type { ComponentType, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { colors, fonts, radius, severity as SEV, spacing, type SeverityKey } from "@/theme";
import { SeverityPill, StatusPill } from "./Pills";
import { Text } from "./Text";

type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export const TINTS = {
  red: { bg: "#FEF2F2", border: "#FECACA", icon: "#DC2626", iconBg: "#FEE2E2" },
  amber: { bg: "#FFFBEB", border: "#FDE68A", icon: "#B45309", iconBg: "#FEF3C7" },
  blue: { bg: "#EFF6FF", border: "#BFDBFE", icon: "#1D4ED8", iconBg: "#DBEAFE" },
  green: { bg: "#F0FDF4", border: "#BBF7D0", icon: "#15803D", iconBg: "#DCFCE7" },
  violet: { bg: "#F5F3FF", border: "#DDD6FE", icon: "#6D28D9", iconBg: "#EDE9FE" },
  grey: { bg: colors.surface, border: colors.border, icon: colors.ink2, iconBg: colors.greyBg },
} as const;
export type Tint = keyof typeof TINTS;

/** Tinted KPI tile (B-01, C-01). `footer` carries the §8 "as of · owner · cadence" line. */
export function KpiTile({
  label,
  value,
  caption,
  footer,
  icon: Icon,
  tint = "green",
  onPress,
  stale,
  testID,
}: {
  label: string;
  value: string | number;
  caption?: ReactNode;
  footer?: string;
  icon: IconType;
  tint?: Tint;
  onPress?: () => void;
  stale?: boolean;
  testID?: string;
}) {
  const t = TINTS[tint];
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [styles.kpi, { backgroundColor: t.bg, borderColor: t.border }, pressed && { opacity: 0.9 }]}
    >
      <View style={styles.kpiTop}>
        <View style={[styles.kpiIcon, { backgroundColor: t.iconBg }]}>
          <Icon size={18} color={t.icon} strokeWidth={2} />
        </View>
        {stale ? <StatusPill status="STALE" /> : null}
        {onPress ? <ChevronRight size={16} color={colors.subtle} style={{ marginLeft: "auto" }} /> : null}
      </View>
      <Text variant="captionStrong" color={colors.ink2} style={{ marginTop: 10 }} numberOfLines={2}>
        {label}
      </Text>
      <Text variant="kpi" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {typeof caption === "string" ? (
        <Text variant="caption" numberOfLines={2}>
          {caption}
        </Text>
      ) : (
        caption
      )}
      {footer ? (
        <View style={styles.kpiFooter}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 10, lineHeight: 13, color: colors.muted }}>{footer}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Compact white stat tile with icon (E-01, H-01, J-02). */
export function StatTile({
  value,
  label,
  caption,
  icon: Icon,
  tint = "blue",
  onPress,
  alarm,
  testID,
}: {
  value: string | number;
  label: string;
  caption?: string;
  icon: IconType;
  tint?: Tint;
  onPress?: () => void;
  alarm?: boolean;
  testID?: string;
}) {
  const t = alarm ? TINTS.red : TINTS[tint];
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      onPress={onPress}
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.stat, alarm && { backgroundColor: TINTS.red.bg, borderColor: TINTS.red.border }]}
    >
      <View style={[styles.statIcon, { backgroundColor: t.iconBg }]}>
        <Icon size={16} color={t.icon} strokeWidth={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.extrabold, fontSize: 18, color: alarm ? colors.dangerDark : colors.ink }} numberOfLines={1}>
          {value}
        </Text>
        <Text variant="captionStrong" numberOfLines={1}>
          {label}
        </Text>
        {caption ? (
          <Text style={{ fontSize: 10, color: colors.muted, fontFamily: fonts.regular }} numberOfLines={1}>
            {caption}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Horizontal bar row: label, bar scaled to max, value (C-04, C-07, C-08). */
export function BarRow({
  label,
  value,
  max,
  color = colors.primary500,
  display,
  onPress,
  testID,
}: {
  label: string;
  value: number;
  max: number;
  color?: string;
  display?: string;
  onPress?: () => void;
  testID?: string;
}) {
  const pct = max > 0 ? Math.max(0.03, Math.min(1, value / max)) : 0;
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}: ${display ?? value}`}
      style={styles.bar}
    >
      <Text variant="caption" color={colors.ink2} style={{ width: 110 }} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: color }]} />
      </View>
      <Text variant="captionStrong" style={{ minWidth: 34, textAlign: "right" }}>
        {display ?? value}
      </Text>
    </Pressable>
  );
}

/** Alert card with the severity colour on its left edge (D-01). */
export function AlertCard({
  title,
  subtitle,
  severity,
  status,
  meta,
  onPress,
  testID,
}: {
  title: string;
  subtitle?: string;
  severity: SeverityKey;
  status: string;
  meta: string;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${SEV[severity].label} alert: ${title}`}
      style={({ pressed }) => [styles.alert, { borderLeftColor: SEV[severity].edge }, pressed && { opacity: 0.9 }]}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>
          {title}
        </Text>
        <SeverityPill level={severity} />
      </View>
      {subtitle ? (
        <Text variant="caption" numberOfLines={1} style={{ marginTop: 2 }}>
          {subtitle}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }}>
        <StatusPill status={status} />
        <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>
          {meta}
        </Text>
      </View>
    </Pressable>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

const styles = StyleSheet.create({
  kpi: { flexBasis: "47%", flexGrow: 1, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, minHeight: 140 },
  kpiTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  kpiIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  kpiFooter: { marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderStyle: "dashed", borderTopColor: colors.borderStrong },
  stat: {
    flexBasis: "47%",
    flexGrow: 1,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 64,
  },
  statIcon: { width: 32, height: 32, borderRadius: radius.sm + 2, alignItems: "center", justifyContent: "center" },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.greyBg, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
  alert: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 4, padding: spacing.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
});
