import { View } from "react-native";
import { CheckCircle2, Circle } from "lucide-react-native";
import { Text } from "@/components";
import { colors } from "@/theme";
import type { PasswordRule } from "@/utils/password";

/** Live rule ticks under a new password (A-07, K-02). */
export function PasswordRules({ rules }: { rules: PasswordRule[] }) {
  return (
    <View style={{ gap: 6 }} accessibilityRole="summary">
      {rules.map((r) => (
        <View key={r.key} style={{ flexDirection: "row", gap: 8, alignItems: "center" }} testID={`rule-${r.key}-${r.ok ? "ok" : "no"}`}>
          {r.ok ? <CheckCircle2 size={16} color={colors.primary500} /> : <Circle size={16} color={colors.subtle} />}
          <Text variant="caption" color={r.ok ? colors.ink2 : colors.muted}>
            {r.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
