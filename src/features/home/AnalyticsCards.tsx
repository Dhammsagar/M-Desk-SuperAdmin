import { useState } from "react";
import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi, errorMessage, qk, type Range } from "@/api";
import { Card, DOC_STATUS_COLORS, Donut, ErrorState, Legend, LineChart, SegmentedControl, Skeleton, Text } from "@/components";
import { colors, spacing } from "@/theme";
import { formatCount, formatISTTime } from "@/utils/format";

const RANGES: { value: Range; label: string }[] = [
  { value: "1d", label: "1D" },
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
  { value: "90d", label: "90D" },
  { value: "12m", label: "12M" },
];

const STATUS_ORDER = ["PUBLISHED", "APPROVED", "IN_REVIEW", "DRAFT", "CHANGES_REQUESTED", "REVISED", "ARCHIVED"];
const LABEL: Record<string, string> = {
  PUBLISHED: "Published",
  APPROVED: "Approved",
  IN_REVIEW: "In Review",
  DRAFT: "Draft",
  CHANGES_REQUESTED: "Changes requested",
  REVISED: "Revised",
  ARCHIVED: "Archived",
};

/** B-03: growth (documents · users), document status donut, approval flow. Live; refreshes every minute. */
export function AnalyticsCards({ compact }: { compact?: boolean }) {
  const [range, setRange] = useState<Range>("30d");
  const q = useQuery({ queryKey: qk.analytics(range), queryFn: () => dashboardApi.analytics(range), refetchInterval: 60_000 });

  if (q.isError)
    return (
      <Card>
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Card>
    );
  const a = q.data;
  const status = (a?.status ?? [])
    .map((s) => ({ key: s.name, value: s.value }))
    .sort((x, y) => STATUS_ORDER.indexOf(x.key) - STATUS_ORDER.indexOf(y.key))
    .filter((s) => s.value > 0);
  const total = status.reduce((n, s) => n + s.value, 0);

  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl value={range} onChange={setRange} options={RANGES} />
      <Card>
        <View style={{ flexDirection: "row", marginBottom: spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>
            Growth
          </Text>
          <Text variant="captionStrong" color={colors.primary700}>
            Documents ·{" "}
            <Text variant="captionStrong" color="#B7862C">
              Users
            </Text>
          </Text>
        </View>
        {a ? (
          <LineChart
            testID="growth-chart"
            labels={a.labels}
            series={[
              { name: "Documents", values: a.growth.documents, color: colors.primary700, fill: true },
              { name: "Users", values: a.growth.users, color: "#D8A23A" },
            ]}
            height={compact ? 110 : 150}
          />
        ) : (
          <Skeleton height={130} />
        )}
      </Card>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
        {a ? (
          <>
            <Donut
              centerValue={formatCount(total)}
              centerLabel="docs"
              slices={status.map((s) => ({ name: LABEL[s.key] ?? s.key, value: s.value, color: DOC_STATUS_COLORS[s.key] ?? colors.subtle }))}
              testID="status-donut"
            />
            <View style={{ flex: 1 }}>
              <Legend items={status.map((s) => ({ name: LABEL[s.key] ?? s.key, value: s.value, color: DOC_STATUS_COLORS[s.key] ?? colors.subtle }))} />
            </View>
          </>
        ) : (
          <Skeleton height={110} />
        )}
      </Card>
      <Card>
        <View style={{ flexDirection: "row", marginBottom: spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>
            Approval flow
          </Text>
          <Text variant="captionStrong" color={colors.primary700}>
            Submitted ·{" "}
            <Text variant="captionStrong" color="#B7862C">
              Approved
            </Text>
          </Text>
        </View>
        {a ? (
          <LineChart
            testID="flow-chart"
            labels={a.labels}
            series={[
              { name: "Submitted", values: a.flow.submitted, color: "#D8A23A" },
              { name: "Approved", values: a.flow.approved, color: colors.primary700, fill: true },
            ]}
            height={compact ? 100 : 140}
          />
        ) : (
          <Skeleton height={110} />
        )}
      </Card>
      {a && !compact ? <Text variant="caption">Live · updated {formatISTTime(new Date(q.dataUpdatedAt))}</Text> : null}
    </View>
  );
}
