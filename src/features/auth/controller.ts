import * as LocalAuthentication from "expo-local-authentication";
import { authApi, configureApiHandlers, queryClient, toApiError, tokenStore, ApiError } from "@/api";
import { clearFileCache } from "@/api/files";
import { toast } from "@/components/Toast";
import { isSuperAdmin, useSession, type SignOutReason } from "@/store/session";

// The session flow from design p.02:
//   saved session? → app lock (A-10) → GET /api/shell → SUPER_ADMIN ? Home : A-09
// Re-checked at every launch and after 15 min in the background. A 401 anywhere ends the session,
// wipes every cached response and the token, and shows A-11.

export const SHELL_RECHECK_MS = 15 * 60_000;

/** First sign-in only: the temporary password just typed, in memory, to change it (A-07). */
let temporaryPassword: string | null = null;
/** Hooks other modules attach (push registration) without import cycles. */
const listeners = { onReady: [] as (() => void)[], beforeSignOut: [] as (() => Promise<void>)[], onWipe: [] as (() => void)[] };
export const onSessionReady = (fn: () => void) => listeners.onReady.push(fn);
export const beforeSignOut = (fn: () => Promise<void>) => listeners.beforeSignOut.push(fn);
/** In-memory caches outside React Query (e.g. audit rows for H-03) clear themselves here. */
export const onWipe = (fn: () => void) => listeners.onWipe.push(fn);

const store = () => useSession.getState();

/* ───────── API event wiring (Step 4 interceptor → session) ───────── */

let ending = false;
configureApiHandlers({
  onUnauthorized: (reason) => {
    if (!tokenStore.get() || ending) return;
    void endSession(signOutReason(reason));
  },
  onForbidden: (message) => toast.error(message || "You're not allowed to do that."),
  onPasswordChangeRequired: () => store().set({ phase: "mustChangePassword" }),
  onOffline: () => {
    if (!store().offline) store().set({ offline: true });
  },
  onOnline: () => {
    if (store().offline) store().set({ offline: false });
  },
});

/**
 * The server's 401 `reason` (G-20) → what A-11 shows. Older servers send only the code
 * UNAUTHENTICATED, which stays "ended on the server".
 */
export function signOutReason(reason: string): SignOutReason {
  switch (reason) {
    case "SESSION_EXPIRED":
      return "expired";
    case "ACCOUNT_DISABLED":
    case "ACCOUNT_REMOVED":
      return "disabled";
    case "PASSWORD_CHANGED":
      return "passwordChanged";
    default:
      return "revoked";
  }
}

/* ───────── boot ───────── */

export async function bootstrap() {
  await store().loadPrefs();
  clearFileCache();
  const token = await tokenStore.load();
  if (!token) {
    store().set({ phase: "signedOut" });
    return;
  }
  if (await lockAvailable()) {
    store().set({ locked: true }); // A-10 first; the shell check runs after unlock
    return;
  }
  await checkShell();
}

/** GET /api/shell decides: role, nav, workspaces (F5). Never trusts a role kept on the phone. */
export async function checkShell(): Promise<boolean> {
  try {
    const shell = await authApi.shell();
    if (!isSuperAdmin(shell.user.role)) {
      await refuse(shell.user.email, shell.user.role);
      return false;
    }
    store().setShell({
      user: shell.user,
      nav: shell.access.nav,
      workspaces: shell.access.workspaces,
      departments: shell.departments,
      unread: shell.unread,
    });
    const wasReady = store().phase === "ready";
    store().set({ phase: "ready", signedOut: null, refused: null, offline: false });
    if (!wasReady) listeners.onReady.forEach((fn) => fn());
    return true;
  } catch (e) {
    const err = toApiError(e);
    if (err.code === "PASSWORD_CHANGE_REQUIRED") store().set({ phase: "mustChangePassword" });
    else if (err.status === 401) {
      /* handled by onUnauthorized */
    } else if (err.code === "OFFLINE" || err.code === "TIMEOUT" || err.status >= 500) store().set({ offline: true });
    return false;
  }
}

/* ───────── sign-in ───────── */

async function acceptSignIn(res: { sessionToken?: string; mustChangePassword: boolean; email: string }, opts: { keep: boolean; password?: string }) {
  if (!res.sessionToken) {
    // The backend must have the mobile bearer change (M-Desk_be feature/mobile-bearer-auth).
    throw new ApiError(0, "NO_MOBILE_TOKEN", "This server doesn't support the mobile app yet. Ask IT to update M-DESK.");
  }
  await tokenStore.set(res.sessionToken, { persist: opts.keep });
  await store().setLastEmail(res.email);
  if (res.mustChangePassword) {
    temporaryPassword = opts.password ?? null;
    store().set({ phase: "mustChangePassword", signedOut: null });
    return;
  }
  temporaryPassword = null;
  await checkShell();
}

export async function signInWithPassword(email: string, password: string, keep: boolean) {
  const res = await authApi.login(email.trim().toLowerCase(), password);
  await acceptSignIn(res, { keep, password });
}

export async function signInWithOtp(phone: string, otp: string, keep: boolean) {
  const res = await authApi.verifyOtp(phone, otp);
  await acceptSignIn(res, { keep });
}

export const knowsTemporaryPassword = () => temporaryPassword !== null;
export const temporaryPasswordValue = () => temporaryPassword;

/**
 * A-07 first sign-in: change the temporary password. The server ends every session of the account,
 * including this one, so the app signs in again with the new password (API_CONTRACT §2.2).
 */
export async function completeFirstPassword(newPassword: string, currentPassword?: string) {
  const current = temporaryPassword ?? currentPassword;
  if (!current) throw new ApiError(0, "CLIENT", "Enter your temporary password.");
  await authApi.changePassword(current, newPassword);
  temporaryPassword = null;
  await reauthenticate(newPassword);
}

/** K-02: signed-in change; other devices are signed out, this phone signs in again. */
export async function changeOwnPassword(currentPassword: string, newPassword: string) {
  await authApi.changePassword(currentPassword, newPassword);
  await reauthenticate(newPassword);
  await checkShell();
}

async function reauthenticate(password: string) {
  const email = store().user?.email ?? store().lastEmail;
  await tokenStore.clear();
  queryClient.clear();
  if (!email) {
    store().reset({ phase: "signedOut" });
    return;
  }
  const res = await authApi.login(email, password);
  if (!res.sessionToken) throw new ApiError(0, "NO_MOBILE_TOKEN", "Sign in again with your new password.");
  await tokenStore.set(res.sessionToken, { persist: tokenStore.persisting() });
}

/** A-10 fallback "Use password instead": a fresh session replaces the locked one. */
export async function unlockWithPassword(password: string) {
  const email = store().user?.email ?? store().lastEmail;
  if (!email) throw new ApiError(0, "CLIENT", "Sign in again.");
  const old = tokenStore.get();
  const res = await authApi.login(email, password);
  if (!res.sessionToken) throw new ApiError(0, "NO_MOBILE_TOKEN", "This server doesn't support the mobile app yet.");
  await tokenStore.set(res.sessionToken, { persist: tokenStore.persisting() });
  if (old) authApi.logout(old).catch(() => {}); // end the replaced session
  await unlocked();
}

/* ───────── app lock ───────── */

/** Is there any phone lock (biometric or PIN) to ask for? With none, the app can't lock (and says so in K-01). */
export async function lockAvailable(): Promise<boolean> {
  if (!store().appLock.enabled) return false;
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

export async function unlockWithBiometrics(): Promise<boolean> {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage: "Unlock M-DESK",
    cancelLabel: "Cancel",
    disableDeviceFallback: false,
    biometricsSecurityLevel: "strong",
  });
  if (r.success) await unlocked();
  return r.success;
}

/** After unlock: shell check if it's a cold start or the last check is stale (15 min rule). */
async function unlocked() {
  store().set({ locked: false });
  const s = store();
  if (s.phase !== "ready" || Date.now() - s.lastShellAt > SHELL_RECHECK_MS) await checkShell();
}

/**
 * Re-asks fingerprint/face (or device PIN) before destructive actions: revoke, disable, delete,
 * delete sender, large approvals (OD-02, OD-06). True when confirmed, or when the phone has no lock.
 */
export async function confirmIdentity(reason: string): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level === LocalAuthentication.SecurityLevel.NONE) return true;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: "Cancel", disableDeviceFallback: false });
    return r.success;
  } catch {
    return false;
  }
}

/* ───────── session end ───────── */

/** Wipes everything this session cached on the phone. */
async function wipe() {
  queryClient.cancelQueries();
  queryClient.clear();
  await tokenStore.clear();
  clearFileCache();
  listeners.onWipe.forEach((fn) => fn());
  temporaryPassword = null;
}

/** Server ended the session (401): A-11 with the reason; nothing cached stays. */
export async function endSession(reason: SignOutReason) {
  ending = true;
  try {
    await wipe();
    store().reset({ phase: "signedOut", signedOut: { reason, at: new Date().toISOString() } });
  } finally {
    ending = false;
  }
}

/** A-09: signed in correctly but not a Super Admin. The session on this phone ends here. */
async function refuse(email: string, role: string) {
  ending = true;
  try {
    await authApi.logout(undefined, "MOBILE_ROLE_REFUSED").catch(() => {});
    await wipe();
    store().reset({ phase: "notSuperAdmin", refused: { email, role } });
  } finally {
    ending = false;
  }
}

/** K-04 / A-09 "Sign out": push token removed, session ended on the server, everything wiped. */
export async function signOut() {
  ending = true;
  try {
    for (const fn of listeners.beforeSignOut) await fn().catch(() => {});
    await authApi.logout().catch(() => {});
    await wipe();
    store().reset({ phase: "signedOut", signedOut: null });
  } finally {
    ending = false;
  }
}
