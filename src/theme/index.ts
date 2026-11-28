// M-DESK mobile design tokens (design PDF p.04, from M-DESK DESIGN.MD): the web Super Admin's
// palette in phone sizes. Every colour used by a component comes from here.

export const colors = {
  primary900: "#0E4D33", // app bars, primary buttons, hero
  primary700: "#166B45",
  primary500: "#1F9D5B", // links, focus, progress
  primary50: "#E8F6EE", // active tab, icon tiles
  canvas: "#F4F6F8", // screen background
  cream: "#FBF8F1", // sign-in background
  gold: "#C9A646", // sign-in eyebrow rule
  ink: "#111827", // primary text
  ink2: "#374151",
  muted: "#6B7280",
  subtle: "#9CA3AF",
  border: "#E5E7EB",
  borderStrong: "#D1D5DB",
  surface: "#FFFFFF",
  overlay: "rgba(17,24,39,0.45)",
  disabledBg: "#E5E7EB",
  disabledFg: "#9CA3AF",

  critical: "#EF4444",
  high: "#F97316",
  medium: "#FACC15",
  low: "#0EA5E9",
  pending: "#B45309",
  pendingBg: "#FEF3C7",

  danger: "#DC2626",
  dangerDark: "#B91C1C",
  dangerBg: "#FEE2E2",
  dangerBorder: "#FCA5A5",
  success: "#15803D",
  successBg: "#DCFCE7",
  info: "#1D4ED8",
  infoBg: "#DBEAFE",
  violet: "#6D28D9",
  violetBg: "#EDE9FE",
  greyBg: "#F3F4F6",
  grey: "#4B5563",
} as const;

export type Palette = { bg: string; fg: string; border?: string };

/** Pill palettes: status, severity, confidentiality (p.04 "Status, severity, confidentiality"). */
export const pill = {
  blue: { bg: colors.infoBg, fg: colors.info },
  green: { bg: colors.successBg, fg: colors.success },
  grey: { bg: colors.greyBg, fg: colors.grey },
  red: { bg: colors.dangerBg, fg: colors.dangerDark },
  amber: { bg: colors.pendingBg, fg: colors.pending },
  violet: { bg: colors.violetBg, fg: colors.violet },
  orange: { bg: "#FFEDD5", fg: "#C2410C" },
  yellow: { bg: "#FEF9C3", fg: "#A16207" },
  sky: { bg: "#E0F2FE", fg: "#0369A1" },
  dark: { bg: colors.primary900, fg: "#FFFFFF" },
} satisfies Record<string, Palette>;

export const severity = {
  CRITICAL: { edge: colors.critical, label: "Critical", ...pill.red },
  HIGH: { edge: colors.high, label: "High", ...pill.orange },
  MEDIUM: { edge: colors.medium, label: "Medium", ...pill.yellow },
  LOW: { edge: colors.low, label: "Low", ...pill.sky },
} as const;
export type SeverityKey = keyof typeof severity;

export const confidentiality = {
  L1: { label: "L1 · Everyone", short: "Everyone", ...pill.grey },
  L2: { label: "L2 · Department", short: "Department", ...pill.blue },
  L3: { label: "L3 · Restricted", short: "Restricted", ...pill.amber },
  L4: { label: "L4 · Confidential", short: "Confidential", ...pill.red },
} as const;
export type ConfidentialityKey = keyof typeof confidentiality;

export const fonts = {
  regular: "Inter_400Regular",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  extrabold: "Inter_800ExtraBold",
  serif: "SourceSerif4_600SemiBold",
  serifBold: "SourceSerif4_700Bold",
  mono: "monospace",
} as const;

/** Type scale (p.04): app bar title 17, body 14, captions 12, KPI numbers 25 / 800. */
export const type = {
  display: { fontFamily: fonts.serifBold, fontSize: 28, lineHeight: 34, color: colors.primary900 },
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: colors.ink },
  appBar: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink },
  heading: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.ink },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  captionStrong: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.ink2 },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1.2, color: colors.primary700 },
  overline: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 0.8, color: colors.muted },
  kpi: { fontFamily: fonts.extrabold, fontSize: 25, lineHeight: 30, color: colors.ink },
  mono: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 18, color: colors.ink2 },
} as const;
export type TypeVariant = keyof typeof type;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 6, md: 10, lg: 14, xl: 18, pill: 999 } as const;
/** Minimum touch target (dp). */
export const touch = 48;

export const shadow = {
  card: { shadowColor: "#0F172A", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  raised: { shadowColor: "#0F172A", shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
} as const;

/** 10 % tint of a department accent colour (B-05 tiles). */
export function tint(hex: string, alpha = 0.1): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return colors.primary50;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
