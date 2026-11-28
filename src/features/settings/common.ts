import type { EmailOverview, Sender } from "@/types/api";

/** J-04 provider presets: choosing one fills host, port and security (editable afterwards). */
export const PROVIDERS = [
  { name: "Gmail", host: "smtp.gmail.com", port: 587, security: "STARTTLS" },
  { name: "Microsoft 365 / Outlook", host: "smtp.office365.com", port: 587, security: "STARTTLS" },
  { name: "Zoho Mail", host: "smtp.zoho.in", port: 465, security: "SSL_TLS" },
  { name: "Resend", host: "smtp.resend.com", port: 587, security: "STARTTLS" },
  { name: "Amazon SES", host: "email-smtp.ap-south-1.amazonaws.com", port: 587, security: "STARTTLS" },
  { name: "Custom", host: "", port: 587, security: "STARTTLS" },
] as const satisfies readonly { name: string; host: string; port: number; security: "SSL_TLS" | "STARTTLS" }[];

export const SECURITY_LABEL = { SSL_TLS: "SSL/TLS", STARTTLS: "STARTTLS" } as const;

/** "Connection: OK · Test email: not tested" (J-03). */
export function testLine(s: Sender) {
  const c = s.lastTestAt ? (s.lastTestOk ? "OK" : "failed") : "not tested";
  const t = s.lastTestEmailAt ? (s.lastTestEmailOk ? "OK" : "failed") : "not tested";
  return { text: `Connection: ${c} · Test email: ${t}`, bad: c === "failed" || t === "failed" };
}

/**
 * Delete is refused while routing still points to the sender (J-03 rule). The server doesn't check
 * this yet (API_CONTRACT G-17), so the app does, from the routing table it already has.
 */
export function routesUsing(o: Pick<EmailOverview, "routing">, senderId: string) {
  return o.routing.filter((r) => r.sender?.id === senderId);
}

export type SenderForm = {
  name: string;
  kind: "SYSTEM" | "DEPARTMENT";
  departmentId: string | null;
  provider: string;
  host: string;
  port: string;
  security: "SSL_TLS" | "STARTTLS";
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
  replyTo: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function senderFormErrors(f: SenderForm, opts: { editing: boolean; passwordNeeded: boolean }) {
  const e: Partial<Record<keyof SenderForm, string>> = {};
  if (!f.name.trim()) e.name = "Configuration name is required";
  if (f.kind === "DEPARTMENT" && !f.departmentId) e.departmentId = "Choose the department this sender belongs to";
  if (!f.provider.trim()) e.provider = "Choose a provider";
  if (!/^[A-Za-z0-9.-]+$/.test(f.host.trim())) e.host = "Host name such as smtp.example.com";
  const port = Number(f.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) e.port = "1–65535";
  if (!f.username.trim()) e.username = "SMTP username is required";
  if ((!opts.editing || opts.passwordNeeded) && !f.password)
    e.password = opts.editing ? "Re-enter the password when changing host, port or username" : "SMTP password is required";
  if (!EMAIL.test(f.fromEmail.trim())) e.fromEmail = "Sender email must be a valid address";
  if (!f.fromName.trim()) e.fromName = "Sender display name is required";
  else if (/[<>"]/.test(f.fromName)) e.fromName = 'No < > or " in the display name';
  if (f.replyTo.trim() && !EMAIL.test(f.replyTo.trim())) e.replyTo = "Reply-to must be a valid address";
  return e;
}
