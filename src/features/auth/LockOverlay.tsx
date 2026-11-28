import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Fingerprint } from "lucide-react-native";
import { toApiError } from "@/api";
import { Banner, Button, DecisionTag, PasswordField, Text } from "@/components";
import { useSession } from "@/store/session";
import { colors, fonts, spacing } from "@/theme";
import { roleLabel } from "@/utils/text";
import { Emblem } from "./AuthScaffold";
import { signOut, unlockWithBiometrics, unlockWithPassword } from "./controller";

/**
 * A-10: covers the whole app while locked (fingerprint/face or the phone's PIN; the account password
 * as fallback). An overlay rather than a route, so the screen underneath, and a pending push target,
 * are kept for after unlock.
 */
export function LockOverlay() {
  const locked = useSession((s) => s.locked);
  // Mounted fresh on every lock, so the panel starts in fingerprint mode with an empty password.
  return locked ? <LockPanel /> : null;
}

function LockPanel() {
  const user = useSession((s) => s.user);
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"bio" | "password">("bio");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tryBio = useCallback(async () => {
    try {
      await unlockWithBiometrics();
    } catch {
      setError("Fingerprint isn't available. Use your password instead.");
    }
  }, []);

  useEffect(() => {
    // Ask for the fingerprint as soon as the lock appears. tryBio only sets state after an await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void tryBio();
  }, [tryBio]);

  async function submitPassword() {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await unlockWithPassword(password);
    } catch (e) {
      const err = toApiError(e);
      setError(err.status === 403 ? "That password is wrong." : err.message);
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View style={[styles.wrap, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 24 }]} testID="lock-overlay">
        <View style={{ alignItems: "center", gap: spacing.md }}>
          <View style={styles.logo}>
            <Emblem size={52} light />
          </View>
          <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: "#FFFFFF" }}>M-DESK is locked</Text>
          {user ? (
            <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 13, fontFamily: fonts.regular }}>
              Signed in as {user.name} · {roleLabel(user.role)}
            </Text>
          ) : null}
        </View>
        <View style={{ flex: 1 }} />
        {error ? <Banner tone="red">{error}</Banner> : null}
        {mode === "bio" ? (
          <View style={{ alignItems: "center", gap: spacing.lg }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Unlock with fingerprint" onPress={tryBio} style={styles.finger} testID="unlock-bio">
              <Fingerprint size={44} color="#FFFFFF" strokeWidth={1.5} />
            </Pressable>
            <Text style={{ color: "#FFFFFF", fontFamily: fonts.semibold }}>Touch the sensor to unlock</Text>
            <Pressable onPress={() => setMode("password")} hitSlop={12} style={{ minHeight: 40, justifyContent: "center" }}>
              <Text style={{ color: "rgba(255,255,255,0.8)", fontFamily: fonts.semibold, fontSize: 13 }}>Use password instead</Text>
            </Pressable>
            <DecisionTag id="OD-02" />
          </View>
        ) : (
          <View style={{ gap: spacing.md, backgroundColor: colors.surface, borderRadius: 16, padding: spacing.lg }}>
            <PasswordField
              label="Account password"
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submitPassword}
              autoFocus
              testID="unlock-password"
            />
            <Button label="Unlock" onPress={submitPassword} disabled={!password} loading={busy} testID="unlock-submit" />
            <Button label="Use fingerprint" variant="secondary" onPress={() => (setMode("bio"), setError(null), void tryBio())} />
            <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.primary900, paddingHorizontal: spacing.xxl, gap: spacing.md },
  logo: { width: 72, height: 72, borderRadius: 18, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  finger: { width: 88, height: 88, borderRadius: 44, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.5)", alignItems: "center", justifyContent: "center" },
});
