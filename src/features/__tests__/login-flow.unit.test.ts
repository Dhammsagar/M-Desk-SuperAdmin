import { http as mswHttp, HttpResponse } from "msw";
import { setupServer } from "msw/node";

// Login flow against a mocked API (MSW): the real session controller, store, API client and token
// store; native-only modules are replaced.
jest.mock("expo-local-authentication", () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(async () => 0),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));
jest.mock("@/api/files", () => ({ clearFileCache: jest.fn() }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

import { tokenStore } from "@/api/token";
import { queryClient } from "@/api/query";
import { bootstrap, completeFirstPassword, signInWithPassword, signOut, signOutReason } from "@/features/auth/controller";
import { useSession } from "@/store/session";

const BASE = "http://api.test/api";
const TOKEN = "c".repeat(64);
const TOKEN2 = "d".repeat(64);
const problem = (status: number, code: string, detail: string) => HttpResponse.json({ status, code, detail, error: { code, message: detail } }, { status });
const signIn = (p: Partial<{ role: string; mustChangePassword: boolean; sessionToken: string }> = {}) =>
  HttpResponse.json({
    data: {
      id: "u1",
      name: "Sanjay Mohapatra",
      email: "sa@manikstu.local",
      role: p.role ?? "SUPER_ADMIN",
      mustChangePassword: p.mustChangePassword ?? false,
      sessionToken: p.sessionToken ?? TOKEN,
      expiresAt: "2026-12-05T00:00:00Z",
    },
  });
const shell = (role = "SUPER_ADMIN") =>
  HttpResponse.json({
    data: {
      user: { id: "u1", name: "Sanjay Mohapatra", email: "sa@manikstu.local", role },
      unread: 5,
      departments: [{ id: "d1", name: "Finance & Accounts", slug: "finance-accounts" }],
      access: { companyDashboard: true, workspaces: ["hr"], nav: ["dashboard"], landing: { kind: "company" } },
    },
  });

const server = setupServer();
const calls: { path: string; auth: string | null; body?: unknown }[] = [];
server.events.on("request:start", ({ request }) => {
  calls.push({ path: new URL(request.url).pathname, auth: request.headers.get("authorization") });
});

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(async () => {
  calls.length = 0;
  await tokenStore.clear();
  queryClient.clear();
  useSession.getState().reset({ phase: "booting" });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("sign in (A-02 → shell gate → Home)", () => {
  it("success: token kept in SecureStore, shell checked with it, phase ready", async () => {
    server.use(
      mswHttp.post(`${BASE}/auth/login`, () => signIn()),
      mswHttp.get(`${BASE}/shell`, () => shell()),
    );
    await signInWithPassword("SA@manikstu.local ", "Mdesk2026", true);
    const s = useSession.getState();
    expect(s.phase).toBe("ready");
    expect(s.user?.role).toBe("SUPER_ADMIN");
    expect(s.unread).toBe(5);
    expect(s.lastEmail).toBe("sa@manikstu.local");
    expect(tokenStore.get()).toBe(TOKEN);
    expect(calls.find((c) => c.path === "/api/shell")?.auth).toBe(`Bearer ${TOKEN}`);
  });

  it("wrong password: the form gets the server's answer, no session, nothing stored", async () => {
    server.use(mswHttp.post(`${BASE}/auth/login`, () => problem(403, "FORBIDDEN", "Invalid email or password")));
    await expect(signInWithPassword("sa@manikstu.local", "nope", true)).rejects.toMatchObject({ status: 403, message: "Invalid email or password" });
    expect(useSession.getState().phase).toBe("booting");
    expect(tokenStore.get()).toBeNull();
    expect(calls.some((c) => c.path === "/api/shell")).toBe(false);
  });

  it("throttled: 429 message reaches the form", async () => {
    server.use(mswHttp.post(`${BASE}/auth/login`, () => problem(429, "TOO_MANY_ATTEMPTS", "Too many sign-in attempts. Please wait 15 minutes and try again.")));
    await expect(signInWithPassword("sa@manikstu.local", "x", true)).rejects.toMatchObject({ status: 429 });
  });

  it("not a Super Admin: session ended on the server and wiped here (A-09)", async () => {
    let logoutBody: unknown;
    server.use(
      mswHttp.post(`${BASE}/auth/login`, () => signIn({ role: "OFFICER" })),
      mswHttp.get(`${BASE}/shell`, () => shell("OFFICER")),
      mswHttp.post(`${BASE}/auth/logout`, async ({ request }) => {
        logoutBody = await request.json();
        return HttpResponse.json({ data: { loggedOut: true } });
      }),
    );
    await signInWithPassword("priyanka.jena@manikstu.local", "Mdesk2026", true);
    const s = useSession.getState();
    expect(s.phase).toBe("notSuperAdmin");
    expect(s.refused).toEqual({ email: "sa@manikstu.local", role: "OFFICER" });
    expect(s.user).toBeNull();
    expect(tokenStore.get()).toBeNull();
    const logout = calls.find((c) => c.path === "/api/auth/logout");
    expect(logout?.auth).toBe(`Bearer ${TOKEN}`);
    // The refusal is audited on the server as its own event (G-19).
    expect(logoutBody).toEqual({ reason: "MOBILE_ROLE_REFUSED" });
  });

  it("a 401's reason picks the A-11 text (G-20)", () => {
    expect(signOutReason("SESSION_EXPIRED")).toBe("expired");
    expect(signOutReason("ACCOUNT_DISABLED")).toBe("disabled");
    expect(signOutReason("ACCOUNT_REMOVED")).toBe("disabled");
    expect(signOutReason("PASSWORD_CHANGED")).toBe("passwordChanged");
    expect(signOutReason("SESSION_ENDED")).toBe("revoked");
    expect(signOutReason("UNAUTHENTICATED")).toBe("revoked"); // older servers
  });

  it("a role kept on the phone is never trusted: the shell answer wins", async () => {
    server.use(
      mswHttp.post(`${BASE}/auth/login`, () => signIn({ role: "SUPER_ADMIN" })), // login says SA…
      mswHttp.get(`${BASE}/shell`, () => shell("ADMIN")), // …the shell says otherwise
      mswHttp.post(`${BASE}/auth/logout`, () => HttpResponse.json({ data: {} })),
    );
    await signInWithPassword("sa@manikstu.local", "Mdesk2026", true);
    expect(useSession.getState().phase).toBe("notSuperAdmin");
  });

  it("temporary password: A-07, then the change signs in again with the new password (A-08)", async () => {
    server.use(
      mswHttp.post(`${BASE}/auth/login`, async ({ request }) => {
        const body = (await request.json()) as { password: string };
        return body.password === "ChangeMe!123" ? signIn({ mustChangePassword: true }) : signIn({ sessionToken: TOKEN2 });
      }),
      mswHttp.post(`${BASE}/auth/change-password`, async ({ request }) => {
        const body = (await request.json()) as { currentPassword: string; newPassword: string };
        return body.currentPassword === "ChangeMe!123"
          ? HttpResponse.json({ data: { changed: true } })
          : problem(403, "INVALID_CURRENT_PASSWORD", "Your current password is incorrect");
      }),
      mswHttp.get(`${BASE}/shell`, () => shell()),
    );
    await signInWithPassword("admin@manikstu.local", "ChangeMe!123", true);
    expect(useSession.getState().phase).toBe("mustChangePassword");
    expect(calls.some((c) => c.path === "/api/shell")).toBe(false);

    await completeFirstPassword("Mdesk2026");
    expect(tokenStore.get()).toBe(TOKEN2); // the old session was ended by the server; a new one replaced it
  });

  it("backend without the mobile change: clear message, nothing stored", async () => {
    server.use(
      mswHttp.post(`${BASE}/auth/login`, () =>
        HttpResponse.json({ data: { id: "u1", name: "S", email: "s@x.in", role: "SUPER_ADMIN", mustChangePassword: false } }),
      ),
    );
    await expect(signInWithPassword("s@x.in", "Mdesk2026", true)).rejects.toMatchObject({ code: "NO_MOBILE_TOKEN" });
    expect(tokenStore.get()).toBeNull();
  });
});

describe("start-up and sign-out", () => {
  it("no saved session → sign in", async () => {
    await bootstrap();
    expect(useSession.getState().phase).toBe("signedOut");
  });

  it("saved session, phone without a lock → shell check → ready", async () => {
    await tokenStore.set(TOKEN);
    server.use(mswHttp.get(`${BASE}/shell`, () => shell()));
    await bootstrap();
    expect(useSession.getState().phase).toBe("ready");
  });

  it("revoked session (401) → A-11 with a reason, cache and token wiped", async () => {
    await tokenStore.set(TOKEN);
    queryClient.setQueryData(["users", "directory"], { secret: true });
    server.use(mswHttp.get(`${BASE}/shell`, () => problem(401, "UNAUTHENTICATED", "Not signed in")));
    await bootstrap();
    await new Promise((r) => setTimeout(r, 10));
    const s = useSession.getState();
    expect(s.phase).toBe("signedOut");
    expect(s.signedOut?.reason).toBe("revoked");
    expect(tokenStore.get()).toBeNull();
    expect(queryClient.getQueryData(["users", "directory"])).toBeUndefined();
  });

  it("offline at start-up → offline flag (A-12), session kept for the retry", async () => {
    await tokenStore.set(TOKEN);
    server.use(mswHttp.get(`${BASE}/shell`, () => HttpResponse.error()));
    await bootstrap();
    expect(useSession.getState().offline).toBe(true);
    expect(tokenStore.get()).toBe(TOKEN);
  });

  it("sign-out ends the session on the server and wipes everything (K-04)", async () => {
    await tokenStore.set(TOKEN);
    queryClient.setQueryData(["audit", {}], { rows: [1] });
    server.use(mswHttp.post(`${BASE}/auth/logout`, () => HttpResponse.json({ data: { loggedOut: true } })));
    await signOut();
    expect(calls.find((c) => c.path === "/api/auth/logout")?.auth).toBe(`Bearer ${TOKEN}`);
    expect(tokenStore.get()).toBeNull();
    expect(queryClient.getQueryData(["audit", {}])).toBeUndefined();
    expect(useSession.getState().phase).toBe("signedOut");
  });
});
