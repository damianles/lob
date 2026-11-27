import Link from "next/link";
import { cookies } from "next/headers";

import { DisplayCurrencyPreference } from "@/components/display-currency-preference";
import { InsightsLanesFilterForm } from "@/components/insights-lanes-filter-form";
import { KPICard, KPICardGrid } from "@/components/ui/kpi-card";
import { getAnalyticsOverview, getLaneQuickOptions, type AnalyticsPeriod } from "@/lib/analytics";
import { DISPLAY_CURRENCY_COOKIE, parseDisplayCurrency } from "@/lib/display-currency";
import {
  formatUsdMonthly,
  MARKET_INTEL_ADDON_MONTHLY_USD,
  MARKET_INTEL_PRODUCT_NAME,
  PLATFORM_MONTHLY_USD,
  PLATFORM_PRODUCT_NAME,
  TRIAL_DAYS,
} from "@/lib/lob-pricing";
import { formatMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { getActorContext } from "@/lib/request-context";

export const dynamic = "force-dynamic";

function toPeriod(value: string | undefined): AnalyticsPeriod {
  if (!value) return "30d";
  if (value === "week" || value === "30d" || value === "60d" || value === "90d" || value === "yoy") {
    return value;
  }
  return "30d";
}

export default async function LaneAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const actor = await getActorContext();
  if (!actor.clerkUserId) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold">{MARKET_INTEL_PRODUCT_NAME}</h1>
        <p className="mt-2 text-sm text-zinc-600">Please sign in to access Market Intel.</p>
      </div>
    );
  }
  if (!actor.userId || (!actor.companyId && actor.role !== "ADMIN")) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold">{MARKET_INTEL_PRODUCT_NAME}</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Complete onboarding to link your account with a company first.
        </p>
        <Link className="mt-4 inline-block text-blue-700 underline" href="/onboarding">
          Go to onboarding
        </Link>
      </div>
    );
  }

  let isSubscriber = actor.role === "ADMIN";
  let companyCreatedAt: Date | null = null;
  if (!isSubscriber && actor.companyId) {
    const company = await prisma.company.findUnique({
      where: { id: actor.companyId },
      select: { analyticsSubscriber: true, createdAt: true },
    });
    isSubscriber = Boolean(company?.analyticsSubscriber);
    companyCreatedAt = company?.createdAt ?? null;
  }

  if (!isSubscriber) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold">{MARKET_INTEL_PRODUCT_NAME}</h1>
        <p className="mt-2 text-sm text-zinc-600">
          {MARKET_INTEL_PRODUCT_NAME} is a paid add-on for suppliers and carriers: lane rates, trends, and
          market context on post and bid. Ask LOB ops to enable it on your company, or add it when
          billing goes live.
        </p>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-zinc-700">
          <li>
            {PLATFORM_PRODUCT_NAME}: {formatUsdMonthly(PLATFORM_MONTHLY_USD)} after a {TRIAL_DAYS}-day
            free trial (billing not collected in-app yet).
          </li>
          <li>
            {MARKET_INTEL_PRODUCT_NAME} add-on: {formatUsdMonthly(MARKET_INTEL_ADDON_MONTHLY_USD)}{" "}
            (total {formatUsdMonthly(PLATFORM_MONTHLY_USD + MARKET_INTEL_ADDON_MONTHLY_USD)} with
            platform).
          </li>
        </ul>
        {companyCreatedAt ? (
          <p className="mt-3 text-xs text-zinc-500">
            Your company record started {companyCreatedAt.toLocaleDateString()}. Trial and auto-billing
            clocks will use an explicit start date once payments are wired.
          </p>
        ) : null}
        <p className="mt-4 text-sm text-zinc-600">
          Until then, post and bid still enforce lane rate bands. Market averages stay hidden without{" "}
          {MARKET_INTEL_PRODUCT_NAME}.
        </p>
      </div>
    );
  }

  const period = toPeriod(Array.isArray(params.period) ? params.period[0] : params.period);
  const originCity = (Array.isArray(params.originCity) ? params.originCity[0] : params.originCity) ?? "";
  const originState =
    (Array.isArray(params.originState) ? params.originState[0] : params.originState) ?? "";
  const destinationCity =
    (Array.isArray(params.destinationCity) ? params.destinationCity[0] : params.destinationCity) ?? "";
  const destinationState =
    (Array.isArray(params.destinationState) ? params.destinationState[0] : params.destinationState) ??
    "";
  const quickLane = (Array.isArray(params.quickLane) ? params.quickLane[0] : params.quickLane) ?? "";

  const jar = await cookies();
  const displayCurrency = parseDisplayCurrency(jar.get(DISPLAY_CURRENCY_COOKIE)?.value);

  const [overview, laneOptions] = await Promise.all([
    getAnalyticsOverview(
      { role: actor.role, companyId: actor.companyId },
      { period, originCity, originState, destinationCity, destinationState, quickLane },
      displayCurrency,
    ),
    getLaneQuickOptions(80),
  ]);

  return (
    <div className="mx-auto max-w-6xl text-zinc-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{MARKET_INTEL_PRODUCT_NAME}</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Lane rates and trends by city pair. Amounts are <strong>{displayCurrency}</strong>
            {displayCurrency === "CAD" ? " (Canada-first)." : "."} Canada–Canada is CAD; US–US is USD.
          </p>
        </div>
        <DisplayCurrencyPreference compact />
      </div>

      <InsightsLanesFilterForm
        defaultPeriod={period}
        defaultQuickLane={quickLane}
        defaultOriginCity={originCity}
        defaultOriginState={originState}
        defaultDestinationCity={destinationCity}
        defaultDestinationState={destinationState}
        laneOptions={laneOptions}
      />

      <section className="mt-6 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="text-lg font-semibold text-zinc-900">Market rates</h2>
        <p className="mt-1 text-sm text-zinc-600">Typical rate and historical volume by city pair.</p>
        {overview.spreadsheetBenchmarks.cityLevel.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">
            {originCity || destinationCity || quickLane
              ? "No market rates matched this search. Try Fort McMurray, AB -> Edmonton, AB in the quick-lane box."
              : "No market rates available."}
          </p>
        ) : (
          <ul className="mt-3 max-h-[28rem] space-y-2 overflow-auto text-sm">
            {overview.spreadsheetBenchmarks.cityLevel.map((row) => (
              <li key={row.rowKey} className="border-b border-zinc-100 pb-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-medium leading-snug text-zinc-900">{row.laneLabel}</div>
                  <div className="tabular-nums font-semibold text-zinc-900">
                    {formatMoney(row.effectiveAvgUsd, displayCurrency)}
                  </div>
                </div>
                {row.sourceSampleCount != null && (
                  <div className="mt-0.5 text-[11px] text-zinc-500">
                    {row.sourceSampleCount.toLocaleString()} loads
                    {row.rateSource === "live" ? " · live LOB" : " · file benchmark"}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <KPICardGrid className="mt-6">
        <KPICard
          title={`Average rate (${displayCurrency})`}
          value={formatMoney(overview.pricing.averageRateUsd, displayCurrency)}
          subtitle="Market rate"
          icon={
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          }
        />
      </KPICardGrid>

      <section className="mt-6 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
        <h2 className="text-lg font-semibold text-zinc-900">Coming as freight moves on LOB</h2>
        <p className="mt-2 max-w-3xl text-sm text-zinc-600">
          Live analytics will expand here as loads are posted and booked — posting volume, lane mix,
          equipment, preferred origins and destinations, and booked-rate trends including 30 / 60 / 90
          day averages. Until then, market rates above are the working figures.
        </p>
      </section>
    </div>
  );
}
