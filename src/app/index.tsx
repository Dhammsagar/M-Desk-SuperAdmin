import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { Text } from "@/components";
import { Emblem } from "@/features/auth/AuthScaffold";
import { colors, fonts } from "@/theme";

/**
 * A-01 Splash. Same green as the native splash, so the hand-over has no white flash. Shown only while
 * the session check runs; RouteSync moves on as soon as there's an answer.
 */
export default function Splash() {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap} testID="splash">
      <View style={styles.center}>
        <View style={styles.tile}>
          <Emblem size={64} light />
        </View>
        <Text style={styles.word}>M-DESK</Text>
        <Text style={styles.sub}>SUPER ADMIN</Text>
      </View>
      <Text style={[styles.foot, { bottom: insets.bottom + 24 }]}>Manikstu Agro Private Limited · v{Constants.expoConfig?.version ?? "1.0.0"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.primary900 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  tile: { width: 96, height: 96, borderRadius: 24, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  word: { color: "#FFFFFF", fontFamily: fonts.extrabold, fontSize: 30, letterSpacing: 1 },
  sub: { color: "rgba(255,255,255,0.75)", fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 4 },
  foot: { position: "absolute", left: 0, right: 0, textAlign: "center", color: "rgba(255,255,255,0.6)", fontSize: 11, fontFamily: fonts.regular },
});
