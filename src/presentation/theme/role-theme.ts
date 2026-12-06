import type { CampusRole } from "@/shared/domain";

export interface RoleThemeTokens {
  readonly accentName: string;
  readonly brandGradient: string;
  readonly topAccentStripe: string;
  readonly headerGlow: string;
  readonly rolePill: string;
  readonly roleDot: string;
  readonly navActivePill: string;
  readonly navActiveIcon: string;
  readonly navActiveDot: string;
  readonly navHoverIcon: string;
  readonly workspaceCardBorder: string;
  readonly workspaceBadge: string;
  readonly workspaceIconBg: string;
  readonly kpiAccentCard: string;
  readonly kpiAccentBar: string;
  readonly kpiAccentDot: string;
  readonly kpiAccentIcon: string;
}

const ROLE_THEME_MAP: Record<CampusRole, RoleThemeTokens> = {
  Student: {
    accentName: "Indigo / Blue",
    brandGradient: "from-indigo-950 via-indigo-900 to-blue-700",
    topAccentStripe: "from-indigo-600 via-blue-600 to-indigo-500",
    headerGlow: "bg-indigo-50/40",
    rolePill: "border-indigo-200 bg-indigo-50 text-indigo-950",
    roleDot: "bg-indigo-700",
    navActivePill: "bg-indigo-900 shadow-sm shadow-indigo-950/20",
    navActiveIcon: "text-sky-300",
    navActiveDot: "bg-sky-300",
    navHoverIcon: "group-hover:text-indigo-800",
    workspaceCardBorder: "hover:border-indigo-300",
    workspaceBadge: "border-indigo-200 bg-indigo-50 text-indigo-950",
    workspaceIconBg: "bg-indigo-900",
    kpiAccentCard: "border-indigo-200/90 bg-gradient-to-br from-white via-white to-indigo-50/60",
    kpiAccentBar: "bg-gradient-to-r from-indigo-700 to-blue-600",
    kpiAccentDot: "bg-indigo-700",
    kpiAccentIcon: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  Faculty: {
    accentName: "Teal / Emerald",
    brandGradient: "from-teal-950 via-teal-900 to-emerald-700",
    topAccentStripe: "from-teal-600 via-emerald-600 to-teal-500",
    headerGlow: "bg-teal-50/40",
    rolePill: "border-teal-200 bg-teal-50 text-teal-950",
    roleDot: "bg-teal-700",
    navActivePill: "bg-teal-900 shadow-sm shadow-teal-950/20",
    navActiveIcon: "text-emerald-300",
    navActiveDot: "bg-emerald-300",
    navHoverIcon: "group-hover:text-teal-800",
    workspaceCardBorder: "hover:border-teal-300",
    workspaceBadge: "border-teal-200 bg-teal-50 text-teal-950",
    workspaceIconBg: "bg-teal-900",
    kpiAccentCard: "border-teal-200/90 bg-gradient-to-br from-white via-white to-teal-50/60",
    kpiAccentBar: "bg-gradient-to-r from-teal-700 to-emerald-600",
    kpiAccentDot: "bg-teal-700",
    kpiAccentIcon: "border-teal-200 bg-teal-50 text-teal-800",
  },
  HOD: {
    accentName: "Amber / Navy",
    brandGradient: "from-slate-950 via-indigo-950 to-amber-800",
    topAccentStripe: "from-slate-800 via-amber-600 to-indigo-700",
    headerGlow: "bg-amber-50/35",
    rolePill: "border-amber-300 bg-amber-50 text-amber-950",
    roleDot: "bg-amber-700",
    navActivePill: "bg-slate-900 shadow-sm shadow-slate-950/20",
    navActiveIcon: "text-amber-300",
    navActiveDot: "bg-amber-300",
    navHoverIcon: "group-hover:text-slate-900",
    workspaceCardBorder: "hover:border-amber-300",
    workspaceBadge: "border-amber-300 bg-amber-50 text-amber-950",
    workspaceIconBg: "bg-slate-900",
    kpiAccentCard: "border-amber-200/90 bg-gradient-to-br from-white via-white to-amber-50/55",
    kpiAccentBar: "bg-gradient-to-r from-slate-800 to-amber-600",
    kpiAccentDot: "bg-amber-700",
    kpiAccentIcon: "border-amber-200 bg-amber-50 text-amber-800",
  },
  Director: {
    accentName: "Violet / Deep Slate",
    brandGradient: "from-slate-950 via-violet-950 to-indigo-800",
    topAccentStripe: "from-violet-700 via-indigo-700 to-slate-700",
    headerGlow: "bg-violet-50/35",
    rolePill: "border-violet-200 bg-violet-50 text-violet-950",
    roleDot: "bg-violet-700",
    navActivePill: "bg-violet-950 shadow-sm shadow-violet-950/20",
    navActiveIcon: "text-violet-300",
    navActiveDot: "bg-violet-300",
    navHoverIcon: "group-hover:text-violet-900",
    workspaceCardBorder: "hover:border-violet-300",
    workspaceBadge: "border-violet-200 bg-violet-50 text-violet-950",
    workspaceIconBg: "bg-violet-950",
    kpiAccentCard: "border-violet-200/90 bg-gradient-to-br from-white via-white to-violet-50/55",
    kpiAccentBar: "bg-gradient-to-r from-violet-700 to-indigo-700",
    kpiAccentDot: "bg-violet-700",
    kpiAccentIcon: "border-violet-200 bg-violet-50 text-violet-800",
  },
  "Institutional Management": {
    accentName: "Cyan / Slate",
    brandGradient: "from-slate-950 via-cyan-950 to-slate-800",
    topAccentStripe: "from-cyan-700 via-sky-700 to-slate-700",
    headerGlow: "bg-cyan-50/35",
    rolePill: "border-cyan-200 bg-cyan-50 text-cyan-950",
    roleDot: "bg-cyan-700",
    navActivePill: "bg-cyan-950 shadow-sm shadow-cyan-950/20",
    navActiveIcon: "text-cyan-300",
    navActiveDot: "bg-cyan-300",
    navHoverIcon: "group-hover:text-cyan-900",
    workspaceCardBorder: "hover:border-cyan-300",
    workspaceBadge: "border-cyan-200 bg-cyan-50 text-cyan-950",
    workspaceIconBg: "bg-cyan-950",
    kpiAccentCard: "border-cyan-200/90 bg-gradient-to-br from-white via-white to-cyan-50/55",
    kpiAccentBar: "bg-gradient-to-r from-cyan-700 to-slate-700",
    kpiAccentDot: "bg-cyan-700",
    kpiAccentIcon: "border-cyan-200 bg-cyan-50 text-cyan-800",
  },
};

export function getRoleTheme(role: CampusRole): RoleThemeTokens {
  return ROLE_THEME_MAP[role];
}
