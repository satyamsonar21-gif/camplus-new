"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AlertBanner,
  ArrowRightIcon,
  FileTextIcon,
  SearchIcon,
  StatusBadge,
  extractSafeApiError,
  formatUtcToLocal,
} from "@/presentation";
import type { HandlerNoteItemDto } from "../application";

export interface HandlerNotesViewProps {
  readonly initialNotes: readonly HandlerNoteItemDto[];
  readonly detailBasePath: string;
}

export function HandlerNotesView({
  initialNotes,
  detailBasePath,
}: HandlerNotesViewProps) {
  const [notes, setNotes] = useState<readonly HandlerNoteItemDto[]>(initialNotes);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    try {
      const qs = search.trim()
        ? `?search=${encodeURIComponent(search.trim())}`
        : "";
      const res = await fetch(`/api/complaints/notes${qs}`);
      const payload = (await res.json().catch(() => null)) as {
        items?: readonly HandlerNoteItemDto[];
      } | null;
      if (!res.ok || !payload) {
        throw new Error(
          extractSafeApiError(payload, "Failed to filter internal handler notes.")
        );
      }
      setNotes(payload.items ?? []);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to load notes."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-900">
            <FileTextIcon className="h-3.5 w-3.5 text-blue-700" />
            <span>Confidential Handler Workspace</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            My Investigation Notes
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Internal handler-only observations recorded across your assigned
            complaints (never exposed to complainants).
          </p>
        </div>

        <Link
          href="/faculty/complaints"
          className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
        >
          Open Assigned Queue
        </Link>
      </div>

      {errorMessage ? (
        <AlertBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}

      <form onSubmit={handleSearch} className="flex max-w-lg items-center gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by CMP ref, complaint title, or note text..."
            aria-label="Filter internal notes"
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "Filtering..." : "Search"}
        </button>
      </form>

      {notes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No internal investigation notes recorded yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Open any assigned complaint and add an &ldquo;Internal handler note
            (hidden from Student)&rdquo; entry to track technical findings here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <article
              key={note.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-colors hover:border-blue-200"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-800">
                      {note.trackingRef}
                    </span>
                    <StatusBadge status={note.complaintStatus} friendly />
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      Author Role: {note.authorRoleSnapshot}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-sm font-bold text-slate-900">
                    {note.complaintTitle}
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  {formatUtcToLocal(note.createdAt)}
                </span>
              </div>

              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {note.body}
              </p>

              <div className="mt-3 flex justify-end">
                <Link
                  href={`${detailBasePath}/${note.complaintId}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                >
                  <span>Inspect Case</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
