import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueries } from "@tanstack/react-query";
import { CircleAlert, ClipboardList, Hourglass, IndianRupee, ListChecks, Users } from "lucide-react-native";
import { dashboardApi, errorMessage, qk, reportsApi, usersApi } from "@/api";
import {
  AppBar,
  Banner,
  BarRow,
  BottomSheet,
  Button,
  Card,
  DecisionTag,
  DOC_STATUS_COLORS,
  Donut,
  ErrorState,
  FilterButton,
  KpiTile,
  Legend,
  ListRow,
  Screen,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  StatusPill,
  Text,
  TileGrid,
  UnderlineTabs,
} from "@/components";
import type { CommandCentre } from "@/types/api";
import { colors, fonts, radius, spacing } from "@/theme";
import { formatCount, formatISTDate, formatLakh } from "@/utils/format";
import { roleLabel } from "@/utils/text";
import { BAR_COLORS, isStale, entryFor, PENDING_GROUPS, PERIODS, periodOf, periodStart, tabOf, type CcPeriodKey, type CcTab } from "./register";

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: "Published",
  APPROVED: "Approved",
  IN_REVIEW: "In Review",
  DRAFT: "Draft",
  CHANGES_REQUESTED: "Changes requested",
  REVISED: "Revised",
  ARCHIVED: "Archived",
};

/**
 * C-01 … C-08 Command Centre (web /reports). Department + Period filters apply to every tab and live
 * in the link (?dept=&period=&tab=), so a shared link opens the same view. Tabs the viewer's tier
 * can't see come back null from the server and are not shown.
 */
export default function CommandCentreScreen() {
  const params = useLocalSearchParams<{ dept?: string; period?: string; tab?: string }>();
  const period = periodOf(params.period);
  const [sheet, setSheet] = useState(false);

  const [cc, dash, dir] = useQueries({
    queries: [
      { queryKey: qk.commandCentre(params.dept ?? null, period), queryFn: () => reportsApi.commandCentre({ dept: params.dept, period }) },
      { queryKey: qk.dashboard, queryFn: dashboardApi.dashboard },
      { queryKey: qk.directory, queryFn: usersApi.directory },
    ],
  });
  const data = cc.data;
  // Unknown dept slug → server ignored it; show unfiltered.
  const dept = data?.departments.find((d) => d.slug === params.dept) ?? null;
  const tabs = useMemo(() => {
    if (!data) return [] as { value: CcTab; label: string; count?: number }[];
    const t: { value: CcTab; label: string; count?: number }[] = [{ value: "overview", label: "Overview" }];
    if (data.overdue) t.push({ value: "tasks", label: "Tasks", count: data.overdue.reduce((n, r) => n + r.count, 0) });
    if (data.approvals) t.push({ value: "approvals", label: "Approvals", count: data.approvals.reduce((n, r) => n + r.count, 0) });
    if (data.payments) t.push({ value: "payments", label: "Payments", count: data.payments.awaitingFinance });
    t.push({ value: "documents", label: "Documents" });
    if (data.headcount) t.push({ value: "people", label: "People" });
    return t;
  }, [data]);
  const requested = tabOf(params.tab);
  const tab = tabs.some((t) => t.value === requested) ? requested : "overview";
  const set = (p: Partial<{ dept: string | undefined; period: CcPeriodKey; tab: CcTab }>) => router.setParams({ dept: params.dept, period, tab, ...p });

  return (
    <Screen>
      <AppBar title="Command Centre" subtitle={`Leadership view · ${data?.viewer.role === "SUPER_ADMIN" ? "T1" : "T2"}`} topLevel />
      {tabs.length ? <UnderlineTabs value={tab} options={tabs} onChange={(v) => set({ tab: v })} /> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, alignItems: "center" }}>
        <FilterChip label={dept?.name ?? "All departments"} onPress={() => setSheet(true)} />
        <FilterChip label={PERIODS.find((p) => p.key === period)!.chip} onPress={() => setSheet(true)} />
        <View style={{ flex: 1 }} />
        <FilterButton active={!!dept || period !== "all"} onPress={() => setSheet(true)} />
      </View>
      {cc.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : cc.isError ? (
        <ErrorState message={errorMessage(cc.error)} onRetry={() => void cc.refetch()} />
      ) : data ? (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.md, paddingBottom: 32 }} key={tab}>
          {tab === "overview" ? <Overview data={data} onTab={(t) => set({ tab: t })} /> : null}
          {tab === "tasks" ? <TasksTab data={data} heads={dir.data} period={period} /> : null}
          {tab === "approvals" ? <ApprovalsTab data={data} /> : null}
          {tab === "payments" ? <PaymentsTab data={data} /> : null}
          {tab === "documents" ? <DocumentsTab data={data} docs={dash.data?.documents ?? []} deptId={dept?.id ?? null} period={period} /> : null}
          {tab === "people" ? <PeopleTab data={data} /> : null}
        </ScrollView>
      ) : null}
      <FilterSheet
        key={String(sheet)}
        visible={sheet}
        onClose={() => setSheet(false)}
        departments={data?.departments ?? []}
        dept={dept?.slug ?? null}
        period={period}
        onApply={(d, p) => (set({ dept: d ?? undefined, period: p }), setSheet(false))}
      />
    </Screen>
  );
}

function FilterChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.primary900, maxWidth: 170 }}
    >
      <Text style={{ color: "#FFFFFF", fontFamily: fonts.semibold, fontSize: 12 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const footer = (data: CommandCentre, id: string) => {
  const k = entryFor(data.register, id);
  return `as of ${formatISTDate(data.asOf)} · ${k.owner} · refreshed ${k.refresh}`;
};

/* C-01 + C-02 */
function Overview({ data, onTab }: { data: CommandCentre; onTab: (t: CcTab) => void }) {
  const overdue = data.overdue?.reduce((n, r) => n + r.count, 0);
  const top = data.overdue?.[0];
  const backlog = data.approvals?.reduce((n, r) => n + r.count, 0);
  const oldest = data.approvals?.reduce((m, r) => Math.max(m, r.oldestDays ?? 0), 0);
  const headcount = data.headcount?.reduce((n, r) => n + r.total, 0);
  const visible = new Set(data.visibleKpis);
  return (
    <>
      <TileGrid>
        {data.overdue ? (
          <KpiTile
            label="Overdue tasks"
            value={overdue!}
            caption={top ? `${top.deptName} carries the most (${top.count})` : "Nothing overdue"}
            footer={footer(data, "overdue_tasks")}
            icon={ClipboardList}
            tint="red"
            onPress={() => onTab("tasks")}
            stale={isStale(data.asOf, "daily")}
            testID="cc-overdue"
          />
        ) : null}
        {data.approvals ? (
          <KpiTile
            label="Approval backlog"
            value={backlog!}
            caption={backlog ? `oldest ${oldest} days past SLA` : "Nothing past SLA"}
            footer={footer(data, "approval_backlog")}
            icon={ListChecks}
            tint="amber"
            onPress={() => onTab("approvals")}
            stale={isStale(data.asOf, "daily")}
            testID="cc-approvals"
          />
        ) : null}
        {data.payments ? (
          <KpiTile
            label="Payment approval backlog"
            value={formatLakh(data.payments.awaitingFinanceTotal)}
            caption={`${data.payments.awaitingFinance} chains awaiting Finance/DoA`}
            footer={footer(data, "payment_backlog")}
            icon={IndianRupee}
            tint="blue"
            onPress={() => onTab("payments")}
            stale={isStale(data.asOf, "daily")}
            testID="cc-payments"
          />
        ) : null}
        {data.headcount ? (
          <KpiTile
            label="Headcount"
            value={formatCount(headcount)}
            caption={`across ${data.headcount.length} departments`}
            footer={footer(data, "headcount")}
            icon={Users}
            tint="green"
            onPress={() => onTab("people")}
            stale={isStale(data.asOf, "monthly")}
            testID="cc-headcount"
          />
        ) : null}
      </TileGrid>
      <Banner tone="info">Numbers are live. Tap any tile to see the records behind it.</Banner>
      {PENDING_GROUPS.map((g) => {
        const ids = g.ids.filter((id) => visible.has(id));
        if (!ids.length) return null;
        return (
          <View key={g.title} style={{ gap: spacing.sm }}>
            <SectionHeader title={g.title} caps />
            <Card padded={false}>
              {ids.map((id, i) => {
                const k = entryFor(data.register, id);
                return (
                  <ListRow
                    key={id}
                    testID={`pending-${id}`}
                    title={k.label}
                    subtitle={k.definition}
                    chevron={false}
                    right={
                      <View style={{ alignItems: "flex-end", gap: 4 }}>
                        <StatusPill status="SOURCE_PENDING" />
                        <Text variant="caption">{k.pending?.wave ? `Wave ${k.pending.wave}` : "no wave yet"}</Text>
                      </View>
                    }
                    last={i === ids.length - 1}
                  />
                );
              })}
            </Card>
          </View>
        );
      })}
    </>
  );
}

/* C-04 */
function TasksTab({
  data,
  heads,
  period,
}: {
  data: CommandCentre;
  heads?: { users: { name: string; role: string; memberships: { departmentId: string }[] }[] };
  period: CcPeriodKey;
}) {
  const rows = data.overdue ?? [];
  const total = rows.reduce((n, r) => n + r.count, 0);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const headOf = (deptId: string) => heads?.users.find((u) => u.role === "ADMIN" && u.memberships.some((m) => m.departmentId === deptId))?.name;
  const open = (slug?: string) => router.push({ pathname: "/reports/overdue", params: { dept: slug ?? data.filters.dept ?? "", period } });
  if (!rows.length)
    return (
      <Card>
        <Text center variant="caption">
          No overdue tasks for these filters.
        </Text>
      </Card>
    );
  return (
    <>
      <Card style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", marginBottom: 6 }}>
          <Text variant="heading" style={{ flex: 1 }}>
            Overdue tasks
          </Text>
          <Pressable onPress={() => open()} hitSlop={8}>
            <Text variant="captionStrong" color={colors.primary700}>
              {total} total
            </Text>
          </Pressable>
        </View>
        {rows.map((r, i) => (
          <BarRow key={r.deptId} label={r.deptName} value={r.count} max={max} color={BAR_COLORS[i % BAR_COLORS.length]} onPress={() => open(r.deptSlug)} />
        ))}
      </Card>
      <Card padded={false}>
        {rows.map((r, i) => (
          <ListRow
            key={r.deptId}
            title={r.deptName}
            subtitle={`Owner: ${headOf(r.deptId) ?? "dept head"}${r.oldestDueAt ? ` · oldest due ${formatISTDate(r.oldestDueAt)}` : ""}`}
            left={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: BAR_COLORS[i % BAR_COLORS.length] }} />}
            right={<Text variant="heading">{r.count}</Text>}
            onPress={() => open(r.deptSlug)}
            last={i === rows.length - 1}
          />
        ))}
      </Card>
    </>
  );
}

const deptName = (data: CommandCentre, slug: string | null) =>
  slug ? (data.departments.find((d) => d.slug === slug)?.name ?? slug) : "Requester's department";

/* C-05 */
function ApprovalsTab({ data }: { data: CommandCentre }) {
  const rows = data.approvals ?? [];
  const total = rows.reduce((n, r) => n + r.count, 0);
  const oldest = rows.reduce((m, r) => Math.max(m, r.oldestDays ?? 0), 0);
  return (
    <>
      <TileGrid>
        <KpiTile label="Past SLA" value={total} icon={ListChecks} tint="amber" />
        <KpiTile label="Oldest" value={`${oldest} days`} caption="past SLA" icon={Hourglass} tint="red" />
      </TileGrid>
      <Card padded={false}>
        <View style={{ flexDirection: "row", padding: spacing.lg, paddingBottom: spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>
            Waiting on
          </Text>
          <Text variant="captionStrong" color={colors.primary700}>
            chains
          </Text>
        </View>
        {rows.length === 0 ? (
          <Text variant="caption" style={{ padding: spacing.lg }}>
            No chains past their SLA for these filters.
          </Text>
        ) : (
          rows.map((r, i) => (
            <ListRow
              key={`${r.key}-${r.step}-${r.role}-${r.dept}`}
              title={`${r.role ? roleLabel(r.role) : "Requester"} · ${deptName(data, r.dept)}`}
              subtitle={`${r.name} · ${r.step} · oldest ${r.oldestDays ?? 0} d`}
              left={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: BAR_COLORS[i % BAR_COLORS.length] }} />}
              right={<Text variant="heading">{r.count}</Text>}
              onPress={() => router.push("/workflows")}
              last={i === rows.length - 1}
            />
          ))
        )}
      </Card>
    </>
  );
}

/* C-06 */
function PaymentsTab({ data }: { data: CommandCentre }) {
  const p = data.payments!;
  const max = Math.max(1, ...p.byStage.map((s) => s.total));
  return (
    <>
      <Banner tone="amber">
        <View style={{ gap: 4 }}>
          <Text variant="caption" color={colors.pending}>
            DoA tiers are placeholders until the MD and Finance Head decide the matrix (P-06).
          </Text>
          <DecisionTag id="OD-05" />
        </View>
      </Banner>
      <TileGrid>
        <KpiTile
          label="Open chains"
          value={p.chains}
          caption={`${formatLakh(p.totalAmount)} total`}
          icon={IndianRupee}
          tint="blue"
          onPress={() => router.push("/workflows")}
        />
        <KpiTile
          label="Awaiting Finance/DoA"
          value={p.awaitingFinance}
          caption={formatLakh(p.awaitingFinanceTotal)}
          icon={IndianRupee}
          tint="amber"
          onPress={() => router.push("/workflows")}
        />
        <KpiTile label="Past due" value={p.overdue} caption="chain" icon={CircleAlert} tint="red" onPress={() => router.push("/workflows")} />
      </TileGrid>
      <Card style={{ gap: 6 }}>
        <Text variant="heading" style={{ marginBottom: 6 }}>
          Value by stage
        </Text>
        {p.byStage.length === 0 ? (
          <Text variant="caption">No open money chains for these filters.</Text>
        ) : (
          p.byStage.map((s, i) => (
            <BarRow
              key={`${s.step}-${s.role}-${s.dept}`}
              label={s.role ? `${roleLabel(s.role)} · ${s.step}` : s.step}
              value={s.total}
              max={max}
              display={formatLakh(s.total)}
              color={BAR_COLORS[i % BAR_COLORS.length]}
              onPress={() => router.push("/workflows")}
            />
          ))
        )}
      </Card>
      <Text variant="caption">Payment figures are computed on the server; the phone only formats them (₹, en-IN).</Text>
    </>
  );
}

/* C-07 */
function DocumentsTab({
  data,
  docs,
  deptId,
  period,
}: {
  data: CommandCentre;
  docs: { departmentId: string; status: string; createdAt: string }[];
  deptId: string | null;
  period: CcPeriodKey;
}) {
  const start = periodStart(period);
  // Server breakdown with the same filters (backend G-10); computed from the visible list on older servers.
  const rows = docs.filter((d) => (!deptId || d.departmentId === deptId) && (!start || new Date(d.createdAt) >= start));
  const server = data.documents;
  const byStatus: [string, number][] = server
    ? server.byStatus.map((r) => [r.status, r.count])
    : Object.entries(rows.reduce<Record<string, number>>((m, d) => ((m[d.status] = (m[d.status] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  const byDept: [string, number][] = (
    server
      ? server.byDepartment.map((r): [string, number] => [r.deptId, r.count])
      : Object.entries(rows.reduce<Record<string, number>>((m, d) => ((m[d.departmentId] = (m[d.departmentId] ?? 0) + 1), m), {}))
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const visibleTotal = server ? server.total : deptId || start ? rows.length : data.documentCount;
  const max = Math.max(1, ...byDept.map((d) => d[1]));
  const name = (id: string) => data.departments.find((d) => d.id === id)?.name ?? "Department";
  return (
    <>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
        <Donut
          centerValue={formatCount(visibleTotal)}
          centerLabel="visible"
          slices={byStatus.map(([s, n]) => ({ name: s, value: n, color: DOC_STATUS_COLORS[s] ?? colors.subtle }))}
        />
        <View style={{ flex: 1, gap: 6 }}>
          {byStatus.map(([s, n]) => (
            <Pressable key={s} onPress={() => router.push({ pathname: "/documents", params: { status: s, ...(deptId ? { departmentId: deptId } : {}) } })}>
              <Legend items={[{ name: STATUS_LABEL[s] ?? s, value: n, color: DOC_STATUS_COLORS[s] ?? colors.subtle }]} />
            </Pressable>
          ))}
        </View>
      </Card>
      <Card style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", marginBottom: 6 }}>
          <Text variant="heading" style={{ flex: 1 }}>
            By department
          </Text>
          <Text variant="captionStrong" color={colors.primary700}>
            Top 5
          </Text>
        </View>
        {byDept.map(([id, n], i) => (
          <BarRow
            key={id}
            label={name(id)}
            value={n}
            max={max}
            color={BAR_COLORS[i % BAR_COLORS.length]}
            onPress={() => router.push({ pathname: "/documents", params: { departmentId: id } })}
          />
        ))}
      </Card>
      <Text variant="caption">Counted only over documents you may see (L1–L4).</Text>
    </>
  );
}

/* C-08 */
function PeopleTab({ data }: { data: CommandCentre }) {
  const [all, setAll] = useState(false);
  const rows = data.headcount ?? [];
  const total = rows.reduce((n, r) => n + r.total, 0);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const shown = all ? rows : rows.slice(0, 7);
  return (
    <>
      <KpiTile
        label="Headcount"
        value={formatCount(total)}
        caption="active accounts"
        footer={footer(data, "headcount")}
        icon={Users}
        tint="green"
        stale={isStale(data.asOf, "monthly")}
      />
      <Card style={{ gap: 6 }}>
        <Text variant="heading" style={{ marginBottom: 6 }}>
          By department
        </Text>
        {shown.map((r, i) => (
          <BarRow
            key={r.deptId}
            label={r.deptName}
            value={r.total}
            max={max}
            color={BAR_COLORS[i % BAR_COLORS.length]}
            onPress={() => router.push({ pathname: "/users", params: { dept: r.deptId } })}
          />
        ))}
        {rows.length > 7 && !all ? (
          <Pressable onPress={() => setAll(true)} hitSlop={8}>
            <Text variant="caption">+ {rows.length - 7} more departments</Text>
          </Pressable>
        ) : null}
      </Card>
    </>
  );
}

/* C-03 */
function FilterSheet({
  visible,
  onClose,
  departments,
  dept,
  period,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  departments: { id: string; name: string; slug: string }[];
  dept: string | null;
  period: CcPeriodKey;
  onApply: (dept: string | null, period: CcPeriodKey) => void;
}) {
  const [d, setD] = useState<string | null>(dept);
  const [p, setP] = useState<CcPeriodKey>(period);
  const [more, setMore] = useState(false);
  const list = more ? departments : departments.slice(0, 4);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Filter Command Centre"
      subtitle="Applies to every tab"
      testID="cc-filter-sheet"
      footer={
        <>
          <Button label="Reset" variant="secondary" onPress={() => (setD(null), setP("all"))} style={{ flex: 1 }} />
          <Button label="Apply" onPress={() => onApply(d, p)} style={{ flex: 1 }} testID="cc-apply" />
        </>
      }
    >
      <Text variant="overline">PERIOD</Text>
      <SegmentedControl value={p} onChange={setP} options={PERIODS.map((x) => ({ value: x.key, label: x.label }))} />
      <Text variant="overline">DEPARTMENT</Text>
      <View>
        {[{ slug: null as string | null, name: "All departments", id: "all" }, ...list].map((x) => (
          <ListRow
            key={x.id}
            title={x.name}
            chevron={false}
            onPress={() => setD(x.slug)}
            right={<Radio on={d === x.slug} />}
            testID={`cc-dept-${x.slug ?? "all"}`}
          />
        ))}
        {!more && departments.length > 4 ? (
          <Pressable onPress={() => setMore(true)} style={{ padding: spacing.md }}>
            <Text variant="caption">+ {departments.length - 4} more departments</Text>
          </Pressable>
        ) : null}
      </View>
    </BottomSheet>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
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
  );
}
