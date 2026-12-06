"use client";

import { useState } from "react";
import { DownloadIcon, extractSafeApiError, useToast } from "@/presentation";

export function ExportCsvQuickTile() {
  const { pushToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function handleExportCsv() {
    setBusy(true);
    try {
      const res = await fetch("/api/analytics/export?format=csv");
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(
          extractSafeApiError(payload, "Failed to export analytics CSV.")
        );
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "campus-plus-analytics.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast({
        variant: "success",
        title: "CSV Export Ready",
        description: "Downloaded anonymized campus-plus-analytics.csv",
      });
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Export failed",
        description:
          err instanceof Error ? err.message : "Unable to export CSV.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void handleExportCsv()}
      className="flex w-full flex-col justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-emerald-950 transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-sm disabled:opacity-60"
    >
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 text-emerald-700 shadow-2xs">
        <DownloadIcon className="h-4 w-4" />
      </span>
      <div className="mt-3">
        <p className="font-display text-sm font-bold">
          {busy ? "Exporting..." : "Export Data"}
        </p>
        <p className="mt-0.5 text-[11px] opacity-80">
          Download k-anonymized CSV cohort snapshot
        </p>
      </div>
    </button>
  );
}
