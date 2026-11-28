import { useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line, Path, G } from "react-native-svg";
import { colors, fonts } from "@/theme";
import { Text } from "./Text";

// Small SVG charts for B-03 and C-07 (line + donut). Drawn with react-native-svg directly so the
// three web charts render the same on every phone without another native chart dependency.

export type Series = { name: string; values: number[]; color: string; fill?: boolean };

export function LineChart({ series, labels, height = 140, testID }: { series: Series[]; labels: string[]; height?: number; testID?: string }) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const pad = { top: 8, bottom: 4, left: 4, right: 4 };
  const all = series.flatMap((s) => s.values);
  const max = Math.max(1, ...all);
  const n = Math.max(1, ...series.map((s) => s.values.length));
  const x = (i: number) => pad.left + (n === 1 ? 0 : (i / (n - 1)) * (width - pad.left - pad.right));
  const y = (v: number) => pad.top + (1 - v / max) * (height - pad.top - pad.bottom);
  const tickIdx =
    labels.length <= 5
      ? labels.map((_, i) => i)
      : [0, Math.round((labels.length - 1) / 4), Math.round((labels.length - 1) / 2), Math.round(((labels.length - 1) * 3) / 4), labels.length - 1];

  return (
    <View onLayout={onLayout} testID={testID} accessibilityLabel={`Chart: ${series.map((s) => `${s.name} ${s.values.at(-1) ?? 0}`).join(", ")}`}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line
              key={f}
              x1={pad.left}
              x2={width - pad.right}
              y1={pad.top + f * (height - pad.top - pad.bottom)}
              y2={pad.top + f * (height - pad.top - pad.bottom)}
              stroke={colors.border}
              strokeWidth={1}
            />
          ))}
          {series.map((s) => {
            if (s.values.length === 0) return null;
            const d = s.values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
            const area = `${d} L${x(s.values.length - 1).toFixed(1)},${height - pad.bottom} L${x(0).toFixed(1)},${height - pad.bottom} Z`;
            return (
              <G key={s.name}>
                {s.fill ? <Path d={area} fill={s.color} opacity={0.12} /> : null}
                <Path d={d} stroke={s.color} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              </G>
            );
          })}
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
        {tickIdx.map((i) => (
          <Text key={i} style={{ fontSize: 10, color: colors.muted, fontFamily: fonts.regular }}>
            {labels[i] ?? ""}
          </Text>
        ))}
      </View>
    </View>
  );
}

export type Slice = { name: string; value: number; color: string };

export function Donut({
  slices,
  size = 120,
  thickness = 18,
  centerValue,
  centerLabel,
  testID,
}: {
  slices: Slice[];
  size?: number;
  thickness?: number;
  centerValue: string;
  centerLabel: string;
  testID?: string;
}) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <View
      testID={testID}
      style={{ width: size, height: size }}
      accessibilityLabel={`${centerValue} ${centerLabel}: ${slices.map((s) => `${s.name} ${s.value}`).join(", ")}`}
    >
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.greyBg} strokeWidth={thickness} fill="none" />
          {total > 0
            ? slices.map((s) => {
                const len = (s.value / total) * c;
                const el = (
                  <Circle
                    key={s.name}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={s.color}
                    strokeWidth={thickness}
                    fill="none"
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={-offset}
                  />
                );
                offset += len;
                return el;
              })
            : null}
        </G>
      </Svg>
      <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontFamily: fonts.extrabold, fontSize: 20, color: colors.ink }}>{centerValue}</Text>
        <Text variant="caption">{centerLabel}</Text>
      </View>
    </View>
  );
}

export function Legend({ items }: { items: { name: string; value?: number | string; color: string }[] }) {
  return (
    <View style={{ gap: 6 }}>
      {items.map((i) => (
        <View key={i.name} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i.color }} />
          <Text variant="caption" color={colors.ink2} style={{ flex: 1 }}>
            {i.name}
          </Text>
          {i.value !== undefined ? <Text variant="captionStrong">{i.value}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** Status colours shared by the donut (B-03) and Documents tab (C-07). */
export const DOC_STATUS_COLORS: Record<string, string> = {
  PUBLISHED: colors.primary900,
  APPROVED: "#7BC096",
  IN_REVIEW: "#F2C14E",
  DRAFT: "#D8A23A",
  CHANGES_REQUESTED: colors.high,
  REVISED: "#8B5CF6",
  ARCHIVED: colors.subtle,
};
