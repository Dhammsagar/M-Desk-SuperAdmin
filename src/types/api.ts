import { z } from "zod";

// Response shapes from docs/API_CONTRACT.md, validated with zod. Objects are "loose": the server may
// add fields without breaking the app, but a missing or mistyped field we rely on is caught at the
// API boundary (BAD_RESPONSE) instead of crashing a screen later.

const id = z.string();
const date = z.string(); // ISO-8601 UTC
const nDate = date.nullable();
const nStr = z.string().nullable();
/** Prisma Decimal arrives as a string; numbers are tolerated. */
const money = z
  .union([z.string(), z.number()])
  .nullable()
  .optional()
  .transform((v) => (v === null || v === undefined || v === "" ? null : Number(v)));
const person = z.looseObject({ id, name: z.string() });
const personEmail = person.extend({ email: z.string() });

export const ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "DEPT_AUDITOR",
  "MANAGER",
  "HR_ADMIN",
  "OFFICER",
  "FIELD_STAFF",
  "CASUAL_SEASONAL",
  "EXTERNAL_GUEST",
  "SYSTEM_DATA_COMPLIANCE",
] as const;
export type RoleName = (typeof ROLES)[number];
export const ACTIONS = ["VIEW", "UPLOAD", "EDIT", "APPROVE", "EXPORT", "MANAGE_USERS", "AUDIT"] as const;
export type Action = (typeof ACTIONS)[number];
export const LEVELS = ["L1", "L2", "L3", "L4"] as const;
export type Level = (typeof LEVELS)[number];
export const DOC_STATUSES = ["DRAFT", "IN_REVIEW", "APPROVED", "CHANGES_REQUESTED", "PUBLISHED", "REVISED", "ARCHIVED"] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];
export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
export type Severity = (typeof SEVERITIES)[number];
export const ALERT_STATUSES = ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const;
export const ALERT_CATEGORIES = ["OVERDUE_WORK", "SLA_BREACH", "FAILED_OPERATION", "EMAIL_DELIVERY", "SECURITY", "SYSTEM"] as const;
export const ALERT_SECTIONS = ["all", "critical", "warning", "system", "failed", "pending", "resolved"] as const;
export type AlertSection = (typeof ALERT_SECTIONS)[number];
export const AUDIT_SECTIONS = ["all", "user", "login", "permissions", "security", "system"] as const;
export type AuditSection = (typeof AUDIT_SECTIONS)[number];
export type WfAct = "APPROVED" | "REJECTED" | "RETURNED" | "CANCELLED" | "RESUBMITTED";

/* ───────── auth + shell ───────── */

export const signInSchema = z.looseObject({
  id,
  name: z.string(),
  email: z.string(),
  role: z.string(),
  mustChangePassword: z.boolean(),
  sessionToken: z.string().optional(),
  expiresAt: date.optional(),
});
export type SignIn = z.infer<typeof signInSchema>;

export const department3 = z.looseObject({ id, name: z.string(), slug: z.string() });
export const shellSchema = z.looseObject({
  user: z.looseObject({ id, name: z.string(), email: z.string(), role: z.string() }),
  unread: z.number(),
  departments: z.array(department3),
  access: z.looseObject({
    companyDashboard: z.boolean(),
    workspaces: z.array(z.string()),
    nav: z.array(z.string()),
    landing: z.unknown(),
  }),
});
export type Shell = z.infer<typeof shellSchema>;

/* ───────── dashboard + analytics ───────── */

export const departmentSchema = z.looseObject({
  id,
  number: z.number(),
  name: z.string(),
  slug: z.string(),
  accentColor: z.string(),
  active: z.boolean(),
  _count: z.looseObject({ memberships: z.number() }).optional(),
});
export type Department = z.infer<typeof departmentSchema>;

export const documentLite = z.looseObject({ id, departmentId: z.string(), status: z.string(), createdAt: date });

export const documentSchema = z.looseObject({
  id,
  title: z.string(),
  departmentId: z.string(),
  confidentiality: z.enum(LEVELS),
  status: z.enum(DOC_STATUSES),
  currentVersion: z.number(),
  createdById: z.string().optional(),
  createdAt: date,
  updatedAt: date,
  department: z.looseObject({ id: z.string().optional(), name: z.string() }).optional(),
});
export type DocumentRow = z.infer<typeof documentSchema>;

export const dashboardSchema = z.looseObject({
  departmentTotal: z.number(),
  departments: z.array(departmentSchema),
  documents: z.array(documentLite),
  recent: z.array(documentSchema.extend({ createdBy: z.looseObject({ name: z.string() }).optional() })),
  transitions: z.array(z.looseObject({ targetId: nStr, to: nStr, createdAt: date })),
  powerBI: z.boolean().optional(),
  /** Open approval chains per department they wait on (backend G-23). */
  openApprovals: z.record(z.string(), z.number()).optional(),
});
export type Dashboard = z.infer<typeof dashboardSchema>;

export const analyticsSchema = z.looseObject({
  range: z.string(),
  labels: z.array(z.string()),
  growth: z.looseObject({ documents: z.array(z.number()), users: z.array(z.number()) }),
  flow: z.looseObject({ submitted: z.array(z.number()), approved: z.array(z.number()), changes: z.array(z.number()) }),
  status: z.array(z.looseObject({ name: z.string(), value: z.number() })),
});
export type Analytics = z.infer<typeof analyticsSchema>;

/* ───────── notifications ───────── */

export const notificationSchema = z.looseObject({
  id,
  title: z.string(),
  body: nStr.optional(),
  link: nStr.optional(),
  /** The record it is about (backend G-06), e.g. WorkflowInstance or Alert. */
  targetType: nStr.optional(),
  targetId: nStr.optional(),
  readAt: nDate,
  createdAt: date,
});
export type NotificationRow = z.infer<typeof notificationSchema>;
export const notificationsSchema = z.looseObject({ rows: z.array(notificationSchema), unread: z.number() });

/* ───────── command centre ───────── */

export const commandCentreSchema = z.looseObject({
  asOf: date,
  viewer: z.looseObject({ role: z.string(), financeMember: z.boolean() }),
  filters: z.looseObject({ period: z.string(), dept: nStr }),
  departments: z.array(department3),
  visibleKpis: z.array(z.string()),
  overdue: z.array(z.looseObject({ deptId: z.string(), deptName: z.string(), deptSlug: z.string(), count: z.number(), oldestDueAt: nDate })).nullable(),
  approvals: z
    .array(z.looseObject({ key: z.string(), name: z.string(), step: z.string(), role: nStr, dept: nStr, count: z.number(), oldestDays: z.number().nullable() }))
    .nullable(),
  payments: z
    .looseObject({
      chains: z.number(),
      totalAmount: z.number(),
      awaitingFinance: z.number(),
      awaitingFinanceTotal: z.number(),
      overdue: z.number(),
      byStage: z.array(z.looseObject({ step: z.string(), role: nStr, dept: nStr, count: z.number(), total: z.number() })),
    })
    .nullable(),
  headcount: z.array(z.looseObject({ deptId: z.string(), deptName: z.string(), deptSlug: z.string(), total: z.number() })).nullable(),
  documentCount: z.number(),
  /** Server breakdown for C-07 (backend G-10). */
  documents: z
    .looseObject({
      total: z.number(),
      byStatus: z.array(z.looseObject({ status: z.string(), count: z.number() })),
      byDepartment: z.array(z.looseObject({ deptId: z.string(), count: z.number() })),
    })
    .optional(),
  /** Visible KPI register entries (backend G-10). */
  register: z
    .array(
      z.looseObject({
        id: z.string(),
        area: z.string(),
        label: z.string(),
        definition: z.string(),
        owner: z.string(),
        refresh: z.enum(["daily", "monthly"]),
        live: z.boolean(),
        pendingWave: z.number().nullable(),
        pendingNote: nStr,
      }),
    )
    .optional(),
});
export type CommandCentre = z.infer<typeof commandCentreSchema>;

export const overdueTasksSchema = z.looseObject({
  overdueTasks: z.array(
    z.looseObject({
      id,
      title: z.string(),
      status: z.string(),
      dueAt: nDate,
      departmentId: nStr,
      department: z.looseObject({ name: z.string() }).nullable().optional(),
      assignee: person.nullable().optional(),
    }),
  ),
});

/* ───────── alerts ───────── */

export const alertSchema = z.looseObject({
  id,
  seq: z.number(),
  title: z.string(),
  description: nStr,
  category: z.string(),
  severity: z.enum(SEVERITIES),
  status: z.enum(ALERT_STATUSES),
  module: z.string(),
  source: z.string(),
  sourceId: nStr,
  link: nStr,
  departmentId: nStr,
  occurredAt: date,
  lastSeenAt: date,
  occurrences: z.number(),
  acknowledgedAt: nDate,
  resolvedAt: nDate,
  resolutionNote: nStr,
  autoResolved: z.boolean(),
  department: person.nullable(),
  assignee: person.nullable(),
  acknowledgedBy: person.nullable(),
  resolvedBy: person.nullable(),
});
export type Alert = z.infer<typeof alertSchema>;

export const alertListSchema = z.looseObject({
  alerts: z.array(alertSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  sections: z.record(z.string(), z.number()),
  openBySeverity: z.record(z.string(), z.number()),
  byStatus: z.record(z.string(), z.number()),
  modules: z.array(z.string()),
  canScan: z.boolean(),
});
export type AlertList = z.infer<typeof alertListSchema>;

export const alertDetailSchema = z.looseObject({
  alert: alertSchema,
  history: z.array(z.looseObject({ id, action: z.string(), createdAt: date, detail: z.unknown(), actor: person.nullable() })),
  assignable: z.array(person),
});
export type AlertDetail = z.infer<typeof alertDetailSchema>;

export const scanResultSchema = z.looseObject({
  reminded: z.number().optional(),
  escalated: z.number().optional(),
  workflows: z.record(z.string(), z.number()).optional(),
  alerts: z.record(z.string(), z.number()).optional(),
});
export type ScanResult = z.infer<typeof scanResultSchema>;

/* ───────── users ───────── */

export const userSchema = z.looseObject({
  id,
  name: z.string(),
  email: z.string(),
  status: z.enum(["ACTIVE", "DISABLED"]),
  invitePending: z.boolean(),
  createdAt: date,
  role: z.string(),
  memberships: z.array(z.looseObject({ id, departmentId: z.string(), departmentName: z.string() })),
});
export type User = z.infer<typeof userSchema>;

export const grantSchema = z.looseObject({
  id,
  userId: z.string(),
  userName: z.string(),
  departmentName: z.string(),
  action: z.string(),
  reason: z.string(),
  grantedByName: z.string(),
  expiresAt: nDate,
  revokedAt: nDate,
  confidentiality: nStr,
  createdAt: date,
});
export type Grant = z.infer<typeof grantSchema>;

export const directorySchema = z.looseObject({
  isSuperAdmin: z.boolean(),
  currentUserId: z.string(),
  roles: z.array(z.string()),
  departments: z.array(z.looseObject({ id, number: z.number(), name: z.string() })),
  users: z.array(userSchema),
  grants: z.array(grantSchema),
  /** People per role over the whole directory (E-03). Newer servers only. */
  roleCounts: z.record(z.string(), z.number()).optional(),
  /** Whole-directory counts for the stat tiles (E-01). ACTIVE excludes pending invites. */
  statusCounts: z.looseObject({ ACTIVE: z.number(), DISABLED: z.number(), INVITE_PENDING: z.number() }).optional(),
  /** Users matching the filters; with page/pageSize when the list was asked for in pages (G-12). */
  total: z.number().optional(),
  page: z.number().optional(),
  pageSize: z.number().optional(),
});
export type Directory = z.infer<typeof directorySchema>;

/* ───────── workflows ───────── */

export const wfStepSchema = z.looseObject({
  name: z.string(),
  role: z.string(),
  dept: nStr.optional(),
  tiers: z.array(z.looseObject({ upTo: z.number(), role: z.string(), dept: nStr.optional() })).optional(),
});
export type WfStep = z.infer<typeof wfStepSchema>;

export const wfDefinitionSchema = z.looseObject({ id, key: z.string(), name: z.string(), wave: z.number(), slaDays: z.number(), steps: z.array(wfStepSchema) });
export type WfDefinition = z.infer<typeof wfDefinitionSchema>;

export const wfInstanceSchema = z.looseObject({
  id,
  requesterId: z.string(),
  title: z.string(),
  amount: money,
  relatedType: nStr.optional(),
  relatedId: nStr.optional(),
  status: z.enum(["IN_PROGRESS", "REVISION_REQUESTED", "COMPLETED", "CANCELLED", "REJECTED"]),
  currentStep: z.number(),
  dueAt: nDate,
  createdAt: date,
  updatedAt: date,
  definition: wfDefinitionSchema,
  requester: personEmail,
  approvals: z.array(z.looseObject({ id, stepIndex: z.number(), decision: z.string(), comment: nStr, decidedAt: date, actor: person.nullable() })),
});
export type WfInstance = z.infer<typeof wfInstanceSchema>;

export const wfRow = z.looseObject({
  instance: wfInstanceSchema,
  actions: z.array(z.enum(["APPROVED", "REJECTED", "RETURNED", "CANCELLED", "RESUBMITTED"])),
  /** GET /api/workflows/:id only: the chain waits at the viewer's own tier (backend G-08). */
  atMyTier: z.boolean().optional(),
});
export type WfRow = z.infer<typeof wfRow>;
export const wfDeskSchema = z.looseObject({ startedByMe: z.array(wfRow), awaitingMine: z.array(wfRow), definitions: z.array(wfDefinitionSchema) });
export type WfDesk = z.infer<typeof wfDeskSchema>;

/* ───────── documents ───────── */

export const documentListSchema = z.looseObject({
  documents: z.array(documentSchema),
  departments: z.array(departmentSchema),
  uploadDepartments: z.array(departmentSchema),
  // Paging and per-status counts (gap G-12). Optional: older servers send the newest 100 only.
  total: z.number().optional(),
  page: z.number().optional(),
  pageSize: z.number().optional(),
  counts: z.record(z.string(), z.number()).optional(),
});
export type DocumentList = z.infer<typeof documentListSchema>;

export const versionSchema = z.looseObject({
  id,
  version: z.number(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  changeNote: nStr,
  createdAt: date,
  createdBy: personEmail,
});
export type DocVersion = z.infer<typeof versionSchema>;

export const documentDetailSchema = z.looseObject({
  document: documentSchema.extend({ createdBy: personEmail, versions: z.array(versionSchema) }),
  canEdit: z.boolean(),
  canApprove: z.boolean(),
  transitions: z.array(z.enum(DOC_STATUSES)),
});
export type DocumentDetail = z.infer<typeof documentDetailSchema>;

/* ───────── audit ───────── */

export const auditEventSchema = z.looseObject({
  id,
  actorId: nStr,
  actorEmail: nStr,
  action: z.string(),
  targetType: z.string(),
  targetId: nStr,
  departmentId: nStr,
  outcome: z.enum(["SUCCESS", "DENIED", "FAILED"]),
  detail: z.unknown(),
  createdAt: date,
  actor: personEmail.nullable(),
  department: person.nullable(),
});
export type AuditEvent = z.infer<typeof auditEventSchema>;

export const auditListSchema = z.looseObject({
  events: z.array(auditEventSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  sections: z.record(z.string(), z.number()),
  outcomes: z.record(z.string(), z.number()),
  options: z.looseObject({ actions: z.array(z.string()), actors: z.array(personEmail), departments: z.array(person) }),
});
export type AuditList = z.infer<typeof auditListSchema>;

/* ───────── email settings ───────── */

export const senderSchema = z.looseObject({
  id,
  name: z.string(),
  kind: z.enum(["SYSTEM", "DEPARTMENT"]),
  department: department3.nullable(),
  provider: z.string(),
  host: z.string(),
  port: z.number(),
  security: z.enum(["SSL_TLS", "STARTTLS"]),
  username: z.string(),
  passwordSet: z.boolean(),
  fromEmail: z.string(),
  fromName: z.string(),
  replyTo: nStr,
  enabled: z.boolean(),
  lastTestAt: nDate,
  lastTestOk: z.boolean().nullable(),
  lastTestError: nStr,
  lastTestEmailAt: nDate,
  lastTestEmailOk: z.boolean().nullable(),
});
export type Sender = z.infer<typeof senderSchema>;

export const routeSchema = z.looseObject({
  event: z.string(),
  label: z.string(),
  scope: z.string(),
  trigger: z.string().optional(),
  locked: z.boolean(),
  overridden: z.boolean(),
  department: person.nullable(),
  sender: z.looseObject({ id, name: z.string(), fromEmail: z.string() }).nullable(),
  effective: z.string(),
});
export type EmailRoute = z.infer<typeof routeSchema>;

export const emailLogSchema = z.looseObject({
  id,
  event: nStr,
  eventLabel: nStr,
  recipient: z.string(),
  subject: z.string().nullable().optional(),
  status: z.string(),
  senderEmail: nStr.optional(),
  department: nStr,
  attempts: z.number(),
  lastError: nStr,
  createdAt: date,
  updatedAt: date,
});
export type EmailLog = z.infer<typeof emailLogSchema>;

/** GET /api/admin/email/activity (gap G-17): every email, paged, recipients masked by the server. */
export const emailActivitySchema = z.looseObject({
  activity: z.array(emailLogSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});

export const emailOverviewSchema = z.looseObject({
  keyConfigured: z.boolean(),
  hrDeliveryMode: z.string(),
  fallbackPolicy: z.enum(["ENVIRONMENT", "FAIL"]),
  totals: z.looseObject({ senders: z.number(), active: z.number(), disabled: z.number(), systemConfigured: z.boolean() }),
  delivery7d: z.looseObject({ queued: z.number(), sending: z.number(), accepted: z.number(), delivered: z.number(), failed: z.number(), retrying: z.number() }),
  senders: z.array(senderSchema),
  routing: z.array(routeSchema),
  departments: z.array(department3),
  recentFailed: z.array(emailLogSchema),
  recentActivity: z.array(emailLogSchema),
});
export type EmailOverview = z.infer<typeof emailOverviewSchema>;

export const smtpTestSchema = z.looseObject({ ok: z.boolean(), code: nStr, message: z.string(), ms: z.number().optional() });
export type SmtpTest = z.infer<typeof smtpTestSchema>;

/* ───────── devices (push) ───────── */

export const deviceSchema = z.looseObject({ id, platform: z.string(), topics: z.array(z.string()) });
export const devicesSchema = z.looseObject({ devices: z.array(deviceSchema), topics: z.array(z.string()) });

/* ───────── generic ───────── */

/* ───────── search (backend G-05) ───────── */

export const searchSchema = z.looseObject({
  q: z.string(),
  documents: z.array(
    z.looseObject({
      id,
      title: z.string(),
      status: z.enum(DOC_STATUSES),
      confidentiality: z.enum(LEVELS),
      departmentId: z.string(),
      currentVersion: z.number(),
      updatedAt: date,
      department: person.nullable(),
    }),
  ),
  users: z.array(z.looseObject({ id, name: z.string(), email: z.string(), status: z.string(), role: z.string() })),
  workflows: z.array(
    z.looseObject({
      id,
      title: z.string(),
      status: z.string(),
      amount: money,
      createdAt: date,
      definition: z.looseObject({ key: z.string(), name: z.string() }),
      requester: person,
    }),
  ),
  departments: z.array(department3),
  counts: z.looseObject({ documents: z.number(), users: z.number(), workflows: z.number(), departments: z.number() }),
});
export type SearchResults = z.infer<typeof searchSchema>;

/* ───────── one user (backend G-11) ───────── */

export const userDetailSchema = z.looseObject({
  id,
  name: z.string(),
  email: z.string(),
  status: z.enum(["ACTIVE", "DISABLED"]),
  invitePending: z.boolean(),
  role: z.string(),
  history: z.looseObject({ documents: z.number(), tasks: z.number(), approvals: z.number(), grants: z.number(), auditEntries: z.number() }),
});
export type UserDetail = z.infer<typeof userDetailSchema>;

export const anyOk = z.unknown();
