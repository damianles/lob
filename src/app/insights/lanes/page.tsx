import Link from "next/link";
import { cookies } from "next/headers";

import { DisplayCurrencyPreference } from "@/components/display-currency-preference";
import { InsightsLanesFilterForm } from "@/components/insights-lanes-filter-form";
import { getLaneQuickOptions, type AnalyticsPeriod } from "@/lib/analytics";
import { DISPLAY_CURRENCY_COOKIE, parseDisplayCurrency } from "@/lib/display-currency";
import {
  formatUsdMonthly,
  MARKET_INTEL_ADDON_MONTHLY_USD,
  MARKET_INTEL_PRODUCT_NAME,
  PLATFORM_MONTHLY_USD,
  PLATFORM_PRODUCT_NAME,
  TRIAL_DAYS,
} from "@/lib/lob-pricing";
import { LUMBER_EQUIPMENT_CODES, equipmentLabel } from "@/lib/lumber-equipment";
import { listMarketIntelCityRates } from "@/lib/market-rate-lane";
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

function toEquipment(value: string | undefined): string {
  const v = (value || "SB").trim();
  if (v === "*" || v.toLowerCase() === "any") return "*";
  if (LUMBER_EQUIPMENT_CODES.has(v)) return v;
  return "SB";
}

function parseQuickLane(quickLane?: string) {
  if (!quickLane) return {};
  const t = quickLane.trim();
  const m = t.match(
    /^(.+?)(?:,\s*([A-Za-z]{2}))?\s*(?:->|→|to)\s*(.+?)(?:,\s*([A-Za-z]{2}))?$/i,
  );
  if (!m) return {};
  return {
    originCity: m[1].trim(),
    originState: m[2]?.toUpperCase(),
    destinationCity: m[3].trim(),
    destinationState: m[4]?.toUpperCase(),
  };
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
  const quickLane = (Array.isArray(params.quickLane) ? params.quickLane[0] : params.quickLane) ?? "";
  const quick = parseQuickLane(quickLane);
  const originCity =
    ((Array.isArray(params.originCity) ? params.originCity[0] : params.originCity) ||
      quick.originCity ||
      "") ??
    "";
  const originState =
    (
      (Array.isArray(params.originState) ? params.originState[0] : params.originState) ||
      quick.originState ||
      ""
    )?.toUpperCase() ?? "";
  const destinationCity =
    ((Array.isArray(params.destinationCity) ? params.destinationCity[0] : params.destinationCity) ||
      quick.destinationCity ||
      "") ??
    "";
  const destinationState =
    (
      (Array.isArray(params.destinationState) ? params.destinationState[0] : params.destinationState) ||
      quick.destinationState ||
      ""
    )?.toUpperCase() ?? "";
  const equipmentType = toEquipment(
    Array.isArray(params.equipmentType) ? params.equipmentType[0] : params.equipmentType,
  );

  const jar = await cookies();
  const displayCurrency = parseDisplayCurrency(jar.get(DISPLAY_CURRENCY_COOKIE)?.value);

  const [laneRates, laneOptions] = await Promise.all([
    listMarketIntelCityRates({
      equipmentType,
      originCity,
      originState,
      destinationCity,
      destinationState,
      displayCurrency,
      limit: 120,
    }),
    getLaneQuickOptions(80),
  ]);

  /** Sample / thin-coverage detail only after a specific lane search — not on the default browse list. */
  const laneSearchActive = Boolean(
    quickLane.trim() ||
      (originCity.trim() && destinationCity.trim()) ||
      (originCity.trim() && originState.trim()) ||
      (destinationCity.trim() && destinationState.trim()),
  );
  const equipmentHeading =
    equipmentType === "*" ? "Any equipment" : equipmentLabel(equipmentType);

  return (
    <div className="mx-auto max-w-6xl text-zinc-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{MARKET_INTEL_PRODUCT_NAME}</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Lane rates by city pair and equipment. Amounts are <strong>{displayCurrency}</strong>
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
        defaultEquipmentType={equipmentType}
        laneOptions={laneOptions}
      />

      <section className="mt-6 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="text-lg font-semibold text-zinc-900">Market rates · {equipmentHeading}</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Typical rate by city pair for the selected equipment.
          {laneSearchActive
            ? " Sample count and thin coverage appear for the lane(s) in this search."
            : " Search a lane to see sample count and coverage strength."}
        </p>
        {laneRates.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">
            {originCity || destinationCity || quickLane
              ? "No market rates matched this search. Try Fort McMurray, AB -> Edmonton, AB in the quick-lane box."
              : "No market rates available for this equipment."}
          </p>
        ) : (
          <ul className="mt-3 max-h-[28rem] space-y-2 overflow-auto text-sm">
            {laneRates.map((row) => (
              <li
                key={row.rowKey}
                className={`border-b border-zinc-100 pb-2 ${
                  laneSearchActive && row.thinCoverage ? "bg-amber-50/40" : ""
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-medium leading-snug text-zinc-900">{row.laneLabel}</div>
                  <div className="tabular-nums font-semibold text-zinc-900">
                    {formatMoney(row.avgRate, displayCurrency)}
                  </div>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
                  <span>
                    {row.equipmentType === "Any" ? "Any equipment" : equipmentLabel(row.equipmentType)}
                  </span>
                  {laneSearchActive && row.sampleCount != null ? (
                    <span>
                      · {row.sampleCount.toLocaleString()} sample{row.sampleCount === 1 ? "" : "s"}
                    </span>
                  ) : null}
                  {laneSearchActive && row.thinCoverage ? (
                    <span className="font-semibold text-amber-800">· Thin coverage</span>
                  ) : null}
                </div>
                {laneSearchActive && row.coverageNote ? (
                  <p className="mt-1 text-[11px] text-amber-900">{row.coverageNote}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
