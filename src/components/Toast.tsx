import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, CheckCircle2, Info } from "lucide-react-native";
import { create } from "zustand";
import { fonts, radius, shadow } from "@/theme";
import { Text } from "./Text";

type ToastTone = "success" | "error" | "info";
type ToastMsg = { id: number; message: string; tone: ToastTone; action?: { label: string; onPress: () => void } };

type ToastState = { current: ToastMsg | null; show: (message: string, tone?: ToastTone, action?: ToastMsg["action"]) => void; hide: () => void };

let seq = 0;
export const useToast = create<ToastState>((set) => ({
  current: null,
  show: (message, tone = "success", action) => set({ current: { id: ++seq, message, tone, action } }),
  hide: () => set({ current: null }),
}));

/** Call from anywhere (API layer included). */
export const toast = {
  success: (m: string, action?: ToastMsg["action"]) => useToast.getState().show(m, "success", action),
  error: (m: string) => useToast.getState().show(m, "error"),
  info: (m: string) => useToast.getState().show(m, "info"),
};

const ICON = { success: CheckCircle2, error: AlertCircle, info: Info } as const;

/** Mounted once at the root. Toasts after saves (p.04); 4 s, tap to dismiss. */
export function ToastHost() {
  const current = useToast((s) => s.current);
  const hide = useToast((s) => s.hide);
  const insets = useSafeAreaInsets();
  const [y] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!current) return;
    Animated.spring(y, { toValue: 1, useNativeDriver: true }).start();
    const t = setTimeout(
      () => {
        Animated.timing(y, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => hide());
      },
      current.action ? 6000 : 4000,
    );
    return () => clearTimeout(t);
  }, [current, hide, y]);

  if (!current) return null;
  const Icon = ICON[current.tone];
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { bottom: insets.bottom + 72, opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] },
      ]}
    >
      <Pressable onPress={hide} accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, shadow.raised]} testID="toast">
        <Icon size={18} color={current.tone === "error" ? "#FCA5A5" : current.tone === "info" ? "#93C5FD" : "#86EFAC"} />
        <Text style={styles.text} numberOfLines={3}>
          {current.message}
        </Text>
        {current.action ? (
          <Pressable
            onPress={() => {
              current.action?.onPress();
              hide();
            }}
            hitSlop={10}
          >
            <Text style={styles.action}>{current.action.label}</Text>
          </Pressable>
        ) : null}
      </Pressable>
      <View />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#1F2937",
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
  },
  text: { flex: 1, color: "#FFFFFF", fontFamily: fonts.semibold, fontSize: 13 },
  action: { color: "#86EFAC", fontFamily: fonts.bold, fontSize: 13 },
});
