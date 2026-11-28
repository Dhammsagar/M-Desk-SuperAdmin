import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { BarChart3, Building2, ExternalLink, FileText, RefreshCw, Search, Users } from "lucide-react-native";
import { dashboardApi, errorMessage, qk, usersApi } from "@/api";
import {
  AppBar,
  Avatar,
  Banner,
  Body,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  IconTile,
  ListRow,
  Pill,
  Screen,
  SearchField,
  SectionHeader,
  SkeletonList,
  Text,
} from "@/components";
import { AnalyticsCards } from "./AnalyticsCards";
import { useSession } from "@/store/session";
import { colors, fonts, pill, radius, spacing, tint } from "@/theme";
import { formatCount } from "@/utils/format";
import { roleLabel } from "@/utils/text";
import { MODULE_SLUG, WORKSPACE_SLUGS } from "./content";
import { openWeb } from "./web";

/** B-03 full analytics page (refreshes while open). */
export function AnalyticsScreen() {
  const [key, setKey] = useState(0);
  return (
    <Screen>
      <AppBar title="Analytics" subtitle="Live" back right={<IconButton icon={RefreshCw} label="Refresh" onPress={() => setKey((k) => k + 1)} />} />
      <Body>
        <AnalyticsCards key={key} />
        <Banner tone="grey" title="Power BI">
          The web can embed a Power BI report here. It needs a desktop-size view, so it isn’t shown on the phone. Open the Command Centre for the KPI register.
        </Banner>
        <Button label="Open the Command Centre" icon={BarChart3} variant="secondary" onPress={() => router.push("/reports")} />
      </Body>
    </Screen>
  );
}

function NumberTile({ n, color }: { n: number; color: string }) {
  return (
    <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: tint(color, 0.12), alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: fonts.extrabold, fontSize: 14, color }}>{n}</Text>
    </View>
  );
}

/** B-05: every department, numbered accent tiles with members and documents; search filters. */
export function DepartmentsScreen() {
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const dash = useQuery({ queryKey: qk.dashboard, queryFn: dashboardApi.dashboard });
  const docCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of dash.data?.documents ?? []) m.set(d.departmentId, (m.get(d.departmentId) ?? 0) + 1);
    return m;
  }, [dash.data]);
  const depts = (dash.data?.departments ?? []).filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase()));
  const members = (dash.data?.departments ?? []).reduce((n, d) => n + (d._count?.memberships ?? 0), 0);
  const workspaces = useSession((s) => s.workspaces);

  return (
    <Screen>
      <AppBar
        title="Departments"
        subtitle={dash.data ? `${dash.data.departments.length} departments · ${formatCount(members)} members` : undefined}
        back
        right={<IconButton icon={Search} label="Search departments" onPress={() => setSearching((s) => !s)} />}
      />
      <Body refreshing={dash.isRefetching} onRefresh={() => void dash.refetch()}>
        {searching ? <SearchField value={q} onChangeText={setQ} placeholder="Search departments" autoFocus /> : null}
        {workspaces.length > 0 && !q ? (
          <Card padded={false}>
            <ListRow
              title="Your workspaces"
              subtitle={`${workspaces.length} department modules`}
              left={<IconTile icon={ExternalLink} />}
              onPress={() => router.push("/workspaces")}
              last
              testID="open-workspaces"
            />
          </Card>
        ) : null}
        {dash.isLoading ? (
          <SkeletonList rows={6} />
        ) : dash.isError ? (
          <ErrorState message={errorMessage(dash.error)} onRetry={() => void dash.refetch()} />
        ) : depts.length === 0 ? (
          <EmptyState tone="grey" icon={Building2} title="No departments match" />
        ) : (
          <Card padded={false}>
            {depts.map((d, i) => (
              <ListRow
                key={d.id}
                testID={`dept-${d.slug}`}
                title={d.name}
                titleLines={1}
                subtitle={`${d._count?.memberships ?? 0} members · ${docCount.get(d.id) ?? 0} documents`}
                left={<NumberTile n={d.number} color={d.accentColor} />}
                right={WORKSPACE_SLUGS[d.slug] ? <Pill label="Workspace" palette={pill.green} /> : undefined}
                onPress={() => router.push(`/departments/${d.id}`)}
                last={i === depts.length - 1}
              />
            ))}
          </Card>
        )}
      </Body>
    </Screen>
  );
}

/**
 * B-06: header in the accent colour, counts, members. Open workspace only for the four modules;
 * Manage members → Users filtered by this department. Without a module, the department's documents.
 */
export function DepartmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [dash, dir] = useQueries({
    queries: [
      { queryKey: qk.dashboard, queryFn: dashboardApi.dashboard },
      { queryKey: qk.directory, queryFn: usersApi.directory },
    ],
  });
  const dept = dash.data?.departments.find((d) => d.id === id);
  const docs = dash.data?.documents.filter((d) => d.departmentId === id).length ?? 0;
  const members = (dir.data?.users ?? []).filter((u) => u.memberships.some((m) => m.departmentId === id));
  const head = members.find((m) => m.role === "ADMIN");
  const workspace = dept ? WORKSPACE_SLUGS[dept.slug] : undefined;

  if (dash.isLoading)
    return (
      <Screen>
        <AppBar title="Department" back />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (!dept)
    return (
      <Screen>
        <AppBar title="Department" back />
        {dash.isError ? (
          <ErrorState message={errorMessage(dash.error)} onRetry={() => void dash.refetch()} />
        ) : (
          <EmptyState tone="grey" icon={Building2} title="Department not found" />
        )}
      </Screen>
    );

  return (
    <Screen>
      <AppBar title={dept.name} subtitle={`Department ${dept.number}`} back />
      <Body refreshing={dash.isRefetching || dir.isRefetching} onRefresh={() => (void dash.refetch(), void dir.refetch())}>
        <View
          style={{
            flexDirection: "row",
            gap: spacing.md,
            alignItems: "center",
            backgroundColor: tint(dept.accentColor, 0.12),
            borderRadius: radius.lg,
            padding: spacing.lg,
          }}
        >
          <NumberTile n={dept.number} color={dept.accentColor} />
          <View style={{ flex: 1 }}>
            <Text variant="heading">{dept.name}</Text>
            <Text variant="caption">Head: {head ? head.name : "not set"}</Text>
          </View>
        </View>
        <Card style={{ flexDirection: "row", paddingVertical: spacing.md }}>
          <Count label="Members" value={dept._count?.memberships ?? members.length} />
          <Count label="Documents" value={docs} onPress={() => router.push({ pathname: "/documents", params: { departmentId: dept.id } })} />
          <Count
            label="Open approvals"
            value={dash.data?.openApprovals ? (dash.data.openApprovals[dept.id] ?? 0) : null}
            onPress={() => router.push("/workflows")}
          />
        </Card>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {workspace ? (
            <Button label="Open workspace" icon={ExternalLink} onPress={() => openWeb(`/departments/${dept.slug}`)} style={{ flex: 1 }} compact />
          ) : (
            <Button
              label="Documents"
              icon={FileText}
              onPress={() => router.push({ pathname: "/documents", params: { departmentId: dept.id } })}
              style={{ flex: 1 }}
              compact
            />
          )}
          <Button
            label="Manage members"
            icon={Users}
            variant="secondary"
            onPress={() => router.push({ pathname: "/users", params: { dept: dept.id } })}
            style={{ flex: 1 }}
            compact
          />
        </View>
        <SectionHeader
          title="Members"
          right={
            <Text variant="captionStrong" color={colors.primary700}>
              {members.length}
            </Text>
          }
        />
        {dir.isLoading ? (
          <SkeletonList rows={3} />
        ) : members.length === 0 ? (
          <Text variant="caption">No members yet.</Text>
        ) : (
          <Card padded={false}>
            {members.map((m, i) => (
              <ListRow
                key={m.id}
                title={m.name}
                subtitle={m.email}
                left={<Avatar name={m.name} size={36} />}
                right={<Pill label={roleLabel(m.role)} palette={pill.grey} />}
                onPress={() => router.push(`/users/${m.id}`)}
                last={i === members.length - 1}
              />
            ))}
          </Card>
        )}
      </Body>
    </Screen>
  );
}

function Count({ label, value, onPress }: { label: string; value: number | null; onPress?: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <Text style={{ fontFamily: fonts.extrabold, fontSize: 20, color: label === "Open approvals" ? colors.high : colors.ink }} onPress={onPress}>
        {value === null ? "—" : formatCount(value)}
      </Text>
      <Text variant="caption">{label}</Text>
    </View>
  );
}

/** B-07: the web chooser. A workspace opens its web page in the in-app browser (same session there: sign in once). */
export function WorkspacesScreen() {
  const workspaces = useSession((s) => s.workspaces);
  return (
    <Screen>
      <AppBar title="Your workspaces" subtitle="You have access to more than one department" back />
      <Body>
        <Card padded={false}>
          {workspaces.map((m, i) => {
            const slug = MODULE_SLUG[m];
            const w = slug ? WORKSPACE_SLUGS[slug] : undefined;
            return (
              <ListRow
                key={m}
                title={w?.label ?? m}
                subtitle={w?.opens}
                left={<IconTile icon={Building2} />}
                onPress={() => slug && openWeb(`/departments/${slug}`)}
                last={i === workspaces.length - 1}
                testID={`workspace-${m}`}
              />
            );
          })}
        </Card>
        <Button label="Or open My Desk →" variant="ghost" onPress={() => openWeb("/my")} />
        <Banner tone="grey">
          Workspace screens are designed in their own specs (HR mobile, Finance, Infrastructure). This app links to them and doesn’t repeat them.
        </Banner>
      </Body>
    </Screen>
  );
}
