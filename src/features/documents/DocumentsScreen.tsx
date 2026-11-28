import { useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueries } from "@tanstack/react-query";
import { Download, FileText, Upload } from "lucide-react-native";
import { dashboardApi, documentsApi, errorMessage, qk } from "@/api";
import { downloadAndShare } from "@/api/files";
import {
  AppBar,
  AuditedNote,
  Banner,
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfidentialityChip,
  EmptyState,
  ErrorState,
  FAB,
  FilterButton,
  IconButton,
  IconTile,
  OptionSheet,
  Screen,
  SearchField,
  SelectField,
  SkeletonList,
  StatusPill,
  TabChips,
  Text,
  toast,
} from "@/components";
import { DOC_STATUSES, LEVELS, type DocStatus, type Level } from "@/types/api";
import { colors, spacing } from "@/theme";
import { formatCount, formatISTDay, istDayKey } from "@/utils/format";
import { LEVEL_INFO } from "@/utils/text";
import { STATUS_LABEL } from "./common";

const pickStatus = (v: unknown) => (DOC_STATUSES.includes(v as DocStatus) ? (v as DocStatus) : undefined);

/**
 * G-01 register (only what the viewer may open; Super Admin sees all incl. L4), G-02 filters
 * (department, status, confidentiality), G-08 export of the current filters to the share sheet.
 */
export default function DocumentsScreen() {
  const params = useLocalSearchParams<{ status?: string; departmentId?: string; q?: string; levels?: string; focus?: string }>();
  const status = pickStatus(params.status);
  const departmentId = params.departmentId || undefined;
  const levels = (params.levels ?? "").split(",").filter((l): l is Level => LEVELS.includes(l as Level));
  const [search, setSearch] = useState(params.q ?? "");
  const [sheet, setSheet] = useState<null | "filter" | "export">(null);
  const filters = { q: params.q || undefined, status, departmentId };

  // Debounced title search → route param (so Back and deep links keep it).
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.q ?? "") !== search.trim()) router.setParams({ q: search.trim() });
    }, 400);
    return () => clearTimeout(t);
  }, [search, params.q]);

  const [list, dash] = useQueries({
    queries: [
      { queryKey: qk.documents(filters), queryFn: () => documentsApi.list(filters) },
      { queryKey: qk.dashboard, queryFn: dashboardApi.dashboard },
    ],
  });
  const docs = (list.data?.documents ?? []).filter((d) => !levels.length || levels.includes(d.confidentiality));
  const counts = useMemo(() => {
    const visible = (dash.data?.documents ?? []).filter((d) => !departmentId || d.departmentId === departmentId);
    const m: Record<string, number> = { all: visible.length };
    for (const d of visible) m[d.status] = (m[d.status] ?? 0) + 1;
    return m;
  }, [dash.data, departmentId]);
  const dept = list.data?.departments.find((d) => d.id === departmentId);
  const canUpload = (list.data?.uploadDepartments.length ?? 0) > 0;
  const filtersOn = !!(departmentId || levels.length);

  return (
    <Screen>
      <AppBar
        title="Documents"
        subtitle={`${formatCount(counts.all ?? 0)} you can see · ${dept?.name ?? "all departments"}`}
        back
        right={<IconButton icon={Download} label="Export the register" onPress={() => setSheet("export")} testID="export-documents" />}
      />
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm }}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Title contains…"
          autoFocus={params.focus === "1"}
          right={<FilterButton compact active={filtersOn} onPress={() => setSheet("filter")} />}
          testID="doc-search"
        />
      </View>
      <View style={{ paddingVertical: spacing.sm }}>
        <TabChips<string>
          value={status ?? "all"}
          onChange={(s) => router.setParams({ status: s === "all" ? "" : s })}
          options={[
            { value: "all", label: "All", count: counts.all },
            ...DOC_STATUSES.filter((s) => counts[s]).map((s) => ({ value: s, label: STATUS_LABEL[s], count: counts[s] })),
          ]}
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
          data={docs}
          keyExtractor={(d) => d.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 96, gap: spacing.sm }}
          refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={colors.primary500} />}
          ListEmptyComponent={
            <EmptyState
              tone="grey"
              icon={FileText}
              title="No documents"
              message={params.q || status || filtersOn ? "Nothing you can open matches these filters." : "Nothing you can open yet."}
            />
          }
          ListFooterComponent={
            (list.data?.documents.length ?? 0) >= 100 ? (
              <Text variant="caption" center>
                Showing the 100 most recently updated. Narrow the search to find older ones.
              </Text>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Card onPress={() => router.push(`/documents/${item.id}`)} testID={`doc-${item.id}`}>
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <IconTile icon={FileText} size={40} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text variant="bodyStrong" numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {item.department?.name} · v{item.currentVersion} · {formatISTDay(item.updatedAt)}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <ConfidentialityChip level={item.confidentiality} />
                    <StatusPill status={item.status} />
                  </View>
                </View>
              </View>
            </Card>
          )}
        />
      )}
      {canUpload ? <FAB label="Upload" icon={Upload} onPress={() => router.push("/documents/upload")} testID="upload" /> : null}
      <FilterSheet
        key={`f-${sheet}`}
        visible={sheet === "filter"}
        onClose={() => setSheet(null)}
        departments={list.data?.departments ?? []}
        initial={{ departmentId: departmentId ?? null, status: status ?? null, levels }}
      />
      <ExportSheet visible={sheet === "export"} onClose={() => setSheet(null)} count={docs.length} filters={filters} levelsOn={levels.length > 0} />
    </Screen>
  );
}

/* G-02 */
function FilterSheet({
  visible,
  onClose,
  departments,
  initial,
}: {
  visible: boolean;
  onClose: () => void;
  departments: { id: string; name: string; number: number }[];
  initial: { departmentId: string | null; status: DocStatus | null; levels: Level[] };
}) {
  const [dept, setDept] = useState(initial.departmentId);
  const [status, setStatus] = useState(initial.status);
  const [levels, setLevels] = useState<Level[]>(initial.levels);
  const [picker, setPicker] = useState(false);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Filter documents"
      testID="doc-filter-sheet"
      footer={
        <>
          <Button label="Clear" variant="secondary" onPress={() => (setDept(null), setStatus(null), setLevels([]))} style={{ flex: 1 }} />
          <Button
            label="Show documents"
            onPress={() => (router.setParams({ departmentId: dept ?? "", status: status ?? "", levels: levels.join(",") }), onClose())}
            style={{ flex: 1.3 }}
            testID="apply-doc-filters"
          />
        </>
      }
    >
      <SelectField label="Department" value={departments.find((d) => d.id === dept)?.name ?? "All departments"} onPress={() => setPicker(true)} />
      <Text variant="overline">STATUS</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {DOC_STATUSES.map((s) => (
          <Chip key={s} label={STATUS_LABEL[s]} selected={status === s} onPress={() => setStatus(status === s ? null : s)} />
        ))}
      </View>
      <Text variant="overline">CONFIDENTIALITY</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {LEVEL_INFO.map((l) => (
          <Chip
            key={l.level}
            label={l.label.replace(" · ", " ")}
            selected={levels.includes(l.level)}
            onPress={() => setLevels((x) => (x.includes(l.level) ? x.filter((y) => y !== l.level) : [...x, l.level]))}
          />
        ))}
      </ScrollView>
      <OptionSheet
        visible={picker}
        onClose={() => setPicker(false)}
        title="Department"
        searchable
        value={dept ?? "ALL"}
        options={[{ value: "ALL", label: "All departments" }, ...departments.map((d) => ({ value: d.id, label: `${d.number} · ${d.name}` }))]}
        onSelect={(v) => (setDept(v === "ALL" ? null : v), setPicker(false))}
      />
    </BottomSheet>
  );
}

/* G-08 */
function ExportSheet({
  visible,
  onClose,
  count,
  filters,
  levelsOn,
}: {
  visible: boolean;
  onClose: () => void;
  count: number;
  filters: { q?: string; status?: string; departmentId?: string };
  levelsOn: boolean;
}) {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await downloadAndShare("/documents/export", filters, `documents-${istDayKey(Date.now())}.csv`, "text/csv");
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
      title="Export documents register"
      subtitle={`${count} documents · current filters`}
      footer={<Button label="Export & share" icon={Download} onPress={run} loading={busy} style={{ flex: 1 }} testID="export-share" />}
    >
      <Card style={{ borderColor: colors.primary500, backgroundColor: colors.primary50 }}>
        <Text variant="bodyStrong">CSV (Excel)</Text>
        <Text variant="caption">Title, department, level, status, version, dates</Text>
      </Card>
      <Card style={{ opacity: 0.5 }}>
        <Text variant="bodyStrong">PDF</Text>
        <Text variant="caption">Printable list · not available from the server yet</Text>
      </Card>
      {levelsOn ? (
        <Banner tone="grey">The confidentiality filter is applied on the phone only; the export includes every level for the other filters.</Banner>
      ) : null}
      <Banner tone="amber">This export is recorded in the audit log with your name and the filters used.</Banner>
      <AuditedNote text="Goes to the share sheet; nothing is saved on the phone" />
    </BottomSheet>
  );
}
