// Master KPI Register (blueprint §8), copied from M-Desk_be src/lib/command-centre.ts KPI_REGISTER.
// The API returns only which ids the viewer may see (visibleKpis); labels, owners, cadence and the
// planned wave live here until the server sends them (API_CONTRACT G-10). Keep in step with the backend.

export type KpiRefresh = "daily" | "monthly";
export type KpiEntry = {
  id: string;
  area: "tasks" | "approvals" | "payments" | "people" | "finance" | "projects";
  label: string;
  definition: string;
  owner: string;
  refresh: KpiRefresh;
  /** null = live source exists; otherwise the tile is "Source pending" and never shows a number. */
  pending: null | { wave: 2 | 3 | null; note: string };
};

export const KPI_REGISTER: KpiEntry[] = [
  {
    id: "overdue_tasks",
    area: "tasks",
    label: "Overdue tasks",
    definition: "Tasks past due date, not Completed/Cancelled",
    owner: "Dept heads",
    refresh: "daily",
    pending: null,
  },
  {
    id: "approval_backlog",
    area: "approvals",
    label: "Approval backlog",
    definition: "Approvals pending beyond SLA",
    owner: "Process owners",
    refresh: "daily",
    pending: null,
  },
  {
    id: "payment_backlog",
    area: "payments",
    label: "Payment approval backlog",
    definition: "Payments approved by dept, awaiting Finance/DoA",
    owner: "Finance Head",
    refresh: "daily",
    pending: null,
  },
  {
    id: "headcount",
    area: "people",
    label: "Headcount",
    definition: "Active employees by department and type",
    owner: "HR",
    refresh: "monthly",
    pending: null,
  },
  {
    id: "active_projects",
    area: "projects",
    label: "Active projects",
    definition: "Projects with status Active in Project Master",
    owner: "PMO",
    refresh: "daily",
    pending: { wave: 2, note: "Project Master Register arrives with Wave 2 (project initiation)" },
  },
  {
    id: "projects_on_track",
    area: "projects",
    label: "Projects on track",
    definition: "Active projects with no milestone overdue",
    owner: "PMO",
    refresh: "daily",
    pending: { wave: null, note: "Milestone Tracker has no scheduled wave yet" },
  },
  {
    id: "critical_milestones",
    area: "projects",
    label: "Critical milestones (30 d)",
    definition: "Milestones flagged critical",
    owner: "PMO",
    refresh: "daily",
    pending: { wave: null, note: "Milestone Tracker has no scheduled wave yet" },
  },
  {
    id: "pending_decisions",
    area: "finance",
    label: "Pending decisions",
    definition: "Decision Register / Executive queue",
    owner: "CEO office",
    refresh: "daily",
    pending: { wave: 2, note: "Decision Register arrives with Wave 2 registers" },
  },
  {
    id: "contracts_expiring",
    area: "finance",
    label: "Contracts expiring (90 d)",
    definition: "Active contracts ending soon",
    owner: "Legal",
    refresh: "daily",
    pending: { wave: 2, note: "Contract Repository arrives with Wave 2 (contracts)" },
  },
  {
    id: "statutory_deadlines",
    area: "finance",
    label: "Statutory deadlines (30 d)",
    definition: "Filings and returns due",
    owner: "Compliance owner",
    refresh: "daily",
    pending: { wave: null, note: "Compliance Calendar has no scheduled wave yet" },
  },
];

/** Pending tiles grouped as on C-02. */
export const PENDING_GROUPS: { title: string; ids: string[] }[] = [
  { title: "Projects & decisions", ids: ["active_projects", "projects_on_track", "critical_milestones", "pending_decisions"] },
  { title: "Finance & compliance", ids: ["contracts_expiring", "statutory_deadlines"] },
];

export const kpi = (id: string) => KPI_REGISTER.find((k) => k.id === id)!;

/** §8 stale-data guard: amber "Stale" past the grace (36 h daily, 45 d monthly). */
export function isStale(asOf: string | Date | null, refresh: KpiRefresh, now: Date = new Date()): boolean {
  if (!asOf) return true;
  const grace = refresh === "monthly" ? 45 * 86_400_000 : 36 * 3_600_000;
  return now.getTime() - new Date(asOf).getTime() > grace;
}

export type CcPeriodKey = "7d" | "30d" | "90d" | "all";
export const PERIODS: { key: CcPeriodKey; label: string; chip: string; days: number | null }[] = [
  { key: "7d", label: "7 days", chip: "Last 7 days", days: 7 },
  { key: "30d", label: "30 days", chip: "Last 30 days", days: 30 },
  { key: "90d", label: "90 days", chip: "Last 90 days", days: 90 },
  { key: "all", label: "All time", chip: "All time", days: null },
];

/** Unknown values fall back to unfiltered (C-03). */
export const periodOf = (v: unknown): CcPeriodKey => (PERIODS.some((p) => p.key === v) ? (v as CcPeriodKey) : "all");
export const periodStart = (key: CcPeriodKey, now: Date = new Date()): Date | null => {
  const days = PERIODS.find((p) => p.key === key)?.days;
  return days ? new Date(now.getTime() - days * 86_400_000) : null;
};

export type CcTab = "overview" | "tasks" | "approvals" | "payments" | "documents" | "people";
export const TABS: CcTab[] = ["overview", "tasks", "approvals", "payments", "documents", "people"];
export const tabOf = (v: unknown): CcTab => (TABS.includes(v as CcTab) ? (v as CcTab) : "overview");

/** Bar colours for department rows (C-04, C-07, C-08). */
export const BAR_COLORS = ["#E07A1F", "#0D9488", "#DC5B32", "#16803C", "#2563EB", "#7C3AED", "#B45309", "#0369A1"];

/** The register entry, from the server when it sends one (backend G-10), else the local copy above. */
export function entryFor(
  server:
    | {
        id: string;
        area: string;
        label: string;
        definition: string;
        owner: string;
        refresh: KpiRefresh;
        live: boolean;
        pendingWave: number | null;
        pendingNote: string | null;
      }[]
    | undefined,
  id: string,
): KpiEntry {
  const s = server?.find((r) => r.id === id);
  if (!s) return kpi(id);
  return {
    id,
    area: s.area as KpiEntry["area"],
    label: s.label,
    definition: s.definition,
    owner: s.owner,
    refresh: s.refresh,
    pending: s.live ? null : { wave: (s.pendingWave as 2 | 3 | null) ?? null, note: s.pendingNote ?? "" },
  };
}
