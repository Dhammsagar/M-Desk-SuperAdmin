import { Redirect, Stack } from "expo-router";
import { useSession } from "@/store/session";
import { colors } from "@/theme";

/**
 * Everything behind sign-in. Only rendered for a session the server's shell answered as SUPER_ADMIN
 * (F5); any other phase goes back to the matching Group A screen.
 */
export default function AppLayout() {
  const phase = useSession((s) => s.phase);
  if (phase === "booting") return <Redirect href="/" />;
  if (phase !== "ready") return <Redirect href="/sign-in" />;
  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: colors.canvas } }} />;
}
