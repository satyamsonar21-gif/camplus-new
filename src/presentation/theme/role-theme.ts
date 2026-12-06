import type { CampusRole } from "@/shared/domain";

export interface RoleThemeTokens {
  readonly accentName: string;
  readonly sidebarBgHex: string;
  readonly activePillHex: string;
  readonly activeShadowHex: string;
  readonly brandGradient: string;
  readonly topAccentStripe: string;
  readonly headerGlow: string;
  readonly rolePill: string;
  readonly roleDot: string;
  readonly navActivePill: string;
  readonly navActiveIcon: string;
  readonly navActiveDot: string;
  readonly navHoverIcon: string;
  readonly primaryButtonClass: string;
  readonly avatarClass: string;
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
    accentName: "Deep Forest / Emerald",
    sidebarBgHex: "#0f2e24",
    activePillHex: "#10b981",
    activeShadowHex: "rgba(16, 185, 129, 0.28)",
    brandGradient: "from-emerald-950 via-emerald-900 to-emerald-600",
    topAccentStripe: "from-emerald-600 via-teal-500 to-emerald-500",
    headerGlow: "bg-emerald-50/40",
    rolePill: "border-emerald-200 bg-emerald-50 text-emerald-950",
    roleDot: "bg-emerald-600",
    navActivePill: "bg-[#10b981] shadow-sm shadow-emerald-950/30",
    navActiveIcon: "text-white",
    navActiveDot: "bg-white",
    navHoverIcon: "group-hover:text-white",
    primaryButtonClass: "bg-emerald-600 hover:bg-emerald-700 text-white",
    avatarClass: "bg-emerald-600 text-white",
    workspaceCardBorder: "hover:border-emerald-300",
    workspaceBadge: "border-emerald-200 bg-emerald-50 text-emerald-950",
    workspaceIconBg: "bg-emerald-700",
    kpiAccentCard:
      "border-emerald-200/90 bg-gradient-to-br from-white via-white to-emerald-50/60",
    kpiAccentBar: "bg-gradient-to-r from-emerald-600 to-teal-500",
    kpiAccentDot: "bg-emerald-600",
    kpiAccentIcon: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  Faculty: {
    accentName: "Deep Navy / Blue",
    sidebarBgHex: "#0c1f3f",
    activePillHex: "#2563eb",
    activeShadowHex: "rgba(37, 99, 235, 0.28)",
    brandGradient: "from-slate-950 via-blue-950 to-blue-700",
    topAccentStripe: "from-blue-700 via-sky-500 to-blue-600",
    headerGlow: "bg-blue-50/40",
    rolePill: "border-blue-200 bg-blue-50 text-blue-950",
    roleDot: "bg-blue-600",
    navActivePill: "bg-[#2563eb] shadow-sm shadow-blue-950/30",
    navActiveIcon: "text-white",
    navActiveDot: "bg-white",
    navHoverIcon: "group-hover:text-white",
    primaryButtonClass: "bg-blue-600 hover:bg-blue-700 text-white",
    avatarClass: "bg-blue-600 text-white",
    workspaceCardBorder: "hover:border-blue-300",
    workspaceBadge: "border-blue-200 bg-blue-50 text-blue-950",
    workspaceIconBg: "bg-blue-700",
    kpiAccentCard:
      "border-blue-200/90 bg-gradient-to-br from-white via-white to-blue-50/60",
    kpiAccentBar: "bg-gradient-to-r from-blue-600 to-indigo-600",
    kpiAccentDot: "bg-blue-600",
    kpiAccentIcon: "border-blue-200 bg-blue-50 text-blue-700",
  },
  HOD: {
    accentName: "Deep Plum / Violet",
    sidebarBgHex: "#1e163b",
    activePillHex: "#7c3aed",
    activeShadowHex: "rgba(124, 58, 237, 0.28)",
    brandGradient: "from-purple-950 via-violet-950 to-violet-700",
    topAccentStripe: "from-violet-700 via-purple-600 to-indigo-600",
    headerGlow: "bg-violet-50/40",
    rolePill: "border-violet-200 bg-violet-50 text-violet-950",
    roleDot: "bg-violet-600",
    navActivePill: "bg-[#7c3aed] shadow-sm shadow-violet-950/30",
    navActiveIcon: "text-white",
    navActiveDot: "bg-white",
    navHoverIcon: "group-hover:text-white",
    primaryButtonClass: "bg-violet-600 hover:bg-violet-700 text-white",
    avatarClass: "bg-violet-600 text-white",
    workspaceCardBorder: "hover:border-violet-300",
    workspaceBadge: "border-violet-200 bg-violet-50 text-violet-950",
    workspaceIconBg: "bg-violet-700",
    kpiAccentCard:
      "border-violet-200/90 bg-gradient-to-br from-white via-white to-violet-50/60",
    kpiAccentBar: "bg-gradient-to-r from-violet-600 to-purple-600",
    kpiAccentDot: "bg-violet-600",
    kpiAccentIcon: "border-violet-200 bg-violet-50 text-violet-700",
  },
  Director: {
    accentName: "Deep Espresso / Orange",
    sidebarBgHex: "#2b1d14",
    activePillHex: "#ea580c",
    activeShadowHex: "rgba(234, 88, 12, 0.28)",
    brandGradient: "from-stone-950 via-orange-950 to-orange-700",
    topAccentStripe: "from-orange-600 via-amber-500 to-orange-500",
    headerGlow: "bg-orange-50/40",
    rolePill: "border-orange-200 bg-orange-50 text-orange-950",
    roleDot: "bg-orange-600",
    navActivePill: "bg-[#ea580c] shadow-sm shadow-orange-950/30",
    navActiveIcon: "text-white",
    navActiveDot: "bg-white",
    navHoverIcon: "group-hover:text-white",
    primaryButtonClass: "bg-orange-600 hover:bg-orange-700 text-white",
    avatarClass: "bg-orange-600 text-white",
    workspaceCardBorder: "hover:border-orange-300",
    workspaceBadge: "border-orange-200 bg-orange-50 text-orange-950",
    workspaceIconBg: "bg-orange-700",
    kpiAccentCard:
      "border-orange-200/90 bg-gradient-to-br from-white via-white to-orange-50/60",
    kpiAccentBar: "bg-gradient-to-r from-orange-600 to-amber-500",
    kpiAccentDot: "bg-orange-600",
    kpiAccentIcon: "border-orange-200 bg-orange-50 text-orange-700",
  },
  "Institutional Management": {
    accentName: "Deep Teal / Cyan",
    sidebarBgHex: "#092e36",
    activePillHex: "#0d9488",
    activeShadowHex: "rgba(13, 148, 136, 0.28)",
    brandGradient: "from-slate-950 via-teal-950 to-teal-700",
    topAccentStripe: "from-teal-600 via-cyan-600 to-teal-500",
    headerGlow: "bg-teal-50/40",
    rolePill: "border-teal-200 bg-teal-50 text-teal-950",
    roleDot: "bg-teal-600",
    navActivePill: "bg-[#0d9488] shadow-sm shadow-teal-950/30",
    navActiveIcon: "text-white",
    navActiveDot: "bg-white",
    navHoverIcon: "group-hover:text-white",
    primaryButtonClass: "bg-teal-600 hover:bg-teal-700 text-white",
    avatarClass: "bg-teal-600 text-white",
    workspaceCardBorder: "hover:border-teal-300",
    workspaceBadge: "border-teal-200 bg-teal-50 text-teal-950",
    workspaceIconBg: "bg-teal-700",
    kpiAccentCard:
      "border-teal-200/90 bg-gradient-to-br from-white via-white to-teal-50/60",
    kpiAccentBar: "bg-gradient-to-r from-teal-600 to-cyan-600",
    kpiAccentDot: "bg-teal-600",
    kpiAccentIcon: "border-teal-200 bg-teal-50 text-teal-700",
  },
};

export function getRoleTheme(role: CampusRole): RoleThemeTokens {
  return ROLE_THEME_MAP[role];
}
