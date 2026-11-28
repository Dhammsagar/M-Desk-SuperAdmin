import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, KeyRound, Lock } from "lucide-react-native";
import { errorMessage, qk, usersApi } from "@/api";
import {
  AppBar,
  Avatar,
  Banner,
  Body,
  Button,
  Chip,
  DecisionTag,
  ErrorState,
  OptionSheet,
  PinnedBottomAction,
  Screen,
  SelectField,
  SkeletonList,
  Text,
  TextField,
  toast,
} from "@/components";
import type { Action } from "@/types/api";
import { colors, fonts, radius, spacing } from "@/theme";
import { formatISTDate, istDayKey } from "@/utils/format";
import { ACTION_INFO, actionLabel, roleLabel } from "@/utils/text";
import { canOfferL4, expiryInstant, grantErrors, type GrantDraft } from "./rules";

const QUICK_EXPIRY = [
  { label: "No end date", days: null },
  { label: "1 month", days: 30 },
  { label: "3 months", days: 90 },
  { label: "End of year", days: -1 },
] as const;

/**
 * E-11 Grant permission (user, department, one action as cards; All access = View, Upload, Edit,
 * Approve and Export) → E-12 reason (required), expiry (optional) and, only for View and only for the
 * Super Admin, the red "Confidential (L4)" tick. The grant records grantor, reason and end date.
 */
export default function GrantScreen() {
  const params = useLocalSearchParams<{ userId?: string }>();
  const qc = useQueryClient();
  const dir = useQuery({ queryKey: qk.directory, queryFn: usersApi.directory });
  const [userId, setUserId] = useState<string | null>(params.userId ?? null);
  const [step, setStep] = useState<1 | 2>(1);
  const [picker, setPicker] = useState<null | "user" | "dept">(null);
  const [touched, setTouched] = useState(false);
  const [draft, setDraft] = useState<GrantDraft>({ departmentId: null, action: null, reason: "", expiresOn: null, namedL4: false });
  const [today] = useState(() => istDayKey(Date.now()));
  const d = dir.data;
  const viewerIsSA = !!d?.isSuperAdmin;
  const errors = grantErrors(draft, viewerIsSA, today);
  const user = d?.users.find((u) => u.id === userId);
  const dept = d?.departments.find((x) => x.id === draft.departmentId);
  const set = (p: Partial<GrantDraft>) => setDraft((x) => ({ ...x, ...p, ...(p.action && p.action !== "VIEW" ? { namedL4: false } : {}) }));

  const m = useMutation({
    mutationFn: () =>
      usersApi.grant({
        userId: userId!,
        departmentId: draft.departmentId!,
        action: draft.action as Action | "ALL",
        reason: draft.reason.trim(),
        ...(draft.expiresOn ? { expiresAt: expiryInstant(draft.expiresOn) } : {}),
        ...(draft.namedL4 ? { namedL4: true } : {}),
      }),
    onSuccess: () => {
      toast.success(`${actionLabel(draft.action!)} on ${dept?.name} granted to ${user?.name}`);
      void qc.invalidateQueries({ queryKey: qk.usersAll });
      router.back();
    },
  });

  if (dir.isLoading)
    return (
      <Screen>
        <AppBar title="Grant permission" close={() => router.back()} />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (!d)
    return (
      <Screen>
        <AppBar title="Grant permission" close={() => router.back()} />
        <ErrorState message={errorMessage(dir.error)} onRetry={() => void dir.refetch()} />
      </Screen>
    );

  const quick = (days: number | null) => {
    if (days === null) return set({ expiresOn: null });
    if (days === -1) return set({ expiresOn: `${today.slice(0, 4)}-12-31` });
    set({ expiresOn: istDayKey(new Date(`${today}T12:00:00+05:30`).getTime() + days * 86_400_000) });
  };

  return (
    <Screen>
      <AppBar
        title="Grant permission"
        subtitle={step === 1 ? (user ? `For ${user.name}` : "Choose a person") : `${actionLabel(draft.action ?? "")} · ${dept?.name ?? ""}`}
        close={() => router.back()}
        back={step === 2 ? () => setStep(1) : undefined}
      />
      <Body>
        {step === 1 ? (
          <>
            {!params.userId ? (
              <SelectField label="Person" required value={user ? `${user.name} · ${roleLabel(user.role)}` : null} onPress={() => setPicker("user")} />
            ) : null}
            <SelectField label="Department" required value={dept?.name} onPress={() => setPicker("dept")} error={touched ? errors.departmentId : null} />
            <Text variant="captionStrong" color={colors.ink2}>
              Permission <Text style={{ color: colors.danger }}>*</Text>
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {ACTION_INFO.map((a) => (
                <ActionCard
                  key={a.action}
                  label={a.label}
                  description={a.description}
                  on={draft.action === a.action}
                  wide={a.action === "ALL"}
                  onPress={() => set({ action: a.action })}
                />
              ))}
            </View>
            {touched && errors.action ? (
              <Text variant="caption" color={colors.danger}>
                {errors.action}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            {canOfferL4(draft.action, viewerIsSA) ? (
              <Pressable
                onPress={() => set({ namedL4: !draft.namedL4 })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: draft.namedL4 }}
                testID="l4-tick"
                style={{
                  flexDirection: "row",
                  gap: 10,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.dangerBorder,
                  backgroundColor: colors.dangerBg,
                }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 4,
                    borderWidth: 2,
                    borderColor: colors.dangerDark,
                    backgroundColor: draft.namedL4 ? colors.dangerDark : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {draft.namedL4 ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" color={colors.dangerDark}>
                    <Lock size={12} color={colors.dangerDark} /> Can also open Confidential documents
                  </Text>
                  <Text variant="caption" color={colors.dangerDark}>
                    Only tick this when the person must read Confidential (L4) files.
                  </Text>
                </View>
              </Pressable>
            ) : null}
            {m.isError ? (
              <Banner tone="red" testID="grant-error">
                {errorMessage(m.error)}
              </Banner>
            ) : null}
            <TextField
              label="Reason"
              required
              value={draft.reason}
              onChangeText={(t) => set({ reason: t })}
              error={touched ? errors.reason : null}
              placeholder="e.g. Monthly MIS pack for the board"
              testID="grant-reason"
            />
            <Text variant="captionStrong" color={colors.ink2}>
              Expires (optional)
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {QUICK_EXPIRY.map((x) => (
                <Chip key={x.label} label={x.label} selected={x.days === null ? !draft.expiresOn : false} onPress={() => quick(x.days)} />
              ))}
            </View>
            <TextField
              label="End date (YYYY-MM-DD)"
              value={draft.expiresOn ?? ""}
              onChangeText={(t) => set({ expiresOn: t.trim() || null })}
              placeholder={`${today.slice(0, 4)}-12-31`}
              keyboardType="numbers-and-punctuation"
              helper={
                draft.expiresOn && !errors.expiresOn
                  ? `Works until the end of ${formatISTDate(`${draft.expiresOn}T12:00:00+05:30`)}; stops the day after.`
                  : undefined
              }
              error={errors.expiresOn ?? null}
              testID="grant-expiry"
            />
            <Banner tone="amber">
              <View style={{ gap: 4 }}>
                <Text variant="caption" color={colors.pending}>
                  Admins can only give what they hold themselves. Which Admin permissions can be passed on:
                </Text>
                <DecisionTag id="OD-04" />
              </View>
            </Banner>
          </>
        )}
      </Body>
      <PinnedBottomAction>
        {step === 1 ? (
          <Button
            label="Continue"
            icon={ArrowRight}
            onPress={() => (setTouched(true), userId && !errors.departmentId && !errors.action && (setTouched(false), setStep(2)))}
            disabled={!userId}
            style={{ flex: 1 }}
            testID="grant-continue"
          />
        ) : (
          <Button
            label="Grant permission"
            icon={KeyRound}
            onPress={() => (setTouched(true), Object.keys(errors).length === 0 && m.mutate())}
            loading={m.isPending}
            style={{ flex: 1 }}
            testID="grant-submit"
          />
        )}
      </PinnedBottomAction>
      <OptionSheet
        visible={picker === "user"}
        onClose={() => setPicker(null)}
        title="Grant to"
        searchable
        value={userId}
        options={d.users
          .filter((u) => u.status === "ACTIVE" && u.role !== "SUPER_ADMIN" && u.id !== d.currentUserId)
          .map((u) => ({ value: u.id, label: u.name, description: `${roleLabel(u.role)} · ${u.email}`, left: <Avatar name={u.name} size={32} /> }))}
        onSelect={(v) => (setUserId(v), setPicker(null))}
      />
      <OptionSheet
        visible={picker === "dept"}
        onClose={() => setPicker(null)}
        title="Department"
        searchable
        value={draft.departmentId}
        options={d.departments.map((x) => ({ value: x.id, label: `${x.number} · ${x.name}` }))}
        onSelect={(v) => (set({ departmentId: v }), setPicker(null))}
      />
    </Screen>
  );
}

function ActionCard({ label, description, on, wide, onPress }: { label: string; description: string; on: boolean; wide?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      testID={`action-${label.replace(/\s+/g, "-").toLowerCase()}`}
      style={{
        flexBasis: wide ? "100%" : "47%",
        flexGrow: 1,
        minHeight: 64,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: on ? colors.primary500 : colors.border,
        backgroundColor: on ? colors.primary50 : colors.surface,
        padding: spacing.md,
        flexDirection: "row",
        gap: 8,
      }}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          borderWidth: 2,
          borderColor: on ? colors.primary500 : colors.borderStrong,
          alignItems: "center",
          justifyContent: "center",
          marginTop: 2,
        }}
      >
        {on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary500 }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: colors.ink }}>{label}</Text>
        <Text style={{ fontSize: 11, color: colors.muted, fontFamily: fonts.regular }}>{description}</Text>
      </View>
    </Pressable>
  );
}
