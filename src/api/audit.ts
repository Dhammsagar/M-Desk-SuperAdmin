import { z } from "zod";
import { auditEventSchema, auditListSchema, type AuditSection } from "@/types/api";
import { get } from "./client";

export type AuditFilters = {
  section?: AuditSection;
  q?: string;
  actor?: string;
  action?: string;
  outcome?: string;
  department?: string;
  from?: string;
  to?: string;
};
export const AUDIT_PAGE_SIZE = 50;

export const auditApi = {
  list: (f: AuditFilters, page = 1) => get("/audit", auditListSchema, { ...f, page, pageSize: AUDIT_PAGE_SIZE }),
  /** H-03 from a link or a cold start: one entry by id (Super Admin only on the server). */
  one: async (id: string) => (await get(`/audit/${encodeURIComponent(id)}`, z.looseObject({ event: auditEventSchema }))).event,
};
