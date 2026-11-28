import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Animated, Pressable, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  Info,
  Search,
  SlidersHorizontal,
  X,
  XCircle,
} from "lucide-react-native";
import { colors, fonts, pill, radius, shadow, spacing, touch } from "@/theme";
import { useSession } from "@/store/session";
import { IconButton } from "./Button";
import { Text } from "./Text";

type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

/* ───────────── Screen + scroll ───────────── */

export function Screen({ children, bg = colors.canvas, style }: { children: ReactNode; bg?: string; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flex: 1, backgroundColor: bg }, style]}>{children}</View>;
}

/** Scroll body with pull-to-refresh and room for a pinned bottom action. */
export function Body({
  children,
  refreshing,
  onRefresh,
  padded = true,
  bottomSpace = 24,
  ...rest
}: ScrollViewProps & { refreshing?: boolean; onRefresh?: () => void; padded?: boolean; bottomSpace?: number }) {
  return (
    <ScrollView
      contentContainerStyle={[padded && { padding: spacing.lg, gap: spacing.md }, { paddingBottom: bottomSpace }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary500} colors={[colors.primary500]} /> : undefined
      }
      {...rest}
    >
      {children}
    </ScrollView>
  );
}

/* ───────────── App bar ───────────── */

export type AppBarProps = {
  title: string;
  subtitle?: string;
  back?: boolean | (() => void);
  close?: () => void;
  right?: ReactNode;
  /** Top-level screens: search + bell with the unread badge (B-09, B-10). */
  topLevel?: boolean;
  dark?: boolean;
};

export function AppBar({ title, subtitle, back, close, right, topLevel, dark }: AppBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useSession((s) => s.unread);
  const fg = dark ? "#FFFFFF" : colors.ink;
  const onBack = typeof back === "function" ? back : () => (router.canGoBack() ? router.back() : router.replace("/home"));
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 4, backgroundColor: dark ? colors.primary900 : colors.surface }]}>
      {back ? <IconButton icon={ArrowLeft} label="Back" onPress={onBack} color={fg} testID="appbar-back" /> : null}
      {close ? <IconButton icon={X} label="Close" onPress={close} color={fg} testID="appbar-close" /> : null}
      <View style={[styles.barTitle, !back && !close && { paddingLeft: spacing.lg }]}>
        <Text variant="appBar" color={fg} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color={dark ? "rgba(255,255,255,0.75)" : colors.muted} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {topLevel ? (
        <>
          <IconButton icon={Search} label="Search" onPress={() => router.push("/search")} color={fg} testID="appbar-search" />
          <IconButton
            icon={Bell}
            label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            onPress={() => router.push("/notifications")}
            color={fg}
            badge={unread || undefined}
            testID="appbar-bell"
          />
        </>
      ) : null}
    </View>
  );
}

/* ───────────── Cards, sections, rows ───────────── */

export function Card({
  children,
  style,
  padded = true,
  onPress,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  const content = [styles.card, padded && { padding: spacing.lg }, style];
  if (onPress)
    return (
      <Pressable testID={testID} onPress={onPress} accessibilityRole="button" style={({ pressed }) => [content, pressed && { opacity: 0.9 }]}>
        {children}
      </Pressable>
    );
  return (
    <View testID={testID} style={content}>
      {children}
    </View>
  );
}

export function SectionHeader({ title, right, caps, style }: { title: string; right?: ReactNode; caps?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.section, style]}>
      <Text variant={caps ? "overline" : "heading"} style={{ flex: 1 }}>
        {caps ? title.toUpperCase() : title}
      </Text>
      {right}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron = !!onPress,
  last,
  testID,
  titleLines = 2,
}: {
  title: string;
  subtitle?: string | ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  last?: boolean;
  testID?: string;
  titleLines?: number;
}) {
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { backgroundColor: colors.canvas }]}
    >
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={titleLines}>
          {title}
        </Text>
        {typeof subtitle === "string" ? (
          <Text variant="caption" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {right}
      {chevron ? <ChevronRight size={18} color={colors.subtle} /> : null}
    </Pressable>
  );
}

/** A label/value line inside a facts card (D-03, F-02, G-03, H-03). */
export function KeyValue({ label, value, last, onPress }: { label: string; value: ReactNode; last?: boolean; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={[styles.kv, !last && styles.rowBorder]}>
      <Text variant="body" color={colors.muted} style={{ flexShrink: 0, maxWidth: "45%" }}>
        {label}
      </Text>
      {typeof value === "string" || typeof value === "number" ? (
        <Text variant="bodyStrong" style={{ flex: 1, textAlign: "right" }} color={onPress ? colors.primary700 : undefined} selectable>
          {String(value)}
        </Text>
      ) : (
        <View style={{ flex: 1, alignItems: "flex-end" }}>{value}</View>
      )}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}

/* ───────────── Banner ───────────── */

const BANNER = {
  info: { ...pill.blue, icon: Info },
  amber: { ...pill.amber, icon: AlertTriangle },
  red: { ...pill.red, icon: AlertCircle },
  green: { ...pill.green, icon: CheckCircle2 },
  grey: { bg: colors.greyBg, fg: colors.ink2, icon: Info },
} as const;
export type BannerTone = keyof typeof BANNER;

export function Banner({
  tone = "info",
  title,
  children,
  right,
  testID,
}: {
  tone?: BannerTone;
  title?: string;
  children?: ReactNode;
  right?: ReactNode;
  testID?: string;
}) {
  const b = BANNER[tone];
  const Icon = b.icon;
  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.banner, { backgroundColor: b.bg }]}>
      <Icon size={16} color={b.fg} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? (
          <Text variant="captionStrong" color={b.fg}>
            {title}
          </Text>
        ) : null}
        {typeof children === "string" ? (
          <Text variant="caption" color={tone === "grey" ? colors.ink2 : b.fg}>
            {children}
          </Text>
        ) : (
          children
        )}
      </View>
      {right}
    </View>
  );
}

/* ───────────── Empty state, skeleton ───────────── */

export function EmptyState({
  icon: Icon = CheckCircle2,
  title,
  message,
  action,
  tone = "green",
}: {
  icon?: IconType;
  title: string;
  message?: string;
  action?: ReactNode;
  tone?: "green" | "grey" | "red";
}) {
  const p = tone === "green" ? pill.green : tone === "red" ? pill.red : { bg: colors.greyBg, fg: colors.muted };
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: p.bg }]}>
        <Icon size={26} color={p.fg} />
      </View>
      <Text variant="heading" center>
        {title}
      </Text>
      {message ? (
        <Text variant="caption" center style={{ maxWidth: 280 }}>
          {message}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

export function Skeleton({
  height = 16,
  width = "100%",
  radius: r = 8,
  style,
}: {
  height?: number;
  width?: number | `${number}%`;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [pulse] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View accessibilityLabel="Loading" style={[{ height, width, borderRadius: r, backgroundColor: colors.border, opacity: pulse }, style]} />;
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <View style={{ gap: spacing.md }} testID="skeleton">
      {Array.from({ length: rows }).map((_, i) => (
        <Card key={i}>
          <Skeleton width="60%" />
          <Skeleton width="40%" height={12} style={{ marginTop: 8 }} />
        </Card>
      ))}
    </View>
  );
}

/** Error with retry, for a query that failed (not offline: that has its own screen). */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.dangerBg }]}>
        <XCircle size={26} color={colors.dangerDark} />
      </View>
      <Text variant="heading" center>
        Couldn’t load this
      </Text>
      <Text variant="caption" center style={{ maxWidth: 280 }}>
        {message}
      </Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={{ padding: 12 }}>
          <Text variant="bodyStrong" color={colors.primary700}>
            Try again
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ───────────── Avatar ───────────── */

const AVATAR = ["#1D4ED8", "#15803D", "#6D28D9", "#C2410C", "#0369A1", "#B45309", "#BE185D", "#0F766E"];
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";

export function Avatar({ name, size = 40, color }: { name: string; size?: number; color?: string }) {
  const bg = color ?? AVATAR[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR.length];
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}
      accessibilityLabel={name}
    >
      <Text style={{ color: "#FFFFFF", fontFamily: fonts.bold, fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

/** Small rounded square for a list icon (tinted). */
export function IconTile({
  icon: Icon,
  color = colors.primary700,
  bg = colors.primary50,
  size = 40,
}: {
  icon: IconType;
  color?: string;
  bg?: string;
  size?: number;
}) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Icon size={size * 0.48} color={color} strokeWidth={2} />
    </View>
  );
}

/* ───────────── FAB, pinned action, filter button ───────────── */

export function FAB({ label, icon: Icon, onPress, testID }: { label: string; icon: IconType; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.fab, shadow.raised, pressed && { opacity: 0.9 }]}
    >
      <Icon size={18} color="#FFFFFF" strokeWidth={2.2} />
      <Text style={{ color: "#FFFFFF", fontFamily: fonts.bold, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** One primary action pinned to the bottom (p.04 pattern), above the home indicator. */
export function PinnedBottomAction({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.pinned, { paddingBottom: Math.max(insets.bottom, 12) }]}>{children}</View>;
}

export function FilterButton({ active, onPress, label = "Filter", compact }: { active?: boolean; onPress: () => void; label?: string; compact?: boolean }) {
  return (
    <Pressable
      testID="filter-button"
      accessibilityRole="button"
      accessibilityLabel={active ? `${label}, filters on` : label}
      onPress={onPress}
      style={[styles.filter, compact && { paddingHorizontal: 0, width: touch, justifyContent: "center" }]}
    >
      <SlidersHorizontal size={18} color={colors.primary900} />
      {compact ? null : <Text variant="captionStrong">{label}</Text>}
      {active ? <View style={styles.dot} testID="filter-dot" /> : null}
    </Pressable>
  );
}

/* ───────────── Segmented control, tabs ───────────── */

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, on && styles.segOn]}
            testID={`segment-${o.value}`}
          >
            <Text style={{ fontFamily: on ? fonts.bold : fonts.semibold, fontSize: 13, color: on ? colors.primary900 : colors.muted }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Horizontal scrolling tab chips with counts ("All 57 · Critical 2 · Warnings 8 …"). */
export function TabChips<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.lg, paddingVertical: 4 }}>
      {options.map((o) => (
        <ChipLike key={o.value} label={o.label} count={o.count} on={o.value === value} onPress={() => onChange(o.value)} id={o.value} />
      ))}
    </ScrollView>
  );
}

/** Underlined text tabs (Command Centre, Audit sections). */
export function UnderlineTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: spacing.sm }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.uTab, on && styles.uTabOn]}
            testID={`tab-${o.value}`}
          >
            <Text style={{ fontFamily: on ? fonts.bold : fonts.semibold, fontSize: 13, color: on ? colors.primary900 : colors.muted }}>
              {o.label}
              {o.count !== undefined ? ` ${o.count}` : ""}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function ChipLike({ label, count, on, onPress, id }: { label: string; count?: number; on: boolean; onPress: () => void; id: string }) {
  return (
    <Pressable
      testID={`chip-${id}`}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on ? styles.chipOn : styles.chipOff]}
    >
      <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: on ? "#FFFFFF" : colors.ink2 }}>{label}</Text>
      {count !== undefined ? (
        <View style={[styles.count, { backgroundColor: on ? "rgba(255,255,255,0.22)" : colors.greyBg }]}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: on ? "#FFFFFF" : colors.ink2 }}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ───────────── Timeline + 3-step progress ───────────── */

export type TimelineItem = { title: string; caption?: string; state: "done" | "current" | "todo"; note?: string };

export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <View>
      {items.map((it, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ alignItems: "center" }}>
            <View
              style={[
                styles.tlDot,
                it.state === "done"
                  ? { backgroundColor: colors.primary500 }
                  : it.state === "current"
                    ? { borderColor: colors.high, borderWidth: 2, backgroundColor: "#FFF7ED" }
                    : { borderColor: colors.borderStrong, borderWidth: 2, backgroundColor: colors.surface },
              ]}
            >
              {it.state === "done" ? <CheckCircle2 size={14} color="#FFFFFF" /> : it.state === "current" ? <Clock size={12} color={colors.high} /> : null}
            </View>
            {i < items.length - 1 ? <View style={[styles.tlLine, it.state === "done" && { backgroundColor: colors.primary500 }]} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: 16, gap: 2 }}>
            <Text variant="bodyStrong">{it.title}</Text>
            {it.caption ? <Text variant="caption">{it.caption}</Text> : null}
            {it.note ? <Text variant="caption" color={colors.ink2} style={{ fontStyle: "italic" }}>{`“${it.note}”`}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Open → Acknowledged → Resolved (D-03). `step` is 1-based. */
export function Stepper({ steps, step }: { steps: string[]; step: number }) {
  return (
    <View style={styles.stepper} accessibilityLabel={`Step ${step} of ${steps.length}: ${steps[step - 1]}`}>
      {steps.map((s, i) => {
        const n = i + 1;
        const done = n < step || (n === step && n === steps.length);
        const current = n === step && !done;
        return (
          <View key={s} style={{ flexDirection: "row", alignItems: "center", flex: i < steps.length - 1 ? 1 : 0 }}>
            <View
              style={[
                styles.stepDot,
                done ? { backgroundColor: colors.primary500 } : current ? { backgroundColor: colors.primary900 } : { backgroundColor: colors.border },
              ]}
            >
              {done ? (
                <CheckCircle2 size={14} color="#FFFFFF" />
              ) : (
                <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: current ? "#FFFFFF" : colors.muted }}>{n}</Text>
              )}
            </View>
            {current || done ? (
              <Text variant="captionStrong" style={{ marginLeft: 6 }}>
                {s}
              </Text>
            ) : null}
            {i < steps.length - 1 ? <View style={[styles.stepLine, n < step && { backgroundColor: colors.primary500 }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    minHeight: 56,
  },
  barTitle: { flex: 1, paddingHorizontal: 4 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  section: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  row: { minHeight: touch + 8, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: spacing.lg, paddingVertical: 10 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  kv: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  banner: { flexDirection: "row", gap: 8, padding: 12, borderRadius: radius.md, alignItems: "flex-start" },
  empty: { alignItems: "center", justifyContent: "center", paddingVertical: 48, paddingHorizontal: 24, gap: 10 },
  emptyIcon: { width: 56, height: 56, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  fab: {
    position: "absolute",
    right: 16,
    bottom: 20,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: radius.lg,
    backgroundColor: colors.primary900,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pinned: {
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    gap: 10,
  },
  filter: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dot: { position: "absolute", top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.critical },
  segment: { flexDirection: "row", backgroundColor: colors.greyBg, borderRadius: radius.md, padding: 3 },
  segItem: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.sm + 2 },
  segOn: { backgroundColor: colors.surface, ...shadow.card },
  chip: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1 },
  chipOn: { backgroundColor: colors.primary900, borderColor: colors.primary900 },
  chipOff: { backgroundColor: colors.surface, borderColor: colors.border },
  count: { minWidth: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: "center" },
  uTab: { paddingHorizontal: 12, minHeight: touch, justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  uTabOn: { borderBottomColor: colors.primary900 },
  tlDot: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  tlLine: { width: 2, flex: 1, backgroundColor: colors.border, marginVertical: 2 },
  stepper: { flexDirection: "row", alignItems: "center" },
  stepDot: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  stepLine: { flex: 1, height: 2, backgroundColor: colors.border, marginHorizontal: 6 },
});
