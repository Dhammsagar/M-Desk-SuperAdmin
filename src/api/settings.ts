import { z } from "zod";
import { emailActivitySchema, emailOverviewSchema, senderSchema, smtpTestSchema, anyOk } from "@/types/api";
import { get, send } from "./client";

export type SenderInput = {
  name: string;
  kind: "SYSTEM" | "DEPARTMENT";
  departmentId?: string | null;
  provider: string;
  host: string;
  port: number;
  security: "SSL_TLS" | "STARTTLS";
  username: string;
  password?: string;
  fromEmail: string;
  fromName: string;
  replyTo?: string | null;
  enabled?: boolean;
};

const sender = (id: string) => `/admin/email/senders/${encodeURIComponent(id)}`;

/** Emails per page in J-08. */
export const EMAIL_ACTIVITY_PAGE_SIZE = 30;

export const settingsApi = {
  overview: () => get("/admin/email/overview", emailOverviewSchema),
  /** J-08: one page of email activity, newest first; `status` may list several, comma-separated. */
  activity: (status: string | undefined, page = 1) => get("/admin/email/activity", emailActivitySchema, { status, page, pageSize: EMAIL_ACTIVITY_PAGE_SIZE }),
  senders: () => get("/admin/email/senders", z.looseObject({ senders: z.array(senderSchema) })),
  createSender: (input: SenderInput) => send("post", "/admin/email/senders", z.looseObject({ id: z.string() }), input),
  updateSender: (id: string, input: SenderInput) => send("put", sender(id), anyOk, input),
  setSenderEnabled: (id: string, enabled: boolean) => send("patch", sender(id), anyOk, { enabled }),
  deleteSender: (id: string) => send("delete", sender(id), anyOk),
  testConnection: (body: { id?: string; config?: SenderInput }) => send("post", "/admin/email/test-connection", smtpTestSchema, body),
  sendTestEmail: (id: string, to: string) => send("post", `${sender(id)}/test-email`, smtpTestSchema, { to }),
  setRoute: (event: string, departmentId: string | null) => send("put", "/admin/email/routing", anyOk, { event, departmentId }),
  setFallback: (policy: "ENVIRONMENT" | "FAIL") => send("put", "/admin/email/settings", anyOk, { policy }),
};
