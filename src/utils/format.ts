// Formatting for India: ₹ with en-IN (lakh) grouping and IST (UTC+05:30, no DST) times.
// Implemented by hand so results are identical on every phone's JS engine and in tests, without
// depending on the device's Intl/ICU time-zone data.

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "1234567" → "12,34,567" (Indian grouping: last 3 digits, then pairs). */
export function groupIN(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

/** Whole numbers with en-IN grouping: 3482 → "3,482", 1234567 → "12,34,567". */
export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const neg = n < 0;
  return `${neg ? "-" : ""}${groupIN(String(Math.round(Math.abs(n))))}`;
}

/** ₹ in en-IN, whole rupees: 620000 → "₹6,20,000". */
export function formatINR(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${n < 0 ? "-" : ""}₹${groupIN(String(Math.round(Math.abs(n))))}`;
}

/** Compact ₹ for tiles: 480000 → "₹4.8 L", 12000000 → "₹1.2 Cr", 45000 → "₹45,000". */
export function formatLakh(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, "");
  if (a >= 1e7) return `${sign}₹${one(a / 1e7)} Cr`;
  if (a >= 1e5) return `${sign}₹${one(a / 1e5)} L`;
  return formatINR(n);
}

/** Parse a typed rupee amount ("2,40,000", "₹ 240000") to a whole number, or null. */
export function parseINR(text: string): number | null {
  const digits = text.replace(/[^\d.]/g, "");
  if (!digits) return null;
  const n = Math.floor(Number(digits));
  return Number.isFinite(n) ? n : null;
}

/** Live grouping while typing an amount. */
export function typeINR(text: string): string {
  const digits = text
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 13);
  return digits ? groupIN(digits) : "";
}

type IstParts = { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number };

export function istParts(input: Date | string | number): IstParts {
  const d = new Date(new Date(input).getTime() + IST_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    weekday: d.getUTCDay(),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");
const valid = (v: unknown) => v !== null && v !== undefined && v !== "" && !Number.isNaN(new Date(v as string).getTime());

/** "28 Nov 2026" */
export function formatISTDate(v: Date | string | null | undefined): string {
  if (!valid(v)) return "—";
  const p = istParts(v!);
  return `${p.day} ${MONTHS[p.month]} ${p.year}`;
}

/** "28 Nov" */
export function formatISTDay(v: Date | string | null | undefined): string {
  if (!valid(v)) return "—";
  const p = istParts(v!);
  return `${p.day} ${MONTHS[p.month]}`;
}

/** "9:41 AM" */
export function formatISTTime(v: Date | string | null | undefined): string {
  if (!valid(v)) return "—";
  const p = istParts(v!);
  const h = p.hour % 12 || 12;
  return `${h}:${pad(p.minute)} ${p.hour < 12 ? "AM" : "PM"}`;
}

/** "28 Nov, 09:38" (24 h, as in D-03 / G-04). */
export function formatISTDateTime(v: Date | string | null | undefined): string {
  if (!valid(v)) return "—";
  const p = istParts(v!);
  return `${p.day} ${MONTHS[p.month]}, ${pad(p.hour)}:${pad(p.minute)}`;
}

/** "28 Nov 2026, 09:38:12 IST" (H-03: to the second). */
export function formatISTFull(v: Date | string | null | undefined): string {
  if (!valid(v)) return "—";
  const p = istParts(v!);
  return `${p.day} ${MONTHS[p.month]} ${p.year}, ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)} IST`;
}

/** "Sat 28 Nov" */
export function formatISTWeekday(v: Date | string): string {
  const p = istParts(v);
  return `${DAYS[p.weekday]} ${p.day} ${MONTHS[p.month]}`;
}

/** "YYYY-MM-DD" of the IST calendar day (the server's date filters use IST days). */
export function istDayKey(v: Date | string | number): string {
  const p = istParts(v);
  return `${p.year}-${pad(p.month + 1)}-${pad(p.day)}`;
}

/** "just now", "4 min ago", "3 h ago", "Yesterday", "25 Nov". */
export function formatRelative(v: Date | string | null | undefined, now: Date = new Date()): string {
  if (!valid(v)) return "—";
  const t = new Date(v!).getTime();
  const diff = now.getTime() - t;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (istDayKey(t) === istDayKey(now)) return `${Math.floor(diff / 3_600_000)} h ago`;
  if (istDayKey(t) === istDayKey(now.getTime() - 86_400_000)) return "Yesterday";
  return formatISTDay(v);
}

/** Morning / afternoon / evening in IST. */
export function greeting(now: Date = new Date()): string {
  const h = istParts(now).hour;
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** "1.4 MB" */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Whole days between two instants (floor), for "4 days past SLA". */
export const daysBetween = (from: Date | string, to: Date | string = new Date()) =>
  Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000);
