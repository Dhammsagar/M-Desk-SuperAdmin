import { routeForPush, routeForWebLink, notificationKind } from "../links";
import { passwordReady, passwordRules, utf8Bytes } from "../password";
import { maskEmail, maskPhone } from "../text";

describe("password rules (same as the server's newPasswordSchema)", () => {
  const ok = (pw: string, old?: string) => Object.fromEntries(passwordRules(pw, { oldPassword: old }).map((r) => [r.key, r.ok]));

  it("8+ characters, a letter, a digit", () => {
    expect(ok("abc123")).toMatchObject({ length: false, letter: true, digit: true });
    expect(ok("abcdefgh")).toMatchObject({ length: true, letter: true, digit: false });
    expect(ok("12345678")).toMatchObject({ length: true, letter: false, digit: true });
    expect(ok("Mdesk2026")).toMatchObject({ length: true, letter: true, digit: true, bytes: true });
  });

  it("at most 72 bytes, counted in UTF-8", () => {
    expect(utf8Bytes("a")).toBe(1);
    expect(utf8Bytes("₹")).toBe(3);
    expect(utf8Bytes("😀")).toBe(4);
    expect(ok("a1" + "x".repeat(70)).bytes).toBe(true); // 72
    expect(ok("a1" + "x".repeat(71)).bytes).toBe(false); // 73
    expect(ok("a1" + "₹".repeat(24)).bytes).toBe(false); // 2 + 72
  });

  it("not the same as the old password (only when known)", () => {
    expect(passwordRules("Mdesk2026").map((r) => r.key)).not.toContain("notOld");
    expect(ok("ChangeMe!123", "ChangeMe!123").notOld).toBe(false);
    expect(ok("Mdesk2026", "ChangeMe!123").notOld).toBe(true);
  });

  it("Save is enabled only when every rule passes and confirm matches", () => {
    expect(passwordReady("Mdesk2026", "Mdesk2026")).toBe(true);
    expect(passwordReady("Mdesk2026", "Mdesk2027")).toBe(false);
    expect(passwordReady("short1", "short1")).toBe(false);
    expect(passwordReady("ChangeMe123", "ChangeMe123", { oldPassword: "ChangeMe123" })).toBe(false);
  });
});

describe("masking", () => {
  it("masks recipients and phones", () => {
    expect(maskEmail("lipika.swain@gmail.com")).toBe("l•••@gmail.com");
    expect(maskPhone("+91 94370 12512")).toBe("94370 •• 512");
  });
});

describe("links", () => {
  it("maps web paths to app routes", () => {
    expect(routeForWebLink("/exceptions")).toBe("/alerts");
    expect(routeForWebLink("/audit?section=login")).toBe("/audit?section=login");
    expect(routeForWebLink("/documents/abc")).toBe("/documents/abc");
    expect(routeForWebLink("/somewhere-else")).toBeNull();
  });
  it("push taps open the exact record when an id is sent", () => {
    expect(routeForPush({ kind: "alert", id: "a1", link: "/exceptions" })).toBe("/alerts/a1");
    expect(routeForPush({ kind: "approval", link: "/workflows" })).toBe("/workflows");
    expect(routeForPush(undefined)).toBe("/notifications");
  });
  it("derives notification chips from links", () => {
    expect(notificationKind("/exceptions")).toBe("alerts");
    expect(notificationKind("/workflows")).toBe("approvals");
    expect(notificationKind(null)).toBe("other");
  });
});
