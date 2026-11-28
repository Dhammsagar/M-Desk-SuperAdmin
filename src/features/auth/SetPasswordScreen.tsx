import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams, usePathname } from "expo-router";
import { Check, Lock } from "lucide-react-native";
import { authApi, toApiError } from "@/api";
import { Banner, Button, LinkText, PasswordField, Text } from "@/components";
import { colors } from "@/theme";
import { passwordReady, passwordRules } from "@/utils/password";
import { AuthScaffold } from "./AuthScaffold";
import { completeFirstPassword, knowsTemporaryPassword, signOut, temporaryPasswordValue } from "./controller";
import { PasswordRules } from "./PasswordRules";

/**
 * A-07 · two entries, one screen:
 * - first sign-in / after an admin reset (session with mustChangePassword): change the temporary password;
 * - reset link (/login/reset-password#token=…): set a new password with the emailed token.
 * Rules tick live; Save stays disabled until every rule passes and confirm matches.
 */
export default function SetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  // The reset-link route is always reset mode: no token there means a broken link, not a first sign-in.
  const resetMode = usePathname().startsWith("/login/reset-password") || !!token;
  const [linkState, setLinkState] = useState<"checking" | "valid" | "invalid">(resetMode ? (token ? "checking" : "invalid") : "valid");
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsCurrent = !resetMode && !knowsTemporaryPassword(); // e.g. first sign-in through OTP
  const old = resetMode ? null : (temporaryPasswordValue() ?? (current || null));
  const rules = passwordRules(pw, { oldPassword: old });
  const ready = passwordReady(pw, confirm, { oldPassword: old }) && (!needsCurrent || current.length > 0);

  useEffect(() => {
    if (!resetMode || !token) return;
    authApi
      .validateReset(token!)
      .then((r) => setLinkState(r.valid ? "valid" : "invalid"))
      .catch(() => setLinkState("invalid"));
  }, [resetMode, token]);

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (resetMode) {
        await authApi.resetPassword(token!, pw, confirm);
        router.replace({ pathname: "/password-saved", params: { mode: "reset" } });
      } else {
        await completeFirstPassword(pw, needsCurrent ? current : undefined);
        router.replace({ pathname: "/password-saved", params: { mode: "first" } });
      }
    } catch (e) {
      const err = toApiError(e);
      if (err.code === "INVALID_RESET_LINK") setLinkState("invalid");
      setError(err.code === "INVALID_CURRENT_PASSWORD" ? "Your temporary password is incorrect." : err.message);
    } finally {
      setBusy(false);
    }
  }

  if (linkState === "checking") {
    return (
      <AuthScaffold eyebrow="ACCOUNT RECOVERY" title="Checking your link">
        <ActivityIndicator color={colors.primary500} />
      </AuthScaffold>
    );
  }

  if (linkState === "invalid") {
    return (
      <AuthScaffold eyebrow="ACCOUNT RECOVERY" title="This link can't be used" subtitle="Reset links work once, for 10 minutes. Ask for a new one.">
        <Button label="Send a new link" onPress={() => router.replace("/forgot-password")} testID="new-link" />
        <View style={{ alignItems: "center" }}>
          <LinkText label="Back to sign in" onPress={() => router.replace("/sign-in")} />
        </View>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold
      eyebrow={resetMode ? "ACCOUNT RECOVERY" : "FIRST SIGN-IN"}
      title={resetMode ? "Set a new password" : "Choose your own password"}
      subtitle={resetMode ? "Choose a new password for your account." : "This account was set up with a temporary password. Choose a new one to continue."}
    >
      {error ? (
        <Banner tone="red" testID="set-password-error">
          {error}
        </Banner>
      ) : null}
      {needsCurrent ? <PasswordField label="Temporary password" icon={Lock} value={current} onChangeText={setCurrent} testID="current-password" /> : null}
      <PasswordField label="Password" icon={Lock} value={pw} onChangeText={setPw} testID="new-password" />
      <PasswordField
        label="Confirm new password"
        icon={Lock}
        value={confirm}
        onChangeText={setConfirm}
        error={confirm && confirm !== pw ? "Passwords do not match" : null}
        testID="confirm-password"
      />
      <PasswordRules rules={rules} />
      <Button label="Save and continue" icon={Check} onPress={save} disabled={!ready} loading={busy} testID="save-password" />
      {!resetMode ? (
        <View style={{ alignItems: "center" }}>
          <LinkText label="Sign out" color={colors.muted} onPress={() => void signOut()} />
        </View>
      ) : (
        <Text variant="caption" center>
          Other devices of this account are signed out when the password changes.
        </Text>
      )}
    </AuthScaffold>
  );
}
