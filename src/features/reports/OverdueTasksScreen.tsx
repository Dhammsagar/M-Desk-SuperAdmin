import { FlatList, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQueries } from "@tanstack/react-query";
import { ClipboardList } from "lucide-react-native";
import { errorMessage, qk, reportsApi } from "@/api";
import { AppBar, Card, EmptyState, ErrorState, Screen, SkeletonList, StatusPill, Text } from "@/components";
import { colors, spacing } from "@/theme";
import { daysBetween, formatISTDate } from "@/utils/format";
import { periodOf, periodStart, PERIODS } from "./register";

/**
 * Drill-down behind C-04: the overdue tasks themselves, with the same Department and Period
 * filters as the tile the user tapped (B5 M4). Back returns to the same tab and scroll position.
 */
export default function OverdueTasksScreen() {
  const params = useLocalSearchParams<{ dept?: string; period?: string }>();
  const period = periodOf(params.period);
  const [tasks, cc] = useQueries({
    queries: [
      { queryKey: qk.overdueTasks, queryFn: reportsApi.overdueTasks },
      { queryKey: qk.commandCentre(params.dept ?? null, period), queryFn: () => reportsApi.commandCentre({ dept: params.dept, period }) },
    ],
  });
  const dept = cc.data?.departments.find((d) => d.slug === params.dept) ?? null;
  const start = periodStart(period);
  const rows = (tasks.data?.overdueTasks ?? []).filter((t) => (!dept || t.departmentId === dept.id) && (!start || (t.dueAt && new Date(t.dueAt) >= start)));

  return (
    <Screen>
      <AppBar title="Overdue tasks" subtitle={`${dept?.name ?? "All departments"} · ${PERIODS.find((p) => p.key === period)!.chip}`} back />
      {tasks.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : tasks.isError ? (
        <ErrorState message={errorMessage(tasks.error)} onRetry={() => void tasks.refetch()} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
          onRefresh={() => void tasks.refetch()}
          refreshing={tasks.isRefetching}
          ListEmptyComponent={<EmptyState icon={ClipboardList} title="Nothing overdue" message="No overdue tasks for these filters." />}
          renderItem={({ item }) => (
            <Card>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {item.title}
                </Text>
                <StatusPill status="OVERDUE" />
              </View>
              <Text variant="caption" style={{ marginTop: 4 }}>
                {item.department?.name ?? "No department"} · {item.assignee ? `assigned to ${item.assignee.name}` : "not assigned"}
              </Text>
              {item.dueAt ? (
                <Text variant="caption" color={colors.dangerDark}>
                  Due {formatISTDate(item.dueAt)} · {daysBetween(item.dueAt)} days late
                </Text>
              ) : null}
            </Card>
          )}
        />
      )}
    </Screen>
  );
}
