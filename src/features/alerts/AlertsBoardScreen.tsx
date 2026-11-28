import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Download, ScanLine, ShieldCheck } from "lucide-react-native";
import { alertsApi, errorMessage, qk, type AlertFilters } from "@/api";
import { downloadAndShare } from "@/api/files";
import {
  AlertCard,
  AppBar,
  Banner,
  BottomSheet,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  FilterButton,
  IconButton,
  OptionSheet,
  Screen,
  SearchField,
  SegmentedControl,
  SelectField,
  SkeletonList,
  TabChips,
  Text,
  toast,
} from "@/components";
import { ALERT_CATEGORIES, ALERT_SECTIONS, SEVERITIES, type AlertSection } from "@/types/api";
import { useSession } from "@/store/session";
import { colors, fonts, radius, severity as SEV, spacing } from "@/theme";
import { formatCount, formatISTTime, formatRelative, istDayKey } from "@/utils/format";
import { categoryLabel, scanSummary, SECTION_LABEL } from "./common";

type Params = { section?: string; severity?: string; category?: string; status?: string; module?: string; from?: string; to?: string; q?: string };
type Period = "today" | "7d" | "30d" | "all";

const CLEARED = {
  section: "all",
  severity: undefined,
  category: undefined,
  status: undefined,
  module: undefined,
  from: undefined,
  to: undefined,
  q: undefined,
} as unknown as Record<string, string>;

const pick = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);

/** Filters from the route params (deep link ?section=&severity=…), unknown values dropped. */
function filtersOf(p: Params): AlertFilters {
  return {
    section: pick(p.section, ALERT_SECTIONS) ?? "all",
    severity: pick(p.severity, SEVERITIES),
    category: pick(p.category, ALERT_CATEGORIES),
    status: pick(p.status, ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const),
    module: p.module || undefined,
    from: /^\d{4}-\d{2}-\d{2}$/.test(p.from ?? "") ? p.from : undefined,
    to: /^\d{4}-\d{2}-\d{2}$/.test(p.to ?? "") ? p.to : undefined,
    q: p.q || undefined,
  };
}

function periodRange(p: Period): { from?: string; to?: string } {
  if (p === "all") return {};
  const now = Date.now();
  const days = p === "today" ? 0 : p === "7d" ? 6 : 29;
  return { from: istDayKey(now - days * 86_400_000), to: istDayKey(now) };
}

/**
 * D-01 board: red critical banner, severity summary (tap filters), sections with counts, alerts sorted
 * open-first and most severe first (server order), pages of 25, pull to refresh, CSV export.
 * D-02 filters live in the link. D-07 Scan now (Super Admin, server says canScan). D-08 all clear.
 */
export default function AlertsBoardScreen() {
  const params = useLocalSearchParams<Params>();
  const filters = useMemo(() => filtersOf(params), [params]);
  const qc = useQueryClient();
  const unread = useSession((s) => s.unread);
  const [search, setSearch] = useState(filters.q ?? "");
  const [sheet, setSheet] = useState(false);
  const [scanLine, setScanLine] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const setFilters = (f: Partial<AlertFilters>) => router.setParams({ ...filters, ...f } as Record<string, string>);

  const list = useInfiniteQuery({
    queryKey: qk.alerts(filters),
    queryFn: ({ pageParam }) => alertsApi.list(filters, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const first = list.data?.pages[0];
  const alerts = list.data?.pages.flatMap((p) => p.alerts) ?? [];

  const scan = useMutation({
    mutationFn: alertsApi.scan,
    onSuccess: (r) => {
      setScanLine(scanSummary(r));
      return qc.invalidateQueries({ queryKey: qk.alertsAll });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  async function exportCsv() {
    setExporting(true);
    try {
      await downloadAndShare("/alerts/export", { ...filters }, `alerts-${istDayKey(Date.now())}.csv`, "text/csv");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  const critical = first?.openBySeverity.CRITICAL ?? 0;
  const pending = first?.sections.pending ?? 0;
  const resolved = first?.byStatus.RESOLVED ?? 0;
  const filtersOn = !!(filters.severity || filters.category || filters.status || filters.module || filters.from || filters.to);
  const sectionLabel = SECTION_LABEL[filters.section ?? "all"];

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      {scanLine ? (
        <Banner tone="green" testID="scan-result">
          {scanLine}
        </Banner>
      ) : null}
      {critical > 0 ? (
        <Banner
          tone="red"
          title={`${critical} critical alert${critical === 1 ? "" : "s"} need${critical === 1 ? "s" : ""} attention`}
          right={
            <Pressable
              onPress={() => setFilters({ section: "critical", severity: undefined })}
              style={{ backgroundColor: colors.dangerDark, borderRadius: radius.pill, paddingHorizontal: 12, minHeight: 32, justifyContent: "center" }}
              testID="show-critical"
            >
              <Text style={{ color: "#FFFFFF", fontFamily: fonts.bold, fontSize: 12 }}>Show critical</Text>
            </Pressable>
          }
        />
      ) : null}
      {first ? (
        <View style={{ flexDirection: "row", gap: 6 }}>
          {SEVERITIES.map((s) => (
            <SevTile
              key={s}
              label={SEV[s].label}
              value={first.openBySeverity[s] ?? 0}
              dot={SEV[s].edge}
              on={filters.severity === s}
              onPress={() => setFilters({ severity: filters.severity === s ? undefined : s })}
            />
          ))}
          <SevTile
            label="Resolved"
            value={resolved}
            on={filters.section === "resolved"}
            green
            onPress={() => setFilters({ section: filters.section === "resolved" ? "all" : "resolved" })}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <AppBar
        title="Exceptions & Alerts"
        subtitle={first ? `${formatCount(pending)} pending · ${formatCount(resolved)} resolved` : undefined}
        right={
          <>
            {first?.canScan ? <IconButton icon={ScanLine} label="Scan now" onPress={() => scan.mutate()} testID="scan-now" /> : null}
            <IconButton icon={Download} label={exporting ? "Exporting" : "Export CSV"} onPress={exportCsv} testID="export-alerts" />
            <IconButton icon={Bell} label="Notifications" onPress={() => router.push("/notifications")} badge={unread || undefined} />
          </>
        }
      />
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, backgroundColor: colors.canvas }}>
        <SearchField
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            if (!t) setFilters({ q: undefined });
          }}
          placeholder="Search alert, module, department or person"
          right={<FilterButton compact active={filtersOn} onPress={() => setSheet(true)} />}
          testID="alert-search"
        />
        {search && search !== filters.q ? <Button label={`Search “${search}”`} variant="ghost" compact onPress={() => setFilters({ q: search })} /> : null}
      </View>
      <View style={{ paddingVertical: spacing.sm }}>
        <TabChips<AlertSection>
          value={filters.section ?? "all"}
          onChange={(s) => setFilters({ section: s })}
          options={ALERT_SECTIONS.map((s) => ({ value: s, label: SECTION_LABEL[s], count: first?.sections[s] }))}
        />
      </View>
      {list.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(a) => a.id}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 32, gap: spacing.sm }}
          refreshControl={
            <RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} tintColor={colors.primary500} />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
          ListFooterComponent={list.isFetchingNextPage ? <SkeletonList rows={1} /> : undefined}
          ListEmptyComponent={
            <EmptyState
              icon={ShieldCheck}
              title={filters.section === "all" && !filtersOn ? "No alerts" : `No ${sectionLabel.toLowerCase()} alerts`}
              message={`Nothing needs attention right now. Last checked ${formatISTTime(new Date(list.dataUpdatedAt))}.`}
              action={
                filters.section !== "all" || filtersOn ? (
                  <Button label="See all alerts" variant="ghost" onPress={() => router.setParams(CLEARED)} testID="see-all" />
                ) : null
              }
            />
          }
          renderItem={({ item }) => (
            <AlertCard
              testID={`alert-${item.seq}`}
              title={item.title}
              subtitle={`${categoryLabel(item.category)} · ${item.department?.name ?? item.module}`}
              severity={item.severity}
              status={item.status}
              meta={`${formatRelative(item.lastSeenAt)} · ${item.assignee ? `→ ${item.assignee.name}` : "not assigned"}`}
              onPress={() => router.push(`/alerts/${item.id}`)}
            />
          )}
        />
      )}
      <FilterSheet
        key={String(sheet)}
        visible={sheet}
        onClose={() => setSheet(false)}
        filters={filters}
        modules={first?.modules ?? []}
        onApply={(f) => (setFilters(f), setSheet(false))}
      />
    </Screen>
  );
}

function SevTile({
  label,
  value,
  dot,
  on,
  green,
  onPress,
}: {
  label: string;
  value: number;
  dot?: string;
  on?: boolean;
  green?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 56,
        borderRadius: radius.md,
        borderWidth: on ? 2 : 1,
        borderColor: on ? colors.primary500 : colors.border,
        backgroundColor: green ? colors.successBg : colors.surface,
        paddingHorizontal: 8,
        paddingVertical: 6,
      }}
      testID={`sev-${label}`}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} /> : null}
        <Text style={{ fontSize: 10, fontFamily: fonts.semibold, color: green ? colors.success : colors.muted }}>{label}</Text>
      </View>
      <Text style={{ fontFamily: fonts.extrabold, fontSize: 18, color: colors.ink }}>{value}</Text>
    </Pressable>
  );
}

/** D-02: severity, type, status, module, period. "Show N alerts" counts with the server. */
function FilterSheet({
  visible,
  onClose,
  filters,
  modules,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  filters: AlertFilters;
  modules: string[];
  onApply: (f: Partial<AlertFilters>) => void;
}) {
  const [f, setF] = useState<AlertFilters>(filters);
  const [period, setPeriod] = useState<Period>(filters.from ? "7d" : "all");
  const [picker, setPicker] = useState<null | "status" | "module">(null);
  const draft = { ...f, ...periodRange(period) };
  const preview = useQuery({ queryKey: [...qk.alerts(draft), "count"], queryFn: () => alertsApi.list(draft, 1), enabled: visible, select: (d) => d.total });
  const statusLabel = f.status ? { OPEN: "Open", ACKNOWLEDGED: "Acknowledged", RESOLVED: "Resolved" }[f.status as "OPEN"] : "Any status";

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Filter alerts"
      testID="alert-filter-sheet"
      footer={
        <>
          <Button label="Clear" variant="secondary" onPress={() => (setF({ section: filters.section }), setPeriod("all"))} style={{ flex: 1 }} />
          <Button
            label={preview.data !== undefined ? `Show ${preview.data} alert${preview.data === 1 ? "" : "s"}` : "Show alerts"}
            onPress={() => onApply({ ...f, ...periodRange(period), from: periodRange(period).from, to: periodRange(period).to })}
            style={{ flex: 1.4 }}
            testID="apply-alert-filters"
          />
        </>
      }
    >
      <Text variant="overline">SEVERITY</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {SEVERITIES.map((s) => (
          <Chip key={s} label={SEV[s].label} selected={f.severity === s} onPress={() => setF({ ...f, severity: f.severity === s ? undefined : s })} />
        ))}
      </ScrollView>
      <Text variant="overline">TYPE</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {ALERT_CATEGORIES.map((c) => (
          <Chip key={c} label={categoryLabel(c)} selected={f.category === c} onPress={() => setF({ ...f, category: f.category === c ? undefined : c })} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <SelectField label="Status" value={statusLabel} onPress={() => setPicker("status")} />
        </View>
        <View style={{ flex: 1 }}>
          <SelectField label="Module" value={f.module ?? "All modules"} onPress={() => setPicker("module")} />
        </View>
      </View>
      <Text variant="overline">PERIOD</Text>
      <SegmentedControl<Period>
        value={period}
        onChange={setPeriod}
        options={[
          { value: "today", label: "Today" },
          { value: "7d", label: "7 days" },
          { value: "30d", label: "30 days" },
          { value: "all", label: "All" },
        ]}
      />
      <OptionSheet
        visible={picker === "status"}
        onClose={() => setPicker(null)}
        title="Status"
        value={f.status ?? "ANY"}
        options={[
          { value: "ANY", label: "Any status" },
          { value: "OPEN", label: "Open" },
          { value: "ACKNOWLEDGED", label: "Acknowledged" },
          { value: "RESOLVED", label: "Resolved" },
        ]}
        onSelect={(v) => (setF({ ...f, status: v === "ANY" ? undefined : v }), setPicker(null))}
      />
      <OptionSheet
        visible={picker === "module"}
        onClose={() => setPicker(null)}
        title="Module"
        value={f.module ?? "ALL"}
        options={[{ value: "ALL", label: "All modules" }, ...modules.map((m) => ({ value: m, label: m }))]}
        onSelect={(v) => (setF({ ...f, module: v === "ALL" ? undefined : v }), setPicker(null))}
      />
    </BottomSheet>
  );
}
