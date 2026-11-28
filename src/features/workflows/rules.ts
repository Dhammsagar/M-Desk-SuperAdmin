import type { WfDefinition, WfInstance, WfStep } from "@/types/api";

/** Money request types (need an amount > 0): seed-coupled, same list as the backend's MONEY_DEFS. */
export const MONEY_TYPES = ["purchase_requisition", "vendor_invoice"];
export const isMoneyType = (key: string) => MONEY_TYPES.includes(key);

/** F-03: Approve, Return and Reject all take a comment of at least 3 characters (engine rule on the phone). */
export const DECISION_MIN = 3;
export const decisionCommentError = (comment: string) => (comment.trim().length >= DECISION_MIN ? null : "Write at least 3 characters so the requester knows what to fix");

/** DoA routing as the server does it: the smallest tier ceiling that covers the amount (placeholders, OD-05). */
export function resolveStep(step: WfStep, amount: number | null): { role: string; dept: string | null; tierUpTo: number | null } {
  if (step.tiers?.length && amount !== null) {
    const tier = step.tiers.find((t) => amount <= t.upTo) ?? step.tiers[step.tiers.length - 1];
    return { role: tier.role, dept: tier.dept ?? null, tierUpTo: tier.upTo };
  }
  return { role: step.role, dept: step.dept ?? null, tierUpTo: null };
}

export function currentStep(i: Pick<WfInstance, "currentStep" | "definition">): WfStep | undefined {
  const steps = i.definition.steps;
  return steps[Math.min(i.currentStep, steps.length - 1)];
}

/** Is the chain waiting at a Super Admin step (vs. the Super Admin's override on any step: API_CONTRACT G-08)? */
export function waitsOnSuperAdmin(i: WfInstance): boolean {
  if (i.status !== "IN_PROGRESS") return false;
  const s = currentStep(i);
  return !!s && resolveStep(s, i.amount).role === "SUPER_ADMIN";
}

export const isOverdue = (i: Pick<WfInstance, "dueAt" | "status">, now: Date) => i.status === "IN_PROGRESS" && !!i.dueAt && new Date(i.dueAt) < now;

export function raiseErrors(def: Pick<WfDefinition, "key"> | null, subject: string, amount: number | null) {
  const e: Partial<Record<"type" | "subject" | "amount", string>> = {};
  if (!def) e.type = "Choose what you need";
  if (!subject.trim()) e.subject = "Subject is required";
  else if (subject.trim().length > 200) e.subject = "Keep the subject under 200 characters";
  if (def && isMoneyType(def.key) && !(amount !== null && amount > 0)) e.amount = "Enter an amount above ₹0";
  return e;
}

/** Biometric re-check for approvals at or above this amount (OD-02). */
export const APPROVAL_BIOMETRIC_ABOVE = Number(process.env.EXPO_PUBLIC_APPROVAL_BIOMETRIC_ABOVE ?? 100000) || 100000;
export const needsBiometric = (action: string, amount: number | null) => action === "APPROVED" && amount !== null && amount >= APPROVAL_BIOMETRIC_ABOVE;

/** "WF-a1b2c3": a short handle for a cuid (the engine has no sequence number). */
export const shortRef = (id: string) => `WF-${id.slice(-6).toUpperCase()}`;
