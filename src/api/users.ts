import { z } from "zod";
import { directorySchema, userDetailSchema, anyOk, type Action } from "@/types/api";
import { get, send } from "./client";

/** Server-side filters for the users list (E-01, G-12). */
export type UserQuery = { q?: string; role?: string; status?: "ACTIVE" | "DISABLED" | "INVITE_PENDING"; departmentId?: string };

/** Users per page in E-01. The server allows up to 200. */
export const USERS_PAGE_SIZE = 30;

export type GrantInput = { userId: string; departmentId: string; action: Action | "ALL"; reason: string; expiresAt?: string; namedL4?: boolean };

export const usersApi = {
  directory: () => get("/users", directorySchema),
  /** Roles, departments, grants and the whole-directory counts, with one user instead of all of them. */
  summary: () => get("/users", directorySchema, { page: 1, pageSize: 1 }),
  /** One page of users matching the filters, oldest account first. pageSize 1 is a cheap count. */
  page: (f: UserQuery, page = 1, pageSize = USERS_PAGE_SIZE) => get("/users", directorySchema, { ...f, page, pageSize }),
  /** One account with history counts (backend G-11). */
  detail: (id: string) => get(`/users/${encodeURIComponent(id)}`, userDetailSchema),
  create: (input: { name: string; email: string; roleName: string }) =>
    send("post", "/users", z.looseObject({ id: z.string(), email: z.string(), invitationSent: z.boolean() }), input),
  resendInvite: (userId: string) => send("post", "/users/invitation", anyOk, { userId }),
  update: (input: { userId: string; status?: "ACTIVE" | "DISABLED"; name?: string; roleName?: string }) => send("patch", "/users", anyOk, input),
  remove: (userId: string) => send("delete", "/users", anyOk, { userId }),
  addMembership: (userId: string, departmentId: string) => send("post", "/memberships", anyOk, { userId, departmentId }),
  removeMembership: (membershipId: string) => send("delete", `/memberships?id=${encodeURIComponent(membershipId)}`, anyOk),
  /** "ALL" is sent without namedL4 (the server's All-access schema is strict). */
  grant: (g: GrantInput) =>
    send(
      "post",
      "/permissions",
      anyOk,
      g.action === "ALL"
        ? { userId: g.userId, departmentId: g.departmentId, action: "ALL", reason: g.reason, ...(g.expiresAt ? { expiresAt: g.expiresAt } : {}) }
        : {
            userId: g.userId,
            departmentId: g.departmentId,
            action: g.action,
            reason: g.reason,
            ...(g.expiresAt ? { expiresAt: g.expiresAt } : {}),
            ...(g.namedL4 ? { namedL4: true } : {}),
          },
    ),
  revoke: (grantId: string) => send("delete", "/permissions", anyOk, { grantId }),
};
