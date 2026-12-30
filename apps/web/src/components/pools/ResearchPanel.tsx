"use client";

import React, { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import type { PoolDTO } from "@kyro/shared";
import { clsx } from "clsx";

interface ResearchResponse {
  asOf: string;
  report: {
    date: string;
    expectedEps: string;
    actualEps: string | null;
    settlementRule: string;
    source: string;
  };
  history: Array<{
    period: string;
    expected: number | null;
    actual: number;
    outcome: "Beat" | "Miss" | null;
  }>;
  historyStatus: "ok" | "unconfigured" | "rate-limited" | "error";
  provider: "finnhub" | "fmp" | null;
  thesis: {
    generatedAt: number;
    beatCase: string;
    missCase: string;
  } | null;
  thesisStatus: "ok" | "unconfigured" | "unavailable" | "error";
}

const providerInfo = {
  finnhub: { label: "Finnhub", href: "https://finnhub.io/" },
  fmp: {
    label: "Financial Modeling Prep",
    href: "https://financialmodelingprep.com/",
  },
} as const;

function eps(value: number | null): string {
  return value === null ? "Not reported" : `$${value.toFixed(2)}`;
}

export function ResearchPanel({
  pool,
  open,
  onClose,
}: {
  pool: PoolDTO;
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const researchQuery = useQuery({
    queryKey: ["pool-research", pool.address],
    enabled: open,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const response = await fetch(`/api/pools/${pool.address}/research`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Research data is unavailable");
      return (await response.json()) as ResearchResponse;
    },
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  const result = researchQuery.data;
  const source = result?.provider ? providerInfo[result.provider] : null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pool-research-title"
      aria-describedby="pool-research-description"
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
      className={clsx(
        "kyro-research-dialog fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[560px] overflow-hidden border-l border-[var(--border-strong)] bg-[var(--bg-card)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-slate-950/50"
      )}
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="pool-research-title" className="text-lg font-bold">
              Research · {pool.ticker}
            </h2>
            <p id="pool-research-description" className="mt-1 text-sm text-[var(--text-secondary)]">
              EPS context for {pool.quarterLabel}. This information is not financial advice.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close research panel"
            onClick={() => dialogRef.current?.close()}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <section aria-labelledby="research-report-title" className="space-y-3">
            <h3 id="research-report-title" className="text-sm font-bold">
              This report
            </h3>
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-sm">
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Report date</dt>
                <dd className="mt-1 font-mono">{result?.report.date ?? new Date(pool.reportTime * 1000).toISOString().slice(0, 10)}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Expected / consensus EPS</dt>
                <dd className="mt-1 font-mono">{result?.report.expectedEps ?? pool.consensusEps}</dd>
              </div>
              <div className="col-span-2 border-t border-[var(--border-subtle)] pt-3">
                <dt className="text-xs text-[var(--text-secondary)]">Pool settlement rule</dt>
                <dd className="mt-1 leading-relaxed">
                  {result?.report.settlementRule ??
                    "Reported EPS strictly above consensus = Beat; equal to or below consensus = Miss."}
                </dd>
                <p className="mt-1 break-words text-xs text-[var(--text-secondary)]">
                  Source: {result?.report.source ?? pool.dataSource}
                </p>
              </div>
            </dl>
          </section>

          <section aria-labelledby="research-history-title" className="space-y-3">
            <h3 id="research-history-title" className="text-sm font-bold">
              Past 4 reported quarters
            </h3>
            {researchQuery.isLoading ? (
              <p className="text-sm text-[var(--text-secondary)]">Loading provider history…</p>
            ) : result?.history.length ? (
              <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                <table className="w-full min-w-[380px] text-left text-xs">
                  <thead className="bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="p-3 font-semibold">Quarter</th>
                      <th className="p-3 font-semibold">Expected EPS</th>
                      <th className="p-3 font-semibold">Actual EPS</th>
                      <th className="p-3 font-semibold">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.history.map((quarter) => (
                      <tr key={quarter.period} className="border-t border-[var(--border-subtle)]">
                        <th className="p-3 font-mono font-medium">{quarter.period}</th>
                        <td className="p-3 font-mono">{eps(quarter.expected)}</td>
                        <td className="p-3 font-mono">{eps(quarter.actual)}</td>
                        <td className="p-3">{quarter.outcome ?? "Unclassified"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-sm text-[var(--text-secondary)]">
                {result?.historyStatus === "unconfigured"
                  ? "Earnings history is not configured. Set FINNHUB_API_KEY or FMP_API_KEY on the server to load past reported quarters."
                  : result?.historyStatus === "rate-limited"
                    ? "The earnings provider is rate-limiting requests. Please try again later."
                    : result?.historyStatus === "error"
                      ? "Past EPS history could not be loaded from the configured provider."
                      : researchQuery.isError
                        ? "Research data is temporarily unavailable."
                        : "No reported quarter history is available from the provider."}
              </p>
            )}
          </section>

          <section aria-labelledby="research-thesis-title" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="research-thesis-title" className="text-sm font-bold">
                AI thesis
              </h3>
              {result?.thesis ? (
                <span className="rounded-full border border-[var(--border-subtle)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  AI-generated · {new Date(result.thesis.generatedAt).toISOString().slice(0, 10)}
                </span>
              ) : null}
            </div>
            {researchQuery.isLoading ? (
              <p className="text-sm text-[var(--text-secondary)]">Checking thesis availability…</p>
            ) : result?.thesis ? (
              <div className="grid gap-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                  <h4 className="text-sm font-semibold">Beat case</h4>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">
                    {result.thesis.beatCase}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
                  <h4 className="text-sm font-semibold">Miss case</h4>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">
                    {result.thesis.missCase}
                  </p>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Generated from the fetched EPS/report data only. Not financial advice.
                </p>
              </div>
            ) : (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-sm text-[var(--text-secondary)]">
                {result?.thesisStatus === "unconfigured"
                  ? "AI thesis not configured. Set KYRO_AI_API_KEY on the server to enable generated EPS-only context."
                  : result?.thesisStatus === "unavailable"
                    ? "AI thesis is unavailable because no reported EPS history was fetched."
                    : researchQuery.isError
                      ? "AI thesis is temporarily unavailable."
                      : "AI thesis is not available."}
              </p>
            )}
          </section>

          <footer className="space-y-2 border-t border-[var(--border-subtle)] pt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              As of {result ? new Date(result.asOf).toISOString().slice(0, 10) : "—"}. Data source:{" "}
              {source ? (
                <a className="font-semibold underline underline-offset-2" href={source.href} target="_blank" rel="noreferrer noopener">
                  {source.label}
                </a>
              ) : (
                <>
                  <a className="font-semibold underline underline-offset-2" href={providerInfo.finnhub.href} target="_blank" rel="noreferrer noopener">Finnhub</a>
                  {" · "}
                  <a className="font-semibold underline underline-offset-2" href={providerInfo.fmp.href} target="_blank" rel="noreferrer noopener">FMP</a>
                </>
              )}
              . Public display depends on the applicable provider plan; no licence is claimed here.
            </p>
            <p>AI-generated content is informational only and is not financial advice.</p>
          </footer>
        </div>
      </div>
    </dialog>
  );
}
