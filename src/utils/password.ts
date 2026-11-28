// The server's one password policy (M-Desk_be src/lib/validation.ts newPasswordSchema), ticked live on
// A-07 and K-02. "Not the same as the old password" is checked here only (API_CONTRACT G-09).

export type PasswordRule = { key: string; label: string; ok: boolean };

/** UTF-8 byte length (bcrypt ignores bytes past 72, so the server refuses longer passwords). */
export function utf8Bytes(s: string): number {
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

export function passwordRules(pw: string, opts: { oldPassword?: string | null } = {}): PasswordRule[] {
  const rules: PasswordRule[] = [
    { key: "length", label: "At least 8 characters", ok: pw.length >= 8 },
    { key: "letter", label: "At least one letter", ok: /[A-Za-z]/.test(pw) },
    { key: "digit", label: "At least one digit", ok: /[0-9]/.test(pw) },
    { key: "bytes", label: "At most 72 bytes", ok: pw.length > 0 && utf8Bytes(pw) <= 72 },
  ];
  if (opts.oldPassword) rules.push({ key: "notOld", label: "Not the same as the old password", ok: pw.length > 0 && pw !== opts.oldPassword });
  return rules;
}

/** Save stays disabled until every rule passes and confirm matches (A-07). */
export function passwordReady(pw: string, confirm: string, opts: { oldPassword?: string | null } = {}): boolean {
  return passwordRules(pw, opts).every((r) => r.ok) && pw === confirm;
}
