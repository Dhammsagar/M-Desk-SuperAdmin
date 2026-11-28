import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

// App state that is not server data. The role shown here always comes from the last GET /api/shell;
// nothing in the app grants or hides access because of it (the server decides on every request).

export type Phase =
  | "booting" // A-01: reading the token and checking the shell
  | "signedOut" // A-02 (or A-11 when a reason is set)
  | "mustChangePassword" // A-07 first sign-in
  | "notSuperAdmin" // A-09
  | "ready"; // Home and everything behind it

export type ShellUser = { id: string; name: string; email: string; role: string };
export type AppLockSettings = { enabled: boolean; timeoutMs: number };
export type SignOutReason = "manual" | "expired" | "revoked" | "disabled" | "notSuperAdmin" | "passwordChanged" | "unknown";

type State = {
  phase: Phase;
  user: ShellUser | null;
  nav: string[];
  workspaces: string[];
  departments: { id: string; name: string; slug: string }[];
  unread: number;
  /** A-11: why the session ended and when. Null after a normal sign-in. */
  signedOut: { reason: SignOutReason; at: string } | null;
  /** A-09: who was refused (the session is already ended). */
  refused: { email: string; role: string } | null;
  locked: boolean;
  offline: boolean;
  lastShellAt: number;
  lastEmail: string | null;
  appLock: AppLockSettings;
  /** A route to open once the app is unlocked and ready (push tap, deep link). */
  pendingRoute: string | null;
};

type Actions = {
  set: (patch: Partial<State>) => void;
  setShell: (shell: { user: ShellUser; nav: string[]; workspaces: string[]; departments: State["departments"]; unread: number }) => void;
  reset: (patch?: Partial<State>) => void;
  setAppLock: (s: Partial<AppLockSettings>) => Promise<void>;
  setLastEmail: (email: string | null) => Promise<void>;
  loadPrefs: () => Promise<void>;
};

export const APP_LOCK_TIMEOUTS = [
  { label: "Immediately", ms: 0 },
  { label: "After 1 min", ms: 60_000 },
  { label: "After 5 min", ms: 5 * 60_000 },
] as const;

/** OD-02 proposal: on by default, after 5 minutes in the background. */
const DEFAULT_LOCK: AppLockSettings = { enabled: true, timeoutMs: 5 * 60_000 };
const PREFS_KEY = "mdesk.prefs";

const initial: State = {
  phase: "booting",
  user: null,
  nav: [],
  workspaces: [],
  departments: [],
  unread: 0,
  signedOut: null,
  refused: null,
  locked: false,
  offline: false,
  lastShellAt: 0,
  lastEmail: null,
  appLock: DEFAULT_LOCK,
  pendingRoute: null,
};

async function savePrefs(s: Pick<State, "lastEmail" | "appLock">) {
  try {
    await SecureStore.setItemAsync(PREFS_KEY, JSON.stringify({ lastEmail: s.lastEmail, appLock: s.appLock }));
  } catch {
    /* prefs are a convenience */
  }
}

export const useSession = create<State & Actions>((set, get) => ({
  ...initial,
  set: (patch) => set(patch),
  setShell: ({ user, nav, workspaces, departments, unread }) => set({ user, nav, workspaces, departments, unread, lastShellAt: Date.now() }),
  /** Clears everything about the session; keeps device preferences (last email, app lock). */
  reset: (patch) => set({ ...initial, lastEmail: get().lastEmail, appLock: get().appLock, ...patch }),
  setAppLock: async (s) => {
    const appLock = { ...get().appLock, ...s };
    set({ appLock });
    await savePrefs({ lastEmail: get().lastEmail, appLock });
  },
  setLastEmail: async (email) => {
    set({ lastEmail: email });
    await savePrefs({ lastEmail: email, appLock: get().appLock });
  },
  loadPrefs: async () => {
    try {
      const raw = await SecureStore.getItemAsync(PREFS_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as { lastEmail?: string | null; appLock?: Partial<AppLockSettings> };
      set({ lastEmail: p.lastEmail ?? null, appLock: { ...DEFAULT_LOCK, ...p.appLock } });
    } catch {
      /* defaults */
    }
  },
}));

export const isSuperAdmin = (role: string | null | undefined) => role === "SUPER_ADMIN";
