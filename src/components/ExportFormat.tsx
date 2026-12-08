import { Pressable, View } from "react-native";
import { colors, radius, spacing } from "@/theme";
import { Text } from "./Text";

export type ExportFormat = "csv" | "pdf";

/**
 * CSV / PDF choice in the export sheets (G-08, H-04). A radio group: one card per format, the
 * chosen one outlined in brand green. PDF exports are rendered on the server (gap G-16).
 */
export function ExportFormatPicker({
  value,
  onChange,
  csvCaption,
  pdfCaption,
}: {
  value: ExportFormat;
  onChange: (f: ExportFormat) => void;
  csvCaption: string;
  pdfCaption: string;
}) {
  const options: { value: ExportFormat; title: string; caption: string }[] = [
    { value: "csv", title: "CSV (Excel)", caption: csvCaption },
    { value: "pdf", title: "PDF", caption: pdfCaption },
  ];
  return (
    <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <Pressable
            key={o.value}
            testID={`export-${o.value}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${o.title}. ${o.caption}`}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              padding: spacing.lg,
              borderRadius: radius.lg,
              borderWidth: on ? 1.5 : 1,
              borderColor: on ? colors.primary500 : colors.border,
              backgroundColor: on ? colors.primary50 : colors.surface,
              opacity: pressed ? 0.9 : 1,
            })}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                borderWidth: 2,
                borderColor: on ? colors.primary500 : colors.border,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary500 }} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{o.title}</Text>
              <Text variant="caption">{o.caption}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
