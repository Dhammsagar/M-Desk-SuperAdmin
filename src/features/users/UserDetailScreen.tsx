import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Building2, KeyRound, Mail, Plus, ShieldCheck, Trash2, TriangleAlert, UserCog, UserRound, X } from "lucide-react-native";
import { errorMessage, qk, toApiError, usersApi } from "@/api";
import {
  AppBar,
  AuditedNote,
  Avatar,
  Banner,
  Body,
  BottomSheet,
  Button,
  Card,
  ConfidentialityChip,
  ConfirmSheet,
  DecisionTag,
  EmptyState,
  ErrorState,
  KeyValue,
  OptionSheet,
  Pill,
  Screen,
  SkeletonList,
  StatusPill,
  Text,
  TextField,
  toast,
} from "@/components";
import { confirmIdentity } from "@/features/auth/controller";
import type { Directory, User } from "@/types/api";
import { colors, pill, spacing } from "@/theme";
import { formatISTDate } from "@/utils/format";
import { actionLabel, roleDescription, roleLabel, ROLE_INFO } from "@/utils/text";
import { grantState, historyText } from "./rules";
import { RevokeSheet } from "./UsersScreen";

type Sheet = null | "name" | "role" | "dept" | "disable" | "enable" | "delete" | "refused" | { removeMembership: { id: string; departmentName: string } };

/**
 * E-05 profile & departments · E-06 permissions & account · E-07 change role · E-08 add to department ·
 * E-13 revoke · E-14 disable · E-15 delete refused (has history) · E-16 own account (no account actions).
 * Every change is a server call with an audit row. 409 → reload the user and say so.
 */
export default function UserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [revoke, setRevoke] = useState<Directory["grants"][number] | null>(null);
  const q = useQuery({ queryKey: qk.directory, queryFn: usersApi.directory });
  const d = q.data;
  const user = d?.users.find((u) => u.id === id);

  if (q.isLoading)
    return (
      <Screen>
        <AppBar title="User" back />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (q.isError || !d)
    return (
      <Screen>
        <AppBar title="User" back />
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  if (!user)
    return (
      <Screen>
        <AppBar title="User" back />
        <EmptyState tone="grey" icon={UserRound} title="User not found" message="The account may have been deleted." />
      </Screen>
    );

  const self = user.id === d.currentUserId;
  const superAdmin = user.role === "SUPER_ADMIN";
  const canEdit = d.isSuperAdmin;
  const now = new Date(q.dataUpdatedAt);
  const grants = d.grants.filter((g) => g.userId === user.id && grantState(g, now) === "ACTIVE");
  const close = () => setSheet(null);
  const changed = (msg: string) => {
    toast.success(msg);
    setSheet(null);
    return qc.invalidateQueries({ queryKey: qk.usersAll });
  };

  return (
    <Screen>
      <AppBar title="User" back />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
          <Avatar name={user.name} size={56} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="title">{user.name}</Text>
            <Text variant="caption">{user.email}</Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <StatusPill status={user.invitePending ? "INVITE_PENDING" : user.status} />
              <Pill label={roleLabel(user.role)} palette={superAdmin ? pill.dark : pill.grey} />
            </View>
          </View>
        </View>

        {/* E-05 Profile & role */}
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <UserCog size={16} color={colors.primary700} />
            <Text variant="heading" style={{ flex: 1 }}>
              Profile & role
            </Text>
            {canEdit ? (
              <Pressable onPress={() => setSheet("name")} hitSlop={10} testID="edit-profile">
                <Text variant="captionStrong" color={colors.primary700}>
                  Edit
                </Text>
              </Pressable>
            ) : null}
          </View>
          <KeyValue label="Name" value={user.name} />
          <KeyValue label="Role" value={roleLabel(user.role)} onPress={canEdit && !self ? () => setSheet("role") : undefined} />
          <KeyValue label="Added" value={formatISTDate(user.createdAt)} last />
        </Card>

        {/* E-05 Departments */}
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <Building2 size={16} color={colors.primary700} />
            <Text variant="heading" style={{ flex: 1 }}>
              Departments
            </Text>
            <Pill label={String(user.memberships.length)} palette={pill.grey} />
          </View>
          {user.memberships.length === 0 ? <Text variant="caption">Not in any department yet.</Text> : null}
          {user.memberships.map((m) => (
            <View key={m.id} style={{ flexDirection: "row", alignItems: "center", minHeight: 44, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.info, marginRight: 10 }} />
              <Text style={{ flex: 1 }}>{m.departmentName}</Text>
              {canEdit ? (
                <Pressable
                  onPress={() => setSheet({ removeMembership: { id: m.id, departmentName: m.departmentName } })}
                  hitSlop={12}
                  accessibilityLabel={`Remove from ${m.departmentName}`}
                  testID={`remove-membership-${m.id}`}
                >
                  <X size={18} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
          ))}
          {canEdit ? (
            <Button
              label="Add to department"
              icon={Plus}
              variant="ghost"
              compact
              onPress={() => setSheet("dept")}
              style={{ alignSelf: "flex-start", marginTop: 4 }}
              testID="add-to-department"
            />
          ) : null}
        </Card>

        {/* E-06 / E-16 Permissions */}
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <ShieldCheck size={16} color={colors.primary700} />
            <Text variant="heading">Permissions</Text>
          </View>
          {superAdmin ? (
            <Text variant="caption" testID="sa-all-permissions">
              Super Admins already have every permission in every department.
            </Text>
          ) : (
            <>
              {grants.length === 0 ? <Text variant="caption">No extra permissions. Department membership gives department-level access (L2).</Text> : null}
              {grants.map((g) => (
                <View
                  key={g.id}
                  style={{ flexDirection: "row", alignItems: "center", minHeight: 52, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8 }}
                >
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">
                      {actionLabel(g.action)} <Text variant="caption">· {g.departmentName}</Text>
                    </Text>
                    <Text variant="caption">{g.expiresAt ? `Until ${formatISTDate(g.expiresAt)}` : "No end date"}</Text>
                  </View>
                  {g.confidentiality === "L4" ? <ConfidentialityChip level="L4" short /> : null}
                  {canEdit ? (
                    <Pressable onPress={() => setRevoke(g)} hitSlop={10} testID={`revoke-${g.id}`}>
                      <Text variant="captionStrong" color={colors.dangerDark}>
                        Revoke
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
              {canEdit && !self ? (
                <Button
                  label="Grant permission"
                  icon={KeyRound}
                  variant="secondary"
                  onPress={() => router.push({ pathname: "/users/grant", params: { userId: user.id } })}
                  style={{ marginTop: 8 }}
                  testID="grant-permission"
                />
              ) : null}
            </>
          )}
        </Card>

        {/* E-06 / E-16 Account */}
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <TriangleAlert size={16} color={colors.primary700} />
            <Text variant="heading">Account</Text>
          </View>
          {self ? (
            <View style={{ gap: 6 }} testID="own-account">
              <Text variant="caption">You can’t disable or delete your own account. Another Super Admin must do it.</Text>
              <DecisionTag id="OD-03" />
            </View>
          ) : canEdit ? (
            <View style={{ gap: spacing.sm }}>
              {user.invitePending && user.status === "ACTIVE" ? <ResendInvite user={user} /> : null}
              {user.status === "ACTIVE" ? (
                <Button label="Disable account" icon={Ban} variant="secondary" onPress={() => setSheet("disable")} testID="disable-account" />
              ) : (
                <Button label="Enable account" icon={UserCog} variant="secondary" onPress={() => setSheet("enable")} testID="enable-account" />
              )}
              <Button label="Delete user" icon={Trash2} variant="destructive" onPress={() => setSheet("delete")} testID="delete-user" />
            </View>
          ) : (
            <Text variant="caption">Only the Super Admin can change accounts.</Text>
          )}
        </Card>
        <AuditedNote text="Every change here is recorded in the audit log" />
      </Body>

      <NameSheet key={`n-${sheet}`} visible={sheet === "name"} user={user} onClose={close} onDone={() => changed("Profile saved")} />
      <RoleSheet
        key={`r-${sheet}`}
        visible={sheet === "role"}
        user={user}
        roles={d.roles}
        onClose={close}
        onDone={(r) => changed(`Role changed to ${roleLabel(r)}`)}
      />
      <DepartmentSheet key={`d-${sheet}`} visible={sheet === "dept"} user={user} dir={d} onClose={close} onDone={(n) => changed(`Added to ${n}`)} />
      <AccountSheets sheet={sheet} user={user} onClose={close} setSheet={setSheet} onDone={changed} />
      <RevokeSheet grant={revoke ? { ...revoke, userName: user.name } : null} onClose={() => setRevoke(null)} />
    </Screen>
  );
}

function ResendInvite({ user }: { user: User }) {
  const m = useMutation({
    mutationFn: () => usersApi.resendInvite(user.id),
    onSuccess: () => toast.success(`A new setup link was emailed to ${user.email}`),
    onError: (e) => toast.error(errorMessage(e)),
  });
  return <Button label="Resend invite" icon={Mail} variant="secondary" loading={m.isPending} onPress={() => m.mutate()} testID="resend-invite" />;
}

/** Shared "mutation in a sheet" behaviour: server error in red inside the sheet; 409 reloads. */
function useSheetMutation<T>(fn: (v: T) => Promise<unknown>, onDone: (v: T) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_r, v) => onDone(v),
    onError: (e) => {
      if (toApiError(e).status === 409 && toApiError(e).code === "CONFLICT") void qc.invalidateQueries({ queryKey: qk.usersAll });
    },
  });
}

function NameSheet({ visible, user, onClose, onDone }: { visible: boolean; user: User; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(user.name);
  const m = useSheetMutation((n: string) => usersApi.update({ userId: user.id, name: n }), onDone);
  const valid = name.trim().length > 0 && name.trim().length <= 120;
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Edit profile"
      subtitle={user.email}
      footer={
        <Button
          label="Save"
          onPress={() => m.mutate(name.trim())}
          disabled={!valid || name.trim() === user.name}
          loading={m.isPending}
          style={{ flex: 1 }}
          testID="save-name"
        />
      }
    >
      {m.isError ? <Banner tone="red">{errorMessage(m.error)}</Banner> : null}
      <TextField label="Full name" required value={name} onChangeText={setName} error={valid ? null : "Name is required"} />
      <Text variant="caption">The email can’t be changed here. Departments and role have their own controls.</Text>
    </BottomSheet>
  );
}

/** E-07: roles with descriptions, most access first. HR & Administration brings HR access with it (server). */
function RoleSheet({
  visible,
  user,
  roles,
  onClose,
  onDone,
}: {
  visible: boolean;
  user: User;
  roles: string[];
  onClose: () => void;
  onDone: (r: string) => void;
}) {
  const m = useSheetMutation((r: string) => usersApi.update({ userId: user.id, roleName: r }), onDone);
  const order = ROLE_INFO.map((r) => r.role);
  const options = roles
    .filter((r) => order.includes(r))
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .map((r) => ({ value: r, label: roleLabel(r), description: roleDescription(r) }));
  return (
    <>
      <OptionSheet
        visible={visible && !m.isError}
        onClose={onClose}
        title="Change role"
        subtitle={user.name}
        options={options}
        value={user.role}
        onSelect={(r) => r !== user.role && m.mutate(r)}
        confirmLabel={(o) => (m.isPending ? "Saving…" : o ? `Save role · ${o.label}` : "Save role")}
      />
      <ConfirmSheet
        visible={visible && m.isError}
        onClose={() => (m.reset(), onClose())}
        onConfirm={() => m.reset()}
        title="Role not changed"
        message={errorMessage(m.error)}
        confirmLabel="Try again"
        tone="primary"
        audited={false}
      />
    </>
  );
}

/** E-08: departments the user isn't in yet. Membership alone gives department-level access (L2). */
function DepartmentSheet({
  visible,
  user,
  dir,
  onClose,
  onDone,
}: {
  visible: boolean;
  user: User;
  dir: Directory;
  onClose: () => void;
  onDone: (name: string) => void;
}) {
  const member = new Set(user.memberships.map((m) => m.departmentId));
  const options = dir.departments
    .filter((x) => !member.has(x.id))
    .map((x) => ({
      value: x.id,
      label: x.name,
      left: (
        <Text variant="captionStrong" style={{ width: 22 }}>
          {x.number}
        </Text>
      ),
    }));
  const m = useSheetMutation(
    (deptId: string) => usersApi.addMembership(user.id, deptId),
    (deptId) => onDone(dir.departments.find((x) => x.id === deptId)?.name ?? "department"),
  );
  return (
    <>
      <OptionSheet
        visible={visible && !m.isError}
        onClose={onClose}
        title="Add to department"
        subtitle={user.name}
        searchable
        options={options}
        onSelect={(v) => m.mutate(v)}
        confirmLabel={(o) => (m.isPending ? "Adding…" : o ? `Add to ${o.label}` : "Choose a department")}
      />
      <ConfirmSheet
        visible={visible && m.isError}
        onClose={() => (m.reset(), onClose())}
        onConfirm={() => m.reset()}
        title="Not added"
        message={errorMessage(m.error)}
        confirmLabel="Try again"
        tone="primary"
        audited={false}
      />
    </>
  );
}

/** E-14 disable / enable, E-15 delete (refused with history → Disable instead), remove membership. */
function AccountSheets({
  sheet,
  user,
  onClose,
  setSheet,
  onDone,
}: {
  sheet: Sheet;
  user: User;
  onClose: () => void;
  setSheet: (s: Sheet) => void;
  onDone: (msg: string) => void;
}) {
  const bio = async (reason: string) => {
    if (!(await confirmIdentity(reason))) throw new Error("Not confirmed. Nothing was changed.");
  };
  // E-15: what history blocks the delete (GET /api/users/:id), loaded when the refusal is shown.
  const detail = useQuery({ queryKey: qk.user(user.id), queryFn: () => usersApi.detail(user.id), enabled: sheet === "refused" });
  const history = detail.data ? historyText(detail.data.history) : null;
  const disable = useMutation({
    mutationFn: async () => (await bio("Confirm to disable this account"), usersApi.update({ userId: user.id, status: "DISABLED" })),
    onSuccess: () => onDone(`${user.name} is disabled and signed out everywhere`),
  });
  const enable = useMutation({
    mutationFn: () => usersApi.update({ userId: user.id, status: "ACTIVE" }),
    onSuccess: () => onDone(`${user.name} can sign in again`),
  });
  const del = useMutation({
    mutationFn: async () => (await bio("Confirm to delete this user"), usersApi.remove(user.id)),
    onSuccess: () => {
      onDone(`${user.name} was deleted`);
      router.back();
    },
    onError: (e) => {
      if (toApiError(e).code === "HAS_HISTORY") setSheet("refused");
    },
  });
  const membership = typeof sheet === "object" && sheet ? sheet.removeMembership : null;
  const removeM = useMutation({
    mutationFn: () => usersApi.removeMembership(membership!.id),
    onSuccess: () => onDone(`Removed from ${membership!.departmentName}`),
  });

  return (
    <>
      <ConfirmSheet
        visible={sheet === "disable"}
        onClose={() => (disable.reset(), onClose())}
        onConfirm={() => disable.mutate()}
        icon={Ban}
        tone="destructive"
        title="Disable account?"
        message={
          <Text>
            <Text variant="bodyStrong">{user.name}</Text> is signed out everywhere and can’t sign in until the account is enabled again. Their records and
            permissions stay as they are.
          </Text>
        }
        confirmLabel="Disable account"
        loading={disable.isPending}
        error={disable.isError ? errorMessage(disable.error) : null}
        testID="disable-sheet"
      />
      <ConfirmSheet
        visible={sheet === "enable"}
        onClose={() => (enable.reset(), onClose())}
        onConfirm={() => enable.mutate()}
        icon={UserCog}
        tone="primary"
        title="Enable account?"
        message={`${user.name} can sign in again with their existing password.`}
        confirmLabel="Enable account"
        loading={enable.isPending}
        error={enable.isError ? errorMessage(enable.error) : null}
      />
      <ConfirmSheet
        visible={sheet === "delete"}
        onClose={() => (del.reset(), onClose())}
        onConfirm={() => del.mutate()}
        icon={Trash2}
        title="Delete user?"
        message={
          <Text>
            <Text variant="bodyStrong">{user.name}</Text> is removed permanently. Delete is only for accounts added by mistake; an account with any history
            can’t be deleted.
          </Text>
        }
        confirmLabel="Delete user"
        loading={del.isPending}
        error={del.isError && toApiError(del.error).code !== "HAS_HISTORY" ? errorMessage(del.error) : null}
        testID="delete-sheet"
      />
      <ConfirmSheet
        visible={sheet === "refused"}
        onClose={onClose}
        onConfirm={() => (del.reset(), setSheet("disable"))}
        icon={Trash2}
        tone="primary"
        title="This user can’t be deleted"
        message={
          <Text>
            <Text variant="bodyStrong">{user.name}</Text> has history in M-DESK ({history ?? "documents, tasks, grants or audit entries"}). Delete is only for
            accounts added by mistake. Disable it instead so the records stay intact.
          </Text>
        }
        cancelLabel="Close"
        confirmLabel="Disable instead"
        testID="delete-refused"
      />
      <ConfirmSheet
        visible={!!membership}
        onClose={() => (removeM.reset(), onClose())}
        onConfirm={() => removeM.mutate()}
        icon={Building2}
        title="Remove from department?"
        message={membership ? `${user.name} loses access to ${membership.departmentName}'s department-level (L2) records at their next request.` : ""}
        confirmLabel="Remove"
        loading={removeM.isPending}
        error={removeM.isError ? errorMessage(removeM.error) : null}
      />
    </>
  );
}
