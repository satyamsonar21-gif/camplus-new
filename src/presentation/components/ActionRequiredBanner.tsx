import Link from "next/link";
import { AlertTriangleIcon, ArrowRightIcon } from "./Icons";

export interface ActionRequiredBannerProps {
  readonly resolvedCount: number;
  readonly firstResolvedId?: string | null;
  readonly awaitingInfoCount: number;
  readonly firstAwaitingInfoId?: string | null;
}

/**
 * Surfaces complainant actions awaiting timely response:
 * 1. Resolved complaints within their verification / dispute review window.
 * 2. Complaints paused in "Awaiting information" for clarification reply.
 */
export function ActionRequiredBanner({
  resolvedCount,
  firstResolvedId,
  awaitingInfoCount,
  firstAwaitingInfoId,
}: ActionRequiredBannerProps) {
  const totalPending = resolvedCount + awaitingInfoCount;
  if (totalPending <= 0) {
    return null;
  }

  const awaitingHref = firstAwaitingInfoId
    ? `/student/complaints/${firstAwaitingInfoId}`
    : "/student/complaints?status=Awaiting+information";
  const resolvedHref = firstResolvedId
    ? `/student/complaints/${firstResolvedId}`
    : "/student/complaints?status=Resolved";

  return (
    <section
      role="region"
      aria-label="Action required on your complaints"
      className="rounded-2xl border border-amber-300/90 bg-gradient-to-r from-amber-50/95 via-amber-50/80 to-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-amber-100 text-amber-800"
          >
            <AlertTriangleIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
              Action Required ({totalPending}{" "}
              {totalPending === 1 ? "complaint" : "complaints"})
            </h2>
            <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
              {awaitingInfoCount > 0 ? (
                <span>
                  <strong>{awaitingInfoCount}</strong>{" "}
                  {awaitingInfoCount === 1 ? "case needs" : "cases need"} your
                  clarification reply.{" "}
                </span>
              ) : null}
              {resolvedCount > 0 ? (
                <span>
                  <strong>{resolvedCount}</strong>{" "}
                  {resolvedCount === 1
                    ? "resolved case is"
                    : "resolved cases are"}{" "}
                  open for verification or pre-closure dispute review.
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {awaitingInfoCount > 0 ? (
            <Link
              href={awaitingHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-amber-800"
            >
              <span>Reply to Clarification</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          ) : null}
          {resolvedCount > 0 ? (
            <Link
              href={resolvedHref}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-950 shadow-2xs transition-colors hover:bg-amber-50"
            >
              <span>Review Resolved Case</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
