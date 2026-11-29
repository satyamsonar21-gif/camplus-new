"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { CampusRole } from "@/shared/domain";
import { formatUtcToLocal, getRoleDisplayName } from "../formatting";
import { AlertBanner, extractSafeApiError } from "./AlertBanner";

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
    <nav aria-label={`${role} portal navigation`} className="space-y-1 p-4">
      {navItems.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== navItems[0]?.href && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileNavOpen(false)}
            className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-sky-700 text-white"
                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
            }`}
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-200 px-5 py-4">
          <p className="text-base font-bold tracking-tight text-slate-900">
            Campus Plus
          </p>
          <p className="mt-0.5 text-xs font-medium text-sky-800">
            {getRoleDisplayName(role)}
          </p>
        </div>
        <div className="flex-1 overflow-y-auto">{navContent}</div>
        <div className="border-t border-slate-200 p-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">{userFullName}</p>
          {departmentLabel ? (
            <p className="mt-0.5 text-slate-500">Dept: {departmentLabel}</p>
          ) : null}
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-role-drawer"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                Menu
              </button>
              <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-900">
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Notifications</span>
                  {unreadCount > 0 ? (
                    <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] text-white">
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Notifications</span>
                  {unreadCount > 0 ? (
                    <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] text-white">
                      {unreadCount}
                    </span>
                  ) : null}
                </button>
              )}

              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
              >
                {signingOut ? "Signing out..." : "Sign out"}
              </button>

              {bellOpen && !notificationsHref ? (
                <section
                  id="header-notification-popover"
                  aria-label="Recent notifications"
                  className="absolute right-0 top-12 z-40 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white p-3 shadow-lg"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Notifications ({unreadCount} unread)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setBellOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>
                  {notifError ? (
                    <AlertBanner variant="error" message={notifError} />
                  ) : null}
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      No notifications yet.
                    </p>
                  ) : (
                    <ul className="max-h-72 space-y-2 overflow-y-auto text-xs">
                      {notifications.map((item) => (
                        <li
                          key={item.id}
                          className={`rounded-lg border p-2.5 ${
                            item.readAt
                              ? "border-slate-200 bg-white text-slate-600"
                              : "border-sky-200 bg-sky-50/70 text-slate-900"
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
                                className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-sky-200 hover:bg-sky-50"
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
            <div
              id="mobile-role-drawer"
              className="border-t border-slate-200 bg-white lg:hidden"
            >
              {navContent}
            </div>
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
