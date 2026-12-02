# Security review: mobile rules (design p.28)

Audit of the app against the "MOBILE RULES" on page 28 of the screen designs, done in build Step 17.
Each rule lists where it is enforced, and what was changed in this step.

| # | Rule | Where it is enforced | Status |
|---|---|---|---|
| 1 | Super Admin only; the server's shell check gates every launch (OD-01) | `features/auth/controller.ts` `checkShell()` reads the role only from `GET /api/shell`, at every launch, after unlock when the last check is >15 min old, and after 15 min in the background (`hooks/useAppLifecycle.ts`). Non-Super Admin → session ended + A-09. `(app)/_layout.tsx` renders nothing behind sign-in unless the phase is `ready`. Edit controls use the server's `isSuperAdmin` flag (`GET /api/users`), not a stored role. | ✅ |
| 2 | Nothing trusts a role kept on the phone | No screen grants access from `useSession().user.role`; it is display only. A 403 is shown as a toast (`api/client.ts`), never interpreted. | ✅ |
| 3 | App lock with phone biometrics (OD-02) | `LockOverlay` (A-10) on cold start with a saved session and after the chosen background timeout; on by default; strong biometrics or device PIN; password fallback starts a fresh session and ends the old one. | ✅ |
| 4 | Biometrics re-asked before destructive actions (OD-02, OD-06) | `confirmIdentity()` before: revoke grant (E-13), disable account (E-14), delete user (E-15), delete sender (J-03), approvals at or above `EXPO_PUBLIC_APPROVAL_BIOMETRIC_ABOVE` (F-03). | ✅ |
| 5 | Screenshots and screen recording blocked app-wide (FLAG_SECURE) | `preventScreenCaptureAsync()` in the root layout, active before fonts load. Lifted in development builds and when `EXPO_PUBLIC_ALLOW_SCREEN_CAPTURE=true` (for screen-shared demos); release builds keep it unless that flag is set at build time. | ✅ |
| 6 | No offline copy of users, audit or documents; cache wiped on sign-out / 401 (OD-11) | React Query has no persister (`api/query.ts`). `wipe()` clears the query cache, the SecureStore token, cached export files and every in-memory cache registered with `onWipe` (audit rows for H-03, recent searches). Only `lastEmail` and app-lock settings are kept (SecureStore). `android.allowBackup=false`. | ✅ fixed: recent searches were not wiped |
| 7 | Push text on the lock screen is generic (OD-07) | Server side: `M-Desk_be src/lib/fcm.ts` sends fixed generic text and only `{ kind, id, link }`; `visibility: PRIVATE`. The app opens the record only after unlock (`pendingRoute`). | ✅ |
| 8 | L4 documents viewed in-app only, never saved to phone storage (OD-08) | `openVersion()` never downloads L4; the viewer shows images with `cachePolicy="none"` and text in memory only. L4 PDF/Office files can't be previewed in the app yet and are not handed to other apps. | ✅ (PDF preview is a remaining feature gap) |
| 9 | Exports go to the share sheet and are audited (OD-09) | `api/files.ts` downloads to the app's private cache, opens the share sheet, deletes the file; leftovers removed at start-up and on wipe. Server writes `ALERT_EXPORTED`, `DOCUMENT_LIST_EXPORTED`, `AUDIT_EXPORTED`. | ✅ |
| 10 | Same API, same authorize() checks; the phone never decides access | Bearer token on the same `Session` table (`M-Desk_be` Step 1). The phone only hides buttons the server says aren't allowed (`actions`, `transitions`, `canScan`). | ✅ |
| 11 | No secrets in logs | No token, password or OTP is logged. `unwrap()` logs zod issue paths only in development. | ✅ |
| 12 | Tokens only in SecureStore | `api/token.ts`; "Keep me signed in" off keeps the token in memory only. The in-app browser (workspaces) gets no token. | ✅ |
| 13 | HTTPS only in release; certificate pinning | Fixed in this step (see below). | ✅ fixed |

## Changes in Step 17

1. **Release builds refuse plain HTTP** (`src/api/client.ts`): when `__DEV__` is false and the base URL isn't `https://`, every request fails with `INSECURE_TRANSPORT` before the token is attached. Covered by a unit test.
2. **Android network security config** (`plugins/withNetworkSecurity.js`, wired in `app.config.js`):
   - `APP_VARIANT=production` (EAS production profile) sets `cleartextTrafficPermitted="false"` and `usesCleartextTraffic=false`; development/preview keep cleartext for a LAN backend;
   - optional **certificate pinning**: set `MDESK_PIN_HOST` and `MDESK_CERT_PINS` (comma-separated base64 SHA-256 SPKI pins, always include a backup pin; optional `MDESK_PIN_EXPIRATION`) at build time.
3. **Recent searches wiped with the session** (`SearchScreen` registers with `onWipe`).
4. **Audit-entry cache wiped with the session** (`features/audit/common.ts`, added in Step 14 via the same hook).

## Not done (needs a decision or a backend change)

- PDF/Office preview inside the app (needed to show L4 PDFs on the phone without saving them). Options: a native PDF renderer module, or server-rendered page images.
- Certificate pins are not set: they depend on the production certificate (ask IT for the SPKI hashes and a backup key).
- Server-side session length / idle timeout for this app (OD-12) and the 401 reason (API_CONTRACT G-20).
