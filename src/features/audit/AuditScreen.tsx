import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, Download, History, Search, ShieldX } from "lucide-react-native";
import { auditApi, errorMessage, qk, type AuditFilters } from "@/api";
import { downloadAndShare } from "@/api/files";
import {
  AppBar,
  ExportFormatPicker,
  type ExportFormat,
  Banner,
  BottomSheet,
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  OptionSheet,
  Screen,
  SearchField,
  SegmentedControl,
  SelectField,
  SkeletonList,
  StatTile,
  StatusPill,
  Text,
  TextField,
  TileGrid,
  UnderlineTabs,
  toast,
} from "@/components";
import { AUDIT_SECTIONS, type AuditList, type AuditSection } from "@/types/api";
import { colors, spacing } from "@/theme";
import { formatCount, formatISTDate, istDayKey } from "@/utils/format";
import { humanize } from "@/utils/text";
import { periodRange, rememberEvents, SECTION_LABEL, SECTION_LONG, summary, when, who, type AuditPeriod } from "./common";

type Params = AuditFilters & { period?: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function filtersOf(p: Params, now: number): AuditFilters {
  const period = (["today", "7d", "30d", "all"] as const).includes(p.period as AuditPeriod) ? (p.period as AuditPeriod) : undefined;
  const range =
    p.from || p.to ? { from: DAY.test(p.from ?? "") ? p.from : undefined, to: DAY.test(p.to ?? "") ? p.to : undefined } : periodRange(period ?? "7d", now);
  return {
    section: AUDIT_SECTIONS.includes(p.section as AuditSection) ? p.section : "all",
    q: p.q || undefined,
    actor: p.actor || undefined,
    action: p.action || undefined,
    outcome: ["SUCCESS", "DENIED", "FAILED"].includes(p.outcome ?? "") ? p.outcome : undefined,
    department: p.department || undefined,
    ...range,
  };
}

/**
 * H-01 list: four tiles for the period, the six sections, entries newest first with outcome, pages of
 * 50 with infinite scroll; filters in the link. H-02 filters, H-04 export (itself audited). Read-only.
 */
export default function AuditScreen() {
  const params = useLocalSearchParams<Params>();
  const [now] = useState(() => Date.now());
  const filters = useMemo(() => filtersOf(params, now), [params, now]);
  const [sheet, setSheet] = useState<null | "filter" | "export">(null);
  const [searching, setSearching] = useState(!!filters.q);
  const [search, setSearch] = useState(filters.q ?? "");

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.q ?? "") !== search.trim()) router.setParams({ q: search.trim() });
    }, 450);
    return () => clearTimeout(t);
  }, [search, params.q]);

  const list = useInfiniteQuery({
    queryKey: qk.audit(filters),
    queryFn: ({ pageParam }) => auditApi.list(filters, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const first = list.data?.pages[0];
  const events = useMemo(() => list.data?.pages.flatMap((p) => p.events) ?? [], [list.data]);
  useEffect(() => rememberEvents(events), [events]);
  const nowDate = new Date(list.dataUpdatedAt || now);
  const periodLabel =
    filters.from || filters.to
      ? `${filters.from ? formatISTDate(`${filters.from}T12:00:00+05:30`) : "…"} – ${filters.to ? formatISTDate(`${filters.to}T12:00:00+05:30`) : "now"}`
      : "all time";
  const total = first ? Object.values(first.outcomes).reduce((n, x) => n + x, 0) : 0;

  return (
    <Screen>
      <AppBar
        title="Audit Logs"
        subtitle={`Append-only · ${params.period === "today" ? "today" : params.period === "30d" ? "last 30 days" : params.period === "all" ? "all time" : params.from || params.to ? periodLabel : "last 7 days"}`}
        back
        right={
          <>
            <IconButton icon={Download} label="Export audit report" onPress={() => setSheet("export")} testID="export-audit" />
            <IconButton icon={Search} label="Search the audit log" onPress={() => setSearching((s) => !s)} />
          </>
        }
      />
      {searching ? (
        <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
          <SearchField value={search} onChangeText={setSearch} placeholder="User, email, action, resource or department" autoFocus testID="audit-search" />
        </View>
      ) : null}
      {list.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : (
        <FlatList
          data={events}
          keyExtractor={(e) => e.id}
          ListHeaderComponent={
            <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
              <TileGrid>
                <StatTile
                  value={formatCount(total)}
                  label="Events"
                  caption={periodLabel}
                  icon={History}
                  tint="blue"
                  onPress={() => router.setParams({ outcome: "" })}
                />
                <StatTile
                  value={formatCount(first?.outcomes.SUCCESS ?? 0)}
                  label="Successful"
                  caption="Completed actions"
                  icon={CircleCheck}
                  tint="green"
                  onPress={() => router.setParams({ outcome: "SUCCESS" })}
                />
                <StatTile
                  value={formatCount(first?.outcomes.DENIED ?? 0)}
                  label="Denied"
                  caption="Blocked access or sign-ins"
                  icon={ShieldX}
                  tint="red"
                  onPress={() => router.setParams({ outcome: "DENIED" })}
                />
                <StatTile
                  value={formatCount(first?.outcomes.FAILED ?? 0)}
                  label="Failed"
                  caption="Errors such as emails"
                  icon={CircleX}
                  tint="amber"
                  onPress={() => router.setParams({ outcome: "FAILED" })}
                />
              </TileGrid>
              <View style={{ marginHorizontal: -spacing.lg }}>
                <UnderlineTabs<AuditSection>
                  value={filters.section ?? "all"}
                  onChange={(s) => router.setParams({ section: s })}
                  options={AUDIT_SECTIONS.map((s) => ({ value: s, label: SECTION_LABEL[s], count: first?.sections[s] }))}
                />
              </View>
              {filters.outcome || filters.actor || filters.action || filters.department ? (
                <Pressable onPress={() => setSheet("filter")}>
                  <Banner tone="grey">{`Filtered: ${[filters.outcome && humanize(filters.outcome), filters.action && humanize(filters.action), filters.actor && "one user", filters.department && "one department"].filter(Boolean).join(" · ")}. Tap to change.`}</Banner>
                </Pressable>
              ) : null}
            </View>
          }
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} tintColor={colors.primary500} />
          }
          onEndReachedThreshold={0.5}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <SkeletonList rows={1} />
            ) : (
              <Button label="Filters" variant="ghost" onPress={() => setSheet("filter")} testID="audit-filters" />
            )
          }
          ListEmptyComponent={<EmptyState tone="grey" icon={History} title="No events" message="Nothing matches these filters for the period." />}
          renderItem={({ item: e, index }) => (
            <Pressable
              onPress={() => router.push(`/audit/${e.id}`)}
              testID={`audit-${e.id}`}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed ? colors.canvas : colors.surface,
                  padding: spacing.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderTopWidth: index === 0 ? 1 : 0,
                  gap: 2,
                },
                index === 0 && { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
                index === events.length - 1 && { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
              ]}
            >
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                  {humanize(e.action)}
                </Text>
                <StatusPill status={e.outcome} />
              </View>
              <Text variant="caption" color={colors.ink2} numberOfLines={1}>
                {who(e)}
              </Text>
              <Text variant="caption" numberOfLines={1}>
                {summary(e)} · {when(e.createdAt, nowDate)}
              </Text>
            </Pressable>
          )}
        />
      )}
      <FilterSheet key={`f-${sheet}`} visible={sheet === "filter"} onClose={() => setSheet(null)} options={first?.options} params={params} now={now} />
      <ExportSheet
        visible={sheet === "export"}
        onClose={() => setSheet(null)}
        filters={filters}
        count={first?.total ?? 0}
        section={filters.section ?? "all"}
        periodLabel={periodLabel}
      />
    </Screen>
  );
}

/* H-02 */
function FilterSheet({
  visible,
  onClose,
  options,
  params,
  now,
}: {
  visible: boolean;
  onClose: () => void;
  options?: AuditList["options"];
  params: Params;
  now: number;
}) {
  const initialPeriod: AuditPeriod | "custom" = params.from || params.to ? "custom" : ((params.period as AuditPeriod) ?? "7d");
  const [period, setPeriod] = useState<AuditPeriod | "custom">(initialPeriod);
  const [from, setFrom] = useState(params.from ?? periodRange("7d", now).from ?? "");
  const [to, setTo] = useState(params.to ?? istDayKey(now));
  const [actor, setActor] = useState(params.actor ?? "");
  const [action, setAction] = useState(params.action ?? "");
  const [outcome, setOutcome] = useState(params.outcome ?? "");
  const [department, setDepartment] = useState(params.department ?? "");
  const [picker, setPicker] = useState<null | "actor" | "action" | "outcome" | "department">(null);
  const draft: Params = { ...params, actor, action, outcome, department, ...(period === "custom" ? { from, to, period: "" } : { from: "", to: "", period }) };
  const filters = filtersOf(draft, now);
  const preview = useQuery({ queryKey: [...qk.audit(filters), "count"], queryFn: () => auditApi.list(filters, 1), enabled: visible, select: (d) => d.total });
  const badDates = period === "custom" && ((from && !DAY.test(from)) || (to && !DAY.test(to)) || (from && to && from > to));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Filter audit log"
      testID="audit-filter-sheet"
      footer={
        <>
          <Button
            label="Clear"
            variant="secondary"
            onPress={() => (setPeriod("7d"), setActor(""), setAction(""), setOutcome(""), setDepartment(""))}
            style={{ flex: 1 }}
          />
          <Button
            label={preview.data !== undefined ? `Show ${formatCount(preview.data)} events` : "Show events"}
            disabled={!!badDates}
            onPress={() => (router.setParams(draft as Record<string, string>), onClose())}
            style={{ flex: 1.4 }}
            testID="apply-audit-filters"
          />
        </>
      }
    >
      <Text variant="overline">PERIOD</Text>
      <SegmentedControl<AuditPeriod | "custom">
        value={period}
        onChange={setPeriod}
        options={[
          { value: "today", label: "Today" },
          { value: "7d", label: "7 days" },
          { value: "30d", label: "30 days" },
          { value: "all", label: "All time" },
        ]}
      />
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField
            label="From"
            value={period === "custom" ? from : (periodRange(period, now).from ?? "")}
            onChangeText={(t) => (setPeriod("custom"), setFrom(t))}
            placeholder="YYYY-MM-DD"
            keyboardType="numbers-and-punctuation"
          />
        </View>
        <View style={{ flex: 1 }}>
          <TextField
            label="To"
            value={period === "custom" ? to : (periodRange(period, now).to ?? "")}
            onChangeText={(t) => (setPeriod("custom"), setTo(t))}
            placeholder="YYYY-MM-DD"
            keyboardType="numbers-and-punctuation"
          />
        </View>
      </View>
      {badDates ? (
        <Text variant="caption" color={colors.danger}>
          Use dates like 2026-11-21, with From before To.
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <SelectField label="User" value={options?.actors.find((a) => a.id === actor)?.name ?? "Anyone"} onPress={() => setPicker("actor")} />
        </View>
        <View style={{ flex: 1 }}>
          <SelectField label="Action" value={action ? humanize(action) : "Any action"} onPress={() => setPicker("action")} />
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <SelectField label="Status" value={outcome ? humanize(outcome) : "Any"} onPress={() => setPicker("outcome")} />
        </View>
        <View style={{ flex: 1 }}>
          <SelectField
            label="Department"
            value={options?.departments.find((d) => d.id === department)?.name ?? "All"}
            onPress={() => setPicker("department")}
          />
        </View>
      </View>
      <OptionSheet
        visible={picker === "actor"}
        onClose={() => setPicker(null)}
        title="User"
        searchable
        value={actor || "ANY"}
        options={[{ value: "ANY", label: "Anyone" }, ...(options?.actors ?? []).map((a) => ({ value: a.id, label: a.name, description: a.email }))]}
        onSelect={(v) => (setActor(v === "ANY" ? "" : v), setPicker(null))}
      />
      <OptionSheet
        visible={picker === "action"}
        onClose={() => setPicker(null)}
        title="Action"
        searchable
        value={action || "ANY"}
        options={[{ value: "ANY", label: "Any action" }, ...(options?.actions ?? []).map((a) => ({ value: a, label: humanize(a) }))]}
        onSelect={(v) => (setAction(v === "ANY" ? "" : v), setPicker(null))}
      />
      <OptionSheet
        visible={picker === "outcome"}
        onClose={() => setPicker(null)}
        title="Status"
        value={outcome || "ANY"}
        options={[
          { value: "ANY", label: "Any" },
          { value: "SUCCESS", label: "Success" },
          { value: "DENIED", label: "Denied" },
          { value: "FAILED", label: "Failed" },
        ]}
        onSelect={(v) => (setOutcome(v === "ANY" ? "" : v), setPicker(null))}
      />
      <OptionSheet
        visible={picker === "department"}
        onClose={() => setPicker(null)}
        title="Department"
        searchable
        value={department || "ANY"}
        options={[{ value: "ANY", label: "All" }, ...(options?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))]}
        onSelect={(v) => (setDepartment(v === "ANY" ? "" : v), setPicker(null))}
      />
    </BottomSheet>
  );
}

/* H-04 */
function ExportSheet({
  visible,
  onClose,
  filters,
  count,
  section,
  periodLabel,
}: {
  visible: boolean;
  onClose: () => void;
  filters: AuditFilters;
  count: number;
  section: string;
  periodLabel: string;
}) {
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("csv");
  async function run() {
    setBusy(true);
    try {
      const day = istDayKey(Date.now());
      if (format === "pdf") await downloadAndShare("/audit/export", { ...filters, format: "pdf" }, `audit-log-${day}.pdf`, "application/pdf");
      else await downloadAndShare("/audit/export", { ...filters }, `audit-log-${day}.csv`, "text/csv");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Export audit report"
      subtitle={`${SECTION_LONG[section]} · ${periodLabel} · ${formatCount(count)} events`}
      footer={<Button label="Export & share" icon={Download} onPress={run} loading={busy} style={{ flex: 1 }} testID="audit-export-share" />}
    >
      <ExportFormatPicker
        value={format}
        onChange={setFormat}
        csvCaption="All columns, one row per event (up to 10,000)"
        pdfCaption="Printable report, newest 2,000 events"
      />
      <Banner tone="amber">This export will be recorded in the audit log.</Banner>
    </BottomSheet>
  );
}
