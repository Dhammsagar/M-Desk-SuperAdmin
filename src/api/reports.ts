import { commandCentreSchema, overdueTasksSchema } from "@/types/api";
import { get } from "./client";

export type CcPeriod = "7d" | "30d" | "90d" | "all";

export const reportsApi = {
  commandCentre: (f: { dept?: string | null; period?: CcPeriod }) =>
    get("/command-centre", commandCentreSchema, { dept: f.dept ?? "all", period: f.period ?? "all" }),
  overdueTasks: () => get("/exceptions", overdueTasksSchema),
};
