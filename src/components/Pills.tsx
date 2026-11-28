import { Pressable, StyleSheet, View } from "react-native";
import { Lock } from "lucide-react-native";
import { colors, confidentiality, fonts, pill, radius, severity, type ConfidentialityKey, type Palette, type SeverityKey } from "@/theme";
import { Text } from "./Text";

export function Pill({ label, palette, icon, testID }: { label: string; palette: Palette; icon?: "lock"; testID?: string }) {
  return (
    <View testID={testID} style={[styles.pill, { backgroundColor: palette.bg }]}>
      {icon === "lock" ? <Lock size={11} color={palette.fg} strokeWidth={2.5} /> : null}
      <Text style={[styles.pillText, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Every status word the app shows, mapped to its label and colour (p.04). Unknown → grey, prettified. */
const STATUS: Record<string, { label: string; palette: Palette }> = {
  // documents
  DRAFT: { label: "Draft", palette: pill.grey },
  IN_REVIEW: { label: "In Review", palette: pill.blue },
  APPROVED: { label: "Approved", palette: pill.green },
  CHANGES_REQUESTED: { label: "Changes requested", palette: pill.amber },
  PUBLISHED: { label: "Published", palette: pill.green },
  REVISED: { label: "Revised", palette: pill.violet },
  ARCHIVED: { label: "Archived", palette: pill.grey },
  // workflows
  IN_PROGRESS: { label: "In Review", palette: pill.blue },
  REVISION_REQUESTED: { label: "Returned", palette: pill.amber },
  RETURNED: { label: "Returned", palette: pill.amber },
  COMPLETED: { label: "Completed", palette: pill.green },
  CANCELLED: { label: "Cancelled", palette: pill.grey },
  REJECTED: { label: "Rejected", palette: pill.red },
  PENDING: { label: "Pending", palette: pill.amber },
  OVERDUE: { label: "Overdue", palette: pill.red },
  // alerts
  OPEN: { label: "Open", palette: pill.grey },
  ACKNOWLEDGED: { label: "Acknowledged", palette: pill.violet },
  RESOLVED: { label: "Resolved", palette: pill.green },
  // audit
  SUCCESS: { label: "Success", palette: pill.green },
  DENIED: { label: "Denied", palette: pill.red },
  FAILED: { label: "Failed", palette: pill.amber },
  // users and grants
  ACTIVE: { label: "Active", palette: pill.green },
  DISABLED: { label: "Disabled", palette: pill.grey },
  INVITE_PENDING: { label: "Invite pending", palette: pill.amber },
  EXPIRED: { label: "Expired", palette: pill.grey },
  REVOKED: { label: "Revoked", palette: pill.red },
  // email
  QUEUED: { label: "Queued", palette: pill.grey },
  SENDING: { label: "Sending", palette: pill.blue },
  SENT_TO_PROVIDER: { label: "Accepted by SMTP", palette: pill.green },
  DELIVERED: { label: "Delivered", palette: pill.green },
  BOUNCED: { label: "Bounced", palette: pill.red },
  RETRY_SCHEDULED: { label: "Retry scheduled", palette: pill.amber },
  COMING_SOON: { label: "Coming soon", palette: pill.amber },
  STALE: { label: "Stale", palette: pill.amber },
  SOURCE_PENDING: { label: "Source pending", palette: pill.grey },
  NEW: { label: "NEW", palette: pill.green },
};

export const prettify = (s: string) =>
  s
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

export function statusInfo(status: string) {
  return STATUS[status] ?? { label: prettify(status), palette: pill.grey };
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const s = statusInfo(status);
  return <Pill label={label ?? s.label} palette={s.palette} testID={`status-${status}`} />;
}

export function SeverityPill({ level }: { level: SeverityKey }) {
  const s = severity[level];
  return <Pill label={s.label} palette={s} />;
}

/** L1–L4 chip; L4 is red with a lock (p.04, F8). */
export function ConfidentialityChip({ level, short }: { level: ConfidentialityKey; short?: boolean }) {
  const c = confidentiality[level];
  return <Pill label={short ? level : c.label} palette={c} icon={level === "L4" ? "lock" : undefined} testID={`conf-${level}`} />;
}

/** SAMPLE tag: an illustrative value, never policy. */
export function SampleTag() {
  return <Pill label="SAMPLE" palette={{ bg: "#FEF3C7", fg: "#92400E" }} />;
}

/** OD-xx tag: waits on an open decision (p.29). */
export function DecisionTag({ id }: { id: string }) {
  return (
    <View style={[styles.od]}>
      <Text style={styles.odText}>{id}</Text>
    </View>
  );
}

/** Selectable filter chip, optionally with a count ("All 57", "Critical 2"). */
export function Chip({
  label,
  selected,
  count,
  onPress,
  testID,
}: {
  label: string;
  selected?: boolean;
  count?: number;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipOn : styles.chipOff]}
    >
      <Text style={[styles.chipText, { color: selected ? "#FFFFFF" : colors.ink2 }]}>{label}</Text>
      {count !== undefined ? (
        <View style={[styles.count, { backgroundColor: selected ? "rgba(255,255,255,0.22)" : colors.greyBg }]}>
          <Text style={[styles.countText, { color: selected ? "#FFFFFF" : colors.ink2 }]}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function CountBadge({ value, tone = "red" }: { value: number; tone?: "red" | "amber" | "green" }) {
  const p = tone === "red" ? pill.red : tone === "amber" ? pill.amber : pill.green;
  return (
    <View style={[styles.cb, { backgroundColor: p.bg }]}>
      <Text style={[styles.cbText, { color: p.fg }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: "flex-start" },
  pillText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14 },
  od: {
    borderWidth: 1,
    borderColor: "#F59E0B",
    backgroundColor: "#FFFBEB",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    alignSelf: "flex-start",
  },
  odText: { fontFamily: fonts.bold, fontSize: 10, color: "#B45309" },
  chip: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1 },
  chipOn: { backgroundColor: colors.primary900, borderColor: colors.primary900 },
  chipOff: { backgroundColor: colors.surface, borderColor: colors.border },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  count: { minWidth: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: "center" },
  countText: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 16 },
  cb: { minWidth: 22, paddingHorizontal: 6, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  cbText: { fontFamily: fonts.bold, fontSize: 11 },
});
