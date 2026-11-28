import { useCallback, useEffect, useState } from "react";
import { Modal, View } from "react-native";
import { RefreshCw, WifiOff } from "lucide-react-native";
import { authApi, queryClient } from "@/api";
import { Button, DecisionTag, IconTile, Text } from "@/components";
import { useSession } from "@/store/session";
import { colors, spacing } from "@/theme";
import { checkShell } from "./controller";

const RETRY_SECONDS = 10;

/**
 * A-12: admin data isn't kept for offline use. With no connection this screen covers the app and
 * retries every 10 s by itself; nothing is queued (OD-11). When the server answers again, the shell
 * check runs (cold start) or the open screens refetch.
 */
export function OfflineOverlay() {
  const offline = useSession((s) => s.offline);
  const locked = useSession((s) => s.locked);
  const [left, setLeft] = useState(RETRY_SECONDS);
  const [checking, setChecking] = useState(false);

  const retry = useCallback(async () => {
    setChecking(true);
    try {
      await authApi.health();
      const s = useSession.getState();
      s.set({ offline: false });
      if (s.phase === "booting") await checkShell();
      else void queryClient.refetchQueries({ type: "active" });
    } catch {
      useSession.getState().set({ offline: true });
    } finally {
      setChecking(false);
      setLeft(RETRY_SECONDS);
    }
  }, []);

  useEffect(() => {
    if (!offline) return;
    const t = setInterval(() => {
      setLeft((n) => {
        if (n <= 1) {
          void retry();
          return RETRY_SECONDS;
        }
        return n - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [offline, retry]);

  if (!offline || locked) return null;
  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View
        style={{ flex: 1, backgroundColor: colors.canvas, alignItems: "center", justifyContent: "center", padding: spacing.xxl, gap: spacing.md }}
        testID="offline"
      >
        <IconTile icon={WifiOff} size={56} color={colors.muted} bg={colors.greyBg} />
        <Text variant="title" center>
          You’re offline
        </Text>
        <Text center color={colors.ink2} style={{ maxWidth: 300 }}>
          M-DESK needs a connection to show live data and to make changes. Nothing you do is lost: no change is sent until you’re back online.
        </Text>
        <Button
          label="Try again"
          icon={RefreshCw}
          onPress={retry}
          loading={checking}
          style={{ alignSelf: "stretch", marginTop: spacing.md }}
          testID="offline-retry"
        />
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Text variant="caption">Checking again in {left} s ·</Text>
          <DecisionTag id="OD-11" />
        </View>
      </View>
    </Modal>
  );
}
