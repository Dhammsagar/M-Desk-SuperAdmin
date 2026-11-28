import type { AlertDetail } from "@/types/api";
import { formatISTDateTime } from "@/utils/format";
import { humanize } from "@/utils/text";

export const SECTION_LABEL: Record<string, string> = {
  all: "All",
  critical: "Critical",
  warning: "Warnings",
  system: "System",
  failed: "Failed operations",
  pending: "Pending",
  resolved: "Resolved",
};

export const CATEGORY_LABEL: Record<string, string> = {
  OVERDUE_WORK: "Overdue work",
  SLA_BREACH: "SLA breach",
  FAILED_OPERATION: "Failed operation",
  EMAIL_DELIVERY: "Email delivery",
  SECURITY: "Security",
  SYSTEM: "System",
};
export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? humanize(c);

/** One line per audit row in the alert's history (D-06). */
export function historyLine(h: AlertDetail["history"][number], people: { id: string; name: string }[]): { title: string; caption: string } {
  const who = h.actor?.name ?? "The system";
  const detail = (h.detail ?? {}) as { assigneeId?: string | null; note?: string | null };
  const when = formatISTDateTime(h.createdAt);
  switch (h.action) {
    case "ALERT_RAISED":
      return { title: "Raised by the system", caption: when };
    case "ALERT_ACKNOWLEDGED":
      return { title: `${who} acknowledged it`, caption: when };
    case "ALERT_ASSIGNED": {
      const to = detail.assigneeId ? (people.find((p) => p.id === detail.assigneeId)?.name ?? "someone") : null;
      return { title: to ? `${who} changed the assignee` : `${who} removed the assignee`, caption: to ? `→ ${to} · ${when}` : when };
    }
    case "ALERT_RESOLVED":
      return { title: `${who} resolved it`, caption: when };
    case "ALERT_REOPENED":
      return { title: `${who} reopened it`, caption: when };
    case "ALERT_AUTO_RESOLVED":
      return { title: "Closed automatically", caption: when };
    default:
      return { title: humanize(h.action), caption: when };
  }
}

/** "Scan finished. Tasks: 1 reminded, 2 escalated. Approval chains: … 2 new alerts." (D-07) */
export function scanSummary(r: { reminded?: number; escalated?: number; workflows?: Record<string, number>; alerts?: Record<string, number> }): string {
  const tasks = `Tasks: ${r.reminded ?? 0} reminded, ${r.escalated ?? 0} escalated.`;
  const wf = r.workflows ? ` Approval chains: ${r.workflows.reminded ?? 0} reminded, ${r.workflows.escalated ?? 0} escalated.` : "";
  const raised = r.alerts?.raised ?? 0;
  return `Scan finished. ${tasks}${wf} ${raised} new alert${raised === 1 ? "" : "s"}.`;
}

/** D-04 resolution note: at least 3 characters (server rule), so the history says what was done. */
export const resolveNoteError = (note: string) => (note.trim().length >= 3 ? null : "Write at least 3 characters about what was done.");
