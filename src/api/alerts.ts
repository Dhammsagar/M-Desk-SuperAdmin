import { z } from "zod";
import { alertDetailSchema, alertListSchema, alertSchema, scanResultSchema, type AlertSection } from "@/types/api";
import { get, send } from "./client";

export type AlertFilters = {
  section?: AlertSection;
  q?: string;
  severity?: string;
  category?: string;
  status?: string;
  module?: string;
  from?: string;
  to?: string;
};

export const ALERT_PAGE_SIZE = 25;
const one = z.looseObject({ alert: alertSchema });
const path = (id: string) => `/alerts/${encodeURIComponent(id)}`;

export const alertsApi = {
  list: (f: AlertFilters, page = 1) => get("/alerts", alertListSchema, { ...f, page, pageSize: ALERT_PAGE_SIZE }),
  detail: (id: string) => get(path(id), alertDetailSchema),
  acknowledge: (id: string) => send("patch", path(id), one, { action: "acknowledge" }),
  assign: (id: string, assigneeId: string | null) => send("patch", path(id), one, { action: "assign", assigneeId }),
  resolve: (id: string, note: string) => send("patch", path(id), one, { action: "resolve", note }),
  reopen: (id: string, note?: string) => send("patch", path(id), one, { action: "reopen", ...(note ? { note } : {}) }),
  /** D-07: tasks, workflows, hr, tech and alerts scans (Super Admin). */
  scan: () => send("post", "/tasks/scan", scanResultSchema),
};
