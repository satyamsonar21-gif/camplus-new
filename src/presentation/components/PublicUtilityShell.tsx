"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRightIcon, MenuIcon, XIcon } from "./Icons";

/**
 * Lightweight responsive navigation menu trigger for the public landing header (< md).
 */
export function PublicLandingMobileNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open]);

  return (
    <div className="relative md:hidden">
      <button
        type="button"
        aria-label="Toggle public navigation menu"
        aria-expanded={open}
        aria-controls="public-landing-mobile-menu"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
      >
        {open ? <XIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
        <span>Menu</span>
      </button>

      {open ? (
        <div
          id="public-landing-mobile-menu"
          className="absolute right-0 top-12 z-50 w-60 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"
        >
          <nav aria-label="Mobile landing navigation" className="flex flex-col space-y-1 text-xs font-medium text-slate-700">
            <a
              href="#top"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 transition-colors hover:bg-slate-100 hover:text-[#0f2d5c]"
            >
              Home
            </a>
            <a
              href="#features"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 transition-colors hover:bg-slate-100 hover:text-[#0f2d5c]"
            >
              Features
            </a>
            <a
              href="#campus"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 transition-colors hover:bg-slate-100 hover:text-[#0f2d5c]"
            >
              Our Campus
            </a>
            <a
              href="#about"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 transition-colors hover:bg-slate-100 hover:text-[#0f2d5c]"
            >
              About RCPIT
            </a>
            <a
              href="#how-it-works"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 transition-colors hover:bg-slate-100 hover:text-[#0f2d5c]"
            >
              How It Works
            </a>
            <a
              href="#contact"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 transition-colors hover:bg-slate-100 hover:text-[#0f2d5c]"
            >
              Contact
            </a>
            <div className="space-y-1.5 border-t border-slate-100 pt-2">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0f2d5c] hover:bg-slate-50"
              >
                Login
              </Link>
              <Link
                href="/register"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0f2d5c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#173d7a]"
              >
                <span>Get Started</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Shared public chrome for informational utility pages (/help, /privacy, /terms).
 */
export function PublicUtilityShell({
  activeRoute,
  children,
}: {
  readonly activeRoute: "help" | "privacy" | "terms";
  readonly children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f4f6fb] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-950 via-indigo-900 to-indigo-700 text-xs font-bold tracking-wider text-white shadow-xs"
            >
              CP
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-bold tracking-tight text-slate-900">
                Campus Plus
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">
                RCPIT, Shirpur
              </span>
            </div>
          </Link>

          <nav
            aria-label="Utility navigation"
            className="flex items-center gap-2 text-xs font-medium text-slate-600 sm:gap-4 sm:text-sm"
          >
            <Link
              href="/help"
              className={`rounded-lg px-2 py-1 transition-colors ${
                activeRoute === "help"
                  ? "bg-indigo-50 font-semibold text-indigo-900"
                  : "hover:text-indigo-900"
              }`}
            >
              Help
            </Link>
            <Link
              href="/privacy"
              className={`rounded-lg px-2 py-1 transition-colors ${
                activeRoute === "privacy"
                  ? "bg-indigo-50 font-semibold text-indigo-900"
                  : "hover:text-indigo-900"
              }`}
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className={`rounded-lg px-2 py-1 transition-colors ${
                activeRoute === "terms"
                  ? "bg-indigo-50 font-semibold text-indigo-900"
                  : "hover:text-indigo-900"
              }`}
            >
              Terms
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-950"
            >
              <span>Sign In</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8"
      >
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-xs text-slate-600">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <span>
            R. C. Patel Institute of Technology, Shirpur &mdash; Campus Plus
          </span>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-indigo-900">
              Home
            </Link>
            <Link href="/help" className="hover:text-indigo-900">
              Help
            </Link>
            <Link href="/privacy" className="hover:text-indigo-900">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-indigo-900">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
