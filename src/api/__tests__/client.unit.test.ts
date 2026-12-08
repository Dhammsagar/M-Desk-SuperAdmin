import { http as mswHttp, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { z } from "zod";
import { configureApiHandlers, createClient, get, http, resetServerWake, send } from "../client";
import { ApiError } from "../errors";
import { tokenStore } from "../token";

const BASE = "http://api.test/api";
const problem = (status: number, code: string, detail: string) =>
  HttpResponse.json(
    { type: "x", title: "x", status, detail, code, error: { code, message: detail } },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

const server = setupServer();
const handlers = {
  onUnauthorized: jest.fn(),
  onForbidden: jest.fn(),
  onPasswordChangeRequired: jest.fn(),
  onOffline: jest.fn(),
  onOnline: jest.fn(),
};

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  configureApiHandlers(handlers);
});
afterEach(async () => {
  server.resetHandlers();
  Object.values(handlers).forEach((h) => h.mockClear());
  await tokenStore.clear();
});
afterAll(() => server.close());

const schema = z.looseObject({ ok: z.boolean() });

describe("request", () => {
  it("sends the bearer token and the mobile client header", async () => {
    await tokenStore.set("a".repeat(64));
    const seen: { h?: Headers } = {};
    server.use(
      mswHttp.get(`${BASE}/thing`, ({ request }) => {
        seen.h = request.headers;
        return HttpResponse.json({ data: { ok: true } });
      }),
    );
    await expect(get("/thing", schema)).resolves.toEqual({ ok: true });
    expect(seen.h!.get("authorization")).toBe(`Bearer ${"a".repeat(64)}`);
    expect(seen.h!.get("x-mdesk-client")).toBe("mobile");
    expect(handlers.onOnline).toHaveBeenCalled();
  });

  it("sends no Authorization header when signed out", async () => {
    const seen: { auth?: string | null } = {};
    server.use(
      mswHttp.get(`${BASE}/thing`, ({ request }) => {
        seen.auth = request.headers.get("authorization");
        return HttpResponse.json({ data: { ok: true } });
      }),
    );
    await get("/thing", schema);
    expect(seen.auth).toBeNull();
  });

  it("drops empty filter values from the query string", async () => {
    const seen: { url?: string } = {};
    server.use(
      mswHttp.get(`${BASE}/thing`, ({ request }) => {
        seen.url = request.url;
        return HttpResponse.json({ data: { ok: true } });
      }),
    );
    await get("/thing", schema, { q: "", status: undefined, page: 2, dept: null });
    expect(seen.url).toBe(`${BASE}/thing?page=2`);
  });
});

describe("interceptor", () => {
  it("401 → onUnauthorized (wipe + A-11) and an ApiError", async () => {
    server.use(mswHttp.get(`${BASE}/x`, () => problem(401, "UNAUTHENTICATED", "Not signed in")));
    const err = await get("/x", schema).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(handlers.onUnauthorized).toHaveBeenCalledWith("UNAUTHENTICATED");
    expect(handlers.onForbidden).not.toHaveBeenCalled();
  });

  it("401 with a reason (G-20) → onUnauthorized gets the reason", async () => {
    server.use(
      mswHttp.get(`${BASE}/x`, () =>
        HttpResponse.json(
          {
            status: 401,
            code: "UNAUTHENTICATED",
            detail: "Not signed in",
            reason: "ACCOUNT_DISABLED",
            error: { code: "UNAUTHENTICATED", message: "Not signed in", reason: "ACCOUNT_DISABLED" },
          },
          { status: 401 },
        ),
      ),
    );
    const err = await get("/x", schema).catch((e) => e);
    expect(err.extra).toEqual({ reason: "ACCOUNT_DISABLED" });
    expect(handlers.onUnauthorized).toHaveBeenCalledWith("ACCOUNT_DISABLED");
  });

  it("403 on sign-in carries the tries left (G-18)", async () => {
    server.use(
      mswHttp.get(`${BASE}/x`, () =>
        HttpResponse.json(
          {
            status: 403,
            code: "FORBIDDEN",
            detail: "Invalid email or password",
            remaining: 7,
            error: { code: "FORBIDDEN", message: "Invalid email or password", remaining: 7 },
          },
          { status: 403 },
        ),
      ),
    );
    const err = await get("/x", schema).catch((e) => e);
    expect(err.extra).toEqual({ remaining: 7 });
  });

  it("403 → 'not allowed' toast with the server's message; nothing assumed about roles", async () => {
    server.use(mswHttp.get(`${BASE}/x`, () => problem(403, "FORBIDDEN", "Super Admin access required")));
    const err = await get("/x", schema).catch((e) => e);
    expect(err).toMatchObject({ status: 403, code: "FORBIDDEN", message: "Super Admin access required" });
    expect(handlers.onForbidden).toHaveBeenCalledWith("Super Admin access required");
    expect(handlers.onUnauthorized).not.toHaveBeenCalled();
  });

  it("403 PASSWORD_CHANGE_REQUIRED → A-07, not a toast", async () => {
    server.use(mswHttp.get(`${BASE}/x`, () => problem(403, "PASSWORD_CHANGE_REQUIRED", "Change your password before continuing")));
    await get("/x", schema).catch(() => {});
    expect(handlers.onPasswordChangeRequired).toHaveBeenCalled();
    expect(handlers.onForbidden).not.toHaveBeenCalled();
  });

  it("network failure → offline flag and a friendly message", async () => {
    server.use(mswHttp.get(`${BASE}/x`, () => HttpResponse.error()));
    const err = await get("/x", schema).catch((e) => e);
    expect(err).toMatchObject({ status: 0, code: "OFFLINE", message: "Not sent. Try again when you're online." });
    expect(handlers.onOffline).toHaveBeenCalled();
  });

  it("auth routes skip session handling: a wrong password is an answer for the form", async () => {
    server.use(mswHttp.post(`${BASE}/auth/login`, () => problem(403, "FORBIDDEN", "Invalid email or password")));
    const err = await send("post", "/auth/login", schema, {}, { skipAuthHandling: true }).catch((e) => e);
    expect(err).toMatchObject({ status: 403, message: "Invalid email or password" });
    expect(handlers.onForbidden).not.toHaveBeenCalled();
    expect(handlers.onUnauthorized).not.toHaveBeenCalled();
  });

  it("validation errors keep the server text", async () => {
    server.use(mswHttp.patch(`${BASE}/alerts/1`, () => problem(422, "VALIDATION", "Say how it was resolved")));
    const err = await send("patch", "/alerts/1", schema, { action: "resolve", note: "" }).catch((e) => e);
    expect(err).toMatchObject({ status: 422, code: "VALIDATION", message: "Say how it was resolved" });
  });

  it("an unexpected response shape is BAD_RESPONSE, not a crash later", async () => {
    server.use(mswHttp.get(`${BASE}/x`, () => HttpResponse.json({ data: { ok: "yes" } })));
    await expect(get("/x", schema)).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });

  it("timeout is set to 15 s", () => {
    expect(http.defaults.timeout).toBe(15_000);
  });

  it("release builds refuse an http:// server: the token is never sent in clear text", async () => {
    await tokenStore.set("b".repeat(64));
    const seen = { called: false };
    server.use(mswHttp.get(`${BASE}/x`, () => ((seen.called = true), HttpResponse.json({ data: { ok: true } }))));
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    try {
      await expect(get("/x", schema)).rejects.toMatchObject({ code: "INSECURE_TRANSPORT" });
      expect(seen.called).toBe(false);
    } finally {
      (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    }
  });
});

describe("sleeping server (EXPO_PUBLIC_SERVER_SLEEPS)", () => {
  beforeEach(() => resetServerWake());
  afterEach(() => resetServerWake());

  it("waits for /health once before the first request, and not again while the server is answering", async () => {
    const order: string[] = [];
    server.use(
      mswHttp.get(`${BASE}/health`, () => (order.push("health"), HttpResponse.json({ ok: true }))),
      mswHttp.get(`${BASE}/x`, () => (order.push("x"), HttpResponse.json({ data: { ok: true } }))),
    );
    const client = createClient(BASE, { serverSleeps: true });
    await Promise.all([client.get("/x"), client.get("/x")]);
    await client.get("/x");
    expect(order).toEqual(["health", "x", "x", "x"]);
  });

  it("a failed wake-up does not block the request: it reports its own result", async () => {
    server.use(
      mswHttp.get(`${BASE}/health`, () => HttpResponse.error()),
      mswHttp.get(`${BASE}/x`, () => HttpResponse.json({ data: { ok: true } })),
    );
    const client = createClient(BASE, { serverSleeps: true });
    await expect(client.get("/x")).resolves.toMatchObject({ status: 200 });
  });

  it("is off unless the build says the server sleeps", async () => {
    const order: string[] = [];
    server.use(mswHttp.get(`${BASE}/x`, () => (order.push("x"), HttpResponse.json({ data: { ok: true } }))));
    await createClient(BASE).get("/x");
    expect(order).toEqual(["x"]);
  });
});
