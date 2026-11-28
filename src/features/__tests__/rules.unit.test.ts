import { checkUpload, MAX_UPLOAD_BYTES } from "@/api/documents";
import { decisionCommentError, isMoneyType, needsBiometric, raiseErrors, resolveStep } from "@/features/workflows/rules";
import { addUserErrors, canOfferL4, expiryInstant, filterUsers, grantErrors, grantState } from "@/features/users/rules";
import type { User } from "@/types/api";

// Alert resolve note lives next to the alert screens; import the pure helper only.
jest.mock("@/features/auth/controller", () => ({ onWipe: jest.fn() }));
const { resolveNoteError, scanSummary } = jest.requireActual<typeof import("@/features/alerts/common")>("@/features/alerts/common");

describe("D-04 alert resolve note", () => {
  it("needs at least 3 characters (trimmed)", () => {
    expect(resolveNoteError("")).toMatch(/at least 3/);
    expect(resolveNoteError("  ok  ")).toMatch(/at least 3/);
    expect(resolveNoteError("Fixed")).toBeNull();
    expect(resolveNoteError("abc")).toBeNull();
  });
  it("scan result line names what happened (D-07)", () => {
    expect(scanSummary({ reminded: 1, escalated: 2, workflows: { reminded: 1, escalated: 0 }, alerts: { raised: 2 } })).toBe(
      "Scan finished. Tasks: 1 reminded, 2 escalated. Approval chains: 1 reminded, 0 escalated. 2 new alerts.",
    );
  });
});

describe("E-11/E-12 grant form", () => {
  const base = { departmentId: "d1", action: "VIEW", reason: "Monthly MIS pack", expiresOn: null, namedL4: false };
  const today = "2026-11-28";

  it("offers the Confidential (L4) tick only for View, and only to the Super Admin", () => {
    expect(canOfferL4("VIEW", true)).toBe(true);
    expect(canOfferL4("VIEW", false)).toBe(false);
    for (const a of ["ALL", "UPLOAD", "EDIT", "APPROVE", "EXPORT", "MANAGE_USERS", null]) expect(canOfferL4(a, true)).toBe(false);
  });

  it("refuses an L4 tick that isn't allowed", () => {
    expect(grantErrors({ ...base, namedL4: true }, true, today)).toEqual({});
    expect(grantErrors({ ...base, namedL4: true, action: "EXPORT" }, true, today).namedL4).toBeDefined();
    expect(grantErrors({ ...base, namedL4: true }, false, today).namedL4).toBeDefined();
  });

  it("requires department, permission and a reason; checks the end date", () => {
    expect(grantErrors({ ...base, departmentId: null, action: null, reason: " a " }, true, today)).toMatchObject({
      departmentId: expect.any(String),
      action: expect.any(String),
      reason: expect.any(String),
    });
    expect(grantErrors({ ...base, expiresOn: "31-12-2026" }, true, today).expiresOn).toMatch(/2026-12-31/);
    expect(grantErrors({ ...base, expiresOn: "2026-11-27" }, true, today).expiresOn).toMatch(/past/);
    expect(grantErrors({ ...base, expiresOn: "2026-11-28" }, true, today)).toEqual({});
  });

  it("a grant ends at the end of its last day in India time", () => {
    expect(expiryInstant("2026-12-31")).toBe("2026-12-31T18:29:59.000Z");
  });

  it("grant states: revoked beats expired; expired after the instant", () => {
    const now = new Date("2026-11-28T06:00:00Z");
    expect(grantState({ revokedAt: "2026-11-01T00:00:00Z", expiresAt: null }, now)).toBe("REVOKED");
    expect(grantState({ revokedAt: null, expiresAt: "2026-11-20T00:00:00Z" }, now)).toBe("EXPIRED");
    expect(grantState({ revokedAt: null, expiresAt: "2026-12-31T18:29:59Z" }, now)).toBe("ACTIVE");
    expect(grantState({ revokedAt: null, expiresAt: null }, now)).toBe("ACTIVE");
  });
});

describe("E-01/E-09 users", () => {
  const u = (p: Partial<User>): User =>
    ({ id: "1", name: "A", email: "a@x.in", status: "ACTIVE", invitePending: false, createdAt: "", role: "OFFICER", memberships: [], ...p }) as User;
  const users = [
    u({ id: "1", name: "Priyanka Jena", memberships: [{ id: "m", departmentId: "tech", departmentName: "Tech" }] }),
    u({ id: "2", name: "Bijay", invitePending: true, role: "ADMIN" }),
    u({ id: "3", name: "Tapas", status: "DISABLED" }),
  ];
  it("filters by text, status, role and department", () => {
    const f = { q: "", status: "any" as const, role: null, dept: null };
    expect(filterUsers(users, { ...f, q: "PRIY" }).map((x) => x.id)).toEqual(["1"]);
    expect(filterUsers(users, { ...f, status: "invite" }).map((x) => x.id)).toEqual(["2"]);
    expect(filterUsers(users, { ...f, status: "disabled" }).map((x) => x.id)).toEqual(["3"]);
    expect(filterUsers(users, { ...f, status: "active" }).map((x) => x.id)).toEqual(["1"]);
    expect(filterUsers(users, { ...f, role: "ADMIN" }).map((x) => x.id)).toEqual(["2"]);
    expect(filterUsers(users, { ...f, dept: "tech" }).map((x) => x.id)).toEqual(["1"]);
  });
  it("add user needs name, valid email and role", () => {
    expect(addUserErrors({ name: "", email: "x", role: null })).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
      role: expect.any(String),
    });
    expect(addUserErrors({ name: "Bijay Kumar Sahoo", email: "bijay.sahoo@manikstu.local", role: "OFFICER" })).toEqual({});
  });
});

describe("F-03 workflow decisions", () => {
  it("every decision comment needs at least 3 characters", () => {
    expect(decisionCommentError("OK")).toMatch(/at least 3 characters/);
    expect(decisionCommentError("   ")).not.toBeNull();
    expect(decisionCommentError("Within budget head")).toBeNull();
  });
  it("asks for biometrics only for approvals at or above the set amount", () => {
    expect(needsBiometric("APPROVED", 100000)).toBe(true);
    expect(needsBiometric("APPROVED", 99999)).toBe(false);
    expect(needsBiometric("RETURNED", 900000)).toBe(false);
    expect(needsBiometric("APPROVED", null)).toBe(false);
  });
  it("F-07 money types need an amount above zero; DoA tier = smallest ceiling covering the amount", () => {
    expect(isMoneyType("purchase_requisition")).toBe(true);
    expect(raiseErrors({ key: "purchase_requisition" }, "Laptops", 0).amount).toBeDefined();
    expect(raiseErrors({ key: "purchase_requisition" }, "Laptops", 240000)).toEqual({});
    expect(raiseErrors({ key: "leave_request" }, "24–26 Dec", null)).toEqual({});
    const step = {
      name: "DoA",
      role: "ADMIN",
      tiers: [
        { upTo: 50000, role: "MANAGER" },
        { upTo: 500000, role: "ADMIN" },
        { upTo: 1e12, role: "SUPER_ADMIN" },
      ],
    };
    expect(resolveStep(step, 240000).role).toBe("ADMIN");
    expect(resolveStep(step, 50000).role).toBe("MANAGER");
    expect(resolveStep(step, 9e6).role).toBe("SUPER_ADMIN");
    expect(resolveStep(step, null).role).toBe("ADMIN");
  });
});

describe("G-05 upload limits", () => {
  it("accepts allowed types up to 10 MB", () => {
    expect(checkUpload({ name: "Vendor_list.pdf", size: 2_100_000 })).toBeNull();
    expect(checkUpload({ name: "scan.JPG", size: MAX_UPLOAD_BYTES })).toBeNull();
  });
  it("refuses empty, too big and unknown types", () => {
    expect(checkUpload({ name: "a.pdf", size: 0 })).toMatch(/empty/);
    expect(checkUpload({ name: "a.pdf", size: MAX_UPLOAD_BYTES + 1 })).toMatch(/10 MB/);
    expect(checkUpload({ name: "run.exe", size: 100 })).toMatch(/not allowed/);
    expect(checkUpload({ name: "noext", size: 100 })).toMatch(/not allowed/);
  });
});
