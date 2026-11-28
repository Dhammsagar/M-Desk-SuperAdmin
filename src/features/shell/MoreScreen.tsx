import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, ChevronRight, FileText, History, ListChecks, SlidersHorizontal } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { qk, workflowsApi } from "@/api";
import { AppBar, Avatar, Body, Card, CountBadge, IconTile, ListRow, Screen, SectionHeader, Text } from "@/components";
import { useSession } from "@/store/session";
import { colors, spacing } from "@/theme";
import { roleLabel } from "@/utils/text";

/** B-08: profile card, then the web sidebar's groups in the same order. Tab sections aren't repeated. */
export default function MoreScreen() {
  const user = useSession((s) => s.user);
  const deptCount = useSession((s) => s.departments.length);
  const desk = useQuery({ queryKey: qk.desk, queryFn: workflowsApi.desk });
  const waiting = desk.data?.awaitingMine.length ?? 0;

  return (
    <Screen>
      <AppBar title="More" topLevel />
      <Body>
        <Pressable onPress={() => router.push("/account")} accessibilityRole="button" accessibilityLabel="My account and app settings" testID="more-profile">
          <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar name={user?.name ?? "?"} size={44} color={colors.info} />
            <View style={{ flex: 1 }}>
              <Text variant="heading">{user?.name}</Text>
              <Text variant="caption">{user ? roleLabel(user.role) : ""} · My account & app settings</Text>
            </View>
            <ChevronRight size={18} color={colors.subtle} />
          </Card>
        </Pressable>

        <SectionHeader title="Services" caps />
        <Card padded={false}>
          <ListRow
            title="Documents"
            subtitle="Register, upload, versions"
            left={<IconTile icon={FileText} />}
            onPress={() => router.push("/documents")}
            testID="more-documents"
          />
          <ListRow
            title="Workflows & Approvals"
            subtitle="Decide, follow and raise requests"
            left={<IconTile icon={ListChecks} />}
            right={waiting > 0 ? <CountBadge value={waiting} tone="amber" /> : undefined}
            onPress={() => router.push("/workflows")}
            testID="more-workflows"
            last
          />
        </Card>

        <SectionHeader title="Oversight & administration" caps />
        <Card padded={false}>
          <ListRow
            title="Audit Logs"
            subtitle="Append-only record"
            left={<IconTile icon={History} />}
            onPress={() => router.push("/audit")}
            testID="more-audit"
          />
          <ListRow
            title="Departments & workspaces"
            subtitle={`${deptCount} departments`}
            left={<IconTile icon={Building2} />}
            onPress={() => router.push("/departments")}
            testID="more-departments"
          />
          <ListRow
            title="Settings"
            subtitle="Email & communication"
            left={<IconTile icon={SlidersHorizontal} />}
            onPress={() => router.push("/settings")}
            testID="more-settings"
            last
          />
        </Card>
      </Body>
    </Screen>
  );
}
