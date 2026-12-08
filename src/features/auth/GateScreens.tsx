import { Linking, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ExternalLink, LogIn, LogOut, ShieldX } from "lucide-react-native";
import { Banner, Button, DecisionTag, IconTile, Text } from "@/components";
import { useSession, type SignOutReason } from "@/store/session";
import { colors, spacing } from "@/theme";
import { formatISTTime } from "@/utils/format";
import { roleLabel } from "@/utils/text";
import { AuthScaffold } from "./AuthScaffold";

const EMPLOYEE_PACKAGE = process.env.EXPO_PUBLIC_EMPLOYEE_APP_PACKAGE ?? "com.manikstu.mdesk.employee";

/** A-09: signed in correctly but not a Super Admin. The session on this phone has already ended. */
export function NotSuperAdminScreen() {
  const insets = useSafeAreaInsets();
  const refused = useSession((s) => s.refused);
  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas, justifyContent: "center", padding: spacing.xxl, paddingTop: insets.top, gap: spacing.lg }}>
      <View style={{ alignItems: "center", gap: spacing.md }}>
        <IconTile icon={ShieldX} size={56} color={colors.pending} bg={colors.pendingBg} />
        <Text variant="title" center>
          This app is for the Super Admin
        </Text>
        <Text center color={colors.ink2}>
          Your account{refused ? <Text variant="bodyStrong"> ({refused.email})</Text> : null} is set up as{" "}
          <Text variant="bodyStrong">{refused ? roleLabel(refused.role) : "another role"}</Text>. Use the M-DESK Employee app or the web for your work.
        </Text>
      </View>
      <Button
        label="Open M-DESK Employee"
        icon={ExternalLink}
        onPress={() =>
          Linking.openURL(`market://details?id=${EMPLOYEE_PACKAGE}`).catch(() =>
            Linking.openURL(`https://play.google.com/store/apps/details?id=${EMPLOYEE_PACKAGE}`),
          )
        }
      />
      <Button
        label="Sign out"
        icon={LogOut}
        variant="secondary"
        onPress={() => useSession.getState().reset({ phase: "signedOut" })}
        testID="refused-sign-out"
      />
      <View style={{ alignItems: "center", gap: 4 }}>
        <DecisionTag id="OD-01" />
        <Text variant="caption" center>
          Admins and department leads may get this app later
        </Text>
      </View>
    </View>
  );
}

const REASON: Record<SignOutReason, string> = {
  manual: "you signed out.",
  expired: "the session expired.",
  revoked: "the session was ended on the server, for example by signing out on another device.",
  disabled: "this account was disabled or removed by an administrator.",
  notSuperAdmin: "this account is not a Super Admin.",
  passwordChanged: "the password of this account was changed, so every device was signed out.",
  unknown: "the session ended.",
};

/** A-11: the server ended the session. Nothing cached stays on the phone. */
export function SignedOutScreen() {
  const signedOut = useSession((s) => s.signedOut);
  return (
    <AuthScaffold
      title="You've been signed out"
      subtitle={`Your session on this phone ended${signedOut ? ` at ${formatISTTime(signedOut.at)}` : ""}. For safety, data saved on this phone was cleared.`}
    >
      <Banner tone="amber" title={`Reason: ${REASON[signedOut?.reason ?? "unknown"]}`}>
        If this wasn’t you, change your password after signing in.
      </Banner>
      <Button
        label="Sign in again"
        icon={LogIn}
        onPress={() => (useSession.getState().set({ signedOut: null }), router.replace("/sign-in"))}
        testID="sign-in-again"
      />
    </AuthScaffold>
  );
}
