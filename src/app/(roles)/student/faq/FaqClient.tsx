"use client";

import Link from "next/link";
import { useState } from "react";
import { HelpCircleIcon, SearchIcon } from "@/presentation";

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
    question: "Why is a Closed complaint locked and how do I report a repeat issue?",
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
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
            <HelpCircleIcon className="h-3.5 w-3.5 text-emerald-700" />
            <span>Student Help Center</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            Frequently Asked Questions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Quick answers on tracking, evidence uploads, clarification replies,
            and grievance closure rules.
          </p>
        </div>

        <Link
          href="/student/knowledge-base"
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Browse Knowledge Base
        </Link>
      </div>

      <div className="relative max-w-md">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search FAQ topics..."
          aria-label="Search FAQs"
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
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
    </div>
  );
}
