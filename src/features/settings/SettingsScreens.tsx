import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  CircleCheck,
  CircleX,
  Clock,
  Lock,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  PlugZap,
  RefreshCw,
  Route,
  Send,
  SendHorizontal,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from "lucide-react-native";
import { errorMessage, qk, settingsApi } from "@/api";
import {
  AppBar,
  AuditedNote,
  Banner,
  Body,
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfirmSheet,
  CountBadge,
  EmptyState,
  ErrorState,
  FAB,
  IconButton,
  IconTile,
  ListRow,
  OptionSheet,
  Pill,
  Screen,
  SelectField,
  SkeletonList,
  StatTile,
  StatusPill,
  Text,
  TextField,
  TileGrid,
  toast,
} from "@/components";
import { confirmIdentity } from "@/features/auth/controller";
import type { EmailOverview, Sender, SmtpTest } from "@/types/api";
import { useSession } from "@/store/session";
import { colors, fonts, pill, spacing } from "@/theme";
import { formatCount, formatRelative } from "@/utils/format";
import { maskEmail } from "@/utils/text";
import { routesUsing, SECURITY_LABEL, testLine } from "./common";

function useOverview() {
  return useQuery({ queryKey: qk.emailOverview, queryFn: settingsApi.overview });
}

function Loading({ title }: { title: string }) {
  return (
    <Screen>
      <AppBar title={title} subtitle="System Settings" back />
      <Body>
        <SkeletonList />
      </Body>
    </Screen>
  );
}

/* J-01 */
export function SettingsScreen() {
  return (
    <Screen>
      <AppBar title="Settings" subtitle="Super Admin" back />
      <Body>
        <Text variant="caption">Platform configuration for the whole organisation.</Text>
        <Card padded={false}>
          <ListRow
            title="Email & Communication"
            subtitle="Sender accounts, SMTP, routing, delivery"
            left={<IconTile icon={Mail} />}
            onPress={() => router.push("/settings/email")}
            last
            testID="settings-email"
          />
        </Card>
        <Banner tone="grey">More sections are added here as they are built on the web. Settings for this phone are in My account.</Banner>
      </Body>
    </Screen>
  );
}

/* J-02 */
export function EmailOverviewScreen() {
  const q = useOverview();
  const o = q.data;
  if (q.isLoading) return <Loading title="Email & Communication" />;
  if (!o)
    return (
      <Screen>
        <AppBar title="Email & Communication" back />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  return (
    <Screen>
      <AppBar
        title="Email & Communication"
        subtitle="System Settings"
        back
        right={<IconButton icon={RefreshCw} label="Refresh" onPress={() => void q.refetch()} />}
      />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {!o.keyConfigured ? (
          <Banner tone="red" title="The encryption key for SMTP passwords is missing.">
            Saved sender passwords can’t be used until IT sets it on the server.
          </Banner>
        ) : null}
        {!o.totals.systemConfigured ? (
          <Banner tone="red" title="No active System sender.">
            Sign-in, reset and invite emails can only use the server’s own SMTP settings.
          </Banner>
        ) : null}
        {o.hrDeliveryMode === "outbox" ? (
          <Banner tone="info" title="Department email is in record-only mode.">
            Department emails are saved but not sent until a department sender is active.
          </Banner>
        ) : null}
        <TileGrid>
          <StatTile value={o.totals.senders} label="Sender accounts" icon={SlidersHorizontal} tint="green" onPress={() => router.push("/settings/senders")} />
          <StatTile value={o.totals.active} label="Active" icon={CircleCheck} tint="green" />
          <StatTile value={o.totals.disabled} label="Disabled" icon={Ban} tint="grey" />
          <StatTile
            value={formatCount(o.delivery7d.accepted + o.delivery7d.delivered)}
            label="Accepted (7 days)"
            caption="by the SMTP server"
            icon={SendHorizontal}
            tint="green"
          />
          <StatTile
            value={o.delivery7d.queued}
            label="Queued / retrying"
            icon={Clock}
            tint="amber"
            onPress={() => router.push({ pathname: "/settings/activity", params: { tab: "queued" } })}
          />
          <StatTile
            value={o.delivery7d.failed}
            label="Failed (7 days)"
            icon={XCircle}
            alarm={o.delivery7d.failed > 0}
            tint="grey"
            onPress={() => router.push("/settings/activity")}
            testID="failed-tile"
          />
        </TileGrid>
        <Card padded={false}>
          <ListRow
            title="Sender accounts"
            subtitle={`${o.totals.senders} configured`}
            left={<IconTile icon={SlidersHorizontal} />}
            onPress={() => router.push("/settings/senders")}
          />
          <ListRow
            title="Email routing"
            subtitle="Which sender each email uses"
            left={<IconTile icon={Route} />}
            onPress={() => router.push("/settings/routing")}
          />
          <ListRow
            title="Email activity"
            subtitle={`${o.recentFailed.length} failed recently`}
            left={<IconTile icon={Clock} />}
            right={o.recentFailed.length ? <CountBadge value={o.recentFailed.length} /> : undefined}
            onPress={() => router.push("/settings/activity")}
            last
          />
        </Card>
        <Text variant="caption">No email content is shown on the phone, only status.</Text>
      </Body>
    </Screen>
  );
}

/* J-03 + J-05 + J-06 */
export function SendersScreen() {
  const qc = useQueryClient();
  const q = useOverview();
  const me = useSession((s) => s.user);
  const [menu, setMenu] = useState<Sender | null>(null);
  const [test, setTest] = useState<{ sender: Sender; result: SmtpTest | null } | null>(null);
  const [mailTo, setMailTo] = useState<Sender | null>(null);
  const [del, setDel] = useState<Sender | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: qk.settingsAll });

  const testConn = useMutation({
    mutationFn: (s: Sender) => settingsApi.testConnection({ id: s.id }),
    onSuccess: (r, s) => (setTest({ sender: s, result: r }), refresh()),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const toggle = useMutation({
    mutationFn: (s: Sender) => settingsApi.setSenderEnabled(s.id, !s.enabled),
    onSuccess: (_r, s) => (toast.success(s.enabled ? `${s.name} disabled` : `${s.name} enabled`), refresh()),
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.isLoading) return <Loading title="Sender accounts" />;
  const o = q.data;
  if (!o)
    return (
      <Screen>
        <AppBar title="Sender accounts" back />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );

  return (
    <Screen>
      <AppBar
        title="Sender accounts"
        subtitle="System Settings"
        back
        right={<IconButton icon={RefreshCw} label="Refresh" onPress={() => void q.refetch()} />}
      />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()} bottomSpace={96}>
        {o.senders.length === 0 ? (
          <EmptyState tone="grey" icon={Mail} title="No senders yet" message="Add the System sender first: sign-in, reset and invite emails use it." />
        ) : null}
        {o.senders.map((s) => {
          const t = testLine(s);
          return (
            <Card key={s.id} testID={`sender-${s.id}`}>
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <IconTile icon={Mail} size={36} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    <Text variant="bodyStrong">{s.name}</Text>
                    {!s.enabled ? <StatusPill status="DISABLED" /> : null}
                  </View>
                  {s.kind === "SYSTEM" ? (
                    <Pill label="System" palette={pill.dark} icon="lock" />
                  ) : (
                    <Pill label={s.department?.name ?? "Department"} palette={pill.green} />
                  )}
                  <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: colors.muted }}>
                    {s.host}:{s.port} · {SECURITY_LABEL[s.security]}
                  </Text>
                  <Text variant="caption" color={t.bad ? colors.dangerDark : colors.success}>
                    {t.text}
                  </Text>
                </View>
                <IconButton icon={MoreHorizontal} label={`Actions for ${s.name}`} onPress={() => setMenu(s)} testID={`sender-menu-${s.id}`} />
              </View>
            </Card>
          );
        })}
        <Text variant="caption">Passwords are stored encrypted and never shown again.</Text>
      </Body>
      <FAB label="Add sender" icon={Plus} onPress={() => router.push("/settings/sender")} testID="add-sender" />

      <OptionSheet
        key={menu?.id ?? "menu"}
        visible={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.name ?? ""}
        subtitle={menu ? `${menu.host}:${menu.port}` : undefined}
        options={[
          { value: "edit", label: "Edit", left: <Pencil size={18} color={colors.ink2} /> },
          { value: "test", label: "Test connection", left: <PlugZap size={18} color={colors.ink2} /> },
          { value: "mail", label: "Send test email", left: <Send size={18} color={colors.ink2} /> },
          { value: "toggle", label: menu?.enabled ? "Disable" : "Enable", left: <Ban size={18} color={colors.ink2} /> },
          { value: "delete", label: "Delete", left: <Trash2 size={18} color={colors.dangerDark} /> },
        ]}
        onSelect={(v) => {
          const s = menu!;
          setMenu(null);
          if (v === "edit") router.push({ pathname: "/settings/sender", params: { id: s.id } });
          if (v === "test") testConn.mutate(s);
          if (v === "mail") setMailTo(s);
          if (v === "toggle") toggle.mutate(s);
          if (v === "delete") setDel(s);
        }}
      />
      <TestResultSheet result={test} onClose={() => setTest(null)} />
      <TestEmailSheet key={mailTo?.id ?? "mail"} sender={mailTo} defaultTo={me?.email ?? ""} onClose={() => setMailTo(null)} onDone={refresh} />
      <DeleteSenderSheet key={del?.id ?? "del"} sender={del} overview={o} onClose={() => setDel(null)} onDone={refresh} />
    </Screen>
  );
}

/** J-05: the server's own message in plain words with a likely fix; a success stamps the time. */
export function TestResultSheet({
  result,
  onClose,
}: {
  result: { sender: Pick<Sender, "id" | "name" | "host" | "port">; result: SmtpTest | null } | null;
  onClose: () => void;
}) {
  const r = result?.result;
  return (
    <BottomSheet
      visible={!!result}
      onClose={onClose}
      title={r?.ok ? "Connection OK" : "Connection failed"}
      subtitle={result ? `${result.sender.name} · ${result.sender.host}:${result.sender.port}` : undefined}
      testID="test-result"
      footer={
        <>
          <Button label="Close" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          {!r?.ok && result?.sender.id ? (
            <Button
              label="Edit sender"
              icon={Pencil}
              onPress={() => (onClose(), router.push({ pathname: "/settings/sender", params: { id: result.sender.id } }))}
              style={{ flex: 1 }}
            />
          ) : null}
        </>
      }
    >
      {r ? (
        <Banner tone={r.ok ? "green" : "red"} title={r.code ? `${r.code.replace(/_/g, " ").toLowerCase()}` : undefined}>
          {r.message}
        </Banner>
      ) : null}
      {r?.ms ? <Text variant="caption">Took {r.ms} ms. Recorded in the audit log.</Text> : <AuditedNote />}
    </BottomSheet>
  );
}

/** J-06: one real email through this sender to an address you choose (your own by default). */
function TestEmailSheet({ sender, defaultTo, onClose, onDone }: { sender: Sender | null; defaultTo: string; onClose: () => void; onDone: () => void }) {
  const [to, setTo] = useState(defaultTo);
  const m = useMutation({ mutationFn: () => settingsApi.sendTestEmail(sender!.id, to.trim()), onSuccess: onDone });
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim());
  return (
    <BottomSheet visible={!!sender} onClose={onClose} title="Send test email" subtitle={sender?.name} testID="test-email-sheet">
      {m.data ? <Banner tone={m.data.ok ? "green" : "red"}>{m.data.message}</Banner> : null}
      {m.isError ? <Banner tone="red">{errorMessage(m.error)}</Banner> : null}
      <TextField label="Send to" icon={Mail} value={to} onChangeText={setTo} autoCapitalize="none" keyboardType="email-address" />
      <Button label="Send test email" icon={Send} onPress={() => m.mutate()} disabled={!valid} loading={m.isPending} testID="send-test-email" />
      <AuditedNote />
    </BottomSheet>
  );
}

/** Delete: refused while routing points to the sender; biometric re-check first (OD-02). */
function DeleteSenderSheet({ sender, overview, onClose, onDone }: { sender: Sender | null; overview: EmailOverview; onClose: () => void; onDone: () => void }) {
  const using = sender ? routesUsing(overview, sender.id) : [];
  const m = useMutation({
    mutationFn: async () => {
      if (!(await confirmIdentity("Confirm to delete this sender"))) throw new Error("Not confirmed. Nothing was deleted.");
      return settingsApi.deleteSender(sender!.id);
    },
    onSuccess: () => (toast.success(`${sender!.name} deleted`), onClose(), onDone()),
  });
  if (sender && using.length)
    return (
      <ConfirmSheet
        visible
        onClose={onClose}
        onConfirm={() => (onClose(), router.push("/settings/routing"))}
        icon={Trash2}
        tone="primary"
        title="This sender can’t be deleted"
        message={`Routing still sends ${using.map((r) => r.label).join(", ")} through ${sender.name}. Change the routing or disable the sender instead.`}
        cancelLabel="Close"
        confirmLabel="Open routing"
        audited={false}
        testID="delete-sender-refused"
      />
    );
  return (
    <ConfirmSheet
      visible={!!sender}
      onClose={() => (m.reset(), onClose())}
      onConfirm={() => m.mutate()}
      icon={Trash2}
      title="Delete sender?"
      message={
        sender
          ? `${sender.name} (${sender.fromEmail}) is removed with its saved password. Emails routed to its department then follow the fallback policy.`
          : ""
      }
      confirmLabel="Delete"
      loading={m.isPending}
      error={m.isError ? errorMessage(m.error) : null}
      testID="delete-sender"
    />
  );
}

/* J-07 */
export function RoutingScreen() {
  const qc = useQueryClient();
  const q = useOverview();
  const [change, setChange] = useState<string | null>(null);
  const [policy, setPolicy] = useState(false);
  const route = useMutation({
    mutationFn: (v: { event: string; departmentId: string | null }) => settingsApi.setRoute(v.event, v.departmentId),
    onSuccess: () => (toast.success("Routing saved. It applies to the next email."), setChange(null), qc.invalidateQueries({ queryKey: qk.settingsAll })),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const fallback = useMutation({
    mutationFn: (p: "ENVIRONMENT" | "FAIL") => settingsApi.setFallback(p),
    onSuccess: () => (toast.success("Fallback policy saved"), setPolicy(false), qc.invalidateQueries({ queryKey: qk.settingsAll })),
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (q.isLoading) return <Loading title="Email routing" />;
  const o = q.data;
  if (!o)
    return (
      <Screen>
        <AppBar title="Email routing" back />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  const ev = o.routing.find((r) => r.event === change);
  const POLICY = { ENVIRONMENT: "Use the server's SMTP settings", FAIL: "Do not send; mark the email failed" } as const;
  return (
    <Screen>
      <AppBar title="Email routing" subtitle="System Settings" back right={<IconButton icon={RefreshCw} label="Refresh" onPress={() => void q.refetch()} />} />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        <Text variant="caption">Authentication and security email always uses the System sender. Department email uses its department’s sender.</Text>
        <Card padded={false}>
          {o.routing.map((r, i) => (
            <ListRow
              key={r.event}
              testID={`route-${r.event}`}
              title={r.label}
              subtitle={
                r.locked
                  ? (r.trigger ?? "Sign-in, reset, invites")
                  : `${r.overridden ? "" : "Default "}(${r.department?.name ?? "no department"})${r.effective === "NONE" ? " · not sent" : r.effective === "ENVIRONMENT" ? " · server SMTP" : ""}`
              }
              left={<IconTile icon={r.locked ? Lock : Mail} size={36} />}
              right={
                r.locked ? (
                  <Pill label="System" palette={pill.dark} icon="lock" />
                ) : (
                  <Pressable onPress={() => setChange(r.event)} hitSlop={10}>
                    <Text variant="captionStrong" color={colors.primary700}>
                      Change
                    </Text>
                  </Pressable>
                )
              }
              chevron={false}
              last={i === o.routing.length - 1}
            />
          ))}
        </Card>
        <SelectField label="If a department has no active sender" value={POLICY[o.fallbackPolicy]} onPress={() => setPolicy(true)} />
        <Text variant="caption">A department email never borrows another department’s sender or the System sender.</Text>
      </Body>
      <OptionSheet
        key={change ?? "change"}
        visible={!!change}
        onClose={() => setChange(null)}
        title={ev?.label ?? "Route"}
        subtitle="Which department's sender this email uses"
        searchable
        value={ev?.overridden ? ev.department?.id : "DEFAULT"}
        options={[
          { value: "DEFAULT", label: "Default", description: "The event's own department" },
          ...o.departments.map((d) => ({ value: d.id, label: d.name })),
        ]}
        onSelect={(v) => route.mutate({ event: change!, departmentId: v === "DEFAULT" ? null : v })}
      />
      <OptionSheet
        visible={policy}
        onClose={() => setPolicy(false)}
        title="Fallback policy"
        value={o.fallbackPolicy}
        options={[
          { value: "FAIL", label: POLICY.FAIL },
          { value: "ENVIRONMENT", label: POLICY.ENVIRONMENT },
        ]}
        onSelect={(v) => fallback.mutate(v)}
      />
    </Screen>
  );
}

/* J-08: every email, paged from the server (gap G-17); recipients arrive masked. */
const ACTIVITY_TABS = { failed: "FAILED,BOUNCED", all: "", queued: "QUEUED,SENDING,RETRY_SCHEDULED" } as const;
type ActivityTab = keyof typeof ACTIVITY_TABS;

function useActivity(tab: ActivityTab) {
  return useInfiniteQuery({
    queryKey: qk.emailActivity(ACTIVITY_TABS[tab]),
    queryFn: ({ pageParam }) => settingsApi.activity(ACTIVITY_TABS[tab] || undefined, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
}

export function ActivityScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<ActivityTab>(params.tab === "queued" || params.tab === "all" ? params.tab : "failed");
  const q = useActivity(tab);
  // Tab counts: the first page of each list carries its total.
  const failedTotal = useActivity("failed").data?.pages[0]?.total;
  const queuedTotal = useActivity("queued").data?.pages[0]?.total;
  const rows = q.data?.pages.flatMap((p) => p.activity) ?? [];
  const total = q.data?.pages[0]?.total ?? 0;
  if (q.isLoading) return <Loading title="Email activity" />;
  if (q.isError && !q.data)
    return (
      <Screen>
        <AppBar title="Email activity" back />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  return (
    <Screen>
      <AppBar title="Email activity" subtitle="System Settings" back right={<IconButton icon={RefreshCw} label="Refresh" onPress={() => void q.refetch()} />} />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="Failed" count={failedTotal} selected={tab === "failed"} onPress={() => setTab("failed")} />
          <Chip label="All" selected={tab === "all"} onPress={() => setTab("all")} />
          <Chip label="Queued" count={queuedTotal} selected={tab === "queued"} onPress={() => setTab("queued")} />
        </View>
        {rows.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={tab === "failed" ? "No failed emails" : "Nothing here"}
            message="Recent emails show here with their delivery state."
          />
        ) : (
          <Card padded={false}>
            {rows.map((e, i) => (
              <ListRow
                key={e.id}
                testID={`email-${e.id}`}
                title={e.eventLabel ?? e.subject ?? "Email"}
                subtitle={`${maskEmail(e.recipient)}${e.senderEmail ? ` · via ${maskEmail(e.senderEmail)}` : ""}${e.lastError && tab === "failed" ? ` · ${e.lastError.slice(0, 60)}` : ""}`}
                left={<IconTile icon={e.status === "FAILED" || e.status === "BOUNCED" ? CircleX : Mail} size={36} />}
                right={
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <StatusPill status={e.status} />
                    <Text variant="caption">{formatRelative(e.updatedAt)}</Text>
                  </View>
                }
                chevron={false}
                last={i === rows.length - 1}
              />
            ))}
          </Card>
        )}
        {q.hasNextPage ? (
          <Button
            label={`Show more (${formatCount(total - rows.length)} older)`}
            variant="secondary"
            onPress={() => void q.fetchNextPage()}
            loading={q.isFetchingNextPage}
            testID="email-more"
          />
        ) : null}
        <Text variant="caption">
          {formatCount(total)} {total === 1 ? "email" : "emails"} in this list. Retries are automatic; there is no manual resend from the phone. Failed emails
          also raise Email delivery alerts.
        </Text>
      </Body>
    </Screen>
  );
}
