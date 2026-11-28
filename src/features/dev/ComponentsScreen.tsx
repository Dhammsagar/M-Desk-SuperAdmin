import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AlertTriangle, Ban, ClipboardList, FileText, Plus, ShieldAlert, Users } from "lucide-react-native";
import {
  AlertCard,
  AppBar,
  Avatar,
  Banner,
  BarRow,
  Body,
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfidentialityChip,
  ConfirmSheet,
  DecisionTag,
  Donut,
  EmptyState,
  FAB,
  FilterButton,
  KeyValue,
  KpiTile,
  Legend,
  LineChart,
  ListRow,
  OtpInput,
  PasswordField,
  PinnedBottomAction,
  SampleTag,
  Screen,
  SectionHeader,
  SegmentedControl,
  SeverityPill,
  Skeleton,
  StatTile,
  StatusPill,
  Stepper,
  TabChips,
  Text,
  TextField,
  TileGrid,
  Timeline,
  toast,
  DOC_STATUS_COLORS,
} from "@/components";
import { colors } from "@/theme";

const STATUSES = ["IN_REVIEW", "APPROVED", "DRAFT", "OVERDUE", "PUBLISHED", "ACKNOWLEDGED", "RESOLVED", "SUCCESS", "DENIED", "FAILED", "PENDING"];

/** Hidden developer screen (Step 3): every design-system component from p.04 in one place. */
export default function ComponentsScreen() {
  const [seg, setSeg] = useState<"users" | "roles" | "grants">("users");
  const [tab, setTab] = useState("all");
  const [otp, setOtp] = useState("7104");
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <Screen>
      <AppBar title="Components" subtitle="Design system · p.04" back={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <Body bottomSpace={120}>
        <SectionHeader title="Buttons" caps />
        <Button label="Primary" onPress={() => toast.success("Saved")} />
        <Button label="Secondary" variant="secondary" />
        <Button label="Destructive" variant="destructive" />
        <Button label="Disabled" disabled />
        <Button label="Loading" loading />

        <SectionHeader title="Fields" caps />
        <TextField label="Default" placeholder="Enter value" />
        <TextField label="Focused" defaultValue="Monthly MIS pack" autoFocus={false} />
        <TextField label="Error" defaultValue="OK" error="At least 3 characters" />
        <PasswordField label="Password" defaultValue="secret123" />
        <OtpInput value={otp} onChange={setOtp} />

        <SectionHeader title="Status, severity, confidentiality" caps />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {STATUSES.map((s) => (
            <StatusPill key={s} status={s} />
          ))}
          <SeverityPill level="CRITICAL" />
          <SeverityPill level="HIGH" />
          <SeverityPill level="MEDIUM" />
          <SeverityPill level="LOW" />
          <ConfidentialityChip level="L1" />
          <ConfidentialityChip level="L2" />
          <ConfidentialityChip level="L3" />
          <ConfidentialityChip level="L4" />
          <SampleTag />
          <DecisionTag id="OD-05" />
        </View>

        <SectionHeader title="Segmented control and tab chips" caps />
        <SegmentedControl
          value={seg}
          onChange={setSeg}
          options={[
            { value: "users", label: "Users" },
            { value: "roles", label: "Roles" },
            { value: "grants", label: "Grants" },
          ]}
        />
        <View style={{ marginHorizontal: -16 }}>
          <TabChips
            value={tab}
            onChange={setTab}
            options={[
              { value: "all", label: "All", count: 57 },
              { value: "critical", label: "Critical", count: 2 },
              { value: "resolved", label: "Resolved" },
            ]}
          />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="Critical" selected />
          <Chip label="High" />
          <FilterButton active onPress={() => {}} />
        </View>

        <SectionHeader title="Tiles" caps />
        <TileGrid>
          <KpiTile
            label="Overdue tasks"
            value={14}
            caption="Field Ops carries the most"
            footer="as of 28 Nov · Dept heads · daily"
            icon={ClipboardList}
            tint="red"
            onPress={() => {}}
          />
          <KpiTile label="Headcount" value={168} caption="+4 this month" icon={Users} tint="green" onPress={() => {}} stale />
          <StatTile value={168} label="Users" caption="12 departments" icon={Users} tint="blue" />
          <StatTile value={64} label="Denied" caption="Blocked access" icon={ShieldAlert} tint="red" alarm />
        </TileGrid>
        <AlertCard title="6 failed sign-ins for one account" severity="CRITICAL" status="OPEN" meta="Security · Users · 4 min ago" onPress={() => {}} />
        <Card>
          <BarRow label="Field Operations" value={6} max={6} color={colors.high} />
          <BarRow label="Animal Health" value={3} max={6} color="#0D9488" />
        </Card>

        <SectionHeader title="Charts" caps />
        <Card>
          <LineChart
            labels={["1 Nov", "8 Nov", "15 Nov", "22 Nov", "28"]}
            series={[
              { name: "Documents", values: [120, 180, 230, 320, 412], color: colors.primary700, fill: true },
              { name: "Users", values: [90, 110, 130, 150, 168], color: "#D8A23A" },
            ]}
          />
        </Card>
        <Card style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
          <Donut
            centerValue="412"
            centerLabel="docs"
            slices={[
              { name: "Published", value: 198, color: DOC_STATUS_COLORS.PUBLISHED },
              { name: "Approved", value: 91, color: DOC_STATUS_COLORS.APPROVED },
              { name: "In Review", value: 74, color: DOC_STATUS_COLORS.IN_REVIEW },
              { name: "Draft", value: 49, color: DOC_STATUS_COLORS.DRAFT },
            ]}
          />
          <View style={{ flex: 1 }}>
            <Legend
              items={[
                { name: "Published", value: 198, color: DOC_STATUS_COLORS.PUBLISHED },
                { name: "Draft", value: 49, color: DOC_STATUS_COLORS.DRAFT },
              ]}
            />
          </View>
        </Card>

        <SectionHeader title="Banners" caps />
        <Banner tone="info">Banner: info</Banner>
        <Banner tone="amber">Banner: amber</Banner>
        <Banner tone="red">Banner: red</Banner>
        <Banner tone="green">Banner: green</Banner>
        <Banner tone="grey">Banner: grey</Banner>

        <SectionHeader title="Lists, avatars, progress" caps />
        <Card padded={false}>
          <ListRow
            title="Procurement SOP v3"
            subtitle="Procurement & Vendor · 27 Nov"
            left={<Avatar name="Sasmita Rout" />}
            right={<StatusPill status="IN_REVIEW" />}
            onPress={() => {}}
          />
          <ListRow title="Travel Policy v2.0" subtitle="HR & Administration" left={<FileText size={20} color={colors.primary700} />} onPress={() => {}} last />
        </Card>
        <Card>
          <KeyValue label="Type" value="Security" />
          <KeyValue label="Assignee" value="Not assigned" last />
        </Card>
        <Card>
          <Stepper steps={["Open", "Acknowledged", "Resolved"]} step={2} />
        </Card>
        <Card>
          <Timeline
            items={[
              { title: "Manager approved", caption: "26 Nov", state: "done" },
              { title: "Waiting on you", caption: "since 27 Nov", state: "current" },
              { title: "Done", state: "todo" },
            ]}
          />
        </Card>
        <Card>
          <Skeleton width="70%" />
          <Skeleton width="40%" height={12} style={{ marginTop: 8 }} />
        </Card>
        <EmptyState title="No critical alerts" message="Nothing needs attention right now. Last checked 9:41 AM." />

        <SectionHeader title="Sheets and toast" caps />
        <Button label="Open bottom sheet" variant="secondary" onPress={() => setSheet(true)} />
        <Button label="Open confirm sheet" variant="secondary" icon={AlertTriangle} onPress={() => setConfirm(true)} />
        <Button
          label="Show toast"
          variant="secondary"
          onPress={() => toast.success("Invite emailed to bijay.sahoo@…", { label: "Add department", onPress: () => {} })}
        />
        <Text variant="caption">FAB and pinned bottom action are shown on this screen.</Text>
      </Body>
      <FAB label="Add user" icon={Plus} onPress={() => toast.info("FAB tapped")} />
      <PinnedBottomAction>
        <Button label="Return" variant="secondary" style={{ flex: 1 }} />
        <Button label="Reject" variant="destructive" style={{ flex: 1 }} />
        <Button label="Approve" style={{ flex: 1 }} />
      </PinnedBottomAction>
      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Filter alerts"
        footer={<Button label="Apply" onPress={() => setSheet(false)} style={{ flex: 1 }} />}
      >
        <Text>Sheet content</Text>
      </BottomSheet>
      <ConfirmSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => setConfirm(false)}
        icon={Ban}
        title="Revoke permission?"
        message={
          <Text>
            <Text variant="bodyStrong">Priyanka Jena</Text> loses <Text variant="bodyStrong">View</Text> on <Text variant="bodyStrong">Finance & Accounts</Text>{" "}
            straight away.
          </Text>
        }
        confirmLabel="Revoke"
        error="Example server error shown inside the sheet."
      />
    </Screen>
  );
}
