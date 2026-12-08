"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  ViewTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import {
  formatUtcToLocal,
  getRoleDisplayName,
  getRoleHomePath,
} from "../formatting";
import { CRISP_SPRING } from "../motion/tokens";
import { getRoleTheme } from "../theme/role-theme";
import { AlertBanner, extractSafeApiError } from "./AlertBanner";
import { Breadcrumbs } from "./Breadcrumbs";
import {
  BellIcon,
  LogOutIcon,
  MenuIcon,
  PortalNavIcon,
  SearchIcon,
  ShieldCheckIcon,
  XIcon,
  type PortalNavIconKey,
} from "./Icons";
import { RouteProgressBar } from "./PageTransition";
import { PostLoginReveal, resetPostLoginReveal } from "./PostLoginReveal";
import { useToast } from "./ToastProvider";

export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly icon?: PortalNavIconKey;
  readonly badge?: number;
  readonly badgeTone?: "red" | "blue" | "emerald" | "amber";
}

export interface AppShellProps {
  readonly role: CampusRole;
  readonly userFullName: string;
  readonly departmentLabel?: string | null;
  readonly navItems: readonly NavItem[];
  readonly notificationsHref?: string;
  readonly children: ReactNode;
}

interface NotificationBellItem {
  readonly id: number;
  readonly complaintId: string | null;
  readonly eventType: string;
  readonly channel: string;
  readonly createdAt: string;
  readonly readAt: string | null;
}

function inferNavIcon(item: NavItem): PortalNavIconKey {
  if (item.icon) return item.icon;
  if (item.href.endsWith("/submit")) return "submit";
  if (item.href.endsWith("/notifications")) return "notifications";
  if (item.href.endsWith("/analytics") || item.href.endsWith("/reports")) {
    return "analytics";
  }
  if (item.href.endsWith("/reference-data")) return "reference-data";
  if (item.href.endsWith("/roles")) return "roles";
  if (item.href.endsWith("/audit-logs")) return "audit-logs";
  if (item.href.includes("/complaints")) return "complaints";
  if (item.href.endsWith("/profile")) return "profile";
  return "overview";
}

function isNavItemActive(
  itemHref: string,
  allItems: readonly NavItem[],
  pathname: string,
  searchParams: ReadonlyURLSearchParamsLike
): boolean {
  const [targetPath, targetQuery = ""] = itemHref.split("?");
  if (!targetPath) return false;

  if (targetQuery) {
    if (pathname !== targetPath) return false;
    const targetParams = new URLSearchParams(targetQuery);
    for (const [key, val] of targetParams.entries()) {
      if (searchParams.get(key) !== val) return false;
    }
    return true;
  }

  const hasQuerySiblings = allItems.some(
    (other) => other.href.startsWith(`${targetPath}?`)
  );
  if (hasQuerySiblings && pathname === targetPath) {
    const curSearch = searchParams.toString();
    return curSearch === "";
  }

  return (
    pathname === targetPath ||
    (targetPath !== allItems[0]?.href && pathname.startsWith(`${targetPath}/`))
  );
}

interface ReadonlyURLSearchParamsLike {
  get(name: string): string | null;
  toString(): string;
}

const BADGE_CLASSES: Record<
  NonNullable<NavItem["badgeTone"]>,
  string
> = {
  red: "bg-rose-500 text-white",
  blue: "bg-sky-500 text-white",
  emerald: "bg-emerald-500 text-white",
  amber: "bg-amber-400 text-slate-950",
};

function SidebarNavList({
  scope,
  role,
  navItems,
  themeActiveHex,
  currentSearch,
  optimisticHref,
  onNavigate,
}: {
  readonly scope: "desktop" | "mobile";
  readonly role: CampusRole;
  readonly navItems: readonly NavItem[];
  readonly themeActiveHex: string;
  readonly currentSearch: string;
  readonly optimisticHref: string | null;
  readonly onNavigate: (href: string) => void;
}) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [optPath, optQuery] = optimisticHref
    ? optimisticHref.split("?")
    : [null, ""];
  const effectivePathname = optPath ?? pathname;
  const searchParams = new URLSearchParams(
    optimisticHref ? (optQuery ?? "") : currentSearch
  );

  return (
    <LayoutGroup id={`nav-group-${scope}-${role}`}>
      <nav aria-label={`${role} portal navigation`} className="space-y-1 px-3 py-3">
        {navItems.map((item) => {
          const active = isNavItemActive(
            item.href,
            navItems,
            effectivePathname,
            searchParams
          );
          const iconKey = inferNavIcon(item);
          const badgeClass = BADGE_CLASSES[item.badgeTone ?? "red"];

          return (
            <Link
              key={`${item.href}-${item.label}`}
              href={item.href}
              prefetch={true}
              onClick={() => onNavigate(item.href)}
              className={`group relative flex items-center justify-between gap-2 overflow-hidden rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-all duration-150 active:scale-[0.98] ${
                active
                  ? "text-white"
                  : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
              aria-current={active ? "page" : undefined}
            >
              {active ? (
                <motion.span
                  layoutId="active-role-nav-pill"
                  transition={prefersReducedMotion ? { duration: 0 } : CRISP_SPRING}
                  aria-hidden="true"
                  style={{ backgroundColor: themeActiveHex }}
                  className="absolute inset-0 rounded-xl shadow-sm"
                />
              ) : null}

              <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                <PortalNavIcon
                  name={iconKey}
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active ? "text-white" : "text-white/70 group-hover:text-white"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>

              {typeof item.badge === "number" && item.badge > 0 ? (
                <span
                  className={`relative z-10 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    active ? "bg-white/25 text-white" : badgeClass
                  }`}
                >
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </LayoutGroup>
  );
}

export function AppShell({
  role,
  userFullName,
  departmentLabel,
  navItems,
  notificationsHref,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { pushToast } = useToast();
  const theme = getRoleTheme(role);
  const homePath = getRoleHomePath(role);
  const effectiveNotifHref = notificationsHref ?? `${homePath}/notifications`;
  const effectiveProfileHref = `${homePath}/profile`;

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [pendingFromPath, setPendingFromPath] = useState<string | null>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentSearch, setCurrentSearch] = useState("");
  const [navClickTick, setNavClickTick] = useState(0);
  const [notifications, setNotifications] = useState<
    readonly NotificationBellItem[]
  >([]);
  const [notifError, setNotifError] = useState<string | null>(null);

  useEffect(() => {
    const syncSearch = () => {
      setCurrentSearch(typeof window !== "undefined" ? window.location.search : "");
    };
    const timer = window.setTimeout(syncSearch, 0);
    window.addEventListener("popstate", syncSearch);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("popstate", syncSearch);
    };
  }, [pathname, navClickTick]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === "campus_plus_session_sync") {
        router.refresh();
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    async function loadSummaryNotifications() {
      try {
        const res = await fetch("/api/notifications?page=1&pageSize=10");
        if (!res.ok) return;
        const payload = (await res.json()) as {
          items?: readonly NotificationBellItem[];
        };
        if (!cancelled && Array.isArray(payload.items)) {
          setNotifications(payload.items);
        }
      } catch {
        // Silent fallback on initial header poll; bell panel surfaces errors if opened
      }
    }
    void loadSummaryNotifications();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const navPending = pendingFromPath !== null && pathname === pendingFromPath;

  useEffect(() => {
    if (!mobileNavOpen && !bellOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileNavOpen(false);
        setBellOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mobileNavOpen, bellOpen]);

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const firstName = userFullName.trim().split(/\s+/)[0] || "User";
  const initials =
    userFullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "CP";

  function handleGlobalSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const term = searchQuery.trim();
    if (role === "Institutional Management") {
      router.push(
        term
          ? `/management/departments?search=${encodeURIComponent(term)}`
          : "/management/departments"
      );
      return;
    }
    router.push(
      term
        ? `${homePath}/complaints?search=${encodeURIComponent(term)}`
        : `${homePath}/complaints`
    );
  }

  async function handleMarkRead(notificationId: number) {
    setNotifError(null);
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId }),
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      setNotifError(
        extractSafeApiError(payload, "Unable to update notification status.")
      );
      return;
    }
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notificationId
          ? { ...item, readAt: new Date().toISOString() }
          : item
      )
    );
    pushToast({
      variant: "info",
      title: "Notification marked as read",
    });
  }

  async function handleMarkAllVisibleRead() {
    const unreadIds = notifications.filter((n) => !n.readAt).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setNotifError(null);
    const settled = await Promise.all(
      unreadIds.map(async (id) => {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId: id }),
        });
        return res.ok ? id : null;
      })
    );
    const markedSet = new Set(settled.filter((id): id is number => id !== null));
    if (markedSet.size === 0) {
      setNotifError("Unable to mark notifications as read.");
      return;
    }
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((item) =>
        markedSet.has(item.id) ? { ...item, readAt: nowIso } : item
      )
    );
    pushToast({
      variant: "info",
      title: `Marked ${markedSet.size} notification${markedSet.size === 1 ? "" : "s"} read`,
    });
  }

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      const res = await fetch("/api/auth/signout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(extractSafeApiError(payload, "Sign-out failed."));
      }
      resetPostLoginReveal();
      try {
        window.sessionStorage.removeItem("cp_just_logged_in");
        window.localStorage.setItem(
          "campus_plus_session_sync",
          String(Date.now())
        );
      } catch {
        // Ignore storage restrictions cleanly
      }
      // Intentional hard reload clears Next.js App Router RSC cache after session sign-out.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch (err) {
      setSignOutError(
        err instanceof Error ? err.message : "Unable to complete sign-out."
      );
      setSigningOut(false);
    }
  }

  const brandHeader = (
    <div className="border-b border-white/10 px-5 py-5">
      <Link href={homePath} className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-900 shadow-sm"
        >
          <ShieldCheckIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-display truncate text-sm font-bold tracking-tight text-white">
            Campus Plus
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug font-medium text-white/70">
            Campus Complaint &amp; Resolution System
          </p>
        </div>
      </Link>
      <div className="mt-3.5 flex items-center justify-between gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white/90">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            style={{ backgroundColor: theme.activePillHex }}
            className="h-2 w-2 shrink-0 rounded-full"
          />
          <span className="truncate">{getRoleDisplayName(role)}</span>
        </span>
      </div>
    </div>
  );

  const sidebarLogoutFooter = (
    <div className="border-t border-white/10 p-3.5">
      <button
        type="button"
        disabled={signingOut}
        onClick={() => void handleSignOut()}
        className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white/85 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
      >
        <LogOutIcon className="h-4 w-4 shrink-0 text-white/75" />
        <span>{signingOut ? "Signing out..." : "Logout"}</span>
      </button>
    </div>
  );

  function renderSidebarNav(scope: "desktop" | "mobile") {
    const itemsWithLiveUnread = navItems.map((item) => {
      if (
        item.href.endsWith("/notifications") &&
        item.badge === undefined &&
        unreadCount > 0
      ) {
        return { ...item, badge: unreadCount, badgeTone: "red" as const };
      }
      return item;
    });

    return (
      <SidebarNavList
        scope={scope}
        role={role}
        navItems={itemsWithLiveUnread}
        themeActiveHex={theme.activePillHex}
        currentSearch={currentSearch}
        optimisticHref={navPending ? pendingHref : null}
        onNavigate={(href) => {
          setMobileNavOpen(false);
          setNavClickTick((t) => t + 1);
          const [targetPath, nextQuery = ""] = href.split("?");
          setCurrentSearch(nextQuery ? `?${nextQuery}` : "");
          if (pathname !== targetPath) {
            setPendingFromPath(pathname);
            setPendingHref(href);
          } else {
            setPendingFromPath(null);
            setPendingHref(null);
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 lg:flex">
      <PostLoginReveal role={role} />
      <RouteProgressBar active={navPending} label="Navigating..." />

      {/* Role-Colored Dark Left Fixed Sidebar (w-64) */}
      <aside
        style={{ backgroundColor: theme.sidebarBgHex }}
        className="hidden w-64 shrink-0 flex-col text-white shadow-xl lg:sticky lg:top-0 lg:flex lg:h-screen"
      >
        {brandHeader}
        <div className="flex-1 overflow-y-auto">{renderSidebarNav("desktop")}</div>
        {sidebarLogoutFooter}
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
          <div
            aria-hidden="true"
            className={`h-0.5 w-full bg-gradient-to-r ${theme.topAccentStripe}`}
          />
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-role-drawer"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] lg:hidden"
              >
                {mobileNavOpen ? (
                  <XIcon className="h-4 w-4" />
                ) : (
                  <MenuIcon className="h-4 w-4" />
                )}
                <span className="sr-only sm:not-sr-only">
                  {mobileNavOpen ? "Close" : "Menu"}
                </span>
              </button>

              <div className="min-w-0">
                <p className="font-display truncate text-sm font-bold text-slate-900 sm:text-base">
                  Welcome back, {firstName}!
                </p>
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  Welcome, {userFullName} &middot; {getRoleDisplayName(role)}
                  {departmentLabel ? ` (${departmentLabel})` : ""}
                </p>
              </div>
            </div>

            <div className="relative flex shrink-0 items-center gap-2 sm:gap-2.5">
              {/* Global Search Trigger */}
              <form
                onSubmit={handleGlobalSearchSubmit}
                role="search"
                aria-label="Search complaints"
                className="hidden items-center md:flex"
              >
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      role === "Institutional Management"
                        ? "Search departments..."
                        : "Search tracking ref or title..."
                    }
                    className="w-52 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 transition-colors placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none lg:w-64"
                  />
                </div>
              </form>

              {/* Notification Bell Popover Trigger */}
              <button
                type="button"
                aria-label="Toggle notifications panel"
                aria-expanded={bellOpen}
                aria-controls="header-notification-popover"
                onClick={() => setBellOpen((prev) => !prev)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98]"
              >
                <BellIcon className="h-4 w-4 text-slate-600" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-xs">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </button>

              {/* User Avatar Badge linking directly to Role Profile & Settings */}
              <Link
                href={effectiveProfileHref}
                aria-label={`Open ${userFullName} profile and settings`}
                title={`${userFullName} — Profile & Settings`}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-xs font-bold tracking-wider shadow-xs transition-transform hover:scale-105 ${theme.avatarClass}`}
              >
                {initials}
              </Link>

              <AnimatePresence>
                {bellOpen ? (
                  <motion.section
                    id="header-notification-popover"
                    aria-label="Recent notifications"
                    initial={
                      prefersReducedMotion
                        ? false
                        : { opacity: 0, y: -6, scale: 0.98 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? undefined
                        : { opacity: 0, y: -4, scale: 0.98 }
                    }
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute right-0 top-12 z-40 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                        Notifications ({unreadCount} unread)
                      </h2>
                      <div className="flex items-center gap-1.5">
                        {unreadCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => void handleMarkAllVisibleRead()}
                            className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50"
                          >
                            Mark all read
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setBellOpen(false)}
                          className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                    {notifError ? (
                      <AlertBanner variant="error" message={notifError} />
                    ) : null}
                    {notifications.length === 0 ? (
                      <p className="py-5 text-center text-xs text-slate-500">
                        No notifications yet.
                      </p>
                    ) : (
                      <ul className="max-h-64 space-y-2 overflow-y-auto text-xs">
                        {notifications.map((item) => {
                          const canDeepLink =
                            Boolean(item.complaintId) &&
                            role !== "Institutional Management";
                          const complaintHref = canDeepLink
                            ? `${homePath}/complaints/${item.complaintId}`
                            : null;

                          return (
                            <li
                              key={item.id}
                              className={`rounded-xl border p-2.5 transition-colors ${
                                item.readAt
                                  ? "border-slate-200 bg-white text-slate-600"
                                  : "border-blue-200 bg-blue-50/60 text-slate-900"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold">
                                    {item.eventType}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {formatUtcToLocal(item.createdAt)}
                                  </p>
                                  {complaintHref ? (
                                    <Link
                                      href={complaintHref}
                                      onClick={() => setBellOpen(false)}
                                      className="mt-1 inline-block text-[11px] font-semibold text-blue-700 hover:underline"
                                    >
                                      View case &rarr;
                                    </Link>
                                  ) : null}
                                </div>
                                {!item.readAt ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkRead(item.id)}
                                    className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
                                  >
                                    Mark read
                                  </button>
                                ) : null}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="mt-2.5 border-t border-slate-100 pt-2 text-right">
                      <Link
                        href={effectiveNotifHref}
                        onClick={() => setBellOpen(false)}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Open Notification Inbox &rarr;
                      </Link>
                    </div>
                  </motion.section>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Smooth Mobile Slide-Over Navigation Drawer */}
        <AnimatePresence>
          {mobileNavOpen ? (
            <>
              <motion.div
                key="mobile-drawer-backdrop"
                aria-hidden="true"
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setMobileNavOpen(false)}
                className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[2px] lg:hidden"
              />
              <motion.div
                key="mobile-drawer-panel"
                id="mobile-role-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Navigation menu"
                style={{ backgroundColor: theme.sidebarBgHex }}
                initial={prefersReducedMotion ? false : { x: "-100%" }}
                animate={{ x: 0 }}
                exit={prefersReducedMotion ? undefined : { x: "-100%" }}
                transition={{ type: "spring", stiffness: 360, damping: 34 }}
                className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col text-white shadow-2xl lg:hidden"
              >
                <div className="flex items-start justify-between pr-2">
                  <div className="min-w-0 flex-1">{brandHeader}</div>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileNavOpen(false)}
                    className="mt-4 rounded-lg p-1.5 text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto">
                  {renderSidebarNav("mobile")}
                </div>
                {sidebarLogoutFooter}
              </motion.div>
            </>
          ) : null}
        </AnimatePresence>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8"
        >
          {signOutError ? (
            <AlertBanner
              variant="error"
              message={signOutError}
              className="mb-4"
              onDismiss={() => setSignOutError(null)}
            />
          ) : null}
          <Breadcrumbs />
          <ViewTransition>{children}</ViewTransition>
        </main>
      </div>
    </div>
  );
}
