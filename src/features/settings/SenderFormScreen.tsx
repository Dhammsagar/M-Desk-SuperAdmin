import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, PlugZap, Save } from "lucide-react-native";
import { errorMessage, qk, settingsApi, type SenderInput } from "@/api";
import {
  AppBar,
  Banner,
  Body,
  Button,
  DecisionTag,
  ErrorState,
  OptionSheet,
  PasswordField,
  PinnedBottomAction,
  Screen,
  SelectField,
  SkeletonList,
  Text,
  TextField,
  toast,
} from "@/components";
import type { EmailOverview, SmtpTest } from "@/types/api";
import { spacing } from "@/theme";
import { PROVIDERS, SECURITY_LABEL, senderFormErrors, type SenderForm } from "./common";
import { TestResultSheet } from "./SettingsScreens";

function initial(o: EmailOverview | undefined, id: string | undefined): SenderForm {
  const s = o?.senders.find((x) => x.id === id);
  if (s)
    return {
      name: s.name,
      kind: s.kind,
      departmentId: s.department?.id ?? null,
      provider: s.provider,
      host: s.host,
      port: String(s.port),
      security: s.security,
      username: s.username,
      password: "",
      fromEmail: s.fromEmail,
      fromName: s.fromName,
      replyTo: s.replyTo ?? "",
    };
  const hasSystem = o?.senders.some((x) => x.kind === "SYSTEM");
  return {
    name: "",
    kind: hasSystem ? "DEPARTMENT" : "SYSTEM",
    departmentId: null,
    provider: "Microsoft 365 / Outlook",
    host: "smtp.office365.com",
    port: "587",
    security: "STARTTLS",
    username: "",
    password: "",
    fromEmail: "",
    fromName: "M-DESK",
    replyTo: "",
  };
}

/**
 * J-04 add / edit a sender. Provider fills host, port and security. The saved password is never
 * shown again; leaving it empty keeps it (unless host, port or username change). Save is pinned.
 * Typing SMTP passwords on a phone: allowed, masked (OD-10).
 */
export default function SenderFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useQuery({ queryKey: qk.emailOverview, queryFn: settingsApi.overview });
  if (q.isLoading)
    return (
      <Screen>
        <AppBar title={id ? "Edit sender" : "Add sender"} close={() => router.back()} />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (!q.data)
    return (
      <Screen>
        <AppBar title="Sender" close={() => router.back()} />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  return <Form overview={q.data} id={id} />;
}

function Form({ overview, id }: { overview: EmailOverview; id?: string }) {
  const qc = useQueryClient();
  const saved = overview.senders.find((s) => s.id === id);
  const [f, setF] = useState<SenderForm>(() => initial(overview, id));
  const [picker, setPicker] = useState<null | "kind" | "dept" | "provider" | "security">(null);
  const [touched, setTouched] = useState(false);
  const [test, setTest] = useState<SmtpTest | null>(null);
  const set = (p: Partial<SenderForm>) => setF((x) => ({ ...x, ...p }));
  const serverChanged = !!saved && (f.host.trim() !== saved.host || Number(f.port) !== saved.port || f.username.trim() !== saved.username);
  const errors = senderFormErrors(f, { editing: !!saved, passwordNeeded: serverChanged });
  const ok = Object.keys(errors).length === 0;
  const body = (): SenderInput => ({
    name: f.name.trim(),
    kind: f.kind,
    departmentId: f.kind === "DEPARTMENT" ? f.departmentId : null,
    provider: f.provider,
    host: f.host.trim(),
    port: Number(f.port),
    security: f.security,
    username: f.username.trim(),
    ...(f.password ? { password: f.password } : {}),
    fromEmail: f.fromEmail.trim(),
    fromName: f.fromName.trim(),
    replyTo: f.replyTo.trim() || null,
    enabled: saved?.enabled ?? true,
  });

  const save = useMutation({
    mutationFn: () => (saved ? settingsApi.updateSender(saved.id, body()) : settingsApi.createSender(body())),
    onSuccess: () => {
      toast.success(saved ? "Sender saved" : "Sender added. Test the connection next.");
      void qc.invalidateQueries({ queryKey: qk.settingsAll });
      router.back();
    },
  });
  const testConn = useMutation({
    mutationFn: () =>
      settingsApi.testConnection(!f.password && saved && !serverChanged ? { id: saved.id } : { config: body(), ...(saved ? { id: saved.id } : {}) }),
    onSuccess: setTest,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const deptName = overview.departments.find((d) => d.id === f.departmentId)?.name;
  const e = (k: keyof SenderForm) => (touched ? (errors[k] ?? null) : null);

  return (
    <Screen>
      <AppBar title={saved ? `Edit ${saved.name}` : "Add sender"} close={() => router.back()} />
      <Body bottomSpace={24}>
        {save.isError ? (
          <Banner tone="red" testID="sender-error">
            {errorMessage(save.error)}
          </Banner>
        ) : null}
        <TextField label="Configuration name" required value={f.name} onChangeText={(t) => set({ name: t })} error={e("name")} testID="sender-name" />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <SelectField label="Used for" required value={f.kind === "SYSTEM" ? "System" : "Department"} onPress={() => !saved && setPicker("kind")} />
          </View>
          {f.kind === "DEPARTMENT" ? (
            <View style={{ flex: 1 }}>
              <SelectField label="Department" required value={deptName} onPress={() => setPicker("dept")} error={e("departmentId")} />
            </View>
          ) : null}
        </View>
        {saved ? <Text variant="caption">A sender can’t switch between System and Department; add a new one instead.</Text> : null}
        <SelectField label="SMTP provider" required value={f.provider} onPress={() => setPicker("provider")} error={e("provider")} />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <View style={{ flex: 2 }}>
            <TextField
              label="SMTP host"
              required
              value={f.host}
              onChangeText={(t) => set({ host: t })}
              autoCapitalize="none"
              autoCorrect={false}
              error={e("host")}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextField
              label="Port"
              value={f.port}
              onChangeText={(t) => set({ port: t.replace(/\D/g, "").slice(0, 5) })}
              keyboardType="number-pad"
              error={e("port")}
            />
          </View>
        </View>
        <SelectField label="Security" value={SECURITY_LABEL[f.security]} onPress={() => setPicker("security")} />
        <TextField
          label="SMTP username"
          required
          value={f.username}
          onChangeText={(t) => set({ username: t })}
          autoCapitalize="none"
          autoCorrect={false}
          error={e("username")}
        />
        <PasswordField
          label="SMTP password"
          icon={Lock}
          value={f.password}
          onChangeText={(t) => set({ password: t })}
          placeholder={saved ? "Leave empty to keep" : undefined}
          helper={saved?.passwordSet ? "Saved password: ••••••" : undefined}
          error={serverChanged || !saved ? e("password") : null}
          testID="sender-password"
        />
        <TextField
          label="Sender email"
          required
          value={f.fromEmail}
          onChangeText={(t) => set({ fromEmail: t })}
          autoCapitalize="none"
          keyboardType="email-address"
          error={e("fromEmail")}
        />
        <TextField label="Sender display name" required value={f.fromName} onChangeText={(t) => set({ fromName: t })} error={e("fromName")} />
        <TextField
          label="Reply-to (optional)"
          value={f.replyTo}
          onChangeText={(t) => set({ replyTo: t })}
          autoCapitalize="none"
          keyboardType="email-address"
          error={e("replyTo")}
        />
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Text variant="caption">Typing SMTP passwords on the phone: allowed, masked.</Text>
          <DecisionTag id="OD-10" />
        </View>
      </Body>
      <PinnedBottomAction>
        <Button
          label="Test"
          icon={PlugZap}
          variant="secondary"
          onPress={() => (setTouched(true), ok && testConn.mutate())}
          loading={testConn.isPending}
          style={{ flex: 1 }}
          testID="sender-test"
        />
        <Button
          label="Save"
          icon={Save}
          onPress={() => (setTouched(true), ok && save.mutate())}
          loading={save.isPending}
          style={{ flex: 1.4 }}
          testID="sender-save"
        />
      </PinnedBottomAction>

      <OptionSheet
        visible={picker === "kind"}
        onClose={() => setPicker(null)}
        title="Used for"
        value={f.kind}
        options={[
          { value: "SYSTEM", label: "System", description: "Sign-in, password reset and invitation emails" },
          { value: "DEPARTMENT", label: "Department", description: "One department's own emails" },
        ]}
        onSelect={(v) => (set({ kind: v }), setPicker(null))}
      />
      <OptionSheet
        visible={picker === "dept"}
        onClose={() => setPicker(null)}
        title="Department"
        searchable
        value={f.departmentId}
        options={overview.departments.map((d) => ({ value: d.id, label: d.name }))}
        onSelect={(v) => (set({ departmentId: v }), setPicker(null))}
      />
      <OptionSheet
        visible={picker === "provider"}
        onClose={() => setPicker(null)}
        title="SMTP provider"
        value={f.provider}
        options={PROVIDERS.map((p) => ({
          value: p.name,
          label: p.name,
          description: p.host ? `${p.host}:${p.port} · ${SECURITY_LABEL[p.security]}` : "Enter host, port and security",
        }))}
        onSelect={(v) => {
          const p = PROVIDERS.find((x) => x.name === v)!;
          set(p.host ? { provider: p.name, host: p.host, port: String(p.port), security: p.security } : { provider: p.name });
          setPicker(null);
        }}
      />
      <OptionSheet
        visible={picker === "security"}
        onClose={() => setPicker(null)}
        title="Security"
        value={f.security}
        options={[
          { value: "STARTTLS", label: "STARTTLS", description: "Usually port 587" },
          { value: "SSL_TLS", label: "SSL/TLS", description: "Usually port 465" },
        ]}
        onSelect={(v) => (set({ security: v }), setPicker(null))}
      />
      <TestResultSheet
        result={test ? { sender: { id: "", name: f.name || "New sender", host: f.host, port: Number(f.port) }, result: test } : null}
        onClose={() => setTest(null)}
      />
    </Screen>
  );
}
