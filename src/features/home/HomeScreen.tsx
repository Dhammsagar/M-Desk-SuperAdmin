import { useMemo, useState } from "react";
import { Animated, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueries } from "@tanstack/react-query";
import { BarChart3, Bell, Box, Building2, CalendarClock, ChevronRight, FileCheck2, FileText, Layers, Search, Upload } from "lucide-react-native";
import { dashboardApi, errorMessage, qk, workflowsApi } from "@/api";
import { Avatar, Card, ErrorState, IconButton, IconTile, KpiTile, ListRow, SectionHeader, Skeleton, StatusPill, Text, TileGrid } from "@/components";
import { useSession } from "@/store/session";
import { colors, fonts, radius, spacing } from "@/theme";
import { formatCount, formatISTDay, formatISTWeekday, greeting } from "@/utils/format";
import { roleLabel } from "@/utils/text";
import { AnalyticsCards } from "./AnalyticsCards";
import { FEATURED_PROJECTS, HEADLINE, PLATFORMS } from "./content";

const WEEK = 7 * 86_400_000;

/**
 * B-01 … B-04: the web dashboard as one scrolling Home, in the web's order. The greeting collapses
 * into the app bar on scroll. Every number opens the list behind it. Figures come from the server,
 * already limited to what the viewer may see (L1–L4).
 */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const user = useSession((s) => s.user);
  const unread = useSession((s) => s.unread);
  const [scrollY] = useState(() => new Animated.Value(0));
  const [dash, desk] = useQueries({
    queries: [
      { queryKey: qk.dashboard, queryFn: dashboardApi.dashboard },
      { queryKey: qk.desk, queryFn: workflowsApi.desk },
    ],
  });

  const stats = useMemo(() => {
    const d = dash.data;
    // "This week" is measured from when the figures were fetched (keeps render pure).
    const now = Math.max(dash.dataUpdatedAt, desk.dataUpdatedAt);
    const pending = desk.data?.awaitingMine ?? [];
    return {
      departments: d?.departments.length ?? 0,
      documents: d?.documents.length ?? 0,
      docsWeek: d?.documents.filter((x) => now - new Date(x.createdAt).getTime() < WEEK).length ?? 0,
      pending: pending.length,
      pendingWeek: pending.filter((p) => now - new Date(p.instance.createdAt).getTime() < WEEK).length,
    };
  }, [dash.data, desk.data, dash.dataUpdatedAt, desk.dataUpdatedAt]);

  const refreshing = dash.isRefetching || desk.isRefetching;
  const refresh = () => {
    void dash.refetch();
    void desk.refetch();
  };
  const compact = scrollY.interpolate({ inputRange: [60, 110], outputRange: [0, 1], extrapolate: "clamp" });

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {/* Collapsed app bar (fades in as the greeting scrolls away) */}
      <Animated.View pointerEvents="box-none" style={[styles.compactBar, { paddingTop: insets.top + 4, opacity: compact }]}>
        <View style={{ flex: 1, paddingLeft: spacing.lg }}>
          <Text variant="appBar">Home</Text>
          <Text variant="caption">Company dashboard</Text>
        </View>
        <IconButton icon={Search} label="Search" onPress={() => router.push("/search")} />
        <IconButton icon={Bell} label="Notifications" onPress={() => router.push("/notifications")} badge={unread || undefined} />
      </Animated.View>

      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#FFFFFF" colors={[colors.primary500]} progressViewOffset={insets.top} />
        }
      >
        {/* B-01 greeting header */}
        <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Avatar name={user?.name ?? "?"} size={38} color={colors.info} />
            <View style={{ flex: 1 }}>
              <Text style={styles.heroSmall}>
                {greeting()} · {formatISTWeekday(new Date())}
              </Text>
              <Text style={styles.heroName} numberOfLines={1}>
                {user?.name}
              </Text>
              <Text style={styles.heroSmall}>
                {user ? roleLabel(user.role) : ""} · all {stats.departments || ""} departments
              </Text>
            </View>
            <IconButton icon={Search} label="Search" color="#FFFFFF" onPress={() => router.push("/search")} testID="home-search" />
            <IconButton
              icon={Bell}
              label="Notifications"
              color="#FFFFFF"
              onPress={() => router.push("/notifications")}
              badge={unread || undefined}
              testID="home-bell"
            />
          </View>
        </View>

        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.lg, gap: spacing.md }}>
          {dash.isError ? (
            <Card>
              <ErrorState message={errorMessage(dash.error)} onRetry={refresh} />
            </Card>
          ) : (
            <TileGrid>
              {dash.isLoading ? (
                [0, 1, 2, 3].map((i) => (
                  <Card key={i} style={{ flexBasis: "47%", flexGrow: 1, minHeight: 140 }}>
                    <Skeleton width={34} height={34} radius={17} />
                    <Skeleton width="70%" style={{ marginTop: 14 }} />
                    <Skeleton width="40%" height={26} style={{ marginTop: 8 }} />
                  </Card>
                ))
              ) : (
                <>
                  <KpiTile
                    label="Total Projects"
                    value={FEATURED_PROJECTS.length}
                    caption="Featured initiatives"
                    icon={Layers}
                    tint="green"
                    testID="kpi-projects"
                  />
                  <KpiTile
                    label="Active Departments"
                    value={stats.departments}
                    caption="All departments operational"
                    icon={Building2}
                    tint="amber"
                    onPress={() => router.push("/departments")}
                    testID="kpi-departments"
                  />
                  <KpiTile
                    label="Pending Approvals"
                    value={stats.pending}
                    caption={`+${stats.pendingWeek} submitted this week`}
                    icon={FileCheck2}
                    tint="red"
                    onPress={() => router.push("/workflows")}
                    testID="kpi-approvals"
                  />
                  <KpiTile
                    label="Documents Shared"
                    value={formatCount(stats.documents)}
                    caption={`+${stats.docsWeek} this week`}
                    icon={FileText}
                    tint="blue"
                    onPress={() => router.push("/documents")}
                    testID="kpi-documents"
                  />
                </>
              )}
            </TileGrid>
          )}

          {/* Slim headline card (hero image dropped on the phone: OD-13) */}
          <View style={styles.headline}>
            <View style={{ width: 28, height: 3, backgroundColor: colors.gold, borderRadius: 2 }} />
            <Text variant="heading" color={colors.primary900}>
              {HEADLINE.title}
            </Text>
            <Text variant="caption">{HEADLINE.tagline}</Text>
          </View>

          {/* B-02 quick actions */}
          <Card>
            <Text variant="heading" style={{ marginBottom: spacing.md }}>
              Quick Actions
            </Text>
            <View style={styles.actions}>
              <QuickAction
                icon={Upload}
                label="Upload Document"
                tint={colors.primary50}
                color={colors.primary700}
                onPress={() => router.push("/documents/upload")}
              />
              <QuickAction
                icon={Search}
                label="Search Documents"
                tint="#DBEAFE"
                color="#1D4ED8"
                onPress={() => router.push({ pathname: "/documents", params: { focus: "1" } })}
              />
              <QuickAction icon={FileCheck2} label="My Approvals" tint="#FEF3C7" color="#B45309" onPress={() => router.push("/workflows")} />
              <QuickAction
                icon={CalendarClock}
                label="My Deadlines"
                tint="#FEE2E2"
                color="#DC2626"
                onPress={() => router.push({ pathname: "/reports", params: { tab: "tasks" } })}
              />
              <QuickAction icon={Building2} label="Browse Departments" tint="#EDE9FE" color="#6D28D9" onPress={() => router.push("/departments")} />
              <QuickAction icon={BarChart3} label="View Dashboards" tint="#DCFCE7" color="#15803D" onPress={() => router.push("/reports")} />
            </View>
          </Card>

          {/* B-02 recent documents */}
          <Card padded={false}>
            <View style={styles.cardHead}>
              <Text variant="heading" style={{ flex: 1 }}>
                Recent Documents
              </Text>
              <Pressable onPress={() => router.push("/documents")} hitSlop={10}>
                <Text variant="captionStrong" color={colors.primary700}>
                  View all
                </Text>
              </Pressable>
            </View>
            {dash.isLoading ? (
              <View style={{ padding: spacing.lg, gap: 10 }}>
                <Skeleton />
                <Skeleton />
              </View>
            ) : (dash.data?.recent.length ?? 0) === 0 ? (
              <Text variant="caption" style={{ padding: spacing.lg }}>
                No documents you can open yet.
              </Text>
            ) : (
              dash.data!.recent.map((d, i, all) => (
                <ListRow
                  key={d.id}
                  title={d.title}
                  subtitle={`${d.department?.name ?? ""} · ${formatISTDay(d.updatedAt)}`}
                  left={<IconTile icon={FileText} size={36} />}
                  right={<StatusPill status={d.status} />}
                  onPress={() => router.push(`/documents/${d.id}`)}
                  last={i === all.length - 1}
                  titleLines={1}
                />
              ))
            )}
          </Card>

          {/* B-03 analytics (full screen at /analytics) */}
          <SectionHeader
            title="Analytics"
            right={
              <Pressable onPress={() => router.push("/analytics")} hitSlop={10} style={{ flexDirection: "row", alignItems: "center" }} testID="open-analytics">
                <Text variant="captionStrong" color={colors.primary700}>
                  Open
                </Text>
                <ChevronRight size={16} color={colors.primary700} />
              </Pressable>
            }
          />
          <AnalyticsCards compact />

          {/* B-04 featured projects + business platforms */}
          <SectionHeader
            title="Featured Projects"
            right={
              <Text variant="captionStrong" color={colors.primary700}>
                {FEATURED_PROJECTS.length}
              </Text>
            }
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
            {FEATURED_PROJECTS.map((p) => (
              <View key={p.name} style={styles.project}>
                <View style={[styles.projectImg, { backgroundColor: p.colors[0] }]}>
                  <View
                    style={{
                      position: "absolute",
                      right: 0,
                      bottom: 0,
                      width: "55%",
                      height: "60%",
                      backgroundColor: p.colors[1],
                      opacity: 0.6,
                      borderTopLeftRadius: 60,
                    }}
                  />
                </View>
                <View style={{ padding: spacing.md, gap: 2 }}>
                  <Text variant="bodyStrong">{p.name}</Text>
                  <Text variant="caption" numberOfLines={2}>
                    {p.summary}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
          <SectionHeader title="Business Platforms" />
          <Card padded={false}>
            {PLATFORMS.map((p, i) => (
              <ListRow
                key={p.name}
                title={p.name}
                subtitle={p.summary}
                left={<IconTile icon={Box} size={36} />}
                right={<StatusPill status="COMING_SOON" />}
                chevron={false}
                last={i === PLATFORMS.length - 1}
              />
            ))}
          </Card>
        </View>
      </Animated.ScrollView>
    </View>
  );
}

function QuickAction({ icon: Icon, label, tint, color, onPress }: { icon: typeof Upload; label: string; tint: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}>
      <View style={[styles.actionIcon, { backgroundColor: tint }]}>
        <Icon size={22} color={color} strokeWidth={2} />
      </View>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 11, color: colors.ink2, textAlign: "center" }} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  compactBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  hero: { backgroundColor: colors.primary900, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  heroSmall: { color: "rgba(255,255,255,0.75)", fontFamily: fonts.regular, fontSize: 12 },
  heroName: { color: "#FFFFFF", fontFamily: fonts.bold, fontSize: 18 },
  headline: { backgroundColor: "#EEF5E9", borderRadius: radius.lg, borderWidth: 1, borderColor: "#D7E6CC", padding: spacing.lg, gap: 6 },
  actions: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing.lg },
  action: { width: "33.33%", alignItems: "center", gap: 6, minHeight: 80 },
  actionIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  cardHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  project: { width: 200, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  projectImg: { height: 90 },
});
