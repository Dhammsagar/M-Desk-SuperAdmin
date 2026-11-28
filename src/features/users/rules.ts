import type { Grant, User } from "@/types/api";

// Users & Permissions form rules (E-09, E-11, E-12). The server re-checks every one of them; these
// keep the buttons honest and the messages early.

export type GrantDraft = { departmentId: string | null; action: string | null; reason: string; expiresOn: string | null; namedL4: boolean };

/** The red "Confidential (L4)" tick shows only for View, and only for a Super Admin granting (E-12, F8). */
export const canOfferL4 = (action: string | null, viewerIsSuperAdmin: boolean) => action === "VIEW" && viewerIsSuperAdmin;

export function grantErrors(
  d: GrantDraft,
  viewerIsSuperAdmin: boolean,
  today: string,
): Partial<Record<"departmentId" | "action" | "reason" | "expiresOn" | "namedL4", string>> {
  const e: Partial<Record<"departmentId" | "action" | "reason" | "expiresOn" | "namedL4", string>> = {};
  if (!d.departmentId) e.departmentId = "Choose a department";
  if (!d.action) e.action = "Choose a permission";
  if (d.reason.trim().length < 3) e.reason = "Reason is required (at least 3 characters)";
  if (d.expiresOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.expiresOn) || Number.isNaN(new Date(`${d.expiresOn}T00:00:00+05:30`).getTime()))
      e.expiresOn = "Use a date like 2026-12-31";
    else if (d.expiresOn < today) e.expiresOn = "The end date can't be in the past";
  }
  if (d.namedL4 && !canOfferL4(d.action, viewerIsSuperAdmin)) e.namedL4 = "Confidential (L4) access is only a View grant, given by the Super Admin";
  return e;
}

/** A grant ends at the end of its last day, India time ("stop working on the day after the end date"). */
export const expiryInstant = (day: string) => new Date(`${day}T23:59:59+05:30`).toISOString();

export type GrantState = "ACTIVE" | "EXPIRED" | "REVOKED";
export function grantState(g: Pick<Grant, "revokedAt" | "expiresAt">, now: Date = new Date()): GrantState {
  if (g.revokedAt) return "REVOKED";
  if (g.expiresAt && new Date(g.expiresAt) <= now) return "EXPIRED";
  return "ACTIVE";
}

export type UserStatusFilter = "any" | "active" | "invite" | "disabled";
export type UserFilters = { q: string; status: UserStatusFilter; role: string | null; dept: string | null };

export function filterUsers(users: User[], f: UserFilters): User[] {
  const q = f.q.trim().toLowerCase();
  return users.filter(
    (u) =>
      (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)) &&
      (f.status === "any" ||
        (f.status === "active" && u.status === "ACTIVE" && !u.invitePending) ||
        (f.status === "invite" && u.invitePending) ||
        (f.status === "disabled" && u.status === "DISABLED")) &&
      (!f.role || u.role === f.role) &&
      (!f.dept || u.memberships.some((m) => m.departmentId === f.dept)),
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function addUserErrors(v: { name: string; email: string; role: string | null }) {
  const e: Partial<Record<"name" | "email" | "role", string>> = {};
  if (!v.name.trim()) e.name = "Full name is required";
  else if (v.name.trim().length > 120) e.name = "Name is too long";
  if (!EMAIL.test(v.email.trim())) e.email = "Enter a valid work email";
  if (!v.role) e.role = "Choose a role";
  return e;
}

/** "14 tasks, 3 documents, 212 audit entries" for the E-15 refusal (zero counts left out). */
export function historyText(h: { documents: number; tasks: number; approvals: number; grants: number; auditEntries: number }): string {
  const part = (n: number, one: string, many: string) => (n > 0 ? `${n} ${n === 1 ? one : many}` : null);
  const parts = [
    part(h.tasks, "task", "tasks"),
    part(h.documents, "document", "documents"),
    part(h.approvals, "approval", "approvals"),
    part(h.grants, "grant", "grants"),
    part(h.auditEntries, "audit entry", "audit entries"),
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "records";
}
