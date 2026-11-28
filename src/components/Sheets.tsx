import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckCircle2, Circle, History, X } from "lucide-react-native";
import { colors, radius, spacing } from "@/theme";
import { Button } from "./Button";
import { SearchField } from "./Fields";
import { Banner } from "./Layout";
import { Text } from "./Text";

type IconType = ComponentType<{ size?: number; color?: string }>;

/**
 * Bottom sheet for filters and short forms (p.04 pattern). Built on RN Modal rather than a gesture
 * library: it always sits above the tab bar, handles the keyboard and the Android back button, and
 * has no worklet/reanimated version coupling.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  testID,
  maxHeight = "88%",
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
  maxHeight?: `${number}%`;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ maxHeight }}>
          <View testID={testID} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.handle} />
            {title ? (
              <View style={styles.head}>
                <View style={{ flex: 1 }}>
                  <Text variant="title" style={{ fontSize: 18 }}>
                    {title}
                  </Text>
                  {subtitle ? <Text variant="caption">{subtitle}</Text> : null}
                </View>
                <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={styles.close}>
                  <X size={20} color={colors.muted} />
                </Pressable>
              </View>
            ) : null}
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.sm }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

/**
 * Confirm sheet for anything hard to undo: names the person and the effect (E-13, E-14, K-04).
 * A server refusal is shown in red inside the sheet and the sheet stays open (E-ERRORS).
 */
export function ConfirmSheet({
  visible,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  tone = "destructive",
  icon: Icon,
  loading,
  error,
  audited = true,
  cancelLabel = "Cancel",
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  tone?: "destructive" | "primary" | "warning";
  icon?: IconType;
  loading?: boolean;
  error?: string | null;
  audited?: boolean;
  cancelLabel?: string;
  testID?: string;
}) {
  const iconBg = tone === "destructive" ? colors.dangerBg : tone === "warning" ? colors.pendingBg : colors.primary50;
  const iconFg = tone === "destructive" ? colors.dangerDark : tone === "warning" ? colors.pending : colors.primary900;
  return (
    <BottomSheet visible={visible} onClose={onClose} testID={testID}>
      {Icon ? (
        <View style={[styles.cIcon, { backgroundColor: iconBg }]}>
          <Icon size={22} color={iconFg} />
        </View>
      ) : null}
      <Text variant="title" style={{ fontSize: 18 }}>
        {title}
      </Text>
      {typeof message === "string" ? <Text>{message}</Text> : message}
      {error ? (
        <Banner tone="red" testID="sheet-error">
          {error}
        </Banner>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label={cancelLabel} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button
          label={confirmLabel}
          variant={tone === "destructive" ? "destructiveSolid" : "primary"}
          onPress={onConfirm}
          loading={loading}
          style={{ flex: 1 }}
          testID="confirm-button"
        />
      </View>
      {audited ? <AuditedNote /> : null}
    </BottomSheet>
  );
}

export function AuditedNote({ text = "Recorded in the audit log" }: { text?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center" }}>
      <History size={12} color={colors.muted} />
      <Text variant="caption">{text}</Text>
    </View>
  );
}

export type Option<T extends string> = { value: T; label: string; description?: string; left?: ReactNode };

/** Radio list in a sheet, optionally searchable (department picker, role picker, assignee). */
export function OptionSheet<T extends string>({
  visible,
  onClose,
  title,
  subtitle,
  options,
  value,
  onSelect,
  searchable,
  confirmLabel,
  sectionLabel,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  options: Option<T>[];
  value?: T | null;
  onSelect: (v: T) => void;
  searchable?: boolean;
  /** When set, choosing only marks the option and this button confirms (E-07, E-08, D-05). */
  confirmLabel?: (selected: Option<T> | undefined) => string;
  sectionLabel?: string;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<T | null>(value ?? null);
  const shown = useMemo(() => (q ? options.filter((o) => `${o.label} ${o.description ?? ""}`.toLowerCase().includes(q.toLowerCase())) : options), [options, q]);
  const selected = options.find((o) => o.value === (confirmLabel ? picked : value));
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        confirmLabel ? (
          <Button label={confirmLabel(selected)} disabled={!picked} onPress={() => picked && onSelect(picked)} testID="option-confirm" />
        ) : undefined
      }
    >
      {searchable ? <SearchField value={q} onChangeText={setQ} placeholder="Search" /> : null}
      {sectionLabel ? <Text variant="overline">{sectionLabel}</Text> : null}
      <View>
        {shown.map((o) => {
          const on = (confirmLabel ? picked : value) === o.value;
          return (
            <Pressable
              key={o.value}
              testID={`option-${o.value}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => (confirmLabel ? setPicked(o.value) : onSelect(o.value))}
              style={[styles.opt, on && styles.optOn]}
            >
              {o.left}
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{o.label}</Text>
                {o.description ? <Text variant="caption">{o.description}</Text> : null}
              </View>
              {on ? <CheckCircle2 size={20} color={colors.primary500} /> : <Circle size={20} color={colors.borderStrong} />}
            </Pressable>
          );
        })}
        {shown.length === 0 ? (
          <Text variant="caption" center style={{ padding: 16 }}>
            Nothing matches.
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl + 4,
    borderTopRightRadius: radius.xl + 4,
    paddingHorizontal: spacing.lg,
    paddingTop: 8,
    gap: spacing.md,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: 4 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  close: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  footer: { flexDirection: "row", gap: 10, paddingTop: 4 },
  cIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  opt: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "transparent",
  },
  optOn: { backgroundColor: colors.primary50, borderColor: colors.primary500 },
});
