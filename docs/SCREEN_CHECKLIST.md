# Screen checklist: 86 screens (design p.03 and p.27)

Every screen ID in `docs/MDESK_Super_Admin_Mobile_App_Screen_Designs.pdf`, the route file that renders it, and its status.
Route files live in `src/app/`; each one renders a screen from `src/features/<group>/`.

Status:
- **Done**: built as designed.
- **Done\***: built, with a limit noted. Each limit traces to a backend gap in [API_CONTRACT.md §7](API_CONTRACT.md#7-gaps) or an open decision.

Summary: **86 / 86 screens built**: 68 Done, 18 Done\* (limits listed). No screen is missing.

## A · Launch & sign-in (12)

| ID | Screen | Route file | Status |
|---|---|---|---|
| A-01 | Splash | `index.tsx` (+ native splash, `_layout.tsx`) | Done |
| A-02 | Sign in · email & password | `(auth)/sign-in.tsx` | Done |
| A-03 | Sign in · mobile OTP | `(auth)/sign-in.tsx` (tab) | Done\*: SMS code fills through Android keyboard autofill (`sms-otp`); the SMS Retriever API (zero-tap) needs a server hash in the SMS text |
| A-04 | Wrong password | `(auth)/sign-in.tsx` (banner) | Done\*: "N tries left" not shown; the server returns one generic answer (G-18) |
| A-05 | Forgot password | `(auth)/forgot-password.tsx` | Done |
| A-06 | Check your email | `(auth)/check-email.tsx` | Done |
| A-07 | Set a new password · first sign-in | `(auth)/set-password.tsx`, `login/reset-password.tsx` (reset link) | Done |
| A-08 | Password saved | `(auth)/password-saved.tsx` | Done |
| A-09 | Not a Super Admin | `(auth)/not-super-admin.tsx` | Done\*: the refusal isn't audited as its own event on the server (G-19); the server logs the sign-in and logout |
| A-10 | App lock · fingerprint | overlay `features/auth/LockOverlay.tsx` (root layout) | Done |
| A-11 | Signed out · session ended | `(auth)/signed-out.tsx` | Done\*: the exact reason (disabled / revoked / idle) isn't sent by the server (G-20) |
| A-12 | No internet | overlay `features/auth/OfflineOverlay.tsx` (root layout) | Done |

## B · Home & navigation (11)

| ID | Screen | Route file | Status |
|---|---|---|---|
| B-01 | Home · top | `(app)/(tabs)/home.tsx` | Done\*: "Total Projects" counts the featured projects in static content (no Project Master API yet, G-15) |
| B-02 | Home · quick actions & recent documents | `(app)/(tabs)/home.tsx` | Done |
| B-03 | Home · analytics | `(app)/(tabs)/home.tsx` (section), `(app)/analytics.tsx` | Done |
| B-04 | Home · projects & platforms | `(app)/(tabs)/home.tsx` | Done\*: static content mirrored from the web (G-15) |
| B-05 | All departments | `(app)/departments/index.tsx` | Done |
| B-06 | Department detail | `(app)/departments/[id].tsx` | Done\*: "Open approvals" shows "—" (no per-department count from the server, G-23) |
| B-07 | Your workspaces | `(app)/workspaces.tsx` | Done |
| B-08 | More · every section | `(app)/(tabs)/more.tsx` | Done |
| B-09 | Search | `(app)/search.tsx` | Done\*: fans out to documents / users / workflows endpoints until `/api/search` exists (G-05) |
| B-10 | Notifications | `(app)/notifications.tsx` | Done\*: a tap opens the right section; the exact record needs ids in notification links (G-06) |
| B-11 | Push on the lock screen | `features/push/*` + backend FCM (`M-Desk_be` Step 1) | Done\*: needs `google-services.json` in the app and `FCM_SERVICE_ACCOUNT_JSON` on the server |

## C · Command Centre (8)

| ID | Screen | Route file | Status |
|---|---|---|---|
| C-01 | Overview · live KPIs | `(app)/(tabs)/reports.tsx` | Done |
| C-02 | Overview · source pending | `(app)/(tabs)/reports.tsx` | Done (register copied from the backend, G-10) |
| C-03 | Filter sheet | `(app)/(tabs)/reports.tsx` | Done |
| C-04 | Tasks · overdue by department | `(app)/(tabs)/reports.tsx`, drill-down `(app)/reports/overdue.tsx` | Done |
| C-05 | Approvals · backlog past SLA | `(app)/(tabs)/reports.tsx` | Done |
| C-06 | Payments · money chains | `(app)/(tabs)/reports.tsx` | Done |
| C-07 | Documents | `(app)/(tabs)/reports.tsx` | Done (status / department breakdown computed from the visible documents, G-10) |
| C-08 | People · headcount | `(app)/(tabs)/reports.tsx` | Done |

## D · Exceptions & Alerts (8)

| ID | Screen | Route file | Status |
|---|---|---|---|
| D-01 | Alerts board | `(app)/(tabs)/alerts.tsx` | Done |
| D-02 | Filters | `(app)/(tabs)/alerts.tsx` (sheet) | Done |
| D-03 | Alert detail | `(app)/alerts/[id].tsx` | Done |
| D-04 | Resolve · note required | `(app)/alerts/[id].tsx` (sheet) | Done |
| D-05 | Assign to a person | `(app)/alerts/[id].tsx` (sheet) | Done |
| D-06 | Resolved · history | `(app)/alerts/[id].tsx` | Done |
| D-07 | Scan now · result | `(app)/(tabs)/alerts.tsx` | Done |
| D-08 | All clear | `(app)/(tabs)/alerts.tsx` (empty state) | Done |

## E · Users & Permissions (16)

| ID | Screen | Route file | Status |
|---|---|---|---|
| E-01 | Users | `(app)/(tabs)/users.tsx` | Done\*: the directory comes in one response; filters and paging run on the phone (G-12) |
| E-02 | Filter users | `(app)/(tabs)/users.tsx` (sheet) | Done |
| E-03 | Roles | `(app)/(tabs)/users.tsx` (segment) | Done (descriptions copied from the web, G-13) |
| E-04 | Permission grants | `(app)/(tabs)/users.tsx` (segment) | Done |
| E-05 | User · profile & departments | `(app)/users/[id].tsx` | Done |
| E-06 | User · permissions & account | `(app)/users/[id].tsx` | Done |
| E-07 | Change role | `(app)/users/[id].tsx` (sheet) | Done |
| E-08 | Add to department | `(app)/users/[id].tsx` (sheet) | Done |
| E-09 | Add user | `(app)/users/new.tsx` | Done |
| E-10 | Invite sent | toast on `(app)/(tabs)/users.tsx` | Done |
| E-11 | Grant permission | `(app)/users/grant.tsx` | Done |
| E-12 | Grant · reason, expiry, Confidential | `(app)/users/grant.tsx` (step 2) | Done |
| E-13 | Revoke permission? | sheet in `(tabs)/users.tsx` and `users/[id].tsx` | Done |
| E-14 | Disable account? | `(app)/users/[id].tsx` (sheet) | Done |
| E-15 | Delete refused · has history | `(app)/users/[id].tsx` (sheet) | Done\*: the history counts ("14 tasks, 3 documents…") aren't sent by the server (G-11) |
| E-16 | Your own account | `(app)/users/[id].tsx` | Done |

## F · Workflows & Approvals (7)

| ID | Screen | Route file | Status |
|---|---|---|---|
| F-01 | Awaiting my approval | `(app)/workflows/index.tsx` | Done (split "Waiting on you" vs other open chains, G-08) |
| F-02 | Request · chain and trail | `(app)/workflows/[id].tsx` | Done\*: opens requests from the app's queues; a cold deep link to any id needs `GET /api/workflows/:id` (G-08) |
| F-03 | Return · comment required | `(app)/workflows/[id].tsx` (sheet) | Done |
| F-04 | Your own request | `(app)/workflows/[id].tsx` | Done |
| F-05 | My requests | `(app)/workflows/index.tsx` (tab) | Done |
| F-06 | Raise · choose the type | `(app)/workflows/index.tsx` (tab) | Done |
| F-07 | Raise · details and chain preview | `(app)/workflows/raise.tsx` | Done |

## G · Documents (8)

| ID | Screen | Route file | Status |
|---|---|---|---|
| G-01 | Documents register | `(app)/documents/index.tsx` | Done\*: newest 100 per query (server cap, G-12) |
| G-02 | Filters | `(app)/documents/index.tsx` (sheet) | Done (confidentiality filtered on the phone, G-12) |
| G-03 | Document detail | `(app)/documents/[id]/index.tsx`, preview `(app)/documents/[id]/view.tsx` | Done\*: images and text preview in the app; PDF / Office open via the share sheet; L4 PDFs can't be shown on the phone yet |
| G-04 | Version history | `(app)/documents/[id]/versions.tsx` | Done |
| G-05 | Upload a document | `(app)/documents/upload.tsx` | Done |
| G-06 | Upload a new version | `(app)/documents/[id]/new-version.tsx` | Done (Published → Revised done by the app after upload, G-25) |
| G-07 | In review · chain running | `(app)/documents/[id]/index.tsx` | Done |
| G-08 | Export the register | `(app)/documents/index.tsx` (sheet) | Done\*: CSV only; PDF waits on the server (G-16) |

## H · Audit Logs (4)

| ID | Screen | Route file | Status |
|---|---|---|---|
| H-01 | Audit list | `(app)/audit/index.tsx` | Done |
| H-02 | Filters | `(app)/audit/index.tsx` (sheet) | Done |
| H-03 | Entry detail | `(app)/audit/[id].tsx` | Done\*: opens from the list (no single-event endpoint); device shown when the server records it (G-22) |
| H-04 | Export audit report | `(app)/audit/index.tsx` (sheet) | Done (CSV; PDF waits on the server, G-16) |

## J · System Settings (8)

| ID | Screen | Route file | Status |
|---|---|---|---|
| J-01 | System Settings | `(app)/settings/index.tsx` | Done |
| J-02 | Email overview | `(app)/settings/email.tsx` | Done |
| J-03 | Sender accounts | `(app)/settings/senders.tsx` | Done |
| J-04 | Add or edit a sender | `(app)/settings/sender.tsx` | Done |
| J-05 | Test connection · failed | `(app)/settings/senders.tsx` / `sender.tsx` (sheet) | Done |
| J-06 | Send a test email | `(app)/settings/senders.tsx` (sheet) | Done |
| J-07 | Email routing | `(app)/settings/routing.tsx` | Done |
| J-08 | Email activity | `(app)/settings/activity.tsx` | Done\*: latest 25 emails and 10 failures (no paged activity API, G-17) |

## K · My account & app (4)

| ID | Screen | Route file | Status |
|---|---|---|---|
| K-01 | My account | `(app)/account/index.tsx` | Done |
| K-02 | Change password | `(app)/account/password.tsx` | Done |
| K-03 | Notifications on this phone | `(app)/account/notifications.tsx` | Done (topics saved per device on the server; the 8 am summary is a proposal the server doesn't send yet, OD-07) |
| K-04 | Sign out? | `(app)/account/index.tsx` (sheet) | Done |

## Counts per group (p.27)

| Group | Screens | Built |
|---|---|---|
| A · Launch & sign-in | 12 | 12 |
| B · Home & navigation | 11 | 11 |
| C · Command Centre | 8 | 8 |
| D · Exceptions & Alerts | 8 | 8 |
| E · Users & Permissions | 16 | 16 |
| F · Workflows & Approvals | 7 | 7 |
| G · Documents | 8 | 8 |
| H · Audit Logs | 4 | 4 |
| J · System Settings | 8 | 8 |
| K · My account & app | 4 | 4 |
| **Total** | **86** | **86** |

Extra routes not in the design: `(app)/reports/overdue.tsx` (C-04 drill-down list), `(app)/documents/[id]/view.tsx` (in-app preview),
`dev/components.tsx` (developer screen, development builds only).
