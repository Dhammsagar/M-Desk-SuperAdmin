import { isAxiosError } from "axios";

/** One error shape for the whole app, from the server's RFC 7807 body (API_CONTRACT §1). */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    /** Extra fields the server adds: `reason` on a 401 (why the session ended), `remaining` on a failed sign-in. */
    public extra: { reason?: string; remaining?: number } = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
  get isOffline() {
    return this.code === "OFFLINE";
  }
}

type ProblemBody = {
  code?: string;
  detail?: string;
  reason?: string;
  remaining?: number;
  error?: { code?: string; message?: string; reason?: string; remaining?: number };
};

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (isAxiosError(e)) {
    if (!e.response) {
      const timeout = e.code === "ECONNABORTED" || e.code === "ETIMEDOUT";
      return new ApiError(
        0,
        timeout ? "TIMEOUT" : "OFFLINE",
        timeout ? "The server took too long to answer. Try again." : "Not sent. Try again when you're online.",
      );
    }
    const body = (e.response.data ?? {}) as ProblemBody;
    const code = body.code ?? body.error?.code ?? `HTTP_${e.response.status}`;
    const message = body.detail ?? body.error?.message ?? defaultMessage(e.response.status);
    const reason = body.reason ?? body.error?.reason;
    const remaining = body.remaining ?? body.error?.remaining;
    return new ApiError(e.response.status, code, message, {
      ...(typeof reason === "string" && { reason }),
      ...(typeof remaining === "number" && { remaining }),
    });
  }
  if (e instanceof Error) return new ApiError(0, "CLIENT", e.message);
  return new ApiError(0, "CLIENT", "Something went wrong");
}

function defaultMessage(status: number) {
  if (status === 401) return "Your session has ended. Sign in again.";
  if (status === 403) return "You're not allowed to do that.";
  if (status === 404) return "Not found.";
  if (status === 409) return "This was changed elsewhere. Reload and try again.";
  if (status >= 500) return "The server had a problem. Try again.";
  return "Request failed.";
}

/** The message to show the user for any thrown value. */
export const errorMessage = (e: unknown) => toApiError(e).message;
