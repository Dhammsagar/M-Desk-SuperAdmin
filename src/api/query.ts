import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./errors";

// React Query: memory only. No persister is configured on purpose (OD-11: no offline copy of users,
// audit or documents); clearing this client on sign-out / 401 removes every cached response.

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry once, and never for answers that won't change (4xx) or when offline.
      retry: (count, e) => count < 1 && !(e instanceof ApiError && ((e.status >= 400 && e.status < 500) || e.code === "OFFLINE")),
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});

/** Query keys per module, so invalidation after a change is precise. */
export const qk = {
  shell: ["shell"] as const,
  dashboard: ["dashboard"] as const,
  analytics: (range: string) => ["dashboard", "analytics", range] as const,
  notifications: ["notifications"] as const,
  unread: ["notifications", "unread"] as const,
  search: (q: string) => ["search", q] as const,
  commandCentre: (dept: string | null, period: string) => ["reports", "cc", dept ?? "all", period] as const,
  overdueTasks: ["reports", "overdue-tasks"] as const,
  alerts: (filters: object) => ["alerts", "list", filters] as const,
  alertsAll: ["alerts"] as const,
  alert: (id: string) => ["alerts", "detail", id] as const,
  directory: ["users", "directory"] as const,
  user: (id: string) => ["users", "one", id] as const,
  usersAll: ["users"] as const,
  usersSummary: ["users", "summary"] as const,
  usersPage: (filters: object) => ["users", "page", filters] as const,
  usersCount: (filters: object) => ["users", "count", filters] as const,
  desk: ["workflows", "desk"] as const,
  workflow: (id: string) => ["workflows", "one", id] as const,
  documents: (filters: object) => ["documents", "list", filters] as const,
  documentsAll: ["documents"] as const,
  document: (id: string) => ["documents", "detail", id] as const,
  audit: (filters: object) => ["audit", filters] as const,
  auditEntry: (id: string) => ["audit", "entry", id] as const,
  emailOverview: ["settings", "email"] as const,
  emailActivity: (status: string) => ["settings", "email", "activity", status] as const,
  settingsAll: ["settings"] as const,
  devices: ["devices"] as const,
};
