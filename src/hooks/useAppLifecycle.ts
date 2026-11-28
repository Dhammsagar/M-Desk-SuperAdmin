import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { tokenStore } from "@/api";
import { checkShell, lockAvailable, SHELL_RECHECK_MS } from "@/features/auth/controller";
import { useSession } from "@/store/session";

/**
 * Background → foreground rules (p.02, p.07, K-03):
 * - app lock after the chosen timeout (immediately / 1 min / 5 min) when the lock is on;
 * - shell re-check after 15 min in the background (after unlock when locked).
 */
export function useAppLifecycle() {
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener("change", async (state) => {
      const s = useSession.getState();
      if (state === "background") {
        backgroundAt.current = Date.now();
        return;
      }
      if (state !== "active" || backgroundAt.current === null) return;
      const away = Date.now() - backgroundAt.current;
      backgroundAt.current = null;
      if (!tokenStore.get() || s.phase !== "ready") return;
      if (away >= s.appLock.timeoutMs && (await lockAvailable())) {
        useSession.getState().set({ locked: true }); // shell check runs after unlock if stale
        return;
      }
      if (away >= SHELL_RECHECK_MS || Date.now() - s.lastShellAt > SHELL_RECHECK_MS) void checkShell();
    });
    return () => sub.remove();
  }, []);
}
