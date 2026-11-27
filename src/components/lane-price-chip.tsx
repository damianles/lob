"use client";

import { useEffect, useState } from "react";

import { formatMoney } from "@/lib/money";

type Quote = {
  match: boolean;
  reason?: string;
  offerCurrency?: "USD" | "CAD";
  avgRate?: number;
  avgUsd?: number;
  sampleCount?: number | null;
  matchLevel?: "zip" | "city" | "state";
  windowDays?: number | null;
  yoyChangePct?: number | null;
  prevYearAvg?: number | null;
  prevYearAvgUsd?: number | null;
  floor?: number | null;
  ceiling?: number | null;
  bandEnforced?: boolean;
  thinLane?: boolean;
};

type Props = {
  originCity: string;
  originState: string;
  originZip: string;
  destinationCity: string;
  destinationState: string;
  destinationZip: string;
  equipmentType: string;
  /** Currency the supplier is using to type their offer. */
  currency?: "USD" | "CAD";
  className?: string;
  onBand?: (band: { floor: number; ceiling: number; bandEnforced: true } | null) => void;
  /**
   * When true, still fetches band data for post validation but does not show
   * market-rate UI (Market Intel add-on required for visible averages).
   */
  silent?: boolean;
};

function formatLaneAvg(q: Quote): string {
  const n = q.avgRate ?? q.avgUsd;
  if (n == null || !Number.isFinite(n)) return "—";
  const c = (q.offerCurrency ?? "CAD") as "USD" | "CAD";
  return formatMoney(n, c);
}

function debounce<T extends (...args: unknown[]) => void>(fn: T, ms: number) {
  let h: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (h) clearTimeout(h);
    h = setTimeout(() => fn(...args), ms);
  };
}

/**
 * Live rate-context chip for the post form.
 * Shows the rolling-window average for the lane + YoY change so the
 * supplier can price the load at the market right now.
 */
export function LanePriceChip({
  originCity,
  originState,
  originZip,
  destinationCity,
  destinationState,
  destinationZip,
  equipmentType,
  currency = "CAD",
  className,
  onBand,
  silent = false,
}: Props) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const run = debounce((..._args: unknown[]) => {
      void _args;
      const ready =
        originState.trim().length >= 2 &&
        destinationState.trim().length >= 2 &&
        originZip.trim().length >= 3 &&
        destinationZip.trim().length >= 3 &&
        equipmentType.trim().length >= 1;
      if (!ready) {
        setQuote(null);
        return;
      }

      const params = new URLSearchParams({
        originCity,
        originState,
        originZip,
        destinationCity,
        destinationState,
        destinationZip,
        equipmentType,
        offerCurrency: currency,
      });

      setLoading(true);
      fetch(`/api/insights/lane-quote?${params.toString()}`, { cache: "no-store" })
        .then((r) => r.json() as Promise<Quote>)
        .then((q) => setQuote(q))
        .catch(() => setQuote(null))
        .finally(() => setLoading(false));
    }, 400);

    run();
  }, [
    originCity,
    originState,
    originZip,
    destinationCity,
    destinationState,
    destinationZip,
    equipmentType,
    currency,
  ]);

  useEffect(() => {
    if (!onBand) return;
    if (quote?.bandEnforced && quote.floor != null && quote.ceiling != null) {
      onBand({ floor: quote.floor, ceiling: quote.ceiling, bandEnforced: true });
    } else {
      onBand(null);
    }
  }, [quote, onBand]);

  if (silent) return null;

  if (!quote && !loading) return null;

  if (loading && !quote) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] text-stone-500 ${className ?? ""}`}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-stone-400" />
        Checking lane rate…
      </div>
    );
  }

  if (!quote || !quote.match || (quote.avgRate == null && quote.avgUsd == null)) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] text-stone-500 ${className ?? ""}`}
      >
        <span className="inline-block h-2 w-2 rounded-full bg-stone-400" />
        No market rate yet for this lane — use your judgment.
      </div>
    );
  }

  const yoy = quote.yoyChangePct;
  const yoyLabel =
    yoy == null
      ? null
      : `${yoy >= 0 ? "▲" : "▼"} ${Math.abs(yoy).toFixed(1)}% YoY`;
  const yoyColor = yoy == null ? "text-stone-500" : yoy >= 0 ? "text-emerald-700" : "text-rose-700";

  const matchSuffix =
    quote.matchLevel === "zip" ? "(zip-level)" :
    quote.matchLevel === "city" ? "(city-level)" :
    quote.matchLevel === "state" ? "(state-level)" : "";

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-900 ${className ?? ""}`}
      title="Market rate for this lane"
    >
      <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
      <span>Market rate:</span>
      <span className="font-semibold tabular-nums">{formatLaneAvg(quote)}</span>
      {quote.bandEnforced && quote.floor != null && quote.ceiling != null ? (
        <span className="text-emerald-800/80">
          allowed {formatMoney(quote.floor, (quote.offerCurrency ?? "CAD") as "USD" | "CAD")}–
          {formatMoney(quote.ceiling, (quote.offerCurrency ?? "CAD") as "USD" | "CAD")}
          {quote.thinLane ? " (thin lane)" : ""}
        </span>
      ) : null}
      {yoyLabel && <span className={`tabular-nums ${yoyColor}`}>{yoyLabel}</span>}
      <span className="text-emerald-800/70">{matchSuffix}</span>
    </div>
  );
}
