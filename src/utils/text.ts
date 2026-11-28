/** "l•••@gmail.com": email recipients are partly masked on the phone (J-08). */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return email.length > 2 ? `${email[0]}•••` : email;
  return `${email[0]}•••${email.slice(at)}`;
}

/** "94370 •• 512" style masking for a phone number on screen. */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "").slice(-10);
  if (d.length < 10) return phone;
  return `${d.slice(0, 5)} •• ${d.slice(7)}`;
}

/** "PERMISSION_GRANTED" → "Permission granted". */
export const humanize = (s: string) =>
  s
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

export const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  DEPT_AUDITOR: "Dept Auditor",
  MANAGER: "Manager",
  HR_ADMIN: "HR & Administration",
  OFFICER: "Officer",
  FIELD_STAFF: "Field Staff",
  CASUAL_SEASONAL: "Casual / Seasonal",
  EXTERNAL_GUEST: "External Guest",
  SYSTEM_DATA_COMPLIANCE: "Data & Compliance",
};
export const roleLabel = (r: string) => ROLE_LABEL[r] ?? humanize(r);

/**
 * Plain-language role descriptions (web ROLE_INFO; not served by the API: G-13), most access first.
 * Keep in step with the web's Users & Permissions page.
 */
export const ROLE_INFO: { role: string; description: string }[] = [
  { role: "SUPER_ADMIN", description: "Full access to every department and to this page." },
  { role: "ADMIN", description: "Head of a department. Leads its team and approves its work." },
  { role: "MANAGER", description: "Team lead inside a department. Assigns and reviews day-to-day work." },
  { role: "HR_ADMIN", description: "Runs HR. Gets HR department access automatically." },
  { role: "DEPT_AUDITOR", description: "Reviews a department's records without changing them." },
  { role: "SYSTEM_DATA_COMPLIANCE", description: "Looks after data quality and compliance records." },
  { role: "OFFICER", description: "Does the department's day-to-day work." },
  { role: "FIELD_STAFF", description: "Works in the field; records visits and field data." },
  { role: "CASUAL_SEASONAL", description: "Short-term or seasonal staff with limited access." },
  { role: "EXTERNAL_GUEST", description: "Outside guest with access only to what is shared." },
];
export const roleDescription = (r: string) => ROLE_INFO.find((x) => x.role === r)?.description ?? "";

export const ACTION_INFO: { action: string; label: string; description: string }[] = [
  { action: "ALL", label: "All access", description: "View, Upload, Edit, Approve and Export in one step." },
  { action: "VIEW", label: "View", description: "Open documents and records." },
  { action: "UPLOAD", label: "Upload", description: "Add new documents." },
  { action: "EDIT", label: "Edit", description: "Change existing records." },
  { action: "APPROVE", label: "Approve", description: "Decide workflow items." },
  { action: "EXPORT", label: "Export", description: "Download and export data." },
  { action: "MANAGE_USERS", label: "Manage users", description: "Members and grants here." },
];
export const actionLabel = (a: string) => ACTION_INFO.find((x) => x.action === a)?.label ?? humanize(a);

export const LEVEL_INFO = [
  { level: "L1", label: "L1 · Everyone", description: "Anyone in the company — notices" },
  { level: "L2", label: "L2 · Department", description: "Members of this department — the usual choice" },
  { level: "L3", label: "L3 · Restricted", description: "Members with extra permission — budgets, contracts" },
  { level: "L4", label: "L4 · Confidential", description: "Only people given named access — salaries, legal" },
] as const;
