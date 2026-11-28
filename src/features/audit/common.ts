import { onWipe } from "@/features/auth/controller";
import type { AuditEvent } from "@/types/api";
import { formatISTDay, formatISTTime, istDayKey } from "@/utils/format";
import { humanize } from "@/utils/text";

export const SECTION_LABEL: Record<string, string> = {
  all: "All",
  user: "Users",
  login: "Logins",
  permissions: "Access",
  security: "Security",
  system: "System",
};
export const SECTION_LONG: Record<string, string> = {
  all: "All",
  user: "User activity",
  login: "Login history",
  permissions: "Permission changes",
  security: "Security",
  system: "System events",
};

/** Events seen in this session, so H-03 opens the row the list already has (no single-event API). Memory only. */
const seen = new Map<string, AuditEvent>();
export const rememberEvents = (rows: AuditEvent[]) => rows.forEach((e) => seen.set(e.id, e));
export const recallEvent = (id: string) => seen.get(id);
export const forgetEvents = () => seen.clear();
onWipe(forgetEvents);

/** Who did it: the person, their email for failed sign-ins, or System (H-01 rule). */
export const who = (e: AuditEvent) => e.actor?.name ?? e.actorEmail ?? "System";

const asObj = (d: unknown): Record<string, unknown> => (d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {});

/** One short line of what happened, from the stored details (never invents anything). */
export function summary(e: AuditEvent): string {
  const d = asObj(e.detail);
  const parts: string[] = [];
  if (typeof d.title === "string") parts.push(d.title);
  if (typeof d.email === "string" && !parts.length) parts.push(d.email);
  if (typeof d.from === "string" && typeof d.to === "string") parts.push(`${humanize(d.from)} → ${humanize(d.to)}`);
  if (typeof d.action === "string" && e.action.startsWith("GRANT_")) parts.push(humanize(d.action));
  if (typeof d.reason === "string") parts.push(humanize(d.reason));
  if (typeof d.ip === "string") parts.push(d.ip);
  if (!parts.length) parts.push(e.department?.name ?? e.targetType);
  return parts.slice(0, 3).join(" · ");
}

export function when(iso: string, now: Date): string {
  return istDayKey(iso) === istDayKey(now) ? formatISTTime(iso) : istDayKey(iso) === istDayKey(now.getTime() - 86_400_000) ? "Yesterday" : formatISTDay(iso);
}

/** Pretty JSON for "Additional details" (H-03). */
export const prettyDetail = (d: unknown) => (d === null || d === undefined ? null : JSON.stringify(d, null, 2));

export type AuditPeriod = "today" | "7d" | "30d" | "all";
export function periodRange(p: AuditPeriod, now: number): { from?: string; to?: string } {
  if (p === "all") return {};
  const days = p === "today" ? 0 : p === "7d" ? 6 : 29;
  return { from: istDayKey(now - days * 86_400_000), to: istDayKey(now) };
}
