"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpenIcon, SearchIcon, ShieldCheckIcon } from "@/presentation";

const GUIDE_ARTICLES = [
  {
    id: "how-to-submit",
    category: "Submission",
    title: "How to File a Grievance Correctly",
    summary:
      "Select the closest official category so your case routes to the responsible department automatically.",
    points: [
      "Provide a clear, specific subject line mentioning room/lab/service location.",
      "Include dates, times, and objective details in the detailed description (minimum 20 characters).",
      "Record your server-generated CMP tracking reference right after submission.",
    ],
  },
  {
    id: "attachments",
    category: "Evidence & Uploads",
    title: "Supported Attachments & Privacy Verification",
    summary:
      "Evidence files are stored privately and scanned via magic-byte validation.",
    points: [
      "Up to 3 files per complaint (JPEG, PNG, or PDF only).",
      "Maximum size of 5 MiB per file.",
      "Download links use short-lived server-signed URLs accessible strictly to authorized case handlers and you.",
    ],
  },
  {
    id: "lifecycle",
    category: "Workflow",
    title: "Understanding the 9-Stage Complaint Lifecycle",
    summary:
      "Track real-time movement across departmental review, faculty investigation, clarifications, and closure.",
    points: [
      "Submitted -> Under Review -> Assigned -> In Progress -> Resolved -> Closed.",
      "Awaiting Response pauses the departmental SLA clock until you send a clarification reply.",
      "Forwarded transfers oversight across departments; Escalated alerts HOD or Director authority.",
    ],
  },
  {
    id: "disputes-recurrence",
    category: "Resolution",
    title: "Resolution Verification & Recurrence Filing",
    summary:
      "Review handler summaries before permanent closure.",
    points: [
      "When a complaint becomes Resolved, verify whether the issue actually fixed your problem.",
      "If the fix is incomplete within the active dispute window, submit a pre-closure dispute to reopen review.",
      "Once Closed permanently, records become read-only; repeat issues can be submitted via Report Recurrence.",
    ],
  },
] as const;

export function StudentKnowledgeBaseClient() {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();

  const filtered = term
    ? GUIDE_ARTICLES.filter(
        (a) =>
          a.title.toLowerCase().includes(term) ||
          a.category.toLowerCase().includes(term) ||
          a.summary.toLowerCase().includes(term) ||
          a.points.some((p) => p.toLowerCase().includes(term))
      )
    : GUIDE_ARTICLES;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
            <BookOpenIcon className="h-3.5 w-3.5 text-emerald-700" />
            <span>Student Knowledge Base</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            Grievance Filing &amp; Resolution Guide
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Official procedures for submitting evidence, tracking SLA response
            windows, and verifying resolutions.
          </p>
        </div>

        <Link
          href="/student/submit"
          className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
        >
          Submit New Complaint
        </Link>
      </div>

      <div className="relative max-w-md">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search guides (e.g. PDF, SLA, dispute, recurrence)..."
          aria-label="Search knowledge base"
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No matching guide articles
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or browse our Student FAQ page.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((article) => (
            <section
              key={article.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
            >
              <span className="inline-flex rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                {article.category}
              </span>
              <h2 className="mt-2 font-display text-base font-bold text-slate-900">
                {article.title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {article.summary}
              </p>
              <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-700">
                {article.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
