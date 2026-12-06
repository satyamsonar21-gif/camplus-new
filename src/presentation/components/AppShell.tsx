"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import { formatUtcToLocal, getRoleDisplayName, getRoleHomePath } from "../formatting";
import { getRoleTheme } from "../theme/role-theme";
import { AlertBanner, extractSafeApiError } from "./AlertBanner";
import { Breadcrumbs } from "./Breadcrumbs";
import {
  BellIcon,
  HelpCircleIcon,
  LogOutIcon,
  MenuIcon,
  PortalNavIcon,
  UserIcon,
  XIcon,
  type PortalNavIconKey,
} from "./Icons";
import { RouteProgressBar } from "./PageTransition";
import { useToast } from "./ToastProvider";

export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly icon?: PortalNavIconKey;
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
  return "overview";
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

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [pendingFromPath, setPendingFromPath] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    readonly NotificationBellItem[]
  >([]);
  const [notifError, setNotifError] = useState<string | null>(null);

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
      prev.map((item) => (markedSet.has(item.id) ? { ...item, readAt: nowIso } : item))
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
      const res = await fetch("/api/auth/signout", { method: "POST" });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(extractSafeApiError(payload, "Sign-out failed."));
      }
      router.replace("/login");
      router.refresh();
    } catch (err) {
      setSignOutError(
        err instanceof Error ? err.message : "Unable to complete sign-out."
      );
      setSigningOut(false);
    }
  }

  const brandHeader = (
    <div className={`border-b border-slate-200/80 px-5 py-4 ${theme.headerGlow}`}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-bold tracking-wider text-white shadow-sm ${theme.brandGradient}`}
        >
          CP
        </span>
        <div className="min-w-0">
          <p className="font-display truncate text-sm font-bold tracking-tight text-slate-900">
            Campus Plus
          </p>
          <p className="truncate text-[11px] font-medium text-slate-600">
            RCPIT, Shirpur
          </p>
        </div>
      </div>
      <p
        className={`mt-3 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${theme.rolePill}`}
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${theme.roleDot}`}
        />
        <span>{getRoleDisplayName(role)}</span>
      </p>
    </div>
  );

  function renderNavContent(scope: "desktop" | "mobile") {
    const layoutId = `app-shell-nav-pill-${scope}`;
    return (
      <LayoutGroup id={`nav-group-${scope}-${role}`}>
        <nav aria-label={`${role} portal navigation`} className="space-y-1 p-3.5">
          {navItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== navItems[0]?.href && pathname.startsWith(item.href));
            const iconKey = inferNavIcon(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  setMobileNavOpen(false);
                  if (pathname !== item.href) setPendingFromPath(pathname);
                }}
                className={`group relative flex items-center justify-between overflow-hidden rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "text-white"
                    : "text-slate-700 hover:bg-slate-100/90 hover:text-slate-900"
                }`}
                aria-current={active ? "page" : undefined}
              >
                {active ? (
                  <motion.span
                    layoutId={layoutId}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 34 }
                    }
                    aria-hidden="true"
                    className={`absolute inset-0 rounded-xl ${theme.navActivePill}`}
                  />
                ) : null}

                <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                  <PortalNavIcon
                    name={iconKey}
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      active
                        ? theme.navActiveIcon
                        : `text-slate-500 ${theme.navHoverIcon}`
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative z-10 h-1.5 w-1.5 shrink-0 rounded-full transition-all duration-150 ${
                    active
                      ? `scale-100 ${theme.navActiveDot}`
                      : "scale-0 bg-slate-400 group-hover:scale-100"
                  }`}
                />
              </Link>
            );
          })}
        </nav>
      </LayoutGroup>
    );
  }

  const userFooter = (
    <div className="border-t border-slate-200/80 bg-slate-50/80 p-4 text-xs text-slate-600">
      <p className="truncate font-semibold text-slate-900">{userFullName}</p>
      {departmentLabel ? (
        <p className="mt-0.5 truncate text-slate-600">Dept: {departmentLabel}</p>
      ) : null}
      <p className="mt-1 text-[11px] text-slate-500">
        Server-verified institutional access
      </p>
      <div className="mt-2.5 flex items-center gap-3 border-t border-slate-200/80 pt-2.5 text-[11px] font-semibold">
        <Link
          href="/profile"
          onClick={() => {
            setMobileNavOpen(false);
            if (pathname !== "/profile") setPendingFromPath(pathname);
          }}
          className="inline-flex items-center gap-1 text-slate-700 transition-colors hover:text-indigo-900 hover:underline"
        >
          <UserIcon className="h-3.5 w-3.5 shrink-0" />
          <span>Profile</span>
        </Link>
        <span aria-hidden="true" className="text-slate-300">
          &middot;
        </span>
        <Link
          href="/help"
          onClick={() => {
            setMobileNavOpen(false);
            if (pathname !== "/help") setPendingFromPath(pathname);
          }}
          className="inline-flex items-center gap-1 text-slate-700 transition-colors hover:text-indigo-900 hover:underline"
        >
          <HelpCircleIcon className="h-3.5 w-3.5 shrink-0" />
          <span>Help</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 lg:flex">
      <RouteProgressBar active={navPending} label="Navigating..." />

      {/* Full-Height Fixed Desktop Left Sidebar (w-64) */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/90 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        {brandHeader}
        <div className="flex-1 overflow-y-auto">{renderNavContent("desktop")}</div>
        {userFooter}
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div
            aria-hidden="true"
            className={`h-0.5 w-full bg-gradient-to-r ${theme.topAccentStripe}`}
          />
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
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
                <span>{mobileNavOpen ? "Close" : "Menu"}</span>
              </button>
              <span
                className={`inline-flex min-w-0 max-w-[145px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold sm:max-w-none ${theme.rolePill}`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${theme.roleDot}`}
                />
                <span className="truncate">{role}</span>
              </span>
              <span className="hidden truncate text-sm font-medium text-slate-700 sm:inline">
                {userFullName}
              </span>
            </div>

            <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
              {notificationsHref ? (
                <Link
                  href={notificationsHref}
                  onClick={() => {
                    if (pathname !== notificationsHref) setPendingFromPath(pathname);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] sm:px-3"
                >
                  <BellIcon className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                  <span className="sr-only sm:not-sr-only">Notifications</span>
                  {unreadCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 animate-pulse rounded-full bg-white"
                      />
                      {unreadCount}
                    </span>
                  ) : null}
                </Link>
              ) : (
                <button
                  type="button"
                  aria-expanded={bellOpen}
                  aria-controls="header-notification-popover"
                  onClick={() => setBellOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] sm:px-3"
                >
                  <BellIcon className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                  <span className="sr-only sm:not-sr-only">Notifications</span>
                  {unreadCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 animate-pulse rounded-full bg-white"
                      />
                      {unreadCount}
                    </span>
                  ) : null}
                </button>
              )}

              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-all hover:border-slate-400 hover:bg-slate-100 active:scale-[0.98] disabled:opacity-50 sm:px-3"
              >
                <LogOutIcon className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                <span className="sr-only sm:not-sr-only">
                  {signingOut ? "Signing out..." : "Sign out"}
                </span>
              </button>

              <AnimatePresence>
                {bellOpen && !notificationsHref ? (
                  <motion.section
                    id="header-notification-popover"
                    aria-label="Recent notifications"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute right-0 top-12 z-40 w-84 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl"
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
                            className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-indigo-800 transition-colors hover:bg-indigo-50"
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
                      <ul className="max-h-72 space-y-2 overflow-y-auto text-xs">
                        {notifications.map((item) => {
                          const canDeepLink =
                            Boolean(item.complaintId) &&
                            role !== "Institutional Management";
                          const complaintHref = canDeepLink
                            ? `${getRoleHomePath(role)}/complaints/${item.complaintId}`
                            : null;

                          return (
                            <li
                              key={item.id}
                              className={`rounded-xl border p-2.5 transition-colors ${
                                item.readAt
                                  ? "border-slate-200 bg-white text-slate-600"
                                  : "border-indigo-200 bg-indigo-50/70 text-slate-900"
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
                                      onClick={() => {
                                        setBellOpen(false);
                                        if (pathname !== complaintHref) {
                                          setPendingFromPath(pathname);
                                        }
                                      }}
                                      className="mt-1 inline-block text-[11px] font-semibold text-indigo-800 hover:underline"
                                    >
                                      View case &rarr;
                                    </Link>
                                  ) : null}
                                </div>
                                {!item.readAt ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkRead(item.id)}
                                    className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-900 ring-1 ring-indigo-200 transition-colors hover:bg-indigo-50"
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
                className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] lg:hidden"
              />
              <motion.div
                key="mobile-drawer-panel"
                id="mobile-role-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Navigation menu"
                initial={prefersReducedMotion ? false : { x: "-100%" }}
                animate={{ x: 0 }}
                exit={prefersReducedMotion ? undefined : { x: "-100%" }}
                transition={{ type: "spring", stiffness: 360, damping: 34 }}
                className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl lg:hidden"
              >
                <div className="flex items-center justify-between border-b border-slate-200/80 pr-3">
                  <div className="flex-1">{brandHeader}</div>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto">{renderNavContent("mobile")}</div>
                {userFooter}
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
          {children}
        </main>
      </div>
    </div>
  );
}
