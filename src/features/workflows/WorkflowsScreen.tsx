import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FileCheck2, FileText, KeyRound, ListChecks, Umbrella, Wallet } from "lucide-react-native";
import { errorMessage, qk, workflowsApi } from "@/api";
import {
  AppBar,
  Avatar,
  Banner,
  Button,
  Card,
  DecisionTag,
  EmptyState,
  ErrorState,
  IconTile,
  PinnedBottomAction,
  Screen,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  StatusPill,
  Text,
} from "@/components";
import type { WfDefinition, WfDesk, WfRow } from "@/types/api";
import { useSession } from "@/store/session";
import { colors, radius, spacing } from "@/theme";
import { formatINR, formatISTDay } from "@/utils/format";
import { roleLabel } from "@/utils/text";
import { currentStep, isMoneyType, isOverdue, resolveStep, waitsOnSuperAdmin } from "./rules";

type Seg = "awaiting" | "mine" | "raise";
const TYPE_ICON: Record<string, typeof FileText> = {
  leave_request: Umbrella,
  purchase_requisition: FileText,
  vendor_invoice: Wallet,
  document_approval: FileCheck2,
  it_access: KeyRound,
};
export const typeIcon = (key: string) => TYPE_ICON[key] ?? ListChecks;

export function waitingOn(
  row: { definition: { steps: WfDefinition["steps"] }; currentStep: number; amount: number | null; status: string },
  depts: { name: string; slug: string }[],
): string {
  if (row.status === "REVISION_REQUESTED") return "Returned to the requester";
  const s = currentStep(row as never);
  if (!s) return "—";
  const r = resolveStep(s, row.amount);
  return `${roleLabel(r.role)} · ${r.dept ? (depts.find((d) => d.slug === r.dept)?.name ?? r.dept) : "requester's department"}`;
}

/** F-01 awaiting my approval · F-05 my requests · F-06 raise (choose the type). */
export default function WorkflowsScreen() {
  const params = useLocalSearchParams<{ seg?: string }>();
  const seg: Seg = params.seg === "mine" || params.seg === "raise" ? params.seg : "awaiting";
  const q = useQuery({ queryKey: qk.desk, queryFn: workflowsApi.desk });
  const [picked, setPicked] = useState<string | null>(null);
  const d = q.data;

  return (
    <Screen>
      <AppBar title="Workflows & Approvals" subtitle="B4 approvals engine" back />
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <SegmentedControl<Seg>
          value={seg}
          onChange={(s) => router.setParams({ seg: s })}
          options={[
            { value: "awaiting", label: `Awaiting me${d ? ` ${d.awaitingMine.length}` : ""}` },
            { value: "mine", label: `My requests${d ? ` ${d.startedByMe.length}` : ""}` },
            { value: "raise", label: "Raise" },
          ]}
        />
      </View>
      {q.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : q.isError || !d ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.md, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary500} />}
        >
          {seg === "awaiting" ? <Awaiting desk={d} now={new Date(q.dataUpdatedAt)} /> : null}
          {seg === "mine" ? <Mine desk={d} /> : null}
          {seg === "raise" ? <ChooseType defs={d.definitions} picked={picked} onPick={setPicked} /> : null}
        </ScrollView>
      )}
      {seg === "raise" ? (
        <PinnedBottomAction>
          <Button
            label="Continue"
            icon={ArrowRight}
            disabled={!picked}
            onPress={() => router.push({ pathname: "/workflows/raise", params: { key: picked! } })}
            style={{ flex: 1 }}
            testID="raise-continue"
          />
        </PinnedBottomAction>
      ) : null}
    </Screen>
  );
}

function RequestCard({ row, now, sub }: { row: WfRow; now: Date; sub?: string }) {
  const i = row.instance;
  const Icon = typeIcon(i.definition.key);
  const overdue = isOverdue(i, now);
  return (
    <Card onPress={() => router.push(`/workflows/${i.id}`)} testID={`wf-${i.id}`}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <IconTile icon={Icon} size={40} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>
              {i.definition.name.split(" →")[0]} · {i.title}
            </Text>
            <StatusPill status={overdue ? "OVERDUE" : "PENDING"} />
          </View>
          <Text variant="caption">
            {i.amount !== null ? `${formatINR(i.amount)} · ` : ""}
            {i.dueAt ? `due ${formatISTDay(i.dueAt)}` : "no due date"}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
            <Avatar name={i.requester.name} size={22} />
            <Text variant="caption">{i.requester.name}</Text>
          </View>
          {sub ? (
            <Text variant="caption" color={colors.primary700}>
              {sub}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/* F-01 */
function Awaiting({ desk, now }: { desk: WfDesk; now: Date }) {
  const depts = useSession((s) => s.departments);
  const [mine, others] = useMemo(() => {
    const a: WfRow[] = [];
    const b: WfRow[] = [];
    for (const r of desk.awaitingMine) (waitsOnSuperAdmin(r.instance) ? a : b).push(r);
    return [a, b];
  }, [desk]);
  if (!desk.awaitingMine.length) return <EmptyState icon={ListChecks} title="Nothing waiting on you" message="Requests that reach your step appear here." />;
  return (
    <>
      {mine.length ? <SectionHeader title={`Waiting on you · ${mine.length}`} caps /> : null}
      {mine.map((r) => (
        <RequestCard key={r.instance.id} row={r} now={now} />
      ))}
      {others.length ? (
        <>
          <SectionHeader title={`Other open requests · ${others.length}`} caps />
          <Text variant="caption">You can decide any step as Super Admin; these wait on someone else first.</Text>
          {others.map((r) => (
            <RequestCard key={r.instance.id} row={r} now={now} sub={`Waiting on ${waitingOn(r.instance, depts)}`} />
          ))}
        </>
      ) : null}
      <Banner tone="grey">
        <View style={{ gap: 4 }}>
          <Text variant="caption" color={colors.ink2}>
            Leave and document approvals usually stop at the department; they reach you only above the placeholder tiers.
          </Text>
          <DecisionTag id="OD-05" />
        </View>
      </Banner>
    </>
  );
}

/* F-05 */
function Mine({ desk }: { desk: WfDesk }) {
  const depts = useSession((s) => s.departments);
  if (!desk.startedByMe.length) return <EmptyState tone="grey" icon={ListChecks} title="You haven't raised any requests" message="Use Raise to start one." />;
  return (
    <Card padded={false}>
      {desk.startedByMe.map(({ instance: i }, idx) => {
        const Icon = typeIcon(i.definition.key);
        const lastReturn = [...i.approvals].reverse().find((a) => a.decision === "RETURNED");
        const sub =
          i.status === "IN_PROGRESS"
            ? `Waiting on ${waitingOn(i, depts)}`
            : i.status === "REVISION_REQUESTED"
              ? `Returned: “${lastReturn?.comment ?? ""}”`
              : i.status === "COMPLETED"
                ? `Completed ${formatISTDay(i.updatedAt)}`
                : i.status === "CANCELLED"
                  ? "Cancelled by you"
                  : `Rejected ${formatISTDay(i.updatedAt)}`;
        return (
          <Pressable
            key={i.id}
            onPress={() => router.push(`/workflows/${i.id}`)}
            testID={`mine-${i.id}`}
            style={{
              flexDirection: "row",
              gap: spacing.md,
              padding: spacing.md,
              borderBottomWidth: idx === desk.startedByMe.length - 1 ? 0 : 1,
              borderBottomColor: colors.border,
            }}
          >
            <IconTile icon={Icon} size={40} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" numberOfLines={2}>
                {i.definition.name.split(" →")[0]} · {i.title}
              </Text>
              <Text variant="caption" numberOfLines={2}>
                {sub}
              </Text>
              {i.status === "REVISION_REQUESTED" ? (
                <Text variant="captionStrong" color={colors.primary700}>
                  Resubmit →
                </Text>
              ) : null}
            </View>
            <StatusPill status={i.status === "REVISION_REQUESTED" ? "RETURNED" : i.status} />
          </Pressable>
        );
      })}
    </Card>
  );
}

/* F-06 */
function ChooseType({ defs, picked, onPick }: { defs: WfDefinition[]; picked: string | null; onPick: (k: string) => void }) {
  const wave1 = defs.filter((d) => d.wave === 1);
  return (
    <>
      <Text variant="overline">WHAT DO YOU NEED?</Text>
      {wave1.map((d) => {
        const Icon = typeIcon(d.key);
        const on = picked === d.key;
        return (
          <Pressable
            key={d.key}
            onPress={() => onPick(d.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            testID={`type-${d.key}`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: on ? colors.primary500 : colors.border,
              backgroundColor: on ? colors.primary50 : colors.surface,
            }}
          >
            <IconTile icon={Icon} size={36} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{d.name.split(" →")[0]}</Text>
              <Text variant="caption">
                SLA {d.slaDays} working day{d.slaDays === 1 ? "" : "s"}
                {isMoneyType(d.key) ? " · amount" : ""}
              </Text>
            </View>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: on ? colors.primary500 : colors.borderStrong,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary500 }} /> : null}
            </View>
          </Pressable>
        );
      })}
      <Text variant="caption">Task approval isn’t listed: tasks have their own engine. The next screen shows the chain your request will follow.</Text>
    </>
  );
}
