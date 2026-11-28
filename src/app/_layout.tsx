import { useEffect } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { usePreventScreenCapture } from "expo-screen-capture";
import { useFonts, Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from "@expo-google-fonts/inter";
import { SourceSerif4_600SemiBold, SourceSerif4_700Bold } from "@expo-google-fonts/source-serif-4";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/api";
import { ToastHost } from "@/components";
import { bootstrap } from "@/features/auth/controller";
import { LockOverlay } from "@/features/auth/LockOverlay";
import { OfflineOverlay } from "@/features/auth/OfflineOverlay";
import { RouteSync } from "@/features/auth/RouteSync";
import { useAppLifecycle } from "@/hooks/useAppLifecycle";
import { usePush } from "@/features/push/usePush";
import { useSession } from "@/store/session";
import { colors } from "@/theme";

// Native splash stays up (same green as the splash screen, so no white flash) until fonts are loaded
// and the session check has an answer (A-01).
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  // FLAG_SECURE app-wide: no screenshots or screen recording anywhere (p.07, p.28).
  usePreventScreenCapture();
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, SourceSerif4_600SemiBold, SourceSerif4_700Bold });
  const phase = useSession((s) => s.phase);
  const locked = useSession((s) => s.locked);

  useEffect(() => {
    void bootstrap();
  }, []);

  useEffect(() => {
    if (fontsLoaded && (phase !== "booting" || locked)) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, phase, locked]);

  useAppLifecycle();
  usePush();

  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: colors.primary900 }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: colors.canvas } }}>
            <Stack.Screen name="index" options={{ animation: "none" }} />
            <Stack.Screen name="(auth)" options={{ animation: "fade" }} />
            <Stack.Screen name="(app)" options={{ animation: "fade" }} />
          </Stack>
          <RouteSync />
          <OfflineOverlay />
          <LockOverlay />
          <ToastHost />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
