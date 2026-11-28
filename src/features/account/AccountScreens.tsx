import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import * as LocalAuthentication from "expo-local-authentication";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Fingerprint, Info, KeyRound, Lock, LogOut } from "lucide-react-native";
import { API_BASE_URL, devicesApi, errorMessage, qk, toApiError } from "@/api";
import {
  AppBar,
  Avatar,
  Banner,
  Body,
  BottomSheet,
  Button,
  Card,
  DecisionTag,
  IconTile,
  ListRow,
  OptionSheet,
  PasswordField,
  Pill,
  PinnedBottomAction,
  Screen,
  SectionHeader,
  Text,
  toast,
} from "@/components";
import { changeOwnPassword, signOut } from "@/features/auth/controller";
import { PasswordRules } from "@/features/auth/PasswordRules";
import { currentPushToken, registerForPush } from "@/features/push/push";
import { APP_LOCK_TIMEOUTS, useSession } from "@/store/session";
import { colors, pill, spacing } from "@/theme";
import { passwordReady, passwordRules } from "@/utils/password";
import { roleLabel } from "@/utils/text";

/** K-01 my account · K-04 sign out confirm. */
export function AccountScreen() {
  const user = useSession((s) => s.user);
  const lock = useSession((s) => s.appLock);
  const setAppLock = useSession((s) => s.setAppLock);
  const [sheet, setSheet] = useState<null | "signout" | "timeout" | "about">(null);
  const [noLock, setNoLock] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    LocalAuthentication.getEnrolledLevelAsync()
      .then((l) => setNoLock(l === LocalAuthentication.SecurityLevel.NONE))
      .catch(() => setNoLock(true));
  }, []);

  const timeoutLabel = APP_LOCK_TIMEOUTS.find((t) => t.ms === lock.timeoutMs)?.label.toLowerCase() ?? "after 5 min";

  return (
    <Screen>
      <AppBar title="My account" back />
      <Body>
        <Card style={{ alignItems: "center", gap: 6, paddingVertical: spacing.xl }}>
          <Avatar name={user?.name ?? "?"} size={64} color={colors.info} />
          <Text variant="title">{user?.name}</Text>
          <Text variant="caption">{user?.email}</Text>
          {user ? <Pill label={roleLabel(user.role)} palette={pill.dark} /> : null}
        </Card>

        <SectionHeader title="Security" caps />
        <Card padded={false}>
          <ListRow
            title="Change password"
            subtitle="Your other devices are signed out"
            left={<IconTile icon={KeyRound} />}
            onPress={() => router.push("/account/password")}
            testID="account-password"
          />
          <ListRow
            title="App lock"
            subtitle={lock.enabled ? `Fingerprint · ${timeoutLabel}` : "Off"}
            left={<IconTile icon={Fingerprint} />}
            right={
              <Switch
                value={lock.enabled}
                onValueChange={(v) => void setAppLock({ enabled: v })}
                trackColor={{ true: colors.primary500, false: colors.borderStrong }}
                thumbColor="#FFFFFF"
                accessibilityLabel="App lock"
                testID="app-lock-switch"
              />
            }
            chevron={false}
            last={!lock.enabled}
          />
          {lock.enabled ? (
            <ListRow
              title="Lock after"
              subtitle={APP_LOCK_TIMEOUTS.find((t) => t.ms === lock.timeoutMs)?.label}
              left={<IconTile icon={Lock} />}
              onPress={() => setSheet("timeout")}
              last
              testID="lock-timeout"
            />
          ) : null}
        </Card>
        {lock.enabled && noLock ? (
          <Banner tone="amber" title="This phone has no screen lock.">
            Set a fingerprint or PIN in the phone’s settings; until then the app can’t lock itself.
          </Banner>
        ) : null}
        {!lock.enabled ? (
          <Banner tone="amber">
            <View style={{ gap: 4 }}>
              <Text variant="caption" color={colors.pending}>
                Off isn’t safe for this role: the phone holds company-wide data.
              </Text>
              <DecisionTag id="OD-02" />
            </View>
          </Banner>
        ) : null}

        <SectionHeader title="This phone" caps />
        <Card padded={false}>
          <ListRow
            title="Notifications"
            subtitle="Critical alerts always on"
            left={<IconTile icon={Bell} />}
            onPress={() => router.push("/account/notifications")}
            testID="account-notifications"
          />
          <ListRow
            title="About M-DESK Admin"
            subtitle={`Version ${Constants.expoConfig?.version ?? "1.0.0"}`}
            left={<IconTile icon={Info} />}
            onPress={() => setSheet("about")}
            last
          />
        </Card>
        <Button label="Sign out" icon={LogOut} variant="destructive" onPress={() => setSheet("signout")} testID="sign-out" />
        <Text variant="caption" center>
          Profile fields are changed in Users by a Super Admin. Lost phone: sign out all sessions from the web, or another Super Admin disables the account.
        </Text>
      </Body>

      <BottomSheet visible={sheet === "signout"} onClose={() => setSheet(null)} testID="signout-sheet">
        <IconTile icon={LogOut} color={colors.pending} bg={colors.pendingBg} size={48} />
        <Text variant="title" style={{ fontSize: 18 }}>
          Sign out of M-DESK Admin?
        </Text>
        <Text>Your session on this phone ends and data saved here is cleared. You won’t get alerts on this phone until you sign in again.</Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="Cancel" variant="secondary" onPress={() => setSheet(null)} style={{ flex: 1 }} />
          <Button
            label="Sign out"
            variant="destructiveSolid"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              await signOut();
            }}
            style={{ flex: 1 }}
            testID="confirm-sign-out"
          />
        </View>
      </BottomSheet>
      <OptionSheet
        visible={sheet === "timeout"}
        onClose={() => setSheet(null)}
        title="Lock the app"
        subtitle="After leaving it in the background"
        value={String(lock.timeoutMs)}
        options={APP_LOCK_TIMEOUTS.map((t) => ({ value: String(t.ms), label: t.label }))}
        onSelect={(v) => (void setAppLock({ timeoutMs: Number(v) }), setSheet(null))}
      />
      <BottomSheet visible={sheet === "about"} onClose={() => setSheet(null)} title="About M-DESK Admin">
        <Text>Version {Constants.expoConfig?.version ?? "1.0.0"}</Text>
        <Text variant="caption">Server: {API_BASE_URL.replace(/^https?:\/\//, "")}</Text>
        <Text variant="caption">Manikstu Agro Private Limited · Super Admin app. Same rules as the web: the server decides access on every request.</Text>
      </BottomSheet>
    </Screen>
  );
}

/** K-02: current password, then the new one with the web's live rules. Other devices are signed out. */
export function ChangePasswordScreen() {
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const rules = passwordRules(pw, { oldPassword: current || null });
  const ready = current.length > 0 && passwordReady(pw, confirm, { oldPassword: current });
  const m = useMutation({
    mutationFn: () => changeOwnPassword(current, pw),
    onSuccess: () => {
      toast.success("Password changed. Your other devices were signed out.");
      router.back();
    },
  });
  const err = m.isError ? (toApiError(m.error).code === "INVALID_CURRENT_PASSWORD" ? "Your current password is incorrect." : errorMessage(m.error)) : null;
  return (
    <Screen>
      <AppBar title="Change password" back />
      <Body>
        {err ? (
          <Banner tone="red" testID="change-error">
            {err}
          </Banner>
        ) : null}
        <PasswordField label="Current password" icon={Lock} value={current} onChangeText={setCurrent} testID="current" />
        <PasswordField label="New password" icon={Lock} value={pw} onChangeText={setPw} testID="new" />
        <PasswordField
          label="Confirm new password"
          icon={Lock}
          value={confirm}
          onChangeText={setConfirm}
          error={confirm && confirm !== pw ? "Passwords do not match" : null}
          testID="confirm"
        />
        <PasswordRules rules={rules} />
        <Banner tone="grey">Your other devices will be signed out.</Banner>
      </Body>
      <PinnedBottomAction>
        <Button
          label="Change password"
          icon={Check}
          disabled={!ready}
          loading={m.isPending}
          onPress={() => m.mutate()}
          style={{ flex: 1 }}
          testID="change-password"
        />
      </PinnedBottomAction>
    </Screen>
  );
}

const TOPICS = [
  { key: "critical", label: "Critical alerts", caption: "Security, failed jobs", locked: true },
  { key: "high", label: "High alerts", caption: "SLA breaches, failed operations" },
  { key: "approvals", label: "Approvals waiting on me", caption: "Workflow steps at Super Admin" },
  { key: "escalations", label: "Escalations", caption: "Overdue tasks and chains" },
  { key: "medium_low", label: "Medium / low alerts", caption: "" },
  { key: "daily_summary", label: "Daily summary at 8 am", caption: "Open alerts, backlog, failed emails (proposal: OD-07)" },
] as const;

/** K-03: per-topic push switches, saved on the server per device. Critical is locked on. */
export function NotificationsSettingsScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.devices, queryFn: devicesApi.list });
  const [enabling, setEnabling] = useState(false);
  const token = currentPushToken();
  const device = q.data?.devices[0];
  const topics = new Set(device?.topics ?? []);
  const m = useMutation({
    mutationFn: (next: string[]) => devicesApi.setTopics(token!, next),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.devices }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const toggle = (key: string, on: boolean) => {
    const next = new Set(topics);
    if (on) next.add(key);
    else next.delete(key);
    next.add("critical");
    m.mutate([...next]);
  };
  const ready = !!device && !!token;

  return (
    <Screen>
      <AppBar title="Notifications" subtitle="This phone" back />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {!ready && !q.isLoading ? (
          <Banner tone="amber" title="Push isn’t set up on this phone">
            <View style={{ gap: 8 }}>
              <Text variant="caption" color={colors.pending}>
                Allow notifications for M-DESK Admin. Everything still lands in the in-app inbox.
              </Text>
              <Button
                label="Turn on push"
                compact
                loading={enabling}
                onPress={async () => {
                  setEnabling(true);
                  const t = await registerForPush();
                  setEnabling(false);
                  if (!t) toast.error("Push couldn’t be turned on. Check the phone’s notification settings.");
                  void q.refetch();
                }}
              />
            </View>
          </Banner>
        ) : null}
        <Card padded={false}>
          {TOPICS.map((t, i) => {
            const locked = "locked" in t && t.locked;
            return (
              <ListRow
                key={t.key}
                testID={`topic-${t.key}`}
                title={`${t.label}${locked ? " 🔒" : ""}`}
                subtitle={t.caption || undefined}
                right={
                  <Switch
                    value={locked || topics.has(t.key)}
                    disabled={locked || !ready || m.isPending}
                    onValueChange={(v) => toggle(t.key, v)}
                    trackColor={{ true: colors.primary500, false: colors.borderStrong }}
                    thumbColor="#FFFFFF"
                    accessibilityLabel={t.label}
                  />
                }
                chevron={false}
                last={i === TOPICS.length - 1}
              />
            );
          })}
        </Card>
        <Banner tone="grey">
          <View style={{ gap: 4 }}>
            <Text variant="caption" color={colors.ink2}>
              Lock-screen text never shows names, amounts or account details. Quiet hours don’t apply to Critical.
            </Text>
            <DecisionTag id="OD-07" />
          </View>
        </Banner>
      </Body>
    </Screen>
  );
}
