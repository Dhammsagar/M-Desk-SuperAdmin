# M-DESK Super Admin mobile app: API contract

Source of truth: the backend repo `M-Desk_be` at commit `e09595e` (Next.js 15 route handlers in
`src/app/api/**/route.ts`, logic in `src/lib/*`, schema in `prisma/schema.prisma`). The backend was
read only; nothing in it was changed.

Screen IDs (A-01 … K-04) refer to `docs/MDESK_Super_Admin_Mobile_App_Screen_Designs.pdf`.

Contents

1. Conventions (base URL, envelope, errors, dates)
2. How auth works today, and what a React Native client needs
3. Enums
4. Password rules
5. Pagination
6. Routes by module
7. GAPS: what the designs need that the backend does not have
8. Screen → route map

---

## 1. Conventions

| Item | Value |
|---|---|
| Base URL | `EXPO_PUBLIC_API_BASE_URL`, e.g. `http://<lan-ip>:4000` in dev. All paths below start with `/api`. |
| Request body | JSON (`Content-Type: application/json`), except uploads (`multipart/form-data`). Some auth routes return **415 UNSUPPORTED_MEDIA_TYPE** if the content type is not JSON. |
| Success body | `{ "data": <payload> }`, status 200 (201 for creates noted below). |
| Error body | RFC 7807, `Content-Type: application/problem+json`:<br>`{ type, title, status, detail, code, error: { code, message } }`<br>Read `code` for logic and `detail` (same as `error.message`) for text shown to the user. |
| Validation errors | Zod failures → **422 `VALIDATION`**, `detail` = all issue messages joined with `"; "`. A few hand-written checks use **400 `VALIDATION`** (workflows, alerts). Treat 400 and 422 `VALIDATION` the same. |
| Unique-constraint clash | Prisma P2002 → **409 `CONFLICT`** "Record already exists". |
| Unexpected | **500 `INTERNAL`** "Internal error". |
| Dates | JSON dates are ISO-8601 UTC strings. Date-only **filters** (`from`, `to`) are `YYYY-MM-DD` read as **India time** (IST, +05:30); `to` is inclusive. |
| Money | `amount` on workflows is a Prisma Decimal, serialised as a **string** (e.g. `"620000"`). Parse with `Number()`. Format on the phone with en-IN (lakh) grouping. |
| IDs | cuid strings. Alerts also have a human number `seq` (shown as "Alert #41"). |
| CORS | `src/middleware.ts` only adds CORS headers for origins in `FRONTEND_ORIGINS` and answers OPTIONS with 403 for others. A React Native app sends no `Origin` and no preflight, so CORS does not affect it. |

Common status codes on every authenticated route:

| Status | `code` | Meaning | App behaviour |
|---|---|---|---|
| 401 | `UNAUTHENTICATED` | No session, expired, revoked, or account disabled | Wipe cache + SecureStore → A-11 |
| 403 | `PASSWORD_CHANGE_REQUIRED` | Session exists but `mustChangePassword` is set | Go to A-07 |
| 403 | `FORBIDDEN` | Signed in but not allowed (message varies) | "Not allowed" toast; never assume a role |
| 404 | `NOT_FOUND` | Missing **or** not visible (the server hides existence) | "Not found" state |
| 409 | various | State conflict (see each route) | Reload the record and say so |
| 422 / 400 | `VALIDATION` | Bad input | Show `detail` inside the form/sheet |
| 429 | `TOO_MANY_ATTEMPTS`, `TOO_SOON`, `TOO_MANY_TESTS` | Throttled | Show `detail` |

---

## 2. Auth

### 2.1 How it works today

- **Cookie session only.** `POST /api/auth/login` (or `/api/auth/otp/verify`) creates a row in the
  `Session` table and sets cookie **`mdesk_session`**: 64 hex chars (32 random bytes), `httpOnly`,
  `SameSite=Lax`, `Secure` in production, `Path=/`. Only the SHA-256 hash of the token is stored.
  The token is **never** returned in the response body (README says this on purpose).
- **Reading the session.** `loadSession()` (`src/lib/session.ts`) reads only the cookie (via
  `next/headers` `cookies()`). Every protected route calls `requireSession()` /
  `requireSuperAdmin()` (`src/lib/authorize.ts`), which use `loadSession()`. A test
  (`tests/route-gate-scan.test.ts`) checks every route calls `requireSession` unless allow-listed.
- **Expiry.** Fixed **7 days** from sign-in (`SESSION_DAYS = 7`). No sliding renewal, no idle
  timeout. "Keep me signed in" does not exist on the server.
- **Revocation.** A session ends when: it expires; the user is disabled (`PATCH /api/users` deletes
  all their sessions, and `getSessionFromToken` also rejects any non-`ACTIVE` user); the user
  changes or resets their password (**all** sessions deleted, including the current one); or the
  user signs out (only that session). Any of these → next request is **401**.
- **CSRF.** No CSRF token. Protection is `SameSite=Lax` plus the CORS allow-list. Not relevant to a
  bearer-token client.
- **Throttling** (`src/lib/login.ts`): every login failure answers **403 `FORBIDDEN`
  "Invalid email or password"** (same text for unknown email, wrong password, disabled, no password
  yet) after a constant-time bcrypt compare. Limits per 15 min: **20 failures per IP** (memory),
  **10 failures per account** (counted from `LOGIN_FAILED` audit rows). Over the limit → **429
  `TOO_MANY_ATTEMPTS`** "Too many sign-in attempts. Please wait 15 minutes and try again."
  Each failure writes a `LOGIN_FAILED` audit row (`outcome: DENIED`, `detail.reason` =
  `unknown | inactive | password-not-set | bad-password | bad-otp`). 5+ failures for one email in a
  day raise a Security alert (MEDIUM; HIGH at 10, CRITICAL at 20).
- **Role gate.** `GET /api/shell` returns `user.role`. Only `SUPER_ADMIN` may use this app (OD-01).
  The server has no mobile-specific gate; the app must sign out (`POST /api/auth/logout`) when the
  role is anything else.

### 2.2 What a React Native client needs (input for Step 1)

React Native's Android networking does keep cookies in an OkHttp cookie jar, but that jar is
outside our control: it is not in SecureStore, it can't be wiped reliably on 401, and it would sit
next to any `WebView`. The designs require tokens only in SecureStore. So the **minimum backend
change** is:

1. **Accept a bearer token on every route.** In `loadSession()` read
   `Authorization: Bearer <token>` from `headers()` first, fall back to the `mdesk_session` cookie.
   Both go through the same `getSessionFromToken()` → same `Session` table, same
   `requireSession()` / `authorize()` checks. No second auth path.
2. **Return the token to the mobile client only.** On `POST /api/auth/login` and
   `POST /api/auth/otp/verify`, when the request carries an explicit opt-in (e.g. header
   `X-MDesk-Client: mobile`), add `sessionToken` and `expiresAt` to the `data` payload and do **not**
   set the cookie. Browsers keep the current behaviour (no token in JS).
3. **Sign-out by bearer.** `revokeCurrentSession()` must delete the session named by the bearer
   token, not only the cookie one.
4. **Device push tokens** (see GAP G-02): `POST /api/devices { fcmToken, platform }` and
   `DELETE /api/devices` on sign-out, audited like the rest.

Client rules after that change:

- Store `sessionToken` in `expo-secure-store` only. Send `Authorization: Bearer <token>` on every
  request.
- After a password change (A-07/K-02) the server deletes **every** session including this one. The
  app should sign in again silently with the new password it already holds in memory, then call
  `/api/shell`. This keeps "You're signed in on this phone" (A-08) true without a backend change.
- On 401 from any route: wipe SecureStore + React Query cache → A-11.

### 2.3 Auth routes

All are public (no session) unless marked.

#### `POST /api/auth/login`: A-02, A-04
Body `{ email: string, password: string }` (email is trimmed + lower-cased; max 254; password 1–1024).
200 →
```ts
{ id: string; name: string; email: string;
  role: RoleName;                 // gate on "SUPER_ADMIN" via /api/shell, not this
  mustChangePassword: boolean;    // true → A-07
  financeRole: FinanceRole | null; financeRoleLabel: string | null;
  permissions: string[]; readOnly: boolean }
```
Errors: 422 `VALIDATION`; 403 `FORBIDDEN` "Invalid email or password"; 429 `TOO_MANY_ATTEMPTS`.
Audit: `LOGIN_SUCCESS` / `LOGIN_FAILED`.

#### `POST /api/auth/otp/send`: A-03
Body `{ phone: string }`. Accepts 10 digits, `91xxxxxxxxxx`, or `+91…`; anything else → 422
"Enter a valid 10-digit Indian mobile number". Always 200 `{ sent: true }` whether or not the number
is registered. Code: 6 digits, valid **10 min**, SMS via Fast2SMS.
Errors: 429 `TOO_SOON` (60 s between codes per account); 429 `TOO_MANY_ATTEMPTS` (5 sends / 10 min / IP).
The phone is matched against the HR employee record, or `User.phone` for accounts without one
(the Super Admin's case).

#### `POST /api/auth/otp/verify`: A-03
Body `{ phone: string, otp: string }` (spaces removed). 200 → same shape as login.
Errors: 403 `FORBIDDEN` "Invalid or expired OTP"; 429 `TOO_MANY_ATTEMPTS` (10 wrong / 10 min / IP,
or 5 wrong codes for this OTP, which cancels it). Audit: `LOGIN_SUCCESS` (`detail.method: "otp"`),
`LOGIN_FAILED` (`reason: "bad-otp"`).

#### `POST /api/auth/logout`: K-04, A-09, A-11 (session required; works while password change pending)
200 `{ loggedOut: true }`. Audit `LOGOUT`. 401 if already signed out (treat as success).

#### `GET /api/auth/session` (session; works while password change pending)
200 `{ id, name, email, role, mustChangePassword }`.

#### `GET /api/auth/me` (session; works while password change pending)
200 → same shape as login.

#### `POST /api/auth/forgot-password`: A-05, A-06
Body `{ email }`. Always 200 `{ message: "If an account exists with this email address, a password
reset link has been sent. Please check your inbox and spam folder." }`. The email is sent after the
response. Link lifetime **10 min**, single use, max 3 per account per hour, 60 s cooldown, 10 per IP
per 15 min (silently dropped beyond).
Errors: 415 (not JSON), 422.
The emailed link is `${APP_BASE_URL}/login/reset-password#token=<64 hex>`. **The token is in the
URL fragment (`#token=`), not the query string (`?token=`)** as the build prompt says. The deep-link
handler must read the fragment.

#### `POST /api/auth/reset-password/validate`: A-07 (from link)
Body `{ token }`. 200 `{ valid: boolean }` (one answer for missing, wrong, expired, used).

#### `POST /api/auth/reset-password`: A-07 (from link)
Body `{ token: /^[a-f0-9]{64}$/, newPassword, confirmPassword? }`. 200 `{ passwordReset: true }`.
Signs the user out everywhere. Errors: 415; 422 (rules / "Passwords do not match");
400 `INVALID_RESET_LINK` "This password reset link is invalid or has expired. Please request a new
password reset link." Audit `PASSWORD_RESET_COMPLETED`.

#### `POST /api/auth/set-password/validate`, `POST /api/auth/set-password`
Invitation links (`/login/set-password#token=…`, 24 h, single use). Same shapes as reset;
200 `{ valid }` / `{ passwordSet: true }`; 400 `INVALID_SETUP_LINK`. Not a Super Admin mobile flow,
but the deep-link handler should recognise it and open the web page.

#### `POST /api/auth/change-password`: A-07 (first sign-in), K-02 (session; works while password change pending)
Body `{ currentPassword, newPassword }`. 200 `{ changed: true }`. Ends **all** sessions of the
user, including the caller's (see 2.2).
Errors: 422 (rules); 403 `INVALID_CURRENT_PASSWORD` "Your current password is incorrect";
429 `TOO_MANY_ATTEMPTS` (5 wrong current passwords / 15 min); 409 `CONFLICT` "Your password was
changed in the meantime. Sign in again." Audit `PASSWORD_CHANGED` / `PASSWORD_CHANGE_FAILED`.
(Also accepts `{ token, newPassword }` for old invitation clients; don't use.)

---

## 3. Enums

From `prisma/schema.prisma` unless noted.

**RoleName**: `SUPER_ADMIN`, `ADMIN`, `DEPT_AUDITOR`, `MANAGER`, `HR_ADMIN`, `OFFICER`,
`FIELD_STAFF`, `CASUAL_SEASONAL`, `EXTERNAL_GUEST`, `SYSTEM_DATA_COMPLIANCE`.
Command Centre tiers (`tierOf`): T1 = `SUPER_ADMIN`; T2 = `ADMIN`, `MANAGER`, `HR_ADMIN`; T3 = everyone else.
Role descriptions shown in E-03/E-07 ("Head of a department…") live in the **web frontend**
(`ROLE_INFO`), not in this backend; the app must carry its own copy (GAP G-13).

**UserStatus**: `ACTIVE`, `DISABLED`. "Invite pending" is not a status: it is `invitePending: true`
on `GET /api/users` (no password set yet).

**Action** (permissions): `VIEW`, `UPLOAD`, `EDIT`, `APPROVE`, `EXPORT`, `MANAGE_USERS`, `AUDIT`.
"All access" = `VIEW, UPLOAD, EDIT, APPROVE, EXPORT` (sent as `action: "ALL"`).

**Confidentiality**: `L1` Everyone, `L2` Department (default), `L3` Restricted, `L4` Confidential.
L4 named access = a `VIEW` grant with `confidentiality: "L4"`; Super Admin only.

**DocStatus**: `DRAFT`, `IN_REVIEW`, `APPROVED`, `CHANGES_REQUESTED`, `PUBLISHED`, `REVISED`, `ARCHIVED`.
Allowed moves (`TRANSITIONS`, `src/lib/documents.ts`):

| From | To |
|---|---|
| DRAFT | IN_REVIEW |
| IN_REVIEW | APPROVED, CHANGES_REQUESTED (blocked with 409 while a review chain is live) |
| CHANGES_REQUESTED | IN_REVIEW, DRAFT |
| APPROVED | PUBLISHED |
| PUBLISHED | REVISED, ARCHIVED |
| REVISED | IN_REVIEW, DRAFT |
| ARCHIVED | (none) |

**AlertSeverity**: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`.
**AlertStatus**: `OPEN`, `ACKNOWLEDGED`, `RESOLVED`.
**AlertCategory**: `OVERDUE_WORK`, `SLA_BREACH`, `FAILED_OPERATION`, `EMAIL_DELIVERY`, `SECURITY`, `SYSTEM`.
**Alert sections** (query `section`): `all`, `critical` (open CRITICAL), `warning` (open HIGH+MEDIUM),
`system` (SYSTEM+SECURITY), `failed` (FAILED_OPERATION+EMAIL_DELIVERY), `pending` (not resolved), `resolved`.

**WfStatus** (workflow instance): `IN_PROGRESS`, `REVISION_REQUESTED` (returned), `COMPLETED`,
`CANCELLED`, `REJECTED`. Terminal: COMPLETED, CANCELLED, REJECTED.
**ApprovalDecision** (stored on each step): `APPROVED`, `RETURNED`, `REJECTED`, `DELEGATED`.
**Workflow act** (request body): `APPROVED`, `REJECTED`, `RETURNED` (approver);
`CANCELLED`, `RESUBMITTED` (requester or Super Admin).
Seeded definitions (`prisma/seed.ts`):

| key | name | SLA (working days) | steps |
|---|---|---|---|
| `leave_request` | Leave request | 1 | Line manager (MANAGER, own dept) |
| `purchase_requisition` | Purchase requisition → payment | 5 | Dept head (MANAGER) → Finance review (ADMIN, finance-accounts) → DoA approval (tiers) |
| `vendor_invoice` | Vendor invoice → payment approval | 3 | Finance verification (ADMIN, finance) → DoA approval (tiers) |
| `document_approval` | Document creation → approval → archival | 3 | Dept head (MANAGER, document's dept) |
| `it_access` | IT access request / revocation | 1 | Line manager (MANAGER) → Data owner (ADMIN, technology-mis) |

Money types (need `amount`): `purchase_requisition`, `vendor_invoice`. DoA tiers are in each
definition's `steps[].tiers[] { upTo, role, dept }` and are **placeholders** (OD-05).

**TaskStatus**: `OPEN`, `IN_PROGRESS`, `SUBMITTED`, `REVISION_REQUESTED`, `COMPLETED`, `CANCELLED`, `ON_HOLD`, `BLOCKED`.

**AuditOutcome**: `SUCCESS`, `DENIED`, `FAILED`.
**Audit sections** (query `section`): `all`, `user`, `login`, `permissions`, `security`, `system`.

**EmailStatus**: `QUEUED`, `SENDING`, `SENT_TO_PROVIDER` ("Accepted by SMTP"), `DELIVERED`,
`BOUNCED`, `FAILED`, `RETRY_SCHEDULED`.
**EmailSenderKind**: `SYSTEM`, `DEPARTMENT`. **SmtpSecurity**: `SSL_TLS`, `STARTTLS`.
**Email fallback policy**: `ENVIRONMENT` (use server SMTP settings), `FAIL` (do not send; mark failed).

**Audit action names** (the `action` string; not an enum in the DB). Relevant to this app:

| Area | Actions |
|---|---|
| Sign-in | `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT` |
| Password | `PASSWORD_CHANGED`, `PASSWORD_CHANGE_FAILED`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET_COMPLETED`, `PASSWORD_RESET_EMAIL_FAILED`, `PASSWORD_SETUP_ISSUED`, `PASSWORD_SETUP_COMPLETED` |
| Users | `USER_CREATED`, `USER_INVITATION_EMAIL_SENT`, `USER_INVITATION_EMAIL_FAILED`, `USER_UPDATED`, `USER_ROLE_CHANGED`, `USER_DISABLED`, `USER_ENABLED`, `USER_DELETED`, `HR_ROLE_ACCESS_GRANTED` |
| Access | `MEMBERSHIP_ADDED`, `MEMBERSHIP_REMOVED`, `GRANT_CREATED`, `GRANT_REVOKED`, `DENIED_<ACTION>` (e.g. `DENIED_VIEW`), `DENIED_DOCUMENT_VIEW`, `DENIED_WF_ACT`, `DENIED_TASK_TRANSITION` |
| Documents | `DOCUMENT_CREATED`, `DOCUMENT_VERSION_CREATED`, `DOCUMENT_STATUS_CHANGED`, `DOCUMENT_DOWNLOADED`, `DOCUMENT_LIST_EXPORTED`, `DOCUMENT_REVIEW_CH_START_FAILED` |
| Workflows | `WF_STARTED`, `WF_APPROVED`, `WF_REJECTED`, `WF_RETURNED`, `WF_CANCELLED`, `WF_RESUBMITTED`, `WF_SCAN` |
| Alerts | `ALERT_RAISED`, `ALERT_ACKNOWLEDGED`, `ALERT_ASSIGNED`, `ALERT_RESOLVED`, `ALERT_REOPENED`, `ALERT_AUTO_RESOLVED`, `ALERT_EXPORTED` |
| Audit | `AUDIT_EXPORTED` |
| Email | `EMAIL_SENDER_CREATED`, `EMAIL_SENDER_UPDATED`, `EMAIL_SENDER_DELETED`, `EMAIL_SENDER_TEST_CONNECTION`, `EMAIL_SENDER_TEST_EMAIL`, `EMAIL_ROUTE_CHANGED`, `EMAIL_ROUTE_CHANGE_DENIED`, `EMAIL_FALLBACK_POLICY_CHANGED` |
| Jobs | `JOB_RUN`, `TASK_SCAN`, `TECH_SCAN`, `AUTOMATION_RAN` |

The design names `LIST_EXPORTED` (G-08); the server writes `DOCUMENT_LIST_EXPORTED`. HR, Tech,
Finance and Animal Health modules write many more `HR_*`, `TECH_*`, `FINANCE_*` actions; show them
as-is (prettified) in Audit Logs. The full list is `GET /api/audit` → `options.actions`.

---

## 4. Password rules

There is **no `lib/password-rules.ts`** in the backend. The single policy is `newPasswordSchema` in
`src/lib/validation.ts`, used by invitation setup, reset and change:

| Rule | Server message |
|---|---|
| At least 8 characters | "Password must be at least 8 characters" |
| At least one letter `[A-Za-z]` | "Password must include a letter" |
| At least one digit `[0-9]` | "Password must include a digit" |
| At most **72 bytes** UTF-8 (bcrypt limit) | "Password must be at most 72 bytes" |
| `confirmPassword` (optional) must equal `newPassword` | "Passwords do not match" |

"Not the same as the old password" (A-07) is **not** enforced by the server (GAP G-09). The app can
check it on the first-sign-in path, where it knows the temporary password it just used.

---

## 5. Pagination

There is no single pagination format. Three patterns:

1. **Page/size** (alerts, audit). Query `page` (1-based, default 1) and `pageSize`. Response
   includes `total`, `page`, `pageSize`. Alerts: `pageSize` default 20, max 100. Audit: default 25,
   max 100. Use 25 for alerts and 50 for audit as the designs say. Last page when
   `page * pageSize >= total`.
2. **Capped lists, no paging**: documents (newest 100), notifications (newest 100), workflows
   "awaiting me" (open chains ordered by due date, first 200 scanned), email activity (latest 25)
   and recent failures (latest 10).
3. **Everything at once**: users, grants, departments (`GET /api/users`), "my requests"
   (`GET /api/workflows/desk`), command-centre aggregates.

GAP G-12 asks for page/size on users, documents and workflows.

---

## 6. Routes by module

`S` = any signed-in user (then the route's own rule applies), `SA` = Super Admin only
(`requireSuperAdmin`, 403 `FORBIDDEN` "Super Admin access required" otherwise).

### 6.1 Shell: role gate, nav, unread (A-01, A-10 → F5, B-08)

#### `GET /api/shell` (S)
```ts
{ user: { id: string; name: string; email: string; role: RoleName };
  unread: number;                                   // bell badge
  departments: { id: string; name: string; slug: string }[];   // all active ones for SA
  access: {
    companyDashboard: boolean;                      // true for SA
    workspaces: ("hr" | "finance" | "tech" | "animal-health")[];
    nav: ("dashboard"|"workspaces"|"my"|"my-hr"|"documents"|"it"|"workflows"|"users"|"audit"|"exceptions"|"command-centre"|"settings")[];
    landing: { kind: "company" } | { kind: "workspace"; module: string } | { kind: "choose" } | { kind: "employee" };
  } }
```
Errors: 401; 403 `PASSWORD_CHANGE_REQUIRED` → A-07. **Gate:** `user.role === "SUPER_ADMIN"` → Home,
else A-09 + `POST /api/auth/logout`.
Workspace slugs: hr → `hr-administration`, finance → `finance-accounts`, tech → `technology-mis`,
animal-health → `animal-health-veterinary-services`.

### 6.2 Home dashboard (B-01 … B-07)

#### `GET /api/dashboard` (S; Super Admin, or Admin/Manager of Executive Leadership)
```ts
{ departmentTotal: number;
  departments: { id; number: number; name; slug; accentColor: string; active: boolean;
                 createdAt; updatedAt; _count: { memberships: number } }[];   // active only, by number
  documents: { id; departmentId; status: DocStatus; createdAt }[];          // every visible doc
  recent: (Document & { department: { name }; createdBy: { name };
           versions: [{ mimeType; createdBy: { name } }] })[];             // newest 5
  transitions: { targetId: string; to: DocStatus | null; createdAt }[];    // last 7 days
  powerBI: boolean }
```
403 `FORBIDDEN` "The company dashboard is for Management and the Super Admin".
Derivable on the phone: Active Departments = `departments.length`; Documents Shared =
`documents.length`, "+N this week" from `createdAt`; per-department document counts (B-05) by
grouping `documents` on `departmentId`; status donut. Not available: Total Projects, featured
projects, business platforms (static web content, GAP G-15); Pending Approvals (use
`GET /api/workflows/desk` → `awaitingMine.length`).

#### `GET /api/analytics?range=1d|7d|30d|90d|12m` (S): B-03
```ts
{ range; labels: string[];
  growth: { documents: number[]; users: number[] };                 // cumulative
  flow: { submitted: number[]; approved: number[]; changes: number[] };
  status: { name: string; value: number }[] }
```
Unknown range falls back to `30d`. `Cache-Control: no-store`.

### 6.3 Notifications (B-10, bell badge)

#### `GET /api/notifications` (S)
`{ rows: { id; userId; title; body: string|null; link: string|null; readAt: string|null; createdAt }[]; unread: number }`
Newest 100. `link` is a **web path** (e.g. `/exceptions`, `/workflows`, `/my`), not a record id
(GAP G-06). No category field for the All/Alerts/Approvals/Documents chips (GAP G-07).

#### `GET /api/notifications/unread` (S)
`{ unread: number }`.

#### `POST /api/notifications/read` (S)
Body `{ id?: string }`. With `id`: mark one; without: mark all. 200 `{ marked: number }`.
404 `NOT_FOUND` if the id isn't yours.

#### Push: `GET/POST/DELETE /api/push/subscribe`
Web Push (VAPID) only. `POST { endpoint, keys: { p256dh, auth } }`. **Not usable for FCM**
(GAP G-02).

### 6.4 Search (B-09)

**No search endpoint exists** (GAP G-05). Only per-module filters: documents `?q=` (title),
alerts `?q=`, audit `?q=`.

### 6.5 Command Centre (C-01 … C-08)

#### `GET /api/command-centre?dept=<slug>|all&period=7d|30d|90d|all` (S)
Unknown `dept` → all departments; unknown `period` → `all`.
```ts
{ asOf: string;                                   // server time; live tiles are never stale
  viewer: { role: RoleName; financeMember: boolean };
  filters: { period: "7d"|"30d"|"90d"|"all"; dept: string | null };
  departments: { id; name; slug }[];
  visibleKpis: string[];   // ids from KPI_REGISTER the viewer may see
  overdue:   { deptId; deptName; deptSlug; count: number; oldestDueAt: string|null }[] | null;   // C-04
  approvals: { key; name; step: string; role: RoleName|null; dept: string|null;
               count: number; oldestDays: number|null }[] | null;                              // C-05 (past SLA only)
  payments:  { chains: number; totalAmount: number; awaitingFinance: number;
               awaitingFinanceTotal: number; overdue: number;
               byStage: { step; role; dept; count: number; total: number }[] } | null;         // C-06
  headcount: { deptId; deptName; deptSlug; total: number; byRole: Record<RoleName, number> }[] | null; // C-08
  documentCount: number }                                                                         // C-07 total only
```
`null` = the viewer's tier may not see that KPI (Super Admin sees all). Tabs to show = those with
non-null data. KPI ids: live `overdue_tasks`, `approval_backlog`, `payment_backlog`, `headcount`;
source-pending `active_projects`, `projects_on_track`, `critical_milestones`, `pending_decisions`,
`contracts_expiring`, `statutory_deadlines`. Labels, owners, cadence and pending wave are in
`KPI_REGISTER` (`src/lib/command-centre.ts`) and **not** in the response (GAP G-10). Stale grace:
36 h daily, 45 d monthly (`isStale`).

#### `GET /api/exceptions` (S): drill-down for overdue tasks
`{ overdueTasks: (Task & { department; assignee: {id,name}|null; createdBy: {id,name} })[] }`
All overdue live tasks (Super Admin: every department), oldest first. Filter by department on
the phone or ask for a server filter (G-10).

### 6.6 Exceptions & Alerts (D-01 … D-08)

Visibility: Super Admin sees every alert. Opening any alert list triggers a background rescan if
the last one is more than 10 minutes old.

#### `GET /api/alerts` (S; T1/T2): D-01, D-02, D-08
Query: `section`, `q` (≤100), `severity`, `category`, `status`, `module`, `from`, `to`
(YYYY-MM-DD IST), `page`, `pageSize`. Unknown values are ignored.
```ts
{ alerts: Alert[]; total: number; page: number; pageSize: number;
  filters: AlertFilters;
  sections: Record<"all"|"critical"|"warning"|"system"|"failed"|"pending"|"resolved", number>;  // with filters
  openBySeverity: Partial<Record<AlertSeverity, number>>;   // not resolved, ignores filters → tiles + tab badge
  byStatus: Partial<Record<AlertStatus, number>>;
  modules: string[];                                          // for the Module filter
  activity: { id; action; createdAt; targetId; detail; actor: {id,name}|null;
              alert: { id; title; severity } | null }[];       // last 12 changes
  canScan: boolean }                                          // true only for SA → D-07 button

type Alert = { id; seq: number; key; title; description: string|null; category; severity; status;
  module: string; source: string; sourceId: string|null; link: string|null;   // link = web path
  departmentId: string|null; occurredAt; lastSeenAt; occurrences: number;
  assigneeId; acknowledgedById; acknowledgedAt; resolvedById; resolvedAt;
  resolutionNote: string|null; autoResolved: boolean; createdAt; updatedAt;
  department: {id,name}|null; assignee: {id,name}|null;
  acknowledgedBy: {id,name}|null; resolvedBy: {id,name}|null }
```
Sort: open first, then severity (CRITICAL first), then `lastSeenAt` desc.
Alerts tab badge = `openBySeverity.CRITICAL + openBySeverity.HIGH`.
403 `FORBIDDEN` "Exceptions & Alerts is for department leads" (T3).

#### `GET /api/alerts/:id` (S): D-03, D-06
`{ alert: Alert; history: { id; action; createdAt; detail; actor: {id,name}|null }[]; assignable: { id; name }[] }`
History is the alert's audit rows, oldest first (`ALERT_RAISED` with no actor = "Raised by the system").
`assignable` = active members of the alert's department, or active Super Admins/Admins for
company-wide alerts, sorted by name. 404 if missing or not visible.

#### `PATCH /api/alerts/:id` (S): D-03, D-04, D-05, D-06
Body (one of):
- `{ action: "acknowledge" }`: only from OPEN, else 409 `INVALID_STATE`.
- `{ action: "assign", assigneeId: string | null }`: not when RESOLVED (409); assignee must be in
  `assignable`, else 400 `INVALID_ASSIGNEE`. Notifies the assignee.
- `{ action: "resolve", note: string }`: note trimmed **3–2000** chars ("Say how it was resolved");
  409 if already resolved. Resolving an OPEN alert also stamps acknowledged.
- `{ action: "reopen", note?: string }`: only from RESOLVED.

200 `{ alert: Alert }`. Every change writes an `ALERT_*` audit row.

#### `GET /api/alerts/export` (S): D-01 export icon
Same query as the list (no paging). Returns **CSV** (`text/csv`, UTF-8 BOM, ≤5000 rows,
`attachment; filename="alerts-YYYY-MM-DD.csv"`). Audited `ALERT_EXPORTED`. Write to cache dir →
share sheet → delete.

#### `POST /api/tasks/scan` (SA): D-07
No body. Runs tasks, workflows, hr, tech and alerts scans.
```ts
{ reminded: number; escalated: number;            // task scan counts at top level
  workflows: ScanCounts; hr: ScanCounts; tech: ScanCounts;
  alerts: { raised: number; updated: number; autoResolved: number } }
```
Errors: 403 "Only the Super Admin can run the objective scan"; 409 `SCAN_IN_PROGRESS`;
500 `SCAN_FAILED`. Idempotent.

#### `POST /api/alerts/scan` (SA)
Alerts scan only. 200 `{ raised, updated, autoResolved }`. Same errors.

### 6.7 Users & Permissions (E-01 … E-16)

#### `GET /api/users` (S; SA or MANAGE_USERS holder): E-01, E-03, E-04, E-05, E-06
```ts
{ isSuperAdmin: boolean; currentUserId: string;
  roles: RoleName[];
  departments: { id; number; name }[];
  users: { id; name; email; status: UserStatus; invitePending: boolean; createdAt;
           role: RoleName;
           memberships: { id: string; departmentId: string; departmentName: string }[] }[];
  grants: { id; userId; userName; departmentName; action: Action; reason: string;
            grantedByName: string; expiresAt: string|null; revokedAt: string|null;
            confidentiality: "L4" | null; createdAt }[] }
```
Whole directory in one response, no filters, no paging (G-12). Grant state on the phone:
Revoked if `revokedAt`; Expired if `expiresAt < now`; else Active. Tiles: Users = `users.length`;
Active / disabled from `status`; Invites pending = `invitePending`; Active grants as above.
E-16 (own account): `user.id === currentUserId`.
403 "Users & Permissions is for the Super Admin and people who manage department members".

#### `POST /api/users` (SA): E-09, E-10
Body `{ name: 1–120, email, roleName: RoleName }`. 201 `{ id, email, invitationSent: true }`.
Account is created without a password and a 24 h setup link is emailed by the System sender.
Choosing `HR_ADMIN` also adds HR department membership and the five everyday grants.
Errors: 422; 409 `CONFLICT` "Record already exists" (duplicate email; the design wants
"An account with this email already exists": map on the phone); 503 `HR_DEPARTMENT_MISSING`;
**502 `INVITATION_EMAIL_FAILED`**: the account **was created** but the email failed → show the
message and offer Resend invite.

#### `POST /api/users/invitation` (SA): E-06 Resend invite
Body `{ userId }`. 200 `{ id, invitationSent: true }`. Errors: 404; 409 `ACCOUNT_DISABLED`;
409 `PASSWORD_ALREADY_SET`; 502 `INVITATION_EMAIL_FAILED`.

#### `PATCH /api/users` (SA): E-05 edit, E-07 role, E-14 disable / enable
Body `{ userId, status?: "ACTIVE"|"DISABLED", name?: 1–120, roleName?: RoleName }` (at least one).
200 `{ id, status, name, role }`. Disabling deletes all the user's sessions at once.
Errors: 422 "Nothing to change"; 404; 409 `SELF` ("You can't disable your own account." /
"You can't change your own role."); 409 `LAST_SUPER_ADMIN`.
Audit: `USER_DISABLED` / `USER_ENABLED`, `USER_ROLE_CHANGED` / `USER_UPDATED` (with before/after).

#### `DELETE /api/users` (SA): E-15
Body `{ userId }` (JSON body on DELETE). 200 `{ deleted: true }`.
Errors: 409 `SELF`; 404; 409 `LAST_SUPER_ADMIN`; **409 `HAS_HISTORY`** "This account has history in
M-DESK (documents, tasks, grants or audit entries), so it can't be deleted. Disable it instead."
→ E-15 (no counts returned; G-11). Audit `USER_DELETED`.

#### `POST /api/memberships` (S; SA or MANAGE_USERS on that dept): E-08
Body `{ userId, departmentId }`. 200 `{ id }`. 409 `CONFLICT` if already a member. Audit `MEMBERSHIP_ADDED`.

#### `DELETE /api/memberships?id=<membershipId>` (S; same rule): E-05 ×
200 `{ removed: true }`. 404. **Missing `id` → 500** (throws a plain Error); always send it.
Audit `MEMBERSHIP_REMOVED`.

#### `POST /api/permissions` (S): E-11, E-12
Single action: `{ userId, departmentId, action: Action, reason: string (≥3), expiresAt?: ISO date, namedL4?: boolean }`
→ 200 `{ id }`. `namedL4: true` only with `action: "VIEW"` (else 422 "L4 named access must be a VIEW
grant") and only by Super Admin.
All access: `{ userId, departmentId, action: "ALL", reason, expiresAt? }` (no `namedL4`; strict
object) → 200 `{ ids: string[]; created: Action[]; skipped: Action[] }` (already-held actions skipped).
Errors: 422 ("Reason is required"); 404 user/department (ALL); 403 `FORBIDDEN` for non-SA
("This permission is not delegable", "Only Super Admin can issue L4 named access").
Audit `GRANT_CREATED`. Expired grants stop working at `expiresAt` (exact instant).

#### `DELETE /api/permissions` (S; grantor or SA): E-04, E-06, E-13
Body `{ grantId }`. 200 `{ revoked: true }`. 404; 403 "Only the grantor or Super Admin can revoke
this grant". Revoking an already-revoked grant succeeds again (no 409). Audit `GRANT_REVOKED`.

### 6.8 Workflows & Approvals (F-01 … F-07, G-07)

#### `GET /api/workflows/desk` (S): F-01, F-04, F-05, F-06
```ts
{ startedByMe:  { instance: WfInstance; actions: WfAct[] }[];   // newest first, all statuses
  awaitingMine: { instance: WfInstance; actions: WfAct[] }[];   // open, not mine, I am a step approver
  definitions:  { id; key; name; wave: number; slaDays: number; steps: WfStep[] }[] }

type WfInstance = { id; definitionId; requesterId; title; amount: string|null; relatedType: string|null;
  relatedId: string|null; status: WfStatus; currentStep: number; dueAt: string|null;
  remindedAt; escalatedAt; createdAt; updatedAt;
  definition: { id; key; name; wave; slaDays; steps: WfStep[] };
  requester: { id; name; email };
  approvals: { id; instanceId; stepIndex: number; decision: ApprovalDecision; actorId;
               comment: string|null; decidedAt; actor: { id; name } | null }[] };   // oldest first
type WfStep = { name: string; role: RoleName; dept?: string|null;
                tiers?: { upTo: number; role: RoleName; dept?: string|null }[] };
type WfAct = "APPROVED"|"REJECTED"|"RETURNED"|"CANCELLED"|"RESUBMITTED";
```
`actions` is what this user may do now (buttons). Empty → no buttons (F-04 "not your step").
**Super Admin is treated as approver of every step of every chain it didn't raise**, so
`awaitingMine` for the Super Admin = all open chains (first 200 by due date) raised by others, not
only chains at the Super Admin tier (G-08). Overdue = `dueAt < now`.
`GET /api/workflows` (S) returns the raw `{ startedByMe, awaitingMine, definitions }` without `actions`.

#### `POST /api/workflows` (S): F-07
Body `{ key, title: 1–200, amount?: number > 0, relatedType?, relatedId? }`.
201 `{ instance: WorkflowInstance }` (no includes). Errors: 404 unknown key; 400 `VALIDATION`
("This workflow needs an amount", "Amount must be positive", "Requester must belong to a
department", "No MANAGER member available to approve step 1"). The Super Admin needs at least one
department membership to raise a request.

#### `POST /api/workflows/:id/act` (S): F-02, F-03, F-04
Body `{ action: WfAct, comment?: ≤2000, amount?, title? }`. 200 `{ ok: true }`.
Server rules: REJECTED and RETURNED need a non-empty comment (400 "A rejected decision needs a
reason"); **APPROVED needs none** (the app enforces ≥3 for all, per F-03). CANCELLED: requester or
SA only, while IN_PROGRESS. RESUBMITTED: after REVISION_REQUESTED; amount can't change.
Errors: 404 (missing or invisible); 403 "You are not the approver for this step" (also audited
`DENIED_WF_ACT`); 409 `INVALID_TRANSITION`.
Document chains: final APPROVED → document `APPROVED`; REJECTED/RETURNED → `CHANGES_REQUESTED`.

No `GET /api/workflows/:id` exists (G-08).

### 6.9 Documents (G-01 … G-08)

Super Admin sees every document including L4. Non-visible and missing both answer 404.

#### `GET /api/documents?q=&status=&departmentId=` (S): G-01, G-02
```ts
{ documents: (Document & { department: Department })[];   // newest updated first, max 100
  departments: Department[];          // active
  uploadDepartments: Department[];    // all for SA
  filters: { q?; status?; departmentId? } }

type Document = { id; title; departmentId; confidentiality: "L1"|"L2"|"L3"|"L4"; status: DocStatus;
  currentVersion: number; createdById; createdAt; updatedAt };
type Department = { id; number; name; slug; accentColor; active; createdAt; updatedAt };
```
`q` matches title. One `status` at a time; no confidentiality filter (G-12); no per-status counts.

#### `GET /api/documents/:id/detail` (S): G-03, G-04
```ts
{ document: Document & { department: Department; createdBy: { id; name; email };
    versions: { id; documentId; version; storagePath; mimeType; sizeBytes; changeNote: string|null;
                createdById; createdAt; createdBy: { id; name; email } }[] };   // newest first
  canEdit: boolean; canApprove: boolean;
  transitions: DocStatus[] }          // NEXT STEPS buttons
```
While a review chain is live, `transitions` may still list APPROVED / CHANGES_REQUESTED but the
PATCH answers 409; hide manual buttons when `status === "IN_REVIEW"` and a live
`document_approval` chain exists (G-14: the detail doesn't say which chain).

#### `GET /api/documents/:id/download?version=<n>` (S): G-03, G-04
Binary file, `Content-Type` = stored MIME, `Content-Disposition: attachment; filename="…"`.
Latest version if `version` is omitted. Audited `DOCUMENT_DOWNLOADED`. 404 version/file missing.
**L4:** stream to an in-app viewer; never save to shared storage (OD-08).

#### `POST /api/documents` (S; SA or UPLOAD on dept): G-05
`multipart/form-data`: `file`, `title` (1–200), `departmentId`, `confidentiality` (L1–L4).
201 `{ id }`. Limits: **10 MB** (422 "File exceeds the 10 MB upload limit"); empty file 422;
allowed extensions (type decided by extension):
`pdf doc docx xls xlsx ppt pptx csv txt png jpg jpeg webp` (else 422 "File type is not allowed").
Stored by SHA-256 content hash. Audit `DOCUMENT_CREATED`.

#### `POST /api/documents/:id/versions` (S): G-06
`multipart/form-data`: `file`, `changeNote` (≥3, "Change note is required").
201 `{ version: number }`. Same file limits. Audit `DOCUMENT_VERSION_CREATED`.

#### `PATCH /api/documents/:id/status` (S): G-03, G-07
Body `{ status: DocStatus }`. 200 `{ status }`. Moving to `IN_REVIEW` starts the
`document_approval` chain in the same step (500 "Could not start the review workflow" if it
fails, and nothing changes). Errors: 409 `CONFLICT` "Cannot move from X to Y" / "The review
decision runs through the approval workflow"; 403. Audit `DOCUMENT_STATUS_CHANGED`.

#### `GET /api/documents/export?q=&status=&departmentId=` (S): G-08
**CSV only** (`attachment; filename="documents.csv"`). Audited `DOCUMENT_LIST_EXPORTED`.
No PDF (G-16).

### 6.10 Audit Logs (H-01 … H-04)

#### `GET /api/audit` (SA)
Query: `section`, `q`, `actor` (user id), `action`, `outcome` (SUCCESS|DENIED|FAILED),
`department` (id), `from`, `to`, `page`, `pageSize` (≤100).
```ts
{ events: { id; actorId; actorEmail; action; targetType; targetId; departmentId;
            outcome: AuditOutcome; detail: unknown; createdAt;
            actor: { id; name; email } | null; department: { id; name } | null }[];
  total; page; pageSize; filters;
  sections: Record<"all"|"user"|"login"|"permissions"|"security"|"system", number>;  // date range + filters
  outcomes: Partial<Record<AuditOutcome, number>>;   // date range only → H-01 tiles
  options: { actions: string[]; actors: { id; name; email }[]; departments: { id; name }[] } }
```
Who: `actor.name`, else `actorEmail` (failed sign-ins), else "System". IP for sign-ins is in
`detail.ip`. Alert references: `targetType === "Alert"` → `targetId` is the alert id (D-03).
Events = `total` with section `all`; Successful/Denied/Failed = `outcomes`.
No single-event GET; H-03 shows the row already loaded. Read-only: there is no update or delete API.

#### `GET /api/audit/export` (SA): H-04
Same filters. **CSV only**, ≤10,000 rows, BOM, `attachment; filename="audit-log-YYYY-MM-DD.csv"`.
Audited `AUDIT_EXPORTED` (with filters and row count).

### 6.11 System Settings: Email (J-01 … J-08)

All SA.

#### `GET /api/admin/email/overview`: J-02, J-03, J-07, J-08
```ts
{ keyConfigured: boolean;                       // false → banner "encryption key missing"
  environmentFallback: { configured: boolean };
  hrDeliveryMode: string;                       // "outbox" = record-only (J-02 banner)
  fallbackPolicy: "ENVIRONMENT" | "FAIL";
  totals: { senders; active; disabled; systemConfigured: boolean };
  delivery7d: { queued; sending; accepted; delivered; failed; retrying };   // failed tile red if > 0
  senders: Sender[];
  routing: Route[];
  departments: { id; name; slug }[];
  recentFailed: EmailLog[];    // latest 10 FAILED
  recentActivity: EmailLog[] } // latest 25, any status

type Sender = { id; name; kind: "SYSTEM"|"DEPARTMENT"; department: { id; name; slug } | null;
  provider; host; port; security: "SSL_TLS"|"STARTTLS"; username; passwordSet: boolean;
  fromEmail; fromName; replyTo: string|null; enabled: boolean;
  lastTestAt; lastTestOk: boolean|null; lastTestError: string|null;
  lastTestEmailAt; lastTestEmailOk: boolean|null;
  createdBy: string|null; updatedBy: string|null; createdAt; updatedAt };
type Route = { event: string; label: string; scope: "system"|"department"; trigger: string;
  locked: boolean; overridden: boolean; department: { id; name } | null;
  sender: { id; name; fromEmail; enabled?: boolean } | null;
  effective: "SENDER" | "ENVIRONMENT" | "NONE" };
type EmailLog = { id; event: string|null; eventLabel: string|null; relatedType; recipient: string;
  subject; status: EmailStatus; provider; senderEmail; departmentId; department: string|null;
  attempts: number; lastError: string|null; createdAt; sentAt; updatedAt };
```
`recipient` is **not masked** by the server; mask on the phone (G-17).

#### `GET /api/admin/email/senders`
`{ senders: Sender[] }`.

#### `POST /api/admin/email/senders`: J-04 add
Body:
```ts
{ name: 1–80; kind: "SYSTEM"|"DEPARTMENT"; departmentId?: string|null;   // required for DEPARTMENT
  provider: 1–40; host: hostname; port: 1–65535; security: "SSL_TLS"|"STARTTLS";
  username: ≤254; password: string (required on create); fromEmail: email;
  fromName: 1–80, no < > "; replyTo?: email | "" | null; enabled?: boolean (default true) }
```
201 `{ id }`. Errors: 422; 409 `SYSTEM_SENDER_EXISTS`; 409 `DEPARTMENT_SENDER_EXISTS`.
Provider presets (host/port/security) are a client concern.

#### `PUT /api/admin/email/senders/:id`: J-04 edit
Same body; empty/omitted `password` keeps the stored one, **except** when host, port or username
change (422 "Re-enter the SMTP password…"). `kind` can't change (422). 200 `{ id }`.

#### `PATCH /api/admin/email/senders/:id`: J-03 Disable/Enable
Body `{ enabled: boolean }`. 200 `{ id, enabled }`.

#### `DELETE /api/admin/email/senders/:id`: J-03 Delete
200 `{ id }`. 404. **Not** refused when routing uses the sender (G-17).

#### `POST /api/admin/email/test-connection`: J-04 Test, J-05
Body `{ id }` (saved sender) or `{ config: <sender body>, id? }` (unsaved form; password needed
unless testing a saved sender with unchanged host/port/username).
200 `{ ok: boolean; ms: number; code: string|null; message: string }`. On failure `message` already
contains a plain-language likely fix (e.g. code `AUTH_FAILED`: "SMTP sign-in was rejected… many
providers need an app password"). Codes: `AUTH_FAILED`, `SENDER_REJECTED`, `RECIPIENT_REJECTED`,
`TLS_FAILED`, `DNS_FAILED`, `TIMEOUT`, connection errors.
Errors: 404; 422 "Enter the SMTP password to test" / "Nothing to test"; 429 `TOO_MANY_TESTS`
(10 per 10 min).

#### `POST /api/admin/email/senders/:id/test-email`: J-06
Body `{ to: email }`. 200 `{ ok, code, message, providerId? }`. 429 `TOO_MANY_TESTS` (5 per 10 min).

#### `PUT /api/admin/email/routing`: J-07 Change
Body `{ event: string, departmentId: string | null }` (`null` = back to default). 200 `{ event, departmentId }`.
Errors: 422 "Unknown email event"; 403 `SYSTEM_EVENT_LOCKED`; 422 inactive department.

#### `PUT /api/admin/email/settings`: J-07 fallback policy
Body `{ policy: "ENVIRONMENT" | "FAIL" }`. 200 `{ policy }`.

### 6.12 Other routes the app may link to

- `GET /api/workflows` (raw), `GET /api/my` (My Desk: Employee app, not this app).
- Department workspaces (B-07) are web pages: `/departments/<slug>` on the web origin. The app
  needs the web base URL (`EXPO_PUBLIC_WEB_BASE_URL`) to open them in the in-app browser.
- `GET /api/health`, `GET /api/health/ready`: public; useful for the A-12 retry check.

---

## 7. GAPS

> **Status:** implemented on the `M-Desk_be` branch `feature/mobile-bearer-auth`: G-01 to G-04 (bearer
> sessions, `/api/devices` with per-device topics, FCM with generic text, push for new Critical/High
> alerts) and G-05, G-06, G-08, G-10, G-11, G-22, G-23, G-25 (`GET /api/search`, notification
> `targetType`/`targetId`, `GET /api/workflows/:id` with `atMyTier`, Command Centre `register` and
> `documents`, `GET /api/users/:id` with history counts, device on sign-in audit rows, dashboard
> `openApprovals`, Published → Revised on a new version). Also done on that branch: G-09 (422
> `PASSWORD_REUSED`), G-12 (`page`/`pageSize` and filters on `/api/documents` with `confidentiality`
> list, `total` and status `counts`; on `/api/users` with `q`, `role`, `status` incl. `INVITE_PENDING`,
> `departmentId`, `total`, `roleCounts`, `statusCounts`), G-13 counts, G-16 (`?format=pdf` on
> `/api/documents/export` and `/api/audit/export`), `GET /api/audit/:id`, G-17 (409 `SENDER_IN_USE`,
> `GET /api/admin/email/activity?status=&page=&pageSize=` with masked recipients), G-18 (`remaining`
> on the 403), G-19 (logout `{ reason: "MOBILE_ROLE_REFUSED" }` → audit row), G-20 (401 `reason`:
> `SESSION_EXPIRED`, `ACCOUNT_DISABLED`, `ACCOUNT_REMOVED`, `PASSWORD_CHANGED`, else revoked; session
> length under OD-12 still open). Still open: G-07 (uses targets now), G-12 for `/api/workflows/desk`,
> G-14, G-15 (no Project Master), G-21 (app workaround), G-24 (web config), and in-app L4 PDF
> viewing on G-03 (needs a page renderer on the server or a native PDF view).

What the designs need that the backend does not provide. **Blocking** = the screen can't work
as designed without a backend change. **Workaround** = the app can ship with a client-side
fallback that keeps the server as the source of truth.

| ID | Screens | Gap | Severity | Proposed fix |
|---|---|---|---|---|
| G-01 | All | Cookie-only auth; token never returned; logout reads cookie only | **Blocking** | Bearer token in `loadSession()` + opt-in token in login/OTP response + bearer-aware revoke (2.2). Step 1. |
| G-02 | B-11, K-03, K-04, Step 7 | Push is Web Push (VAPID) only; no FCM, no device registry | **Blocking** for push | `Device` table `{ id, userId, sessionId, fcmToken unique, platform, topics, createdAt }`; `POST /api/devices { fcmToken, platform }`, `DELETE /api/devices { fcmToken }`; send FCM HTTP v1 from `notifyUsers` next to web push; delete the device row when its session ends. Audit `DEVICE_REGISTERED` / `DEVICE_REMOVED`. Step 1. |
| G-03 | B-11 | Push payload is the notification title/body, which contains names and alert text | **Blocking** for B-11 rule | For FCM, send only generic text ("A critical alert needs your attention") plus a `data` payload `{ kind, id }`; the app fetches details after unlock. |
| G-04 | K-03 | No per-device push topic preferences; Critical-locked rule | Blocking for K-03 | `PATCH /api/devices/:id { topics: string[] }`; server ignores attempts to drop `critical`. |
| G-05 | B-09 | No global search | **Blocking** | `GET /api/search?q=&type=` → `{ documents[], users[], workflows[], departments[], counts }`, each filtered by the same rules as its own list (L1–L4 for documents, `assertUserDirectory` for users, `requireVisible` for workflows). |
| G-06 | B-10, push taps | Notification `link` is a generic web path (`/workflows`, `/exceptions`, `/my`), so "opens the exact record" is impossible | High | Add `targetType` + `targetId` to `Notification` (or put ids in `link`, e.g. `/workflows/<id>`, `/exceptions?alert=<id>`). |
| G-07 | B-10 | No category on notifications for the All/Alerts/Approvals/Documents chips | Workaround | Derive from `link` prefix until G-06 adds `targetType`. |
| G-08 | F-01, F-02 | No `GET /api/workflows/:id` (needed for push, search, notifications deep links); Super Admin's "awaiting me" = every open chain, not chains at the Super Admin tier | High | Add `GET /api/workflows/:id` → `{ instance, actions }` using `requireVisible`. Add `atMyTier: boolean` per row (step resolves to `SUPER_ADMIN`) so F-01 can show "Waiting on you" vs "can act as override". |
| G-09 | A-07 | "Not the same as the old password" not enforced | Low | Compare `bcrypt.compare(newPassword, user.passwordHash)` in change/reset → 422. App checks it on first sign-in meanwhile. |
| G-10 | C-01 … C-08 | KPI register metadata (label, definition, owner, cadence, pending wave) not returned; C-07 has only `documentCount` (no by-status / by-department); no department owner names (C-04); drill-down record lists have no dept/period filter | Medium | Add `register: KpiEntry[]` (visible entries) and `documents: { byStatus, byDepartment }` to `/api/command-centre`; add `?dept=&period=` to `/api/exceptions`. Until then the app keeps a copy of `KPI_REGISTER` and derives C-07 from `/api/dashboard`. |
| G-11 | E-05, E-15 | No `GET /api/users/:id`; delete refusal has no counts ("14 tasks, 3 documents, 212 audit entries") | Medium | `GET /api/users/:id` with memberships, grants, and `history: { tasks, documents, grants, auditEvents }` counts. Meanwhile E-05 reads from the directory list and E-15 shows the generic server text. |
| G-12 | E-01, G-01, F-01 | Users, documents, workflows not paginated or server-filtered; users list has no role/status/department filter; documents lack confidentiality filter and per-status counts | Medium | `page`/`pageSize` + filters on `/api/users`, `/api/documents` (`confidentiality`, `counts` by status), `/api/workflows/desk`. Until then the phone filters the in-memory list (data already sent by the server; nothing extra exposed). |
| G-13 | E-03, E-07 | Role descriptions + counts per role not served | Low | Add `roleInfo: { name, label, description }[]` to `/api/users`. App ships the web's `ROLE_INFO` copy meanwhile. |
| G-14 | G-03, G-07 | Document detail does not include its live review chain (WF id, waiting on, due) | Medium | Add `review: { instanceId, status, waitingOn, dueAt } | null` to `/api/documents/:id/detail`. |
| G-15 | B-01, B-04 | Total Projects, Featured Projects, Business Platforms are not in any API (static web content) | Low | Serve from `/api/dashboard` or keep as static app content until the Project Master exists (Wave 2). |
| G-16 | G-08, H-04 | Export is CSV only; designs offer PDF | Low | Ship CSV only; hide the PDF option until the server renders it (`pdf-lib` is already a dependency). |
| G-17 | J-03, J-08 | Sender delete isn't refused while routing points to it; email activity is the latest 25 only (no paging, no status filter); recipients unmasked | Low | Refuse delete (409 `SENDER_IN_USE`) when an override routes to its department; `GET /api/admin/email/activity?status=&page=` with masked recipients for mobile. |
| G-18 | A-04 | No "tries left" in the login failure; message is the generic one | Low | Optionally add `remaining` (account limit 10 − recent failures) to the 403 body. It counts per typed email, so it reveals nothing about existence. Until then show the generic text only. |
| G-19 | A-09 | Refusal of a non-Super Admin on mobile isn't audited | Low | `POST /api/auth/logout` with `{ reason: "MOBILE_ROLE_REFUSED" }` → audit row, or a mobile login flag that refuses non-SA roles server-side (403 `MOBILE_ROLE_REFUSED`). |
| G-20 | A-11, OD-12 | 401 carries no reason (disabled / revoked elsewhere / expired); sessions last 7 days fixed (design shows 30 days idle; OD-12 proposes 12 h idle); "Keep me signed in" has no server effect | Low | Return `code: SESSION_EXPIRED | SESSION_REVOKED | ACCOUNT_DISABLED` on 401; decide session length under OD-12. |
| G-21 | A-08, K-02 | Password change ends the current session too | Workaround | App signs in again with the new password (2.2). Or the server re-issues a session for the caller. |
| G-22 | H-03 | Audit rows don't record the device (only `detail.ip` on sign-ins) | Low | Add `detail.userAgent` (already stored on `Session`) to `LOGIN_*` rows. |
| G-23 | B-05, B-06 | No department detail endpoint (head, members list, open approvals count per department) | Medium | `GET /api/departments/:id`. Meanwhile: members from `/api/users` memberships, documents from `/api/dashboard`, open approvals not shown. |
| G-25 | G-06 | A new version keeps the document status; the design says Published → Revised | Low | Move PUBLISHED → REVISED inside `addDocumentVersion` (same transaction). The app does it with a second call meanwhile. |
| G-24 | A-05 | Reset link carries the token in the fragment `#token=`, and points at `APP_BASE_URL` (web). Android App Links must verify that web domain (`/.well-known/assetlinks.json` on the web host). | Config | Serve `assetlinks.json` on the M-DESK web domain; the app parses `#token=`. |

---

## 8. Screen → route map

| Screens | Routes |
|---|---|
| A-01, A-10 | `GET /api/shell` |
| A-02, A-04 | `POST /api/auth/login` |
| A-03 | `POST /api/auth/otp/send`, `POST /api/auth/otp/verify` |
| A-05, A-06 | `POST /api/auth/forgot-password` |
| A-07, A-08 | `POST /api/auth/change-password` (first sign-in) or `POST /api/auth/reset-password/validate` + `POST /api/auth/reset-password` (from link) |
| A-09, A-11, K-04 | `POST /api/auth/logout` |
| A-12 | `GET /api/health` |
| B-01, B-02, B-04, B-05, B-06 | `GET /api/dashboard`, `GET /api/workflows/desk` (pending count), `GET /api/users` (members) |
| B-03 | `GET /api/analytics?range=` |
| B-07 | `GET /api/shell` → `access.workspaces` |
| B-08 | `GET /api/shell`, `GET /api/workflows/desk` (waiting count) |
| B-09 | (G-05) |
| B-10 | `GET /api/notifications`, `POST /api/notifications/read` |
| B-11, K-03 | (G-02, G-03, G-04) |
| C-01 … C-08 | `GET /api/command-centre`, `GET /api/exceptions`, `GET /api/dashboard` (C-07) |
| D-01, D-02, D-08 | `GET /api/alerts`, `GET /api/alerts/export` |
| D-03 … D-06 | `GET /api/alerts/:id`, `PATCH /api/alerts/:id` |
| D-07 | `POST /api/tasks/scan` |
| E-01 … E-06, E-16 | `GET /api/users` |
| E-05, E-07, E-14 | `PATCH /api/users` |
| E-06 resend | `POST /api/users/invitation` |
| E-08, E-05 × | `POST /api/memberships`, `DELETE /api/memberships?id=` |
| E-09, E-10 | `POST /api/users` |
| E-11, E-12 | `POST /api/permissions` |
| E-13 | `DELETE /api/permissions` |
| E-15 | `DELETE /api/users` |
| F-01 … F-05 | `GET /api/workflows/desk`, `POST /api/workflows/:id/act` |
| F-06, F-07 | `GET /api/workflows/desk` (definitions), `POST /api/workflows` |
| G-01, G-02 | `GET /api/documents` |
| G-03, G-04 | `GET /api/documents/:id/detail`, `GET /api/documents/:id/download` |
| G-05 | `POST /api/documents` |
| G-06 | `POST /api/documents/:id/versions` |
| G-07 | `PATCH /api/documents/:id/status` |
| G-08 | `GET /api/documents/export` |
| H-01 … H-03 | `GET /api/audit` |
| H-04 | `GET /api/audit/export` |
| J-02, J-03, J-07, J-08 | `GET /api/admin/email/overview` |
| J-04 | `POST` / `PUT /api/admin/email/senders[/:id]`, `POST /api/admin/email/test-connection` |
| J-03 menu | `PATCH` / `DELETE /api/admin/email/senders/:id` |
| J-05 | `POST /api/admin/email/test-connection` |
| J-06 | `POST /api/admin/email/senders/:id/test-email` |
| J-07 | `PUT /api/admin/email/routing`, `PUT /api/admin/email/settings` |
| K-01 | `GET /api/shell` |
| K-02 | `POST /api/auth/change-password` |
