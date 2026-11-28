import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, RotateCcw, UserPlus } from "lucide-react-native";
import { alertsApi, errorMessage, qk, toApiError, usersApi } from "@/api";
import {
  AppBar,
  AuditedNote,
  Avatar,
  Banner,
  Body,
  BottomSheet,
  Button,
  Card,
  ErrorState,
  KeyValue,
  LinkText,
  ListRow,
  PinnedBottomAction,
  Screen,
  SearchField,
  SectionHeader,
  SeverityPill,
  SkeletonList,
  StatusPill,
  Stepper,
  Text,
  TextField,
  Timeline,
  toast,
} from "@/components";
import type { AlertDetail } from "@/types/api";
import { colors } from "@/theme";
import { formatISTDateTime, formatISTTime } from "@/utils/format";
import { routeForWebLink } from "@/utils/links";
import { roleLabel } from "@/utils/text";
import { categoryLabel, historyLine, resolveNoteError } from "./common";

type Sheet = null | "resolve" | "assign" | "reopen";
const LEADS = ["SUPER_ADMIN", "ADMIN", "MANAGER", "HR_ADMIN"];

/**
 * D-03 detail (progress, facts, link to the source), D-04 resolve (note required), D-05 assign
 * (department leads suggested first), D-06 resolved view + history + Reopen. Every step is audited
 * on the server. A refusal (409: changed elsewhere) reloads the alert and says so.
 */
export default function AlertDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<Sheet>(null);
  const q = useQuery({ queryKey: qk.alert(id), queryFn: () => alertsApi.detail(id) });
  const dir = useQuery({ queryKey: qk.directory, queryFn: usersApi.directory });

  const done = (msg: string) => {
    toast.success(msg);
    setSheet(null);
    void qc.invalidateQueries({ queryKey: qk.alertsAll });
  };
  const failed = (e: unknown) => {
    const err = toApiError(e);
    if (err.status === 409) {
      void qc.invalidateQueries({ queryKey: qk.alert(id) });
      toast.error(`${err.message} The alert was reloaded.`);
      setSheet(null);
    }
  };
  const ack = useMutation({
    mutationFn: () => alertsApi.acknowledge(id),
    onSuccess: () => done("Alert acknowledged"),
    onError: (e) => (failed(e), toast.error(errorMessage(e))),
  });

  if (q.isLoading)
    return (
      <Screen>
        <AppBar title="Alert" back />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (q.isError || !q.data)
    return (
      <Screen>
        <AppBar title="Alert" back />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );

  const { alert, history, assignable } = q.data;
  const step = alert.status === "OPEN" ? 1 : alert.status === "ACKNOWLEDGED" ? 2 : 3;
  const people = [...assignable, ...(dir.data?.users ?? []).map((u) => ({ id: u.id, name: u.name }))];
  const account =
    alert.source === "Sign-in" && alert.sourceId ? dir.data?.users.find((u) => u.email.toLowerCase() === alert.sourceId!.toLowerCase()) : undefined;
  const sourceRoute = routeForWebLink(alert.link);

  return (
    <Screen>
      <AppBar title={`Alert #${alert.seq}`} back />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()} bottomSpace={24}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {alert.status === "RESOLVED" ? <StatusPill status="RESOLVED" /> : null}
          <SeverityPill level={alert.severity} />
          {alert.status !== "RESOLVED" ? <StatusPill status={alert.status} /> : null}
        </View>
        <Text variant="title">{alert.title}</Text>
        <Text variant="caption">
          Alert #{alert.seq} · {alert.module} ·{" "}
          {alert.status === "RESOLVED" && alert.resolvedAt
            ? `Resolved ${formatISTDateTime(alert.resolvedAt)}`
            : `first seen ${formatISTDateTime(alert.occurredAt)}`}
        </Text>
        {alert.status !== "RESOLVED" ? <Stepper steps={["Open", "Acknowledged", "Resolved"]} step={step} /> : null}

        {alert.status === "RESOLVED" ? (
          <Banner tone="green" testID="resolution">
            <Text variant="caption" color={colors.success}>
              <Text variant="captionStrong" color={colors.success}>
                {alert.autoResolved ? "Closed automatically" : (alert.resolvedBy?.name ?? "Resolved")}:
              </Text>{" "}
              {alert.resolutionNote ?? "No note."}
            </Text>
          </Banner>
        ) : null}

        <Card>
          <KeyValue label="Type" value={categoryLabel(alert.category)} />
          <KeyValue label="Module" value={alert.module} />
          <KeyValue label="Department" value={alert.department?.name ?? "—"} />
          {alert.sourceId ? (
            <KeyValue label={alert.source === "Sign-in" ? "Account" : "Source"} value={alert.source === "Sign-in" ? alert.sourceId : `${alert.source}`} />
          ) : (
            <KeyValue label="Source" value={alert.source} />
          )}
          <KeyValue label="Occurrences" value={`×${alert.occurrences} · last ${formatISTTime(alert.lastSeenAt)}`} />
          <KeyValue label="Assignee" value={alert.assignee?.name ?? "Not assigned"} last />
        </Card>
        {alert.description ? (
          <Card>
            <Text>{alert.description}</Text>
          </Card>
        ) : null}
        {account ? (
          <LinkText label="Open the account (E-05) →" onPress={() => router.push(`/users/${account.id}`)} />
        ) : sourceRoute ? (
          <LinkText label="Open the source record →" onPress={() => router.push(sourceRoute)} />
        ) : null}

        <SectionHeader title="History" />
        <Card>
          <Timeline items={history.map((h) => ({ ...historyLine(h, people), state: "done" as const }))} />
        </Card>
      </Body>

      <PinnedBottomAction>
        {alert.status === "RESOLVED" ? (
          <Button label="Reopen" icon={RotateCcw} variant="secondary" onPress={() => setSheet("reopen")} style={{ flex: 1 }} testID="reopen" />
        ) : (
          <>
            <Button label="Assign" icon={UserPlus} variant="secondary" onPress={() => setSheet("assign")} style={{ flex: 1 }} compact testID="assign" />
            {alert.status === "OPEN" ? (
              <Button
                label="Acknowledge"
                variant="secondary"
                onPress={() => ack.mutate()}
                loading={ack.isPending}
                style={{ flex: 1.3 }}
                compact
                testID="acknowledge"
              />
            ) : null}
            <Button label="Resolve" icon={CheckCircle2} onPress={() => setSheet("resolve")} style={{ flex: 1 }} compact testID="resolve" />
          </>
        )}
      </PinnedBottomAction>

      <ResolveSheet
        key={`r-${sheet}`}
        visible={sheet === "resolve"}
        alert={q.data}
        onClose={() => setSheet(null)}
        onDone={() => done("Alert resolved")}
        onFailed={failed}
      />
      <AssignSheet
        key={`a-${sheet}`}
        visible={sheet === "assign"}
        alert={q.data}
        roles={dir.data?.users}
        onClose={() => setSheet(null)}
        onDone={(name) => done(name ? `Assigned to ${name}` : "Assignee removed")}
        onFailed={failed}
      />
      <ReopenSheet
        key={`o-${sheet}`}
        visible={sheet === "reopen"}
        alert={q.data}
        onClose={() => setSheet(null)}
        onDone={() => done("Alert reopened")}
        onFailed={failed}
      />
    </Screen>
  );
}

type SheetProps = { visible: boolean; alert: AlertDetail; onClose: () => void; onFailed: (e: unknown) => void };

/** D-04 */
function ResolveSheet({ visible, alert, onClose, onDone, onFailed }: SheetProps & { onDone: () => void }) {
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const m = useMutation({ mutationFn: () => alertsApi.resolve(alert.alert.id, note.trim()), onSuccess: onDone, onError: onFailed });
  const err = resolveNoteError(note);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Resolve alert"
      subtitle={`#${alert.alert.seq} · ${alert.alert.title}`}
      testID="resolve-sheet"
      footer={
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button
              label="Resolve"
              icon={CheckCircle2}
              onPress={() => (setTouched(true), !err && m.mutate())}
              disabled={!!err}
              loading={m.isPending}
              style={{ flex: 1 }}
              testID="confirm-resolve"
            />
          </View>
          <AuditedNote />
        </View>
      }
    >
      {m.isError ? (
        <Banner tone="red" testID="sheet-error">
          {errorMessage(m.error)}
        </Banner>
      ) : null}
      <TextField
        label="What was done?"
        required
        multiline
        value={note}
        onChangeText={setNote}
        onBlur={() => setTouched(true)}
        error={touched ? err : null}
        placeholder="e.g. Called the user; password reset sent and confirmed."
        testID="resolve-note"
      />
      <Banner tone="grey">If the same problem happens again, the system reopens this alert by itself.</Banner>
    </BottomSheet>
  );
}

/** D-05 */
function AssignSheet({
  visible,
  alert,
  roles,
  onClose,
  onDone,
  onFailed,
}: SheetProps & { roles?: { id: string; role: string; memberships: { departmentName: string }[] }[]; onDone: (name: string | null) => void }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string | null>(alert.alert.assignee?.id ?? null);
  const people = useMemo(() => {
    const info = new Map((roles ?? []).map((u) => [u.id, u]));
    return alert.assignable
      .map((p) => ({ ...p, role: info.get(p.id)?.role ?? "", dept: info.get(p.id)?.memberships[0]?.departmentName }))
      .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => Number(LEADS.includes(b.role)) - Number(LEADS.includes(a.role)) || a.name.localeCompare(b.name));
  }, [alert.assignable, roles, q]);
  const name = alert.assignable.find((p) => p.id === picked)?.name ?? null;
  const m = useMutation({
    mutationFn: (to: string | null) => alertsApi.assign(alert.alert.id, to),
    onSuccess: (_r, to) => onDone(to ? name : null),
    onError: onFailed,
  });
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Assign alert"
      subtitle="One person owns it until it's resolved"
      testID="assign-sheet"
      footer={
        <View style={{ flex: 1, gap: 8 }}>
          <Button
            label={name ? `Assign to ${name}` : "Choose a person"}
            icon={UserPlus}
            disabled={!picked || picked === alert.alert.assignee?.id}
            loading={m.isPending}
            onPress={() => m.mutate(picked)}
            testID="confirm-assign"
          />
          {alert.alert.assignee ? <Button label="Remove assignee" variant="ghost" onPress={() => m.mutate(null)} /> : null}
        </View>
      }
    >
      {m.isError ? <Banner tone="red">{errorMessage(m.error)}</Banner> : null}
      <SearchField value={q} onChangeText={setQ} placeholder="Search people" />
      <Text variant="overline">SUGGESTED</Text>
      <View>
        {people.length === 0 ? (
          <Text variant="caption">Nobody to assign. Company-wide alerts go to Admins or Super Admins; department alerts to that department’s members.</Text>
        ) : null}
        {people.map((p, i) => (
          <ListRow
            key={p.id}
            testID={`assignee-${p.id}`}
            title={p.name}
            subtitle={[p.role ? roleLabel(p.role) : null, p.dept].filter(Boolean).join(" · ")}
            left={<Avatar name={p.name} size={36} />}
            right={
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  borderWidth: 2,
                  borderColor: picked === p.id ? colors.primary500 : colors.borderStrong,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {picked === p.id ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary500 }} /> : null}
              </View>
            }
            onPress={() => setPicked(p.id)}
            chevron={false}
            last={i === people.length - 1}
          />
        ))}
      </View>
    </BottomSheet>
  );
}

/** D-06 Reopen: back to Open, with an optional note. */
function ReopenSheet({ visible, alert, onClose, onDone, onFailed }: SheetProps & { onDone: () => void }) {
  const [note, setNote] = useState("");
  const m = useMutation({ mutationFn: () => alertsApi.reopen(alert.alert.id, note.trim() || undefined), onSuccess: onDone, onError: onFailed });
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Reopen alert?"
      subtitle={`#${alert.alert.seq} · ${alert.alert.title}`}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <Button label="Reopen" icon={RotateCcw} onPress={() => m.mutate()} loading={m.isPending} style={{ flex: 1 }} testID="confirm-reopen" />
        </>
      }
    >
      {m.isError ? <Banner tone="red">{errorMessage(m.error)}</Banner> : null}
      <Text>It goes back to Open and its resolution note is cleared. The history keeps every step.</Text>
      <TextField label="Why (optional)" multiline value={note} onChangeText={setNote} />
      <AuditedNote />
    </BottomSheet>
  );
}
