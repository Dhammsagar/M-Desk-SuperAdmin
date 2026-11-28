import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { History, Lock } from "lucide-react-native";
import { AppBar, Body, Card, EmptyState, KeyValue, Screen, StatusPill, Text } from "@/components";
import { colors, radius, spacing } from "@/theme";
import { formatISTFull } from "@/utils/format";
import { humanize } from "@/utils/text";
import { prettyDetail, recallEvent, who } from "./common";

const asObj = (d: unknown): Record<string, unknown> => (d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {});

/**
 * H-03: time in IST to the second, outcome, who (or System), action, resource, department, IP, device,
 * and the additional details the server stored. An alert reference opens the alert (D-03).
 * Audit entries can't be edited or deleted: there is no such API and no such button.
 */
export default function AuditEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = recallEvent(id);
  if (!e)
    return (
      <Screen>
        <AppBar title="Audit entry" back />
        <EmptyState
          tone="grey"
          icon={History}
          title="Open this entry from the list"
          message="Entries open from the Audit Logs list (there's no single-entry link yet)."
        />
      </Screen>
    );
  const d = asObj(e.detail);
  const json = prettyDetail(e.detail);
  const alertId = e.targetType === "Alert" ? e.targetId : null;
  const device = typeof d.userAgent === "string" ? d.userAgent : typeof d.device === "string" ? d.device : null;
  const section =
    e.targetType === "Session" || e.action.startsWith("PASSWORD_")
      ? "Login history"
      : e.outcome !== "SUCCESS"
        ? "Security"
        : !e.actorId && !e.actorEmail
          ? "System events"
          : "User activity";

  return (
    <Screen>
      <AppBar title={humanize(e.action)} subtitle={formatISTFull(e.createdAt)} back />
      <Body>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <StatusPill status={e.outcome} />
          <Text variant="captionStrong" color={colors.muted}>
            {section}
          </Text>
        </View>
        <Card>
          <KeyValue label="Who" value={who(e)} />
          {e.actor?.email ? <KeyValue label="Email" value={e.actor.email} /> : null}
          <KeyValue label="Action" value={humanize(e.action)} />
          <KeyValue label="Resource" value={e.targetId ? `${e.targetType} · ${e.targetId.slice(-8)}` : e.targetType} />
          <KeyValue label="Department" value={e.department?.name ?? "—"} />
          <KeyValue label="IP address" value={typeof d.ip === "string" ? d.ip : "—"} />
          <KeyValue label="Device" value={device ?? "—"} last={!alertId} />
          {alertId ? <KeyValue label="Alert" value="Open the alert →" onPress={() => router.push(`/alerts/${alertId}`)} last /> : null}
        </Card>
        {json ? (
          <>
            <Text variant="overline">ADDITIONAL DETAILS</Text>
            <ScrollView
              horizontal
              style={{ backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}
              contentContainerStyle={{ padding: spacing.md }}
            >
              <Text variant="mono">{json}</Text>
            </ScrollView>
          </>
        ) : null}
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", padding: spacing.md, backgroundColor: colors.greyBg, borderRadius: radius.md }}>
          <Lock size={14} color={colors.muted} />
          <Text variant="caption">Audit entries can’t be edited or deleted.</Text>
        </View>
      </Body>
    </Screen>
  );
}
