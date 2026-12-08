"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BookOpenIcon,
  HelpCircleIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "@/presentation";

const QUICK_GUIDE_ARTICLES = [
  {
    id: "how-to-submit",
    category: "Submission",
    title: "How to File a Grievance Correctly",
    summary:
      "Select the closest official category so your case routes to the responsible department automatically.",
    points: [
      "Provide a clear, specific subject line mentioning room, lab, or service location.",
      "Include dates, times, and objective details in the description (minimum 20 characters).",
      "Save your server-generated CMP tracking reference right after submission.",
    ],
  },
  {
    id: "attachments",
    category: "Evidence & Uploads",
    title: "Supported Attachments & Verification",
    summary:
      "Evidence files are stored privately and validated server-side before saving.",
    points: [
      "Up to 3 files per complaint (JPEG, PNG, or PDF only), max 5 MiB per file.",
      "Download links use short-lived server-signed URLs scoped strictly to authorized handlers and you.",
    ],
  },
  {
    id: "lifecycle",
    category: "Workflow",
    title: "Understanding the Complaint Lifecycle",
    summary:
      "Track real-time movement from submission to investigation and resolution.",
    points: [
      "Submitted -> Under Review -> Assigned -> In Progress -> Resolved -> Closed.",
      "Awaiting Response pauses the departmental SLA clock until you send a clarification reply.",
      "Forwarded routes across departments; Escalated alerts HOD or Director authority.",
    ],
  },
  {
    id: "disputes-recurrence",
    category: "Resolution",
    title: "Action Taken, Disputes & Recurrence",
    summary:
      "Review official resolution details before permanent closure.",
    points: [
      "Inspect the posted Action Taken summary on Resolved complaints to confirm the fix.",
      "If unresolved within the dispute window, submit a pre-closure dispute to reopen investigation.",
      "Closed cases are read-only; file repeat issues via Report Recurrence.",
    ],
  },
] as const;

const FAQ_ITEMS = [
  {
    id: "track-id",
    question: "How do I track my submitted complaint?",
    answer:
      "Every complaint receives a unique server-generated tracking reference (e.g., CMP-2026-XXXXXX). Open 'My Complaints' from the sidebar or use the top search bar with your tracking reference to inspect status updates, current responsible handler, and timeline events.",
  },
  {
    id: "clarification-reply",
    question: "What happens when a complaint shows 'Awaiting Response'?",
    answer:
      "Your assigned handler requested extra details or clarification. Open the complaint detail page and use the Clarification Response box to reply. As soon as you reply, the complaint automatically resumes investigation ('In progress').",
  },
  {
    id: "attachments-rule",
    question: "What file types and sizes can I upload as evidence?",
    answer:
      "You can attach up to 3 verified files per complaint in JPEG, PNG, or PDF format, up to 5 MiB per file. Uploads are validated on the server via magic-byte inspection and stored in private cloud storage.",
  },
  {
    id: "dispute-resolved",
    question: "Can I dispute a complaint that was marked Resolved?",
    answer:
      "Yes. While the complaint is in 'Resolved' status within the active institutional dispute window, you can submit a pre-closure dispute with a brief reason on the complaint detail page to reopen investigation.",
  },
  {
    id: "closed-recurrence",
    question:
      "Why is a Closed complaint locked and how do I report a repeat issue?",
    answer:
      "Closed complaints are permanently immutable for institutional audit integrity. If the same problem returns later, click 'Report Recurrence' on the closed complaint detail page to file a linked follow-up grievance pre-referenced to the closed case.",
  },
  {
    id: "privacy-confidential",
    question: "Who can view my complaint and confidential handler notes?",
    answer:
      "Access is strictly governed by PostgreSQL Row-Level Security. Only you, assigned handlers, department HOD, and Director (when escalated or institutionally required) can inspect your complaint details. Students never see internal handler-only memos.",
  },
] as const;

export function StudentFaqClient() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();

  const items = term
    ? FAQ_ITEMS.filter(
        (i) =>
          i.question.toLowerCase().includes(term) ||
          i.answer.toLowerCase().includes(term)
      )
    : FAQ_ITEMS;

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
            <HelpCircleIcon className="h-3.5 w-3.5 text-emerald-700" />
            <span>Student Help &amp; FAQ</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            Help &amp; Frequently Asked Questions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Step-by-step grievance filing guidance, lifecycle overview, and quick
            answers on tracking, evidence uploads, and resolution rules.
          </p>
        </div>

        <Link
          href="/student/submit"
          className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
        >
          Submit New Complaint
        </Link>
      </div>

      {/* Quick Guide Section (Consolidated from Student Knowledge Base) */}
      <section aria-label="Quick Guide: How to File & Track a Complaint" className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpenIcon className="h-4 w-4 text-emerald-700" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            Quick Guide: How to File &amp; Track a Complaint
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {QUICK_GUIDE_ARTICLES.map((article) => (
            <div
              key={article.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
            >
              <span className="inline-flex rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                {article.category}
              </span>
              <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                {article.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {article.summary}
              </p>
              <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-700">
                {article.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Expandable FAQ Accordion */}
      <section aria-label="Frequently Asked Questions" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="relative w-full max-w-sm">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Help & FAQ topics..."
              aria-label="Search FAQs"
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-4 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          {items.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No FAQ items matched your search query.
            </p>
          ) : (
            items.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id} className="px-5 py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${item.id}`}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="flex w-full items-center justify-between gap-4 text-left"
                  >
                    <span className="font-display text-sm font-bold text-slate-900 sm:text-base">
                      {item.question}
                    </span>
                    <span
                      aria-hidden="true"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
                    >
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen ? (
                    <p
                      id={`faq-panel-${item.id}`}
                      className="mt-2.5 text-sm leading-relaxed text-slate-600"
                    >
                      {item.answer}
                    </p>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
