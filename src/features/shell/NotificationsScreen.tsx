import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, FileText, ListChecks, ShieldAlert } from "lucide-react-native";
import { errorMessage, notificationsApi, qk } from "@/api";
import { AppBar, EmptyState, ErrorState, IconButton, IconTile, Screen, SkeletonList, StatusPill, TabChips, Text, toast } from "@/components";
import type { NotificationRow } from "@/types/api";
import { useSession } from "@/store/session";
import { colors, spacing } from "@/theme";
import { formatRelative } from "@/utils/format";
import { notificationKind, routeForNotification } from "@/utils/links";

type Tab = "all" | "alerts" | "approvals" | "documents";
const ICON = { alerts: ShieldAlert, approvals: ListChecks, documents: FileText, other: Bell } as const;

/** B-10: the web inbox. Newest first, NEW on unread, mark one / all read, tap opens the record. */
export default function NotificationsScreen() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("all");
  const q = useQuery({ queryKey: qk.notifications, queryFn: notificationsApi.list });

  const markOne = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  });
  const markAll = useMutation({
    mutationFn: () => notificationsApi.markRead(),
    onSuccess: () => {
      useSession.getState().set({ unread: 0 });
      toast.success("All marked as read");
      return qc.invalidateQueries({ queryKey: qk.notifications });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const rows = useMemo(() => (q.data?.rows ?? []).filter((r) => tab === "all" || notificationKind(r.link) === tab), [q.data, tab]);
  const count = (t: Tab) => (q.data?.rows ?? []).filter((r) => t === "all" || notificationKind(r.link) === t).length;
  useEffect(() => {
    if (q.data) useSession.getState().set({ unread: q.data.unread });
  }, [q.data]);

  function open(n: NotificationRow) {
    if (!n.readAt) {
      markOne.mutate(n.id);
      useSession.getState().set({ unread: Math.max(0, useSession.getState().unread - 1) });
    }
    const route = routeForNotification(n);
    if (route) router.push(route);
  }

  return (
    <Screen>
      <AppBar title="Notifications" back right={<IconButton icon={CheckCheck} label="Mark all as read" onPress={() => markAll.mutate()} testID="mark-all" />} />
      <View style={{ backgroundColor: colors.surface, paddingVertical: spacing.sm }}>
        <TabChips<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "all", label: "All", count: q.data ? count("all") : undefined },
            { value: "alerts", label: "Alerts" },
            { value: "approvals", label: "Approvals" },
            { value: "documents", label: "Documents" },
          ]}
        />
      </View>
      {q.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: spacing.lg, gap: 0 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary500} />}
          ListEmptyComponent={
            <EmptyState tone="grey" icon={Bell} title="No notifications" message="New alerts, approvals and document changes show up here." />
          }
          renderItem={({ item, index }) => {
            const kind = notificationKind(item.link);
            return (
              <Pressable
                onPress={() => open(item)}
                accessibilityRole="button"
                testID={`notification-${item.id}`}
                style={({ pressed }) => [
                  {
                    flexDirection: "row",
                    gap: 12,
                    padding: spacing.md,
                    backgroundColor: item.readAt ? colors.surface : "#F6FBF8",
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderTopWidth: index === 0 ? 1 : 0,
                  },
                  index === 0 && { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
                  index === rows.length - 1 && { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <IconTile icon={ICON[kind]} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyStrong" numberOfLines={2}>
                    {item.title}
                  </Text>
                  {item.body ? (
                    <Text variant="caption" numberOfLines={2}>
                      {item.body}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <Text variant="caption">{formatRelative(item.createdAt)}</Text>
                  {!item.readAt ? <StatusPill status="NEW" /> : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
