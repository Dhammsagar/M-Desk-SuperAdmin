import { z } from "zod";
import { analyticsSchema, dashboardSchema, notificationsSchema, anyOk } from "@/types/api";
import { get, send } from "./client";

export type Range = "1d" | "7d" | "30d" | "90d" | "12m";

export const dashboardApi = {
  dashboard: () => get("/dashboard", dashboardSchema),
  analytics: (range: Range) => get("/analytics", analyticsSchema, { range }),
};

export const notificationsApi = {
  list: () => get("/notifications", notificationsSchema),
  unread: () => get("/notifications/unread", z.looseObject({ unread: z.number() })),
  /** Without id: mark all read. */
  markRead: (id?: string) => send("post", "/notifications/read", anyOk, id ? { id } : {}),
};
