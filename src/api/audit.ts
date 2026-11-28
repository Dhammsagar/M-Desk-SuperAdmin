import { auditListSchema, type AuditSection } from "@/types/api";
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
};
