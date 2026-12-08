import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import type { z } from "zod";
import { ApiError, toApiError } from "./errors";
import { tokenStore } from "./token";

// The one HTTP client. Base URL from EXPO_PUBLIC_API_BASE_URL, bearer token from SecureStore,
// 15 s timeout, and the client header that makes sign-in return the token (API_CONTRACT §2.2).

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:4000").replace(/\/+$/, "");
/** "development" | "preview" | "production"; anything else is treated as production (strictest). */
export const APP_VARIANT = process.env.EXPO_PUBLIC_APP_VARIANT ?? "production";
export const WEB_BASE_URL = (process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "").replace(/\/+$/, "");

declare module "axios" {
  interface AxiosRequestConfig {
    /** Auth routes: a 401/403 here is an answer for the form, not a session event. */
    skipAuthHandling?: boolean;
    /** The wake-up ping itself (never waits for another wake-up). */
    isWakePing?: boolean;
  }
}

/**
 * Hosting that sleeps when idle (Render free plan: after ~15 min) takes up to a minute to answer the
 * first request, far over the 15 s timeout. With EXPO_PUBLIC_SERVER_SLEEPS=true, a request made after
 * 10 quiet minutes first waits (up to 75 s) for GET /health; concurrent requests share that wait.
 */
export const SERVER_SLEEPS = process.env.EXPO_PUBLIC_SERVER_SLEEPS === "true";
export const WAKE_AFTER_IDLE_MS = 10 * 60_000;
export const WAKE_TIMEOUT_MS = 75_000;
const wake = { lastAnswer: 0, pending: null as Promise<void> | null };

/** Tests only: forget when the server last answered. */
export function resetServerWake() {
  wake.lastAnswer = 0;
  wake.pending = null;
}

/** What the app does on session events. Registered by the session controller (no import cycles). */
export type ApiHandlers = {
  onUnauthorized: (reason: string) => void;
  onForbidden: (message: string) => void;
  onPasswordChangeRequired: () => void;
  onOffline: () => void;
  onOnline: () => void;
};

const handlers: ApiHandlers = {
  onUnauthorized: () => {},
  onForbidden: () => {},
  onPasswordChangeRequired: () => {},
  onOffline: () => {},
  onOnline: () => {},
};

export function configureApiHandlers(h: Partial<ApiHandlers>) {
  Object.assign(handlers, h);
}

export function createClient(baseURL = `${API_BASE_URL}/api`, opts: { serverSleeps?: boolean } = {}): AxiosInstance {
  const serverSleeps = opts.serverSleeps ?? SERVER_SLEEPS;
  const client = axios.create({
    baseURL,
    timeout: 15_000,
    headers: { Accept: "application/json", "X-MDesk-Client": "mobile" },
  });

  /** Waits for a sleeping server to wake. Never throws: the real request reports any failure itself. */
  const wakeServer = (): Promise<void> => {
    if (!serverSleeps || Date.now() - wake.lastAnswer < WAKE_AFTER_IDLE_MS) return Promise.resolve();
    wake.pending ??= client
      .get("/health", { isWakePing: true, skipAuthHandling: true, timeout: WAKE_TIMEOUT_MS })
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        wake.pending = null;
      });
    return wake.pending;
  };

  client.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    if (!config.isWakePing) await wakeServer();
    // Production builds talk to the server over HTTPS only; a misconfigured http:// URL never carries the
    // token. Only an internal preview build (EXPO_PUBLIC_APP_VARIANT=preview) may use a LAN http backend.
    if (!__DEV__ && APP_VARIANT !== "preview" && !baseURL.startsWith("https://")) {
      throw new ApiError(0, "INSECURE_TRANSPORT", "This build is set to an insecure (http) server address. Ask IT for an updated app.");
    }
    const token = tokenStore.get();
    if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  client.interceptors.response.use(
    (res) => {
      wake.lastAnswer = Date.now();
      handlers.onOnline();
      return res;
    },
    (e: AxiosError) => {
      if (e.response) wake.lastAnswer = Date.now();
      const err = toApiError(e);
      const skip = e.config?.skipAuthHandling;
      if (err.code === "OFFLINE") handlers.onOffline();
      else if (e.response) handlers.onOnline();
      if (!skip) {
        if (err.status === 401) handlers.onUnauthorized(err.extra.reason ?? err.code);
        else if (err.status === 403 && err.code === "PASSWORD_CHANGE_REQUIRED") handlers.onPasswordChangeRequired();
        // 403 is shown, never interpreted: the phone does not guess roles (Step 4 rule).
        else if (err.status === 403) handlers.onForbidden(err.message);
      }
      return Promise.reject(err);
    },
  );
  return client;
}

export const http = createClient();

/** Validate the `{ data }` envelope with a zod schema. A shape mismatch is a clear error, not a crash later. */
export function unwrap<S extends z.ZodTypeAny>(schema: S, body: unknown, where: string): z.infer<S> {
  const data = (body as { data?: unknown } | null)?.data;
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    if (__DEV__) console.warn(`[api] unexpected response from ${where}`, parsed.error.issues.slice(0, 3));
    throw new ApiError(0, "BAD_RESPONSE", "The server sent something this app doesn't understand. Update the app or try again.");
  }
  return parsed.data;
}

export async function get<S extends z.ZodTypeAny>(url: string, schema: S, params?: Record<string, unknown>): Promise<z.infer<S>> {
  const res = await http.get(url, { params: clean(params) });
  return unwrap(schema, res.data, url);
}

export async function send<S extends z.ZodTypeAny>(
  method: "post" | "put" | "patch" | "delete",
  url: string,
  schema: S,
  body?: unknown,
  opts?: { skipAuthHandling?: boolean; headers?: Record<string, string> },
): Promise<z.infer<S>> {
  const res = await http.request({ method, url, data: body, skipAuthHandling: opts?.skipAuthHandling, headers: opts?.headers });
  return unwrap(schema, res.data, url);
}

/** Drop empty filter values so URLs stay clean (and deep links round-trip). */
export function clean(params?: Record<string, unknown>) {
  if (!params) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") out[k] = v;
  return out;
}
