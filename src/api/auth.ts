import { z } from "zod";
import { signInSchema, shellSchema, anyOk } from "@/types/api";
import { get, http, send, unwrap } from "./client";

// Auth routes (API_CONTRACT §2.3). Form-level answers (403 wrong password, 429 throttled) must reach
// the form, so these skip the global 401/403 handling.
const auth = { skipAuthHandling: true } as const;

export const authApi = {
  login: (email: string, password: string) => send("post", "/auth/login", signInSchema, { email, password }, auth),
  sendOtp: (phone: string) => send("post", "/auth/otp/send", z.looseObject({ sent: z.boolean() }), { phone }, auth),
  verifyOtp: (phone: string, otp: string) => send("post", "/auth/otp/verify", signInSchema, { phone, otp }, auth),
  /** Ends the session the token names. `token` lets the app end a session it is replacing. */
  /** `reason` MOBILE_ROLE_REFUSED: the role gate (A-09) is ending the session; the server audits it. */
  logout: async (token?: string, reason?: "MOBILE_ROLE_REFUSED") => {
    const res = await http.post("/auth/logout", reason ? { reason } : null, {
      skipAuthHandling: true,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    return unwrap(anyOk, res.data, "/auth/logout");
  },
  forgotPassword: (email: string) => send("post", "/auth/forgot-password", z.looseObject({ message: z.string() }), { email }, auth),
  validateReset: (token: string) => send("post", "/auth/reset-password/validate", z.looseObject({ valid: z.boolean() }), { token }, auth),
  resetPassword: (token: string, newPassword: string, confirmPassword: string) =>
    send("post", "/auth/reset-password", anyOk, { token, newPassword, confirmPassword }, auth),
  changePassword: (currentPassword: string, newPassword: string) => send("post", "/auth/change-password", anyOk, { currentPassword, newPassword }, auth),
  shell: () => get("/shell", shellSchema),
  health: () => http.get("/health", { skipAuthHandling: true, timeout: 5000 }),
};
