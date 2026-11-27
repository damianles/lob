import { OfferCurrency } from "@prisma/client";
import { NextResponse } from "next/server";

import { inferOfferCurrency } from "@/lib/lane-currency";
import { findLaneBenchmark, resolveLaneRateBand } from "@/lib/market-rate-lane";
import { prisma } from "@/lib/prisma";
import { getActorContext } from "@/lib/request-context";

/**
 * Lane rate context for the post-load form.
 * Signed-in users always get floor/ceiling for band validation.
 * Market averages / YoY require Market Intel (analyticsSubscriber) or ADMIN.
 */
export async function GET(req: Request) {
  const actor = await getActorContext();
  if (!actor.clerkUserId || !actor.userId) {
    return NextResponse.json({ match: false, reason: "auth_required" }, { status: 401 });
  }

  const u = new URL(req.url);
  const originState = (u.searchParams.get("originState") || "").trim();
  const originZip = (u.searchParams.get("originZip") || "").trim();
  const originCity = (u.searchParams.get("originCity") || "").trim();
  const destinationState = (u.searchParams.get("destinationState") || "").trim();
  const destinationZip = (u.searchParams.get("destinationZip") || "").trim();
  const destinationCity = (u.searchParams.get("destinationCity") || "").trim();
  const equipmentType = (u.searchParams.get("equipmentType") || "").trim();
  const offerCurrencyParam = (u.searchParams.get("offerCurrency") || "").trim().toUpperCase();
  const offerCurrency: "USD" | "CAD" =
    offerCurrencyParam === "CAD" || offerCurrencyParam === "USD"
      ? (offerCurrencyParam as "USD" | "CAD")
      : inferOfferCurrency(originState, destinationState);

  if (
    originState.length < 2 ||
    destinationState.length < 2 ||
    !originZip ||
    !destinationZip ||
    !equipmentType
  ) {
    return NextResponse.json({ match: false, reason: "incomplete" });
  }

  let showAverages = actor.role === "ADMIN" || actor.realRole === "ADMIN";
  if (!showAverages && actor.companyId) {
    const company = await prisma.company.findUnique({
      where: { id: actor.companyId },
      select: { analyticsSubscriber: true },
    });
    showAverages = Boolean(company?.analyticsSubscriber);
  }

  try {
    const hit = await findLaneBenchmark(
      originState,
      destinationState,
      originZip,
      destinationZip,
      equipmentType,
      originCity || undefined,
      destinationCity || undefined,
      offerCurrency,
    );

    if (!hit) {
      return NextResponse.json({ match: false, reason: "no_benchmark" });
    }

    const oSt = originState.toUpperCase().slice(0, 2);
    const dSt = destinationState.toUpperCase().slice(0, 2);
    const curEnum = offerCurrency === "CAD" ? "CAD" : "USD";

    let yoyChangePct: number | null = null;
    let prevYearAvg: number | null = null;

    if (showAverages) {
      try {
        const now = Date.now();
        const oneYearAgo = new Date(now - 365 * 86400000);
        const twoYearsAgo = new Date(now - 730 * 86400000);
        const cur: OfferCurrency = offerCurrency === "CAD" ? OfferCurrency.CAD : OfferCurrency.USD;

        const prevYearRows = await prisma.$queryRaw<{ avg: number | null; n: number }[]>`
          SELECT AVG("rateUsd")::float AS avg, COUNT(*)::int AS n
          FROM "LaneRateObservation"
          WHERE "observedAt" >= ${twoYearsAgo}
            AND "observedAt" <  ${oneYearAgo}
            AND "originState" = ${oSt}
            AND "destState"   = ${dSt}
            AND "offerCurrency" = ${cur}::"OfferCurrency"
        `;
        const prev = prevYearRows[0];
        if (prev && prev.n > 0 && prev.avg && prev.avg > 0) {
          prevYearAvg = prev.avg;
          yoyChangePct = ((hit.row.benchmarkAvgUsd - prev.avg) / prev.avg) * 100;
        }
      } catch {
        // Degrade; chip still works without YoY
      }
    }

    const band = await resolveLaneRateBand({
      originState,
      destinationState,
      originZip,
      destinationZip,
      originCity: originCity || undefined,
      destinationCity: destinationCity || undefined,
      equipmentType,
      offerCurrency,
    });

    if (!showAverages) {
      return NextResponse.json({
        match: true,
        offerCurrency: curEnum,
        floor: band?.floor ?? null,
        ceiling: band?.ceiling ?? null,
        bandEnforced: band != null,
        thinLane: band?.thinLane ?? false,
        averagesLocked: true,
      });
    }

    return NextResponse.json({
      match: true,
      offerCurrency: curEnum,
      avgRate: hit.row.benchmarkAvgUsd,
      sampleCount: hit.row.sampleCount ?? null,
      matchLevel: hit.matchLevel,
      windowDays: hit.row.windowDays ?? null,
      yoyChangePct,
      prevYearAvg,
      floor: band?.floor ?? null,
      ceiling: band?.ceiling ?? null,
      bandEnforced: band != null,
      thinLane: band?.thinLane ?? false,
      averagesLocked: false,
      // Legacy
      avgUsd: hit.row.benchmarkAvgUsd,
      prevYearAvgUsd: prevYearAvg,
    });
  } catch (e) {
    return NextResponse.json(
      { match: false, reason: "error", message: e instanceof Error ? e.message : "unknown" },
      { status: 200 },
    );
  }
}
