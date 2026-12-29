/**
 * IdeaStock - Calm Modern Notebook Theme (Light & Dark Mode + Pastel Label Palette)
 * 白基調 + 爽やかなブルー & ティールを基調とし、パステルラベルが美しく映える配色設計。
 */

import { LabelColorKey } from "../types/idea";

export interface AppTheme {
  isDark: boolean;
  bgPage: string;
  bgSurface: string;
  bgSurfaceElevated: string;
  bgInput: string;
  bgChip: string;
  bgOverlay: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentBlue: string;
  accentBlueSoft: string;
  accentBlueBorder: string;
  accentTeal: string;
  accentTealSoft: string;
  accentTealBorder: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  fabShadow: string;
}

export const LIGHT_THEME: AppTheme = {
  isDark: false,
  bgPage: "#F6F9FC",
  bgSurface: "#FFFFFF",
  bgSurfaceElevated: "#FFFFFF",
  bgInput: "#F1F5F9",
  bgChip: "#EEF3F8",
  bgOverlay: "rgba(15, 23, 42, 0.45)",
  borderSubtle: "#E4ECF4",
  borderStrong: "#CBD5E1",
  textPrimary: "#0F172A",
  textSecondary: "#475569",
  textMuted: "#64748B",
  accentBlue: "#2563EB",
  accentBlueSoft: "#EFF6FF",
  accentBlueBorder: "#BFDBFE",
  accentTeal: "#0D9488",
  accentTealSoft: "#F0FDFA",
  accentTealBorder: "#99F6E4",
  danger: "#DC2626",
  dangerSoft: "#FEF2F2",
  warning: "#D97706",
  warningSoft: "#FFFBEB",
  fabShadow: "#1D4ED8",
};

export const DARK_THEME: AppTheme = {
  isDark: true,
  bgPage: "#0B111E",
  bgSurface: "#131C2E",
  bgSurfaceElevated: "#19243B",
  bgInput: "#1B263B",
  bgChip: "#1E293B",
  bgOverlay: "rgba(2, 6, 23, 0.72)",
  borderSubtle: "#22304A",
  borderStrong: "#334463",
  textPrimary: "#F1F5F9",
  textSecondary: "#B6C4D8",
  textMuted: "#8495AE",
  accentBlue: "#60A5FA",
  accentBlueSoft: "rgba(59, 130, 246, 0.16)",
  accentBlueBorder: "rgba(96, 165, 250, 0.38)",
  accentTeal: "#2DD4BF",
  accentTealSoft: "rgba(20, 184, 166, 0.16)",
  accentTealBorder: "rgba(45, 212, 191, 0.36)",
  danger: "#F87171",
  dangerSoft: "rgba(239, 68, 68, 0.16)",
  warning: "#FBBF24",
  warningSoft: "rgba(245, 158, 11, 0.16)",
  fabShadow: "#000000",
};

export interface PastelColorSpec {
  key: LabelColorKey;
  labelJa: string;
  dot: string;
  light: { bg: string; text: string; border: string };
  dark: { bg: string; text: string; border: string };
}

export const LABEL_COLOR_PALETTE: PastelColorSpec[] = [
  {
    key: "sky",
    labelJa: "スカイブルー",
    dot: "#38BDF8",
    light: { bg: "#E0F2FE", text: "#0369A1", border: "#BAE6FD" },
    dark: { bg: "rgba(56, 189, 248, 0.18)", text: "#7DD3FC", border: "rgba(56, 189, 248, 0.38)" },
  },
  {
    key: "teal",
    labelJa: "ミントティール",
    dot: "#2DD4BF",
    light: { bg: "#CCFBF1", text: "#0F766E", border: "#99F6E4" },
    dark: { bg: "rgba(45, 212, 191, 0.18)", text: "#5EEAD4", border: "rgba(45, 212, 191, 0.38)" },
  },
  {
    key: "indigo",
    labelJa: "ペリウィンクル",
    dot: "#818CF8",
    light: { bg: "#E0E7FF", text: "#3730A3", border: "#C7D2FE" },
    dark: { bg: "rgba(129, 140, 248, 0.18)", text: "#A5B4FC", border: "rgba(129, 140, 248, 0.38)" },
  },
  {
    key: "mint",
    labelJa: "フレッシュミント",
    dot: "#34D399",
    light: { bg: "#D1FAE5", text: "#065F46", border: "#A7F3D0" },
    dark: { bg: "rgba(52, 211, 153, 0.18)", text: "#6EE7B7", border: "rgba(52, 211, 153, 0.38)" },
  },
  {
    key: "amber",
    labelJa: "ハニーレモン",
    dot: "#FBBF24",
    light: { bg: "#FEF3C7", text: "#92400E", border: "#FDE68A" },
    dark: { bg: "rgba(251, 191, 36, 0.18)", text: "#FCD34D", border: "rgba(251, 191, 36, 0.38)" },
  },
  {
    key: "rose",
    labelJa: "サクラローズ",
    dot: "#FB7185",
    light: { bg: "#FFE4E6", text: "#9F1239", border: "#FECDD3" },
    dark: { bg: "rgba(251, 113, 133, 0.18)", text: "#FDA4AF", border: "rgba(251, 113, 133, 0.38)" },
  },
  {
    key: "violet",
    labelJa: "ラベンダー",
    dot: "#A78BFA",
    light: { bg: "#EDE9FE", text: "#5B21B6", border: "#DDD6FE" },
    dark: { bg: "rgba(167, 139, 250, 0.18)", text: "#C4B5FD", border: "rgba(167, 139, 250, 0.38)" },
  },
  {
    key: "coral",
    labelJa: "ピーチコーラル",
    dot: "#FB923C",
    light: { bg: "#FFEDD5", text: "#9A3412", border: "#FED7AA" },
    dark: { bg: "rgba(251, 146, 60, 0.18)", text: "#FDBA74", border: "rgba(251, 146, 60, 0.38)" },
  },
  {
    key: "sage",
    labelJa: "セージグリーン",
    dot: "#84CC16",
    light: { bg: "#ECFCCB", text: "#3F6212", border: "#D9F99D" },
    dark: { bg: "rgba(132, 204, 22, 0.18)", text: "#BEF264", border: "rgba(132, 204, 22, 0.38)" },
  },
  {
    key: "slate",
    labelJa: "クラウドグレー",
    dot: "#94A3B8",
    light: { bg: "#F1F5F9", text: "#334155", border: "#CBD5E1" },
    dark: { bg: "rgba(148, 163, 184, 0.18)", text: "#CBD5E1", border: "rgba(148, 163, 184, 0.35)" },
  },
];

export function getLabelColorStyle(colorKey: LabelColorKey, isDark: boolean) {
  const spec = LABEL_COLOR_PALETTE.find((c) => c.key === colorKey) ?? LABEL_COLOR_PALETTE[0];
  return {
    dot: spec.dot,
    ...(isDark ? spec.dark : spec.light),
  };
}

export function pickNextPastelColor(existingCount: number): LabelColorKey {
  return LABEL_COLOR_PALETTE[existingCount % LABEL_COLOR_PALETTE.length].key;
}
