"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { CampusRole } from "@/shared/domain";
import { formatUtcToLocal, getRoleDisplayName } from "../formatting";
import { AlertBanner, extractSafeApiError } from "./AlertBanner";
import { RouteProgressBar } from "./PageTransition";

export interface NavItem {
  readonly href: string;
  readonly label: string;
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

  const navContent = (
    <nav aria-label={`${role} portal navigation`} className="space-y-1 p-3.5">
      {navItems.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== navItems[0]?.href && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => {
              setMobileNavOpen(false);
              if (pathname !== item.href) setPendingFromPath(pathname);
            }}
            className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
              active
                ? "bg-indigo-900 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
            }`}
            aria-current={active ? "page" : undefined}
          >
            <span>{item.label}</span>
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full transition-all duration-150 ${
                active
                  ? "bg-teal-300 scale-100"
                  : "bg-slate-400 scale-0 group-hover:scale-100"
              }`}
            />
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 lg:flex">
      <RouteProgressBar active={navPending} label="Navigating..." />

      {/* Desktop Sidebar */}
      <aside className="hidden w-68 shrink-0 flex-col border-r border-slate-200/90 bg-white lg:flex">
        <div className="border-b border-slate-200/80 px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-900 to-indigo-700 text-xs font-bold tracking-wider text-white shadow-xs"
            >
              CP
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-900">
                Campus Plus
              </p>
              <p className="truncate text-[11px] font-medium text-slate-500">
                RCPIT, Shirpur
              </p>
            </div>
          </div>
          <p className="mt-2.5 inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-900">
            {getRoleDisplayName(role)}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto">{navContent}</div>

        <div className="border-t border-slate-200/80 bg-slate-50/60 p-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-900">{userFullName}</p>
          {departmentLabel ? (
            <p className="mt-0.5 text-slate-600">Dept: {departmentLabel}</p>
          ) : null}
          <p className="mt-1 text-[11px] text-slate-500">
            Server-verified institutional access
          </p>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-role-drawer"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 lg:hidden"
              >
                {mobileNavOpen ? "Close" : "Menu"}
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-900">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-indigo-700"
                />
                {role}
              </span>
              <span className="hidden text-sm font-medium text-slate-700 sm:inline">
                {userFullName}
              </span>
            </div>

            <div className="relative flex items-center gap-2">
              {notificationsHref ? (
                <Link
                  href={notificationsHref}
                  onClick={() => {
                    if (pathname !== notificationsHref) setPendingFromPath(pathname);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <span>Notifications</span>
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <span>Notifications</span>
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
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-100 disabled:opacity-50"
              >
                {signingOut ? "Signing out..." : "Sign out"}
              </button>

              {bellOpen && !notificationsHref ? (
                <section
                  id="header-notification-popover"
                  aria-label="Recent notifications"
                  className="cp-drawer-down absolute right-0 top-12 z-40 w-84 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl"
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Notifications ({unreadCount} unread)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setBellOpen(false)}
                      className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                    >
                      Close
                    </button>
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
                      {notifications.map((item) => (
                        <li
                          key={item.id}
                          className={`rounded-xl border p-2.5 transition-colors ${
                            item.readAt
                              ? "border-slate-200 bg-white text-slate-600"
                              : "border-indigo-200 bg-indigo-50/70 text-slate-900"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold">{item.eventType}</p>
                              <p className="text-[11px] text-slate-500">
                                {formatUtcToLocal(item.createdAt)}
                              </p>
                            </div>
                            {!item.readAt ? (
                              <button
                                type="button"
                                onClick={() => void handleMarkRead(item.id)}
                                className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-900 ring-1 ring-indigo-200 transition-colors hover:bg-indigo-50"
                              >
                                Mark read
                              </button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : null}
            </div>
          </div>

          {mobileNavOpen ? (
            <>
              <div
                aria-hidden="true"
                onClick={() => setMobileNavOpen(false)}
                className="cp-fade-in fixed inset-0 top-16 z-20 bg-slate-950/35 backdrop-blur-[2px] lg:hidden"
              />
              <div
                id="mobile-role-drawer"
                className="cp-drawer-down relative z-30 border-t border-slate-200 bg-white shadow-lg lg:hidden"
              >
                {navContent}
              </div>
            </>
          ) : null}
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6"
        >
          {signOutError ? (
            <AlertBanner
              variant="error"
              message={signOutError}
              className="mb-4"
              onDismiss={() => setSignOutError(null)}
            />
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
