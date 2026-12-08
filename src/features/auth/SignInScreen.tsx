import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Check, Lock, LogIn, Mail } from "lucide-react-native";
import { authApi, toApiError } from "@/api";
import { type TextInputRef, Banner, Button, DecisionTag, LinkText, OtpInput, PasswordField, SegmentedControl, Text, TextField } from "@/components";
import { useSession } from "@/store/session";
import { colors, radius } from "@/theme";
import { AuditFooter, AuthScaffold } from "./AuthScaffold";
import { signInWithOtp, signInWithPassword } from "./controller";

type Tab = "password" | "otp";

/** A-02 email & password · A-03 mobile OTP · A-04 wrong password. Same two ways as the web (F1). */
export default function SignInScreen() {
  const lastEmail = useSession((s) => s.lastEmail);
  const [tab, setTab] = useState<Tab>("password");
  return (
    <AuthScaffold hero title="Welcome back" subtitle="Sign in to manage the platform for every department." footer={<AuditFooter />}>
      <SegmentedControl<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "password", label: "Email & password" },
          { value: "otp", label: "Mobile OTP" },
        ]}
      />
      {tab === "password" ? <PasswordForm initialEmail={lastEmail ?? ""} /> : <OtpForm />}
    </AuthScaffold>
  );
}

function KeepSignedIn({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 }}
      testID="keep-signed-in"
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 4,
          borderWidth: 1.5,
          borderColor: value ? colors.primary500 : colors.borderStrong,
          backgroundColor: value ? colors.primary500 : colors.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {value ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
      </View>
      <Text variant="caption" color={colors.ink2}>
        Keep me signed in
      </Text>
    </Pressable>
  );
}

function PasswordForm({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; throttled: boolean; remaining?: number } | null>(null);
  const pwRef = useRef<TextInputRef>(null);
  const valid = /\S+@\S+\.\S+/.test(email.trim()) && password.length > 0;

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword(email, password, keep);
    } catch (e) {
      const err = toApiError(e);
      // The message never says whether the email exists (A-04): the server sends one answer.
      setError({
        throttled: err.status === 429,
        text: err.status === 403 ? "Email or password is wrong." : err.message,
        // Tries left for this email before the pause (G-18). The server counts it the same way for
        // every email, so it says nothing about whether the account exists.
        remaining: err.status === 403 ? err.extra.remaining : undefined,
      });
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error ? (
        <Banner tone="red" testID="signin-error" title={error.text}>
          <View style={{ gap: 4 }}>
            <Text variant="caption" color={colors.dangerDark}>
              {error.throttled
                ? "Sign-in is paused for this account. Try again later."
                : error.remaining !== undefined
                  ? error.remaining === 0
                    ? "No tries left. Sign-in is paused for this account for 15 minutes."
                    : `${error.remaining} ${error.remaining === 1 ? "try" : "tries"} left before sign-in is paused for 15 minutes.`
                  : "Repeated failures pause sign-in for this account."}
            </Text>
            <DecisionTag id="OD-12" />
          </View>
        </Banner>
      ) : null}
      <TextField
        label="Work email or username"
        icon={Mail}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => pwRef.current?.focus()}
        testID="email"
        error={error && !error.throttled ? " " : null}
      />
      <PasswordField
        ref={pwRef}
        label="Password"
        icon={Lock}
        value={password}
        onChangeText={setPassword}
        returnKeyType="go"
        onSubmitEditing={submit}
        testID="password"
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <KeepSignedIn value={keep} onChange={setKeep} />
        <LinkText label="Forgot password?" onPress={() => router.push({ pathname: "/forgot-password", params: { email: email.trim() } })} />
      </View>
      <Button label="Sign in" icon={LogIn} onPress={submit} disabled={!valid} loading={busy} testID="sign-in" />
    </>
  );
}

const RESEND_SECONDS = 60;

function OtpForm() {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const digits = phone.replace(/\D/g, "");

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function sendCode() {
    if (digits.length !== 10 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.sendOtp(digits);
      setSent(true);
      setWait(RESEND_SECONDS);
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(code = otp) {
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithOtp(digits, code, true);
    } catch (e) {
      const err = toApiError(e);
      setError(err.status === 403 ? "That code is wrong or has expired." : err.message);
      setOtp("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error ? (
        <Banner tone="red" testID="otp-error">
          {error}
        </Banner>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
        <View
          style={{
            height: 48,
            paddingHorizontal: 12,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            backgroundColor: colors.surface,
            justifyContent: "center",
          }}
        >
          <Text variant="bodyStrong">IN +91</Text>
        </View>
        <View style={{ flex: 1 }}>
          <TextField
            label="Mobile number"
            value={phone}
            onChangeText={(t) => setPhone(t.replace(/[^\d ]/g, "").slice(0, 11))}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="94370 12345"
            testID="phone"
          />
        </View>
      </View>
      {sent ? (
        <>
          <Text variant="captionStrong" color={colors.ink2}>
            One-time password
          </Text>
          <OtpInput
            value={otp}
            onChange={(v) => {
              setOtp(v);
              if (v.length === 6) void verify(v); // Android SMS auto-fill completes sign-in
            }}
            testID="otp"
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text variant="caption">Sent by SMS ·</Text>
            {wait > 0 ? (
              <Text variant="caption">
                resend in <Text variant="captionStrong">0:{String(wait).padStart(2, "0")}</Text>
              </Text>
            ) : (
              <LinkText label="Resend code" onPress={sendCode} />
            )}
          </View>
          <Button label="Verify & sign in" icon={Check} onPress={() => verify()} disabled={otp.length !== 6} loading={busy} testID="verify" />
        </>
      ) : (
        <Button label="Send code" onPress={sendCode} disabled={digits.length !== 10} loading={busy} testID="send-code" />
      )}
    </>
  );
}
