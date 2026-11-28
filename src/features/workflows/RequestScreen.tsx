import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ListChecks, RotateCcw, X } from "lucide-react-native";
import { errorMessage, qk, toApiError, workflowsApi } from "@/api";
import {
  AppBar,
  AuditedNote,
  Banner,
  Body,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  KeyValue,
  PinnedBottomAction,
  SampleTag,
  Screen,
  SectionHeader,
  SkeletonList,
  StatusPill,
  Text,
  TextField,
  Timeline,
  toast,
  type TimelineItem,
} from "@/components";
import { confirmIdentity } from "@/features/auth/controller";
import type { WfAct, WfInstance } from "@/types/api";
import { useSession } from "@/store/session";
import { colors } from "@/theme";
import { formatINR, formatISTDate, formatISTDateTime, formatISTDay } from "@/utils/format";
import { roleLabel } from "@/utils/text";
import { decisionCommentError, needsBiometric, resolveStep, shortRef } from "./rules";
import { waitingOn } from "./WorkflowsScreen";

const VERB: Record<string, string> = { APPROVED: "approved", REJECTED: "rejected", RETURNED: "returned it", DELEGATED: "delegated" };
const SHEET: Record<WfAct, { title: string; button: string }> = {
  APPROVED: { title: "Approve request", button: "Approve" },
  REJECTED: { title: "Reject request", button: "Reject" },
  RETURNED: { title: "Return to requester", button: "Return" },
  CANCELLED: { title: "Cancel request", button: "Cancel request" },
  RESUBMITTED: { title: "Resubmit request", button: "Resubmit" },
};

/** The decision trail: raised → each decision → waiting step → later steps (F-02, G-07). */
export function trail(i: WfInstance, depts: { name: string; slug: string }[], meId: string | undefined): TimelineItem[] {
  const name = (slug: string | null) => (slug ? (depts.find((d) => d.slug === slug)?.name ?? slug) : "Requester's dept");
  const items: TimelineItem[] = [{ title: `Raised by ${i.requester.name}`, caption: formatISTDateTime(i.createdAt), state: "done" }];
  for (const a of i.approvals) {
    const step = i.definition.steps[a.stepIndex];
    const r = step ? resolveStep(step, i.amount) : null;
    items.push({
      title: `${r ? `${roleLabel(r.role)} · ${name(r.dept)}` : (step?.name ?? "Step")} ${VERB[a.decision] ?? a.decision.toLowerCase()}`,
      caption: `${a.actor?.name ?? "—"} · ${formatISTDateTime(a.decidedAt)}`,
      note: a.comment ?? undefined,
      state: "done",
    });
  }
  if (i.status === "IN_PROGRESS") {
    i.definition.steps.forEach((s, idx) => {
      if (idx < i.currentStep) return;
      const r = resolveStep(s, i.amount);
      const label = `${roleLabel(r.role)} · ${name(r.dept)}`;
      if (idx === i.currentStep) {
        const since = i.approvals.at(-1)?.decidedAt ?? i.createdAt;
        items.push({
          title: `Waiting on ${label}`,
          caption: `${meId && r.role === "SUPER_ADMIN" ? "you · " : ""}since ${formatISTDay(since)}${i.dueAt ? ` · due ${formatISTDay(i.dueAt)}` : ""}`,
          state: "current",
        });
      } else items.push({ title: label, caption: s.name, state: "todo" });
    });
  }
  return items;
}

/**
 * F-02 request with facts and decision trail; pinned Return / Reject / Approve (from the server's
 * allowed actions). F-03 decision sheet (comment ≥ 3). F-04 own request: no decisions, a plain
 * explanation, Cancel (and Resubmit after a return). Not your step → no buttons.
 */
export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const depts = useSession((s) => s.departments);
  const [act, setAct] = useState<WfAct | null>(null);
  // GET /api/workflows/:id: works from a push, a search result or a cold deep link (404 = not visible).
  const q = useQuery({ queryKey: qk.workflow(id), queryFn: () => workflowsApi.one(id) });
  const notVisible = q.isError && toApiError(q.error).status === 404;
  const row = q.data;

  if (q.isLoading)
    return (
      <Screen>
        <AppBar title="Request" back />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (q.isError && !notVisible)
    return (
      <Screen>
        <AppBar title="Request" back />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  if (!row)
    return (
      <Screen>
        <AppBar title="Request" back />
        <EmptyState tone="grey" icon={ListChecks} title="Request not available" message="It doesn’t exist, or you can’t see it." />
      </Screen>
    );

  const i = row.instance;
  const mine = i.requesterId === me?.id;
  const decisions = row.actions.filter((a) => a === "APPROVED" || a === "REJECTED" || a === "RETURNED");
  const money = i.amount !== null;

  return (
    <Screen>
      <AppBar title="Request" back />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <StatusPill status={i.status === "REVISION_REQUESTED" ? "RETURNED" : i.status} />
          <Text variant="captionStrong" color={colors.muted}>
            {shortRef(i.id)}
          </Text>
        </View>
        <Text variant="title">
          {i.definition.name.split(" →")[0]} · {i.title}
        </Text>
        <Text variant="caption">Raised by {mine ? "you" : i.requester.name}</Text>
        <Card>
          <KeyValue label="Raised by" value={mine ? "You" : i.requester.name} />
          {money ? (
            <KeyValue
              label="Amount"
              value={
                <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                  <Text variant="bodyStrong">{formatINR(i.amount)}</Text>
                </View>
              }
            />
          ) : null}
          {i.status === "IN_PROGRESS" ? <KeyValue label="Waiting on" value={waitingOn(i, depts)} /> : null}
          <KeyValue label="Raised" value={formatISTDate(i.createdAt)} />
          <KeyValue
            label={`Due (SLA ${i.definition.slaDays} working day${i.definition.slaDays === 1 ? "" : "s"})`}
            value={i.dueAt ? formatISTDate(i.dueAt) : "—"}
            last
          />
        </Card>

        {mine && i.status === "IN_PROGRESS" ? (
          <Banner tone="info" testID="own-request">{`You raised this request, so you can’t approve it. It waits on ${waitingOn(i, depts)}.`}</Banner>
        ) : null}
        {!mine && i.status === "IN_PROGRESS" && decisions.length === 0 ? (
          <Banner tone="grey" testID="not-your-step">{`This step waits on ${waitingOn(i, depts)}. You can follow it here.`}</Banner>
        ) : null}
        {i.relatedType === "Document" && i.relatedId ? (
          <Button label="Open the document" variant="ghost" onPress={() => router.push(`/documents/${i.relatedId}`)} />
        ) : null}

        <SectionHeader title="Decision trail" />
        <Card>
          <Timeline items={trail(i, depts, me?.id)} />
        </Card>
        {money ? (
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <SampleTag />
            <Text variant="caption">DoA tiers are placeholders until decided (OD-05).</Text>
          </View>
        ) : null}
      </Body>

      {decisions.length || row.actions.length ? (
        <PinnedBottomAction>
          {decisions.includes("RETURNED") ? (
            <Button label="Return" variant="secondary" onPress={() => setAct("RETURNED")} style={{ flex: 1 }} compact testID="act-return" />
          ) : null}
          {decisions.includes("REJECTED") ? (
            <Button label="Reject" variant="destructive" onPress={() => setAct("REJECTED")} style={{ flex: 1 }} compact testID="act-reject" />
          ) : null}
          {decisions.includes("APPROVED") ? (
            <Button label="Approve" icon={Check} onPress={() => setAct("APPROVED")} style={{ flex: 1 }} compact testID="act-approve" />
          ) : null}
          {!decisions.length && row.actions.includes("RESUBMITTED") ? (
            <Button label="Resubmit" icon={RotateCcw} onPress={() => setAct("RESUBMITTED")} style={{ flex: 1 }} testID="act-resubmit" />
          ) : null}
          {!decisions.length && row.actions.includes("CANCELLED") ? (
            <Button label="Cancel request" icon={X} variant="destructive" onPress={() => setAct("CANCELLED")} style={{ flex: 1 }} testID="act-cancel" />
          ) : null}
        </PinnedBottomAction>
      ) : null}

      <DecisionSheet
        key={act ?? "none"}
        act={act}
        instance={i}
        onClose={() => setAct(null)}
        onDone={(a) => {
          setAct(null);
          toast.success(
            a === "APPROVED"
              ? "Approved"
              : a === "REJECTED"
                ? "Rejected"
                : a === "RETURNED"
                  ? "Returned to the requester"
                  : a === "CANCELLED"
                    ? "Request cancelled"
                    : "Resubmitted",
          );
          void qc.invalidateQueries({ queryKey: ["workflows"] });
          void qc.invalidateQueries({ queryKey: ["reports"] });
          if (a !== "RESUBMITTED") router.back();
        }}
      />
    </Screen>
  );
}

/** F-03: every decision takes a comment (≥ 3 chars). Buttons disabled while sending. Biometric for large approvals. */
function DecisionSheet({ act, instance, onClose, onDone }: { act: WfAct | null; instance: WfInstance; onClose: () => void; onDone: (a: WfAct) => void }) {
  const qc = useQueryClient();
  const [comment, setComment] = useState("");
  const [touched, setTouched] = useState(false);
  const err = decisionCommentError(comment);
  const m = useMutation({
    mutationFn: async () => {
      if (needsBiometric(act!, instance.amount) && !(await confirmIdentity("Confirm to approve this amount")))
        throw new Error("Not confirmed. Nothing was sent.");
      return workflowsApi.act(instance.id, act!, comment.trim());
    },
    onSuccess: () => onDone(act!),
    onError: (e) => {
      if (toApiError(e).status === 409) void qc.invalidateQueries({ queryKey: ["workflows"] });
    },
  });
  if (!act) return null;
  const s = SHEET[act];
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={s.title}
      subtitle={`${shortRef(instance.id)} · ${instance.definition.name.split(" →")[0]}`}
      testID="decision-sheet"
      footer={
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} disabled={m.isPending} />
            <Button
              label={s.button}
              variant={act === "REJECTED" || act === "CANCELLED" ? "destructiveSolid" : "primary"}
              onPress={() => (setTouched(true), !err && m.mutate())}
              disabled={!!err}
              loading={m.isPending}
              style={{ flex: 1 }}
              testID="confirm-decision"
            />
          </View>
          <AuditedNote />
        </View>
      }
    >
      {m.isError ? (
        <Banner tone="red" testID="decision-error">
          {toApiError(m.error).status === 409 ? `${errorMessage(m.error)} The request was reloaded.` : errorMessage(m.error)}
        </Banner>
      ) : null}
      {act === "APPROVED" && instance.amount !== null ? <Text>Approving {formatINR(instance.amount)}.</Text> : null}
      <TextField
        label="Comment"
        required
        multiline
        value={comment}
        onChangeText={setComment}
        onBlur={() => setTouched(true)}
        error={touched || comment.length > 0 ? err : null}
        testID="decision-comment"
      />
    </BottomSheet>
  );
}
