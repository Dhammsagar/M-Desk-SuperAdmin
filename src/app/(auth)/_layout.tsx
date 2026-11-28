import { Stack } from "expo-router";

/** Group A: sign-in, recovery, role gate, signed out. */
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />;
}
