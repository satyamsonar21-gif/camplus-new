"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  AlertBanner,
  CRISP_SPRING,
  DataTable,
  PriorityBadge,
  StatusBadge,
  extractSafeApiError,
  formatUtcToLocal,
  type DataTableColumn,
} from "@/presentation";
import type { PaginatedResult } from "@/shared/application";
import { COMPLAINT_STATUSES, type ComplaintStatus } from "@/shared/domain";
import type { ComplaintSummaryDto } from "../application";
import type { ComplaintTaxonomyView } from "./types";

export interface QueueQuickPreset {
  readonly label: string;
  readonly status?: ComplaintStatus | "";
  readonly priority?: string;
  readonly scope?: "assigned" | "inbox" | "all";
}

const DEFAULT_QUICK_PRESETS: readonly QueueQuickPreset[] = [
  { label: "All", status: "" },
  { label: "Submitted", status: "Submitted" },
  { label: "In progress", status: "In progress" },
  { label: "Awaiting Info", status: "Awaiting information" },
  { label: "Escalated", status: "Escalated" },
  { label: "Resolved", status: "Resolved" },
];

export interface ComplaintQueueViewProps {
  readonly heading: string;
  readonly description: string;
  readonly detailBasePath: string;
  readonly initialData: PaginatedResult<ComplaintSummaryDto>;
  readonly taxonomy: ComplaintTaxonomyView;
  readonly showDepartmentFilter?: boolean;
  readonly defaultScope?: "assigned" | "inbox" | "all";
  readonly quickPresets?: readonly QueueQuickPreset[];
  readonly primaryAction?: {
    readonly href: string;
    readonly label: string;
  };
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
}

export function ComplaintQueueView({
  heading,
  description,
  detailBasePath,
  initialData,
  taxonomy,
  showDepartmentFilter = true,
  defaultScope,
  quickPresets = DEFAULT_QUICK_PRESETS,
  primaryAction,
  emptyTitle = "No complaints match your filters",
  emptyDescription = "Adjust your search criteria or check back later.",
}: ComplaintQueueViewProps) {
  const searchId = useId();
  const statusId = useId();
  const priorityId = useId();
  const departmentId = useId();
  const categoryId = useId();

  const prefersReducedMotion = useReducedMotion();
  const [data, setData] =
    useState<PaginatedResult<ComplaintSummaryDto>>(initialData);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ComplaintStatus | "">("");
  const [priority, setPriority] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [scopeFilter, setScopeFilter] = useState<
    "assigned" | "inbox" | "all" | undefined
  >(defaultScope);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const deptNames = useMemo(
    () => new Map(taxonomy.departments.map((d) => [d.id, d.name])),
    [taxonomy.departments]
  );
  const catNames = useMemo(
    () => new Map(taxonomy.categories.map((c) => [c.id, c.name])),
    [taxonomy.categories]
  );

  const syncUrlParams = useCallback(
    (next: {
      page: number;
      search: string;
      status: ComplaintStatus | "";
      priority: string;
      departmentId: string;
      categoryId: string;
      scope?: "assigned" | "inbox" | "all";
    }) => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.status) params.set("status", next.status);
      if (next.priority) params.set("priority", next.priority);
      if (next.departmentId) params.set("departmentId", next.departmentId);
      if (next.categoryId) params.set("categoryId", next.categoryId);
      if (next.scope && next.scope !== defaultScope) {
        params.set("scope", next.scope);
      }
      if (next.page > 1) params.set("page", String(next.page));
      const qs = params.toString();
      const targetUrl = qs
        ? `${window.location.pathname}?${qs}`
        : window.location.pathname;
      window.history.replaceState(null, "", targetUrl);
    },
    [defaultScope]
  );

  const fetchComplaints = useCallback(
    async (
      page: number,
      overrides?: {
        search?: string;
        status?: ComplaintStatus | "";
        priority?: string;
        departmentId?: string;
        categoryId?: string;
        scope?: "assigned" | "inbox" | "all";
      },
      options?: { readonly skipUrlSync?: boolean }
    ) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("pageSize", String(data.pageSize));

        const s = overrides?.search ?? search;
        const st = overrides?.status ?? status;
        const pr = overrides?.priority ?? priority;
        const dp = overrides?.departmentId ?? departmentFilter;
        const ct = overrides?.categoryId ?? categoryFilter;
        const sc = overrides?.scope ?? scopeFilter;

        if (s.trim()) params.set("search", s.trim());
        if (st) params.set("status", st);
        if (pr) params.set("priority", pr);
        if (dp) params.set("departmentId", dp);
        if (ct) params.set("categoryId", ct);
        if (sc) params.set("scope", sc);

        if (!options?.skipUrlSync) {
          syncUrlParams({
            page,
            search: s,
            status: st,
            priority: pr,
            departmentId: dp,
            categoryId: ct,
            scope: sc,
          });
        }

        const res = await fetch(`/api/complaints?${params.toString()}`);
        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload) {
          throw new Error(
            extractSafeApiError(payload, "Failed to load complaints.")
          );
        }
        setData(payload as PaginatedResult<ComplaintSummaryDto>);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Unable to load complaints."
        );
      } finally {
        setLoading(false);
      }
    },
    [
      data.pageSize,
      search,
      status,
      priority,
      departmentFilter,
      categoryFilter,
      scopeFilter,
      syncUrlParams,
    ]
  );

  // Hydrate filters from URL query string on deep links / browser back navigation
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const urlStatusRaw = sp.get("status") ?? "";
    const validStatus = (COMPLAINT_STATUSES as readonly string[]).includes(
      urlStatusRaw
    )
      ? (urlStatusRaw as ComplaintStatus)
      : "";
    const urlSearch = sp.get("search") ?? "";
    const urlPriority = sp.get("priority") ?? "";
    const urlDept = sp.get("departmentId") ?? "";
    const urlCat = sp.get("categoryId") ?? "";
    const urlScopeRaw = sp.get("scope");
    const urlScope: "assigned" | "inbox" | "all" | undefined =
      urlScopeRaw === "all" ||
      urlScopeRaw === "assigned" ||
      urlScopeRaw === "inbox"
        ? urlScopeRaw
        : defaultScope;
    const rawPage = Number(sp.get("page") ?? "1");
    const urlPage = Number.isFinite(rawPage) && rawPage > 1 ? Math.floor(rawPage) : 1;

    if (
      urlSearch ||
      validStatus ||
      urlPriority ||
      urlDept ||
      urlCat ||
      (urlScopeRaw !== null && urlScopeRaw !== defaultScope) ||
      urlPage > 1
    ) {
      const timer = window.setTimeout(() => {
        setSearch(urlSearch);
        setStatus(validStatus);
        setPriority(urlPriority);
        setDepartmentFilter(urlDept);
        setCategoryFilter(urlCat);
        setScopeFilter(urlScope);
        void fetchComplaints(
          urlPage,
          {
            search: urlSearch,
            status: validStatus,
            priority: urlPriority,
            departmentId: urlDept,
            categoryId: urlCat,
            scope: urlScope,
          },
          { skipUrlSync: true }
        );
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleResetFilters() {
    setSearch("");
    setStatus("");
    setPriority("");
    setDepartmentFilter("");
    setCategoryFilter("");
    setScopeFilter(defaultScope);
    void fetchComplaints(1, {
      search: "",
      status: "",
      priority: "",
      departmentId: "",
      categoryId: "",
      scope: defaultScope,
    });
  }

  const columns: readonly DataTableColumn<ComplaintSummaryDto>[] = [
    {
      key: "trackingRef",
      header: "Tracking Ref",
      render: (row) => (
        <Link
          href={`${detailBasePath}/${row.id}`}
          style={{ "--cp-vt-name": `complaint-ref-${row.id}` } as CSSProperties}
          className="cp-vt-desktop inline-block font-mono text-xs font-semibold text-indigo-800 hover:underline"
        >
          {row.trackingRef}
        </Link>
      ),
    },
    {
      key: "title",
      header: "Title",
      render: (row) => (
        <Link
          href={`${detailBasePath}/${row.id}`}
          className="font-medium text-slate-900 transition-colors hover:text-indigo-800 hover:underline"
        >
          {row.title}
        </Link>
      ),
    },
    {
      key: "department",
      header: "Department",
      render: (row) => (
        <span className="text-xs text-slate-700">
          {deptNames.get(row.departmentId) ?? "Department"}
        </span>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (row) => (
        <span className="text-xs text-slate-700">
          {catNames.get(row.categoryId) ?? "Category"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge
          status={row.status}
          className="cp-vt-desktop"
          style={{ "--cp-vt-name": `complaint-status-${row.id}` } as CSSProperties}
        />
      ),
    },
    {
      key: "priority",
      header: "Priority",
      render: (row) => <PriorityBadge priority={row.priority} />,
    },
    {
      key: "updatedAt",
      header: "Updated",
      render: (row) => (
        <span className="text-xs text-slate-600">
          {formatUtcToLocal(row.updatedAt)}
        </span>
      ),
    },
  ];

  const activeFilterCount = [
    search.trim(),
    status,
    priority,
    departmentFilter,
    categoryFilter,
  ].filter(Boolean).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {heading}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        </div>
        {primaryAction ? (
          <Link
            href={primaryAction.href}
            className="rounded-xl bg-indigo-800 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-indigo-900 hover:shadow-md active:scale-[0.98]"
          >
            {primaryAction.label}
          </Link>
        ) : null}
      </div>

      {/* Quick-Filter Preset Tabs */}
      {quickPresets.length > 0 ? (
        <LayoutGroup id={`queue-filters-${searchId}`}>
          <div
            role="group"
            aria-label="Quick status filters"
            className="flex flex-wrap items-center gap-1.5"
          >
            {quickPresets.map((preset) => {
              const targetStatus = preset.status ?? "";
              const targetPriority = preset.priority ?? "";
              const targetScope = preset.scope;
              const scopeMatches =
                targetScope !== undefined
                  ? scopeFilter === targetScope
                  : defaultScope
                    ? scopeFilter !== "all"
                    : true;
              const isActive = targetPriority
                ? priority === targetPriority && !status && scopeMatches
                : status === targetStatus && !priority && scopeMatches;

              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={loading}
                  aria-pressed={isActive}
                  onClick={() => {
                    const nextScope = preset.scope ?? defaultScope;
                    setStatus(targetStatus);
                    setPriority(targetPriority);
                    setScopeFilter(nextScope);
                    void fetchComplaints(1, {
                      status: targetStatus,
                      priority: targetPriority,
                      scope: nextScope,
                    });
                  }}
                  className={`relative overflow-hidden rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors active:scale-[0.98] disabled:opacity-60 ${
                    isActive
                      ? "border-indigo-900 text-white shadow-2xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-950"
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="queue-filter-pill"
                      transition={prefersReducedMotion ? { duration: 0 } : CRISP_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-indigo-900"
                    />
                  ) : null}
                  <span className="relative z-10">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      ) : null}

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchComplaints(1);
        }}
        className="cp-card-elevated grid gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="lg:col-span-2">
          <label
            htmlFor={searchId}
            className="block text-xs font-semibold text-slate-700"
          >
            Search (Ref or Title)
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="CMP-2026-... or keyword"
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor={statusId}
            className="block text-xs font-semibold text-slate-700"
          >
            Status
          </label>
          <select
            id={statusId}
            value={status}
            onChange={(e) => {
              const next = e.target.value as ComplaintStatus | "";
              setStatus(next);
              void fetchComplaints(1, { status: next });
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="">All statuses</option>
            {COMPLAINT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={priorityId}
            className="block text-xs font-semibold text-slate-700"
          >
            Priority
          </label>
          <select
            id={priorityId}
            value={priority}
            onChange={(e) => {
              const next = e.target.value;
              setPriority(next);
              void fetchComplaints(1, { priority: next });
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="">All priorities</option>
            {taxonomy.priorities.map((p) => (
              <option key={p.priorityCode} value={p.priorityCode}>
                {p.displayLabel}
              </option>
            ))}
            {!taxonomy.priorities.some((p) => p.priorityCode === "Critical") ? (
              <option value="Critical">Critical / Urgent</option>
            ) : null}
          </select>
        </div>

        <div>
          <label
            htmlFor={categoryId}
            className="block text-xs font-semibold text-slate-700"
          >
            Category
          </label>
          <select
            id={categoryId}
            value={categoryFilter}
            onChange={(e) => {
              const next = e.target.value;
              setCategoryFilter(next);
              void fetchComplaints(1, { categoryId: next });
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="">All categories</option>
            {taxonomy.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {showDepartmentFilter ? (
          <div>
            <label
              htmlFor={departmentId}
              className="block text-xs font-semibold text-slate-700"
            >
              Department
            </label>
            <select
              id={departmentId}
              value={departmentFilter}
              onChange={(e) => {
                const next = e.target.value;
                setDepartmentFilter(next);
                void fetchComplaints(1, { departmentId: next });
              }}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
            >
              <option value="">All departments</option>
              {taxonomy.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-indigo-900 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-indigo-950 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? "Applying..." : "Apply filters"}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleResetFilters}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98]"
            >
              Reset
            </button>
          </div>
          {activeFilterCount > 0 ? (
            <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900">
              {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"} active
            </span>
          ) : null}
        </div>
      </form>

      {errorMessage ? (
        <AlertBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}

      <DataTable
        caption={heading}
        columns={columns}
        rows={data.items}
        getRowKey={(row) => row.id}
        renderMobileCard={(row) => (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href={`${detailBasePath}/${row.id}`}
                style={{ "--cp-vt-name": `complaint-ref-${row.id}` } as CSSProperties}
                className="cp-vt-mobile inline-block font-mono text-xs font-semibold text-indigo-800 hover:underline"
              >
                {row.trackingRef}
              </Link>
              <StatusBadge
                status={row.status}
                className="cp-vt-mobile"
                style={{ "--cp-vt-name": `complaint-status-${row.id}` } as CSSProperties}
              />
            </div>
            <Link
              href={`${detailBasePath}/${row.id}`}
              className="block text-sm font-semibold leading-snug text-slate-900 hover:text-indigo-800 hover:underline"
            >
              {row.title}
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="min-w-0 truncate">
                {deptNames.get(row.departmentId) ?? "Department"} &middot;{" "}
                {catNames.get(row.categoryId) ?? "Category"}
              </span>
              <PriorityBadge priority={row.priority} />
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span>Updated {formatUtcToLocal(row.updatedAt)}</span>
              <Link
                href={`${detailBasePath}/${row.id}`}
                className="font-semibold text-indigo-800 hover:underline"
              >
                Open case &rarr;
              </Link>
            </div>
          </div>
        )}
        loading={loading}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        pagination={{
          page: data.page,
          pageSize: data.pageSize,
          totalCount: data.totalCount,
          onPageChange: (nextPage) => void fetchComplaints(nextPage),
        }}
      />
    </div>
  );
}
