import { useEffect, useRef } from "react";
import { router, usePathname, useRootNavigationState } from "expo-router";
import { useSession, type Phase } from "@/store/session";

/** Screens reachable without a session (deep links, recovery, developer screen). */
const PUBLIC = ["/login/reset-password", "/forgot-password", "/check-email", "/password-saved", "/dev/components"];

function target(phase: Phase, signedOut: boolean): string | null {
  switch (phase) {
    case "signedOut":
      return signedOut ? "/signed-out" : "/sign-in";
    case "mustChangePassword":
      return "/set-password";
    case "notSuperAdmin":
      return "/not-super-admin";
    case "ready":
      return "/home";
    default:
      return null;
  }
}

/**
 * Moves the app to the right place whenever the session phase changes (p.02 flow). It reacts to
 * changes only, so a deep-linked recovery screen isn't replaced on start-up, and a pending route
 * (push tap / deep link) opens once the app is ready.
 */
export function RouteSync() {
  const nav = useRootNavigationState();
  const phase = useSession((s) => s.phase);
  const signedOut = useSession((s) => !!s.signedOut);
  const locked = useSession((s) => s.locked);
  const pendingRoute = useSession((s) => s.pendingRoute);
  const pathname = usePathname();
  const last = useRef<Phase | null>(null);

  useEffect(() => {
    if (!nav?.key || phase === "booting") return;
    if (last.current === phase) return;
    const prev = last.current;
    last.current = phase;
    const to = target(phase, signedOut);
    if (!to) return;
    // Start-up into a recovery link: stay there.
    if (prev === null && phase === "signedOut" && PUBLIC.some((p) => pathname.startsWith(p))) return;
    if (phase === "ready" && (prev === "ready" || prev === "booting")) {
      // Already inside the app: keep the current screen.
      if (pathname !== "/" && !pathname.startsWith("/sign") && !pathname.startsWith("/set-password")) return;
    }
    router.replace(to);
  }, [nav?.key, phase, signedOut, pathname]);

  useEffect(() => {
    if (!nav?.key || phase !== "ready" || locked || !pendingRoute) return;
    useSession.getState().set({ pendingRoute: null });
    router.push(pendingRoute);
  }, [nav?.key, phase, locked, pendingRoute]);

  return null;
}
