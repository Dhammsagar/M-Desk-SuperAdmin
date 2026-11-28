import { useState } from "react";
import { Linking, Platform, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight, CheckCircle2, Info, Mail, MailCheck, Send } from "lucide-react-native";
import { authApi, toApiError } from "@/api";
import { Banner, Button, IconTile, LinkText, Text, TextField } from "@/components";
import { useSession } from "@/store/session";
import { colors } from "@/theme";
import { AuthScaffold } from "./AuthScaffold";
import { checkShell } from "./controller";

/** A-05: asks only for the email. The reply is the same whether or not the account exists. */
export function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const lastEmail = useSession((s) => s.lastEmail);
  const [email, setEmail] = useState(params.email || lastEmail || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /\S+@\S+\.\S+/.test(email.trim());

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.forgotPassword(email.trim().toLowerCase());
      router.replace({ pathname: "/check-email", params: { email: email.trim().toLowerCase() } });
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScaffold
      eyebrow="ACCOUNT RECOVERY"
      title="Reset your password"
      subtitle="Enter your work email. If it belongs to an account, we'll email a link to set a new password."
      onBack={() => router.back()}
    >
      {error ? <Banner tone="red">{error}</Banner> : null}
      <TextField
        label="Work email or username"
        icon={Mail}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        onSubmitEditing={submit}
        testID="forgot-email"
      />
      <Button label="Send reset link" icon={Send} onPress={submit} disabled={!valid} loading={busy} testID="send-reset" />
      <View style={{ alignItems: "center" }}>
        <LinkText label="Back to sign in" onPress={() => router.replace("/sign-in")} />
      </View>
    </AuthScaffold>
  );
}

/** A-06: the same message for every email. The link opens A-07 in the app (deep link). */
export function CheckEmailScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return (
    <AuthScaffold
      eyebrow="ACCOUNT RECOVERY"
      title="Check your email"
      subtitle={
        <Text color={colors.ink2}>
          If <Text variant="bodyStrong">{email || "this address"}</Text> has an account, a reset link is on its way.
        </Text>
      }
    >
      <View style={{ alignItems: "center", paddingVertical: 12 }}>
        <IconTile icon={MailCheck} size={56} />
      </View>
      <Banner tone="grey">
        Didn’t arrive in 5 minutes? Check spam, or ask the IT Administrator to look at Email activity (J-08). The link works for 10 minutes and only once.
      </Banner>
      <Button
        label="Open email app"
        icon={Mail}
        variant="secondary"
        onPress={() => {
          const url =
            Platform.OS === "android" ? "intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.APP_EMAIL;end" : "message://";
          Linking.openURL(url).catch(() => Linking.openURL("mailto:"));
        }}
      />
      <View style={{ alignItems: "center" }}>
        <LinkText label="Back to sign in" onPress={() => router.replace("/sign-in")} />
      </View>
    </AuthScaffold>
  );
}

/** A-08: password saved. First sign-in continues into the app; a reset link goes back to sign in. */
export function PasswordSavedScreen() {
  const { mode } = useLocalSearchParams<{ mode?: "first" | "reset" }>();
  const [busy, setBusy] = useState(false);
  const first = mode !== "reset";
  return (
    <AuthScaffold
      eyebrow={first ? "FIRST SIGN-IN" : "ACCOUNT RECOVERY"}
      title="Password changed"
      subtitle={first ? "You're signed in on this phone. Other devices were signed out." : "Sign in with your new password. Other devices were signed out."}
    >
      <View style={{ alignItems: "center", paddingVertical: 12 }}>
        <IconTile icon={CheckCircle2} size={56} color={colors.success} bg={colors.successBg} />
      </View>
      <Button
        label={first ? "Continue" : "Sign in"}
        icon={ArrowRight}
        loading={busy}
        testID="password-saved-continue"
        onPress={async () => {
          if (!first) return router.replace("/sign-in");
          setBusy(true);
          await checkShell();
          setBusy(false);
        }}
      />
    </AuthScaffold>
  );
}

export function InfoNote({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
      <Info size={14} color={colors.muted} style={{ marginTop: 2 }} />
      <Text variant="caption" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}
