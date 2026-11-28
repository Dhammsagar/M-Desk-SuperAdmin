import { useQuery } from "@tanstack/react-query";
import { alertsApi, qk } from "@/api";
import { useSession } from "@/store/session";

/** Alerts tab badge = open Critical + High (p.10, p.13). Refreshed every minute while the app is open. */
export function useAlertBadge(): number {
  const ready = useSession((s) => s.phase === "ready" && !s.locked);
  const { data } = useQuery({
    queryKey: [...qk.alertsAll, "badge"],
    queryFn: () => alertsApi.list({ section: "pending" }, 1),
    enabled: ready,
    refetchInterval: 60_000,
    select: (d) => (d.openBySeverity.CRITICAL ?? 0) + (d.openBySeverity.HIGH ?? 0),
  });
  return data ?? 0;
}
