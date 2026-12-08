import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, KeyRound, Mail, ShieldCheck, UserCheck, UserPlus, Users } from "lucide-react-native";
import { errorMessage, qk, usersApi } from "@/api";
import {
  AppBar,
  Avatar,
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfidentialityChip,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  FAB,
  FilterButton,
  LinkText,
  OptionSheet,
  Pill,
  Screen,
  SearchField,
  SegmentedControl,
  SelectField,
  SkeletonList,
  StatTile,
  StatusPill,
  Text,
  TileGrid,
  toast,
} from "@/components";
import { confirmIdentity } from "@/features/auth/controller";
import { useDebounced } from "@/hooks/useDebounced";
import type { UserQuery } from "@/api/users";
import type { Directory, Grant, User } from "@/types/api";
import { colors, pill, spacing } from "@/theme";
import { formatCount, formatISTDate } from "@/utils/format";
import { actionLabel, roleDescription, roleLabel, ROLE_INFO } from "@/utils/text";
import { filterUsers, grantState, type GrantState, type UserStatusFilter } from "./rules";

type Seg = "users" | "roles" | "grants";
const STATUSES: UserStatusFilter[] = ["any", "active", "invite", "disabled"];
const STATUS_PARAM = { active: "ACTIVE", invite: "INVITE_PENDING", disabled: "DISABLED" } as const;

/** The screen filters as the server reads them (GET /api/users, G-12). */
function toQuery(f: { q: string; status: UserStatusFilter; role: string | null; dept: string | null }): UserQuery {
  return {
    q: f.q.trim() || undefined,
    status: f.status === "any" ? undefined : STATUS_PARAM[f.status],
    role: f.role ?? undefined,
    departmentId: f.dept ?? undefined,
  };
}

/**
 * E-01 Users · E-02 filter · E-03 Roles · E-04 Permission grants, under one segmented control with the
 * four stat tiles on top. Same rules as the web: GET /api/users (Super Admin). No bulk actions.
 * The header asks for one user plus the whole-directory counts; the list is filtered and paged on the
 * server. An older server without counts sends everything, and the screen filters on the phone.
 */
export default function UsersScreen() {
  const params = useLocalSearchParams<{ seg?: string; dept?: string; role?: string; status?: string }>();
  const seg: Seg = params.seg === "roles" || params.seg === "grants" ? params.seg : "users";
  const q = useQuery({ queryKey: qk.usersSummary, queryFn: usersApi.summary });
  const d = q.data;
  const paged = d?.statusCounts !== undefined;
  const now = useMemo(() => new Date(q.dataUpdatedAt), [q.dataUpdatedAt]);
  const stats = useMemo(() => {
    const users = d?.users ?? [];
    const grants = d?.grants ?? [];
    const sc = d?.statusCounts;
    return {
      users: d?.total ?? users.length,
      active: sc ? sc.ACTIVE : users.filter((u) => u.status === "ACTIVE" && !u.invitePending).length,
      disabled: sc ? sc.DISABLED : users.filter((u) => u.status === "DISABLED").length,
      invites: sc ? sc.INVITE_PENDING : users.filter((u) => u.invitePending).length,
      grants: grants.filter((g) => grantState(g, now) === "ACTIVE").length,
      grantsEnded: grants.filter((g) => grantState(g, now) !== "ACTIVE").length,
    };
  }, [d, now]);

  return (
    <Screen>
      <AppBar title="Users & Permissions" subtitle={d ? `${formatCount(stats.users)} users · ${d.departments.length} departments` : undefined} topLevel />
      {q.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : q.isError || !d ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md }}>
            <TileGrid>
              <StatTile
                value={formatCount(stats.users)}
                label="Users"
                caption={`${d.departments.length} departments`}
                icon={Users}
                tint="blue"
                onPress={() => router.setParams({ seg: "users", status: "any" })}
              />
              <StatTile
                value={formatCount(stats.active)}
                label="Active"
                caption={`${stats.disabled} disabled`}
                icon={UserCheck}
                tint="green"
                onPress={() => router.setParams({ seg: "users", status: "active" })}
              />
              <StatTile
                value={stats.invites}
                label="Invites pending"
                caption="Password not set yet"
                icon={Mail}
                tint="amber"
                onPress={() => router.setParams({ seg: "users", status: "invite" })}
              />
              <StatTile
                value={stats.grants}
                label="Active grants"
                caption={`${stats.grantsEnded} expired or revoked`}
                icon={ShieldCheck}
                tint="violet"
                onPress={() => router.setParams({ seg: "grants" })}
              />
            </TileGrid>
            <SegmentedControl<Seg>
              value={seg}
              onChange={(s) => router.setParams({ seg: s })}
              options={[
                { value: "users", label: `Users ${stats.users}` },
                { value: "roles", label: `Roles ${d.roles.length}` },
                { value: "grants", label: `Grants ${stats.grants}` },
              ]}
            />
          </View>
          {seg === "users" ? (
            <UsersList
              dir={d}
              paged={paged}
              onRefresh={() => void q.refetch()}
              initial={{
                dept: params.dept || null,
                role: params.role || null,
                status: STATUSES.includes(params.status as UserStatusFilter) ? (params.status as UserStatusFilter) : "any",
              }}
            />
          ) : null}
          {seg === "roles" ? <RolesList dir={d} /> : null}
          {seg === "grants" ? <GrantsList dir={d} now={now} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} /> : null}
        </>
      )}
      {seg === "users" && d?.isSuperAdmin ? <FAB label="Add user" icon={UserPlus} onPress={() => router.push("/users/new")} testID="add-user" /> : null}
      {seg === "grants" && d?.isSuperAdmin ? <FAB label="Grant" icon={KeyRound} onPress={() => router.push("/users/grant")} testID="add-grant" /> : null}
    </Screen>
  );
}

function UserCard({ u, onPress }: { u: User; onPress: () => void }) {
  const chips = u.memberships.slice(0, 2);
  const extra = u.memberships.length - chips.length;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={`user-${u.id}`}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          gap: 12,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          alignItems: "center",
        },
        pressed && { backgroundColor: colors.canvas },
      ]}
    >
      <Avatar name={u.name} size={40} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {u.name}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {u.email}
        </Text>
        {chips.length ? (
          <View style={{ flexDirection: "row", gap: 4, flexWrap: "wrap" }}>
            {chips.map((m) => (
              <Pill key={m.id} label={m.departmentName} palette={pill.grey} />
            ))}
            {extra > 0 ? <Pill label={`+${extra}`} palette={pill.grey} /> : null}
          </View>
        ) : null}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Pill label={roleLabel(u.role)} palette={u.role === "SUPER_ADMIN" ? pill.dark : pill.grey} />
        {u.invitePending ? <StatusPill status="INVITE_PENDING" /> : u.status === "DISABLED" ? <StatusPill status="DISABLED" /> : null}
      </View>
    </Pressable>
  );
}

/* E-01 + E-02 */
function UsersList({
  dir,
  paged,
  onRefresh,
  initial,
}: {
  dir: Directory;
  paged: boolean;
  onRefresh: () => void;
  initial: { dept: string | null; role: string | null; status: UserStatusFilter };
}) {
  const [q, setQ] = useState("");
  const term = useDebounced(q.trim());
  const [sheet, setSheet] = useState(false);
  const f = { q, ...initial };
  const query = toQuery({ ...f, q: term });
  const list = useInfiniteQuery({
    queryKey: qk.usersPage(query),
    queryFn: ({ pageParam }) => usersApi.page(query, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.total !== undefined && last.page !== undefined && last.pageSize !== undefined && last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    enabled: paged,
  });
  const shown = useMemo(() => {
    if (!paged) return filterUsers(dir.users, f);
    // An account added while scrolling can shift a page; show each person once.
    const seen = new Set<string>();
    return (list.data?.pages ?? []).flatMap((pg) => pg.users).filter((u) => !seen.has(u.id) && (seen.add(u.id), true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paged, dir.users, list.data, q, initial.dept, initial.role, initial.status]);
  const total = paged ? (list.data?.pages[0]?.total ?? 0) : shown.length;
  const deptName = dir.departments.find((x) => x.id === f.dept)?.name;
  const active = !!(f.dept || f.role || f.status !== "any");
  return (
    <>
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
        <SearchField
          value={q}
          onChangeText={setQ}
          placeholder="Search name or email"
          right={<FilterButton compact active={active} onPress={() => setSheet(true)} />}
          testID="user-search"
        />
        {active ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {f.status !== "any" ? (
              <Chip
                label={{ active: "Active", invite: "Invite pending", disabled: "Disabled" }[f.status as "active"]}
                selected
                onPress={() => router.setParams({ status: "any" })}
              />
            ) : null}
            {f.role ? <Chip label={roleLabel(f.role)} selected onPress={() => router.setParams({ role: "" })} /> : null}
            {deptName ? <Chip label={deptName} selected onPress={() => router.setParams({ dept: "" })} /> : null}
            <Chip label="Clear" onPress={() => router.setParams({ status: "any", role: "", dept: "" })} />
          </ScrollView>
        ) : null}
      </View>
      <FlatList
        data={shown}
        keyExtractor={(u) => u.id}
        initialNumToRender={25}
        onEndReachedThreshold={0.5}
        onEndReached={() => paged && list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
        contentContainerStyle={{
          margin: spacing.lg,
          marginBottom: 96,
          borderRadius: 14,
          overflow: "hidden",
          borderWidth: shown.length ? 1 : 0,
          borderColor: colors.border,
        }}
        refreshControl={
          <RefreshControl
            refreshing={paged && list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => {
              onRefresh();
              if (paged) void list.refetch();
            }}
            tintColor={colors.primary500}
          />
        }
        ListEmptyComponent={
          paged && list.isLoading ? (
            <SkeletonList />
          ) : paged && list.isError ? (
            <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState tone="grey" icon={Users} title="No users match" message="Try another name or clear the filters." />
          )
        }
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary500} style={{ paddingVertical: spacing.md }} />
          ) : shown.length > 0 && !(paged && list.hasNextPage) ? (
            <Text variant="caption" style={{ textAlign: "center", paddingVertical: spacing.md, backgroundColor: colors.canvas }}>
              {formatCount(total)} user{total === 1 ? "" : "s"}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => <UserCard u={item} onPress={() => router.push(`/users/${item.id}`)} />}
      />
      <UserFilterSheet key={String(sheet)} visible={sheet} onClose={() => setSheet(false)} dir={dir} paged={paged} initial={initial} />
    </>
  );
}

function UserFilterSheet({
  visible,
  onClose,
  dir,
  paged,
  initial,
}: {
  visible: boolean;
  onClose: () => void;
  dir: Directory;
  paged: boolean;
  initial: { dept: string | null; role: string | null; status: UserStatusFilter };
}) {
  const [status, setStatus] = useState(initial.status);
  const [role, setRole] = useState(initial.role);
  const [dept, setDept] = useState(initial.dept);
  const [picker, setPicker] = useState(false);
  const draft = toQuery({ q: "", status, role, dept });
  // How many the chosen filters match: a one-user page from the server, which also sends the total.
  const counted = useQuery({
    queryKey: qk.usersCount(draft),
    queryFn: () => usersApi.page(draft, 1, 1),
    enabled: paged && visible,
    placeholderData: keepPreviousData,
  });
  const count = paged ? counted.data?.total : filterUsers(dir.users, { q: "", status, role, dept }).length;
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Filter users"
      testID="user-filter-sheet"
      footer={
        <>
          <Button label="Clear" variant="secondary" onPress={() => (setStatus("any"), setRole(null), setDept(null))} style={{ flex: 1 }} />
          <Button
            label={count === undefined ? "Show users" : `Show ${count} user${count === 1 ? "" : "s"}`}
            onPress={() => (router.setParams({ status, role: role ?? "", dept: dept ?? "" }), onClose())}
            style={{ flex: 1.3 }}
            testID="apply-user-filters"
          />
        </>
      }
    >
      <Text variant="overline">STATUS</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(["any", "active", "invite", "disabled"] as const).map((s) => (
          <Chip
            key={s}
            label={{ any: "Any", active: "Active", invite: "Invite pending", disabled: "Disabled" }[s]}
            selected={status === s}
            onPress={() => setStatus(s)}
          />
        ))}
      </View>
      <Text variant="overline">ROLE</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {dir.roles.map((r) => (
          <Chip key={r} label={roleLabel(r)} selected={role === r} onPress={() => setRole(role === r ? null : r)} />
        ))}
      </ScrollView>
      <SelectField label="Department" value={dir.departments.find((x) => x.id === dept)?.name ?? "All departments"} onPress={() => setPicker(true)} />
      <OptionSheet
        visible={picker}
        onClose={() => setPicker(false)}
        title="Department"
        searchable
        value={dept ?? "ALL"}
        options={[{ value: "ALL", label: "All departments" }, ...dir.departments.map((x) => ({ value: x.id, label: `${x.number} · ${x.name}` }))]}
        onSelect={(v) => (setDept(v === "ALL" ? null : v), setPicker(false))}
      />
    </BottomSheet>
  );
}

/* E-03 */
function RolesList({ dir }: { dir: Directory }) {
  const order = ROLE_INFO.map((r) => r.role);
  const roles = [...dir.roles].sort((a, b) => order.indexOf(a) + 100 * Number(order.indexOf(a) < 0) - (order.indexOf(b) + 100 * Number(order.indexOf(b) < 0)));
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.sm, paddingBottom: 32 }}>
      {roles.map((r) => {
        const n = dir.roleCounts?.[r] ?? dir.users.filter((u) => u.role === r).length;
        return (
          <Card key={r} testID={`role-${r}`}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text variant="heading" style={{ flex: 1 }}>
                {roleLabel(r)}
              </Text>
              <Pill label={`${n} user${n === 1 ? "" : "s"}`} palette={pill.grey} />
            </View>
            <Text variant="caption" style={{ marginTop: 4 }}>
              {roleDescription(r)}
            </Text>
            <LinkText label="Show users →" onPress={() => router.setParams({ seg: "users", role: r })} />
          </Card>
        );
      })}
    </ScrollView>
  );
}

/* E-04 + E-13 */
function GrantsList({ dir, now, refreshing, onRefresh }: { dir: Directory; now: Date; refreshing: boolean; onRefresh: () => void }) {
  const [state, setState] = useState<GrantState>("ACTIVE");
  const [revoking, setRevoking] = useState<Grant | null>(null);
  const rows = dir.grants.filter((g) => grantState(g, now) === state);
  const count = (s: GrantState) => dir.grants.filter((g) => grantState(g, now) === s).length;
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        {(["ACTIVE", "EXPIRED", "REVOKED"] as const).map((s) => (
          <Chip
            key={s}
            label={{ ACTIVE: "Active", EXPIRED: "Expired", REVOKED: "Revoked" }[s]}
            count={count(s)}
            selected={state === s}
            onPress={() => setState(s)}
            testID={`grants-${s}`}
          />
        ))}
      </View>
      <FlatList
        data={rows}
        keyExtractor={(g) => g.id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 96, gap: spacing.sm }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary500} />}
        ListEmptyComponent={<EmptyState tone="grey" icon={ShieldCheck} title={`No ${state.toLowerCase()} grants`} />}
        renderItem={({ item: g }) => (
          <Card testID={`grant-${g.id}`}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Avatar name={g.userName} size={36} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text variant="bodyStrong">
                  {actionLabel(g.action)} <Text variant="caption">· {g.departmentName}</Text>
                </Text>
                {g.confidentiality === "L4" ? <ConfidentialityChip level="L4" /> : null}
                <Text variant="caption" numberOfLines={1}>
                  {g.userName} · “{g.reason}”
                </Text>
                <Text variant="caption">
                  By {g.grantedByName} ·{" "}
                  {g.revokedAt
                    ? `revoked ${formatISTDate(g.revokedAt)}`
                    : g.expiresAt
                      ? `${state === "EXPIRED" ? "ended" : "until"} ${formatISTDate(g.expiresAt)}`
                      : "no end date"}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 6 }}>
                <StatusPill status={state} />
                {state === "ACTIVE" && dir.isSuperAdmin ? (
                  <Pressable
                    onPress={() => setRevoking(g)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Revoke ${actionLabel(g.action)} for ${g.userName}`}
                    testID={`revoke-${g.id}`}
                  >
                    <Text variant="captionStrong" color={colors.dangerDark}>
                      Revoke
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </Card>
        )}
      />
      <RevokeSheet grant={revoking} onClose={() => setRevoking(null)} />
    </>
  );
}

/** E-13: names action, department and person; biometric re-check first (OD-02); error stays in the sheet. */
export function RevokeSheet({ grant, onClose }: { grant: Pick<Grant, "id" | "action" | "departmentName" | "userName"> | null; onClose: () => void }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: async () => {
      if (!(await confirmIdentity("Confirm to revoke this permission"))) throw new Error("Not confirmed. Nothing was changed.");
      return usersApi.revoke(grant!.id);
    },
    onSuccess: () => {
      toast.success(`${actionLabel(grant!.action)} on ${grant!.departmentName} revoked`);
      onClose();
      return qc.invalidateQueries({ queryKey: qk.usersAll });
    },
  });
  return (
    <ConfirmSheet
      key={grant?.id ?? "none"}
      visible={!!grant}
      onClose={() => (m.reset(), onClose())}
      onConfirm={() => m.mutate()}
      icon={Ban}
      title="Revoke permission?"
      message={
        grant ? (
          <Text>
            <Text variant="bodyStrong">{grant.userName}</Text> loses <Text variant="bodyStrong">{actionLabel(grant.action)}</Text> on{" "}
            <Text variant="bodyStrong">{grant.departmentName}</Text> straight away. The grant stays in the list as Revoked.
          </Text>
        ) : null
      }
      confirmLabel="Revoke"
      loading={m.isPending}
      error={m.isError ? errorMessage(m.error) : null}
      testID="revoke-sheet"
    />
  );
}
