import { auth } from "@clerk/nextjs/server";
import { LoadBidStatus, LoadStatus, VerificationStatus } from "@prisma/client";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { CarrierRateActions } from "@/components/carrier-rate-actions";
import { CancelLoadButton } from "@/components/cancel-load-button";
import { ConvertToFirmRate } from "@/components/convert-to-firm-rate";
import { LaneDecisionStats } from "@/components/lane-decision-stats";
import { RateModeBadge } from "@/components/rate-mode-badge";
import { ShipperBidReviewList } from "@/components/shipper-bid-review-list";
import { buildCompliancePassport, CarrierScorecard } from "@/components/carrier-scorecard";
import { CreditFilePanel } from "@/components/credit-file-panel";
import { CarrierTypeTag } from "@/components/carrier-type-tag";
import { CreateDispatchForm } from "@/components/create-dispatch-form";
import { CarrierShipmentCheckIn } from "@/components/carrier-shipment-check-in";
import { DriverLinkPanel } from "@/components/driver-link-panel";
import { ExtendedPostingPanel } from "@/components/extended-posting-panel";
import { LoadDateChangePanel } from "@/components/load-date-change-panel";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { LobBrandStrip } from "@/components/lob-brand-strip";
import { LobSidebar } from "@/components/lob-sidebar";
import { LoadTimeline } from "@/components/load-timeline";
import { LoadNeedsRepostActions } from "@/components/load-needs-repost-actions";
import { ShipmentLiveStages } from "@/components/shipment-live-stages";
import { SupplierConfirmDelivery } from "@/components/supplier-confirm-delivery";
import { isShipmentMutuallyComplete } from "@/lib/confirm-load-delivery";
import { LumberSpecPanel } from "@/components/lumber-spec-panel";
import { prisma } from "@/lib/prisma";
import { carrierCompanyNameForViewer } from "@/lib/carrier-visibility";
import { getLaneDecisionContext, getRepeatCarrierCounts } from "@/lib/lane-decision-context";
import { formatPostedDateWithOptionalTime } from "@/lib/format-posted-datetime";
import { extractLoadExecution, firstStopTime } from "@/lib/load-execution";
import { extractLumberSpec } from "@/lib/lumber-spec";
import { displayLoadStatus } from "@/lib/load-status-label";
import { formatMoney } from "@/lib/money";
import { formatTimeRemaining } from "@/lib/rate-mode";
import {
  shipperCompanyNameForViewer,
  supplierKindForViewer,
  supplierKindLabel,
} from "@/lib/shipper-visibility";
import { carrierMayViewPostedLoad } from "@/lib/carrier-load-access";
import { getCarrierInsuranceStatus } from "@/lib/carrier-insurance";
import { getCarrierPerformanceStats } from "@/lib/carrier-performance";
import { getCreditFileView } from "@/lib/credit-file";
import { syncClerkUserToDatabase } from "@/lib/sync-clerk-user";
import { getActorContext } from "@/lib/request-context";
import { DbWarmingBanner } from "@/components/db-warming-banner";
import { getDatabaseErrorGuidance } from "@/lib/db-connection-hints";

export const dynamic = "force-dynamic";

export default async function LoadDetailPage(props: { params: Promise<{ loadId: string }> }) {
  try {
    return await renderLoadDetailPage(props);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Database error";
    const guidance = getDatabaseErrorGuidance(msg);
    return (
      <main className="min-h-[calc(100vh-3.5rem)] bg-lob-paper p-6 text-stone-900">
        <div className="mx-auto max-w-2xl">
          <DbWarmingBanner errorMessage={msg} code={guidance.code} />
          {guidance.code !== "pool_exhausted" ? (
            <section className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-950">
              <h1 className="font-semibold">{guidance.title}</h1>
              <ul className="mt-2 list-inside list-disc space-y-1">
                {guidance.body.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </main>
    );
  }
}

async function renderLoadDetailPage({ params }: { params: Promise<{ loadId: string }> }) {
  const { loadId } = await params;
  const { userId } = await auth();
  if (!userId) {
    redirect("/sign-in");
  }

  await syncClerkUserToDatabase();
  const actor = await getActorContext();

  const appUser = await prisma.user.findUnique({
    where: { authProviderId: userId },
    select: { id: true, companyId: true, role: true },
  });

  if (!appUser) {
    redirect("/sign-in");
  }

  const load = await prisma.load.findUnique({
    where: { id: loadId },
    include: {
      booking: {
        include: {
          carrierCompany: {
            select: {
              id: true,
              legalName: true,
              dotNumber: true,
              mcNumber: true,
              carrierType: true,
              fleetTruckCount: true,
              fleetTrailerCount: true,
              trailerEquipmentTypes: true,
              carrierProfileBlurb: true,
              isOwnerOperator: true,
              verificationStatus: true,
              reliabilityScore: true,
              authorityRegion: true,
              insuranceCoverageVerifiedAt: true,
            },
          },
        },
      },
      dispatchLink: true,
      shipperCompany: { select: { legalName: true, supplierKind: true } },
      bids: {
        where: { status: LoadBidStatus.PENDING },
        orderBy: { createdAt: "desc" },
        include: {
          carrierCompany: {
            select: {
              id: true,
              legalName: true,
              dotNumber: true,
              mcNumber: true,
              carrierType: true,
              isOwnerOperator: true,
            },
          },
        },
      },
    },
  });

  if (!load) {
    notFound();
  }

  let carrierApproved = false;
  let insuranceCurrent = true;
  if (actor.role === "DISPATCHER" && actor.companyId) {
    const co = await prisma.company.findUnique({
      where: { id: actor.companyId },
      select: { verificationStatus: true },
    });
    carrierApproved = co?.verificationStatus === VerificationStatus.APPROVED;
    if (carrierApproved) {
      const { getCarrierInsuranceStatus } = await import("@/lib/carrier-insurance");
      const ins = await getCarrierInsuranceStatus(actor.companyId);
      insuranceCurrent = ins.current;
    }
  }

  // Use effective actor company/role (respects admin view-as). Never gate on
  // appUser.companyId alone — admins simulating a supplier have companyId null
  // on the User row but a seed company on actor.companyId.
  const effectiveCompanyId = actor.companyId;
  const isRealAdmin = actor.realRole === "ADMIN" && !actor.simulated;
  const isShipperOwner =
    actor.role === "SHIPPER" &&
    Boolean(effectiveCompanyId) &&
    load.shipperCompanyId === effectiveCompanyId;
  const isBookedCarrier =
    Boolean(load.booking) &&
    Boolean(effectiveCompanyId) &&
    load.booking!.carrierCompanyId === effectiveCompanyId &&
    (actor.role === "DISPATCHER" || actor.role === "ADMIN");

  let canBrowsePosted = false;
  if (
    actor.role === "DISPATCHER" &&
    effectiveCompanyId &&
    carrierApproved &&
    load.status === LoadStatus.POSTED
  ) {
    canBrowsePosted = await carrierMayViewPostedLoad(
      prisma,
      {
        id: load.id,
        shipperCompanyId: load.shipperCompanyId,
        carrierVisibilityMode: load.carrierVisibilityMode,
      },
      effectiveCompanyId,
    );
  }

  const canView = isRealAdmin || isShipperOwner || isBookedCarrier || canBrowsePosted;

  if (!canView) {
    return (
      <main className="min-h-[calc(100vh-3.5rem)] bg-zinc-100 p-6">
        <div className="mx-auto max-w-lg rounded-lg border border-zinc-200 bg-white p-6 text-center">
          <h1 className="text-lg font-semibold text-zinc-900">You can&apos;t open this load</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Only the posting mill, the booked carrier, or approved carriers browsing open loads can view this page.
          </p>
          <Link href={actor.role === "SHIPPER" ? "/shipments" : "/"} className="mt-4 inline-block text-sm font-medium text-lob-navy underline">
            {actor.role === "SHIPPER" ? "Back to shipments" : "Back to open loads"}
          </Link>
        </div>
      </main>
    );
  }

  const showCarrierScorecard = Boolean(load.booking && (isShipperOwner || isRealAdmin));
  const carrierDocs = showCarrierScorecard
    ? await prisma.document.findMany({
        where: { companyId: load.booking!.carrierCompanyId, dispatchLinkId: null },
        orderBy: { createdAt: "desc" },
        take: 40,
        select: { kind: true, expiresAt: true },
      })
    : [];
  const carrierInsurance = showCarrierScorecard
    ? await getCarrierInsuranceStatus(load.booking!.carrierCompanyId)
    : null;
  const carrierPerformance = showCarrierScorecard
    ? await getCarrierPerformanceStats(load.booking!.carrierCompanyId)
    : null;
  const carrierPassport =
    showCarrierScorecard && load.booking
      ? buildCompliancePassport({
          docs: carrierDocs,
          insurance: carrierInsurance,
          authorityRegion: load.booking.carrierCompany.authorityRegion,
        })
      : [];

  const creditPanels: {
    subjectCompanyId: string;
    partyLabel: string;
    file: NonNullable<Awaited<ReturnType<typeof getCreditFileView>>>;
    canMarkReviewed: boolean;
  }[] = [];
  if (load.booking && effectiveCompanyId && isShipperOwner) {
    const file = await getCreditFileView(load.booking.carrierCompanyId, effectiveCompanyId);
    if (file) {
      creditPanels.push({
        subjectCompanyId: load.booking.carrierCompanyId,
        partyLabel: "Carrier",
        file,
        canMarkReviewed: true,
      });
    }
  }
  if (load.booking && effectiveCompanyId && isBookedCarrier) {
    const file = await getCreditFileView(load.shipperCompanyId, effectiveCompanyId);
    if (file) {
      creditPanels.push({
        subjectCompanyId: load.shipperCompanyId,
        partyLabel: "Mill",
        file,
        canMarkReviewed: true,
      });
    }
  }
  if (load.booking && isRealAdmin) {
    const [carrierFile, millFile] = await Promise.all([
      getCreditFileView(load.booking.carrierCompanyId, null),
      getCreditFileView(load.shipperCompanyId, null),
    ]);
    if (carrierFile) {
      creditPanels.push({
        subjectCompanyId: load.booking.carrierCompanyId,
        partyLabel: "Carrier",
        file: carrierFile,
        canMarkReviewed: false,
      });
    }
    if (millFile) {
      creditPanels.push({
        subjectCompanyId: load.shipperCompanyId,
        partyLabel: "Mill",
        file: millFile,
        canMarkReviewed: false,
      });
    }
  }

  const decisionCompanyId = isShipperOwner || isRealAdmin ? load.shipperCompanyId : effectiveCompanyId;
  const viewerCompanyIdForIntel = effectiveCompanyId;
  const [decision, repeats, viewerIntel] = await Promise.all([
    actor.role === "DRIVER" || !decisionCompanyId
      ? Promise.resolve(null)
      : getLaneDecisionContext({
          originState: load.originState,
          destinationState: load.destinationState,
          originZip: load.originZip,
          destinationZip: load.destinationZip,
          originCity: load.originCity,
          destinationCity: load.destinationCity,
          equipmentType: load.equipmentType,
          offerCurrency: load.offerCurrency,
          companyId: decisionCompanyId,
          asShipper: isShipperOwner || isRealAdmin,
        }),
    isShipperOwner || isRealAdmin
      ? getRepeatCarrierCounts({
          shipperCompanyId: load.shipperCompanyId,
          originCity: load.originCity,
          destinationCity: load.destinationCity,
          originState: load.originState,
          destinationState: load.destinationState,
          carrierCompanyIds: load.bids.map((b) => b.carrierCompanyId),
        })
      : Promise.resolve({} as Record<string, number>),
    viewerCompanyIdForIntel && !isRealAdmin
      ? prisma.company.findUnique({
          where: { id: viewerCompanyIdForIntel },
          select: { analyticsSubscriber: true },
        })
      : Promise.resolve(null),
  ]);
  const showMarketIntel = isRealAdmin || Boolean(viewerIntel?.analyticsSubscriber);

  const visibilityActor = { companyId: effectiveCompanyId, role: actor.role };
  const millName = shipperCompanyNameForViewer(load.shipperCompany.legalName, load, visibilityActor);
  const supplierKindVisible = supplierKindForViewer(load.shipperCompany.supplierKind, load, visibilityActor);
  const carrierNameVisible = load.booking
    ? carrierCompanyNameForViewer(load.booking.carrierCompany.legalName, load, visibilityActor)
    : null;

  const supplierStatsScope =
    actor.role === "SHIPPER" && effectiveCompanyId
      ? { shipperCompanyId: effectiveCompanyId }
      : undefined;

  const [active, rush, delivered] = await Promise.all([
    prisma.load.count({
      where: { status: { not: LoadStatus.DELIVERED }, ...supplierStatsScope },
    }),
    prisma.load.count({ where: { isRush: true, ...supplierStatsScope } }),
    prisma.load.count({ where: { status: LoadStatus.DELIVERED, ...supplierStatsScope } }),
  ]);

  const execution = extractLoadExecution(load.extendedPosting);
  const pickupLabel = formatPostedDateWithOptionalTime(load.requestedPickupAt, firstStopTime(execution.pickups));
  const deliveryLabel = formatPostedDateWithOptionalTime(
    load.requestedDeliveryAt,
    firstStopTime(execution.deliveries),
  );

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-zinc-100 p-3 text-zinc-900 sm:p-4">
      <div className="mx-auto flex max-w-[1600px] gap-0 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
        <LobSidebar
          active={isShipperOwner || isBookedCarrier ? "shipments" : "loads"}
          stats={{ active, rush, delivered }}
        />
        <div className="min-w-0 flex-1 bg-zinc-50">
          <LobBrandStrip />
          <div className="p-4 sm:p-6">
          <div className="mx-auto max-w-3xl">
            <Breadcrumb
              items={[
                {
                  label:
                    isShipperOwner && millName
                      ? `${millName} Shipments`
                      : isBookedCarrier
                        ? "Shipments"
                        : "Open Loads",
                  href: isShipperOwner || isBookedCarrier ? "/shipments" : "/",
                },
                { label: load.referenceNumber },
              ]}
              className="mb-4"
            />
            <h1 className="mt-3 text-2xl font-bold text-zinc-900">{load.referenceNumber}</h1>
            <p className="mt-1 text-sm text-zinc-600">
              {load.originCity}, {load.originState} {load.originZip} → {load.destinationCity}, {load.destinationState}{" "}
              {load.destinationZip}
            </p>
            <p className="mt-2 text-sm text-zinc-700">
              <span className="font-medium">{load.weightLbs.toLocaleString()} lbs</span>
              <span className="text-zinc-400"> · </span>
              {load.equipmentType}
              {load.isRush && <span className="ml-2 font-semibold text-amber-600">RUSH</span>}
            </p>
            {pickupLabel ? (
              <p className="mt-1 text-sm text-zinc-600">
                Requested pickup: <span className="font-medium text-zinc-900">{pickupLabel}</span>
              </p>
            ) : null}
            {deliveryLabel ? (
              <p className="mt-1 text-sm text-zinc-600">
                Expected delivery: <span className="font-medium text-zinc-900">{deliveryLabel}</span>
              </p>
            ) : null}

            {load.status === LoadStatus.NEEDS_REPOST && isShipperOwner && (
              <LoadNeedsRepostActions
                loadId={load.id}
                referenceNumber={load.referenceNumber}
                rateMode={load.rateMode}
                bidCycleCount={load.bidCycleCount}
              />
            )}

            <div className="mt-4 flex flex-wrap gap-4 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase text-zinc-500">Status</p>
                <p
                  className={`mt-1 font-semibold ${
                    load.status === LoadStatus.NEEDS_REPOST ? "text-amber-950" : "text-zinc-900"
                  }`}
                >
                  {displayLoadStatus(load.status)}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-zinc-500">Rate</p>
                <p className="mt-1 font-semibold text-zinc-900">
                  {load.booking
                    ? formatMoney(Number(load.booking.agreedRateUsd), load.booking.agreedCurrency)
                    : load.rateMode === "OPEN_BID"
                      ? load.offeredRateUsd != null
                        ? `Target ${formatMoney(Number(load.offeredRateUsd), load.offerCurrency)}`
                        : "Open Bid"
                      : load.offeredRateUsd != null
                        ? formatMoney(Number(load.offeredRateUsd), load.offerCurrency)
                        : "—"}
                </p>
                <div className="mt-1">
                  <RateModeBadge rateMode={load.rateMode} allowCounterOffers={load.allowCounterOffers} />
                </div>
                {load.rateMode === "OPEN_BID" && load.bidWindowExpiresAt && !load.booking && (
                  <p className="mt-1 text-xs text-zinc-500">
                    Bidding {formatTimeRemaining(load.bidWindowExpiresAt) ?? `ends ${load.bidWindowExpiresAt.toLocaleString()}`}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-zinc-500">Supplier / customer</p>
                <p className="mt-1 text-zinc-900">
                  {millName ? millName : <span className="italic text-zinc-400">Private until booked</span>}
                </p>
                {supplierKindVisible && (
                  <p className="mt-1 text-xs text-zinc-600">
                    Supplier type: <span className="font-medium">{supplierKindLabel(supplierKindVisible)}</span>
                  </p>
                )}
              </div>
              {load.booking && (
                <div>
                  <p className="text-xs font-semibold uppercase text-zinc-500">Carrier</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <p className="text-zinc-900">
                      {carrierNameVisible ? (
                        carrierNameVisible
                      ) : (
                        <span className="italic text-zinc-500">Booked</span>
                      )}
                    </p>
                    <CarrierTypeTag
                      carrierType={load.booking.carrierCompany.carrierType}
                      isOwnerOperator={load.booking.carrierCompany.isOwnerOperator}
                    />
                  </div>
                </div>
              )}
            </div>

            {load.status === LoadStatus.POSTED &&
              !isShipperOwner &&
              (actor.role === "DISPATCHER" || actor.role === "ADMIN") && (
              <div className="mt-4 rounded-lg border border-stone-200 bg-white p-4">
                <h3 className="text-sm font-semibold text-zinc-900">Book or bid</h3>
                <div className="mt-3">
                  {!carrierApproved ? (
                    <p className="text-sm text-zinc-600">Your carrier must be approved before booking.</p>
                  ) : !insuranceCurrent ? (
                    <p className="text-sm text-rose-900">
                      Upload a current certificate of insurance on{" "}
                      <Link href="/carrier/compliance" className="font-medium underline">
                        Carrier Profile
                      </Link>{" "}
                      before booking or bidding.
                    </p>
                  ) : (
                    <CarrierRateActions
                      loadId={load.id}
                      offerCurrency={load.offerCurrency}
                      offeredRateUsd={load.offeredRateUsd != null ? Number(load.offeredRateUsd) : null}
                      rateMode={load.rateMode}
                      allowCounterOffers={load.allowCounterOffers}
                      bidWindowExpiresAt={load.bidWindowExpiresAt?.toISOString() ?? null}
                      myPendingAmount={
                        load.bids.find((b) => b.carrierCompanyId === effectiveCompanyId)
                          ? Number(load.bids.find((b) => b.carrierCompanyId === effectiveCompanyId)!.amountUsd)
                          : null
                      }
                      myPendingKind={
                        load.bids.find((b) => b.carrierCompanyId === effectiveCompanyId)?.kind ?? null
                      }
                      decision={isShipperOwner || isRealAdmin ? null : decision}
                      showMarketIntel={showMarketIntel}
                    />
                  )}
                </div>
              </div>
            )}

            {load.status === LoadStatus.POSTED && (isShipperOwner || isRealAdmin) && (
              <div className="mt-4 rounded-lg border border-stone-200 bg-white p-4">
                <h3 className="text-sm font-semibold text-zinc-900">Pending carrier requests</h3>
                <p className="mt-1 text-xs text-zinc-500">
                  Open Carrier Details before you decide. Accept books that carrier and closes the others. Decline can
                  Leave Alone, Exclude, or Set Tier.
                </p>
                {showMarketIntel && decision ? (
                  <div className="mt-3">
                    <LaneDecisionStats ctx={decision} />
                  </div>
                ) : null}
                <div className="mt-3">
                  <ShipperBidReviewList
                    loadId={load.id}
                    postedRate={load.offeredRateUsd != null ? Number(load.offeredRateUsd) : null}
                    marketAvg={showMarketIntel ? decision?.marketAvg ?? null : null}
                    miles={decision?.miles ?? null}
                    bids={load.bids.map((b) => ({
                      id: b.id,
                      kind: b.kind,
                      amountUsd: Number(b.amountUsd),
                      currency: b.currency,
                      note: b.note,
                      expiresAt: b.expiresAt.toISOString(),
                      createdAt: b.createdAt.toISOString(),
                      carrierName: b.carrierCompany.legalName,
                      carrierCompanyId: b.carrierCompany.id,
                      priorMovesWithYou: repeats[b.carrierCompanyId] ?? 0,
                      dotNumber: b.carrierCompany.dotNumber,
                      mcNumber: b.carrierCompany.mcNumber,
                      carrierType: b.carrierCompany.carrierType,
                      isOwnerOperator: b.carrierCompany.isOwnerOperator,
                    }))}
                  />
                </div>
                {load.rateMode === "OPEN_BID" ? (
                  <ConvertToFirmRate
                    loadId={load.id}
                    currency={load.offerCurrency}
                    defaultRate={
                      load.offeredRateUsd != null
                        ? Number(load.offeredRateUsd)
                        : showMarketIntel
                          ? decision?.marketAvg ?? null
                          : null
                    }
                    showMarketIntel={showMarketIntel}
                  />
                ) : null}
              </div>
            )}

            {(isShipperOwner || isRealAdmin) && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {(load.status === LoadStatus.POSTED ||
                  load.status === LoadStatus.BOOKED ||
                  load.status === LoadStatus.ASSIGNED) && (
                  <Link
                    href={`/loads/${load.id}/edit`}
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-50"
                  >
                    Edit load
                  </Link>
                )}
                {(load.status === LoadStatus.BOOKED || load.status === LoadStatus.ASSIGNED) && (
                  <Link
                    href={`/loads/${load.id}/rate-con`}
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-50"
                  >
                    Rate confirmation
                  </Link>
                )}
                {(load.status === LoadStatus.BOOKED || load.status === LoadStatus.ASSIGNED || load.status === LoadStatus.IN_TRANSIT) && (
                  <Link
                    href={`/loads/${load.id}/bol-strip`}
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-50"
                  >
                    Driver haul sheet
                  </Link>
                )}
                <CancelLoadButton
                  loadId={load.id}
                  referenceNumber={load.referenceNumber}
                  status={load.status}
                />
              </div>
            )}

            {(() => {
              const lumber = extractLumberSpec(load.extendedPosting);
              return lumber ? <LumberSpecPanel spec={lumber} className="mt-4" /> : null;
            })()}

            {creditPanels.map((panel) => (
              <CreditFilePanel
                key={`${panel.partyLabel}-${panel.subjectCompanyId}`}
                subjectCompanyId={panel.subjectCompanyId}
                partyLabel={panel.partyLabel}
                file={panel.file}
                canMarkReviewed={panel.canMarkReviewed}
              />
            ))}

            {load.booking && (isShipperOwner || isRealAdmin) && (
              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-zinc-900">Carrier scorecard</h2>
                  <Link
                    href={`/loads/${load.id}/rate-con`}
                    className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    Rate confirmation (print / PDF)
                  </Link>
                </div>
                <CarrierScorecard
                  carrier={{
                    legalName: load.booking.carrierCompany.legalName,
                    dotNumber: load.booking.carrierCompany.dotNumber,
                    mcNumber: load.booking.carrierCompany.mcNumber,
                    carrierType: load.booking.carrierCompany.carrierType,
                    isOwnerOperator: load.booking.carrierCompany.isOwnerOperator,
                    fleetTruckCount: load.booking.carrierCompany.fleetTruckCount,
                    fleetTrailerCount: load.booking.carrierCompany.fleetTrailerCount,
                    trailerEquipmentTypes: load.booking.carrierCompany.trailerEquipmentTypes,
                    carrierProfileBlurb: load.booking.carrierCompany.carrierProfileBlurb,
                    verificationStatus: load.booking.carrierCompany.verificationStatus,
                    reliabilityScore: load.booking.carrierCompany.reliabilityScore,
                  }}
                  passport={carrierPassport}
                  insurance={
                    carrierInsurance
                      ? {
                          current: carrierInsurance.current,
                          expiringSoon: carrierInsurance.expiringSoon,
                          expiresAt: carrierInsurance.expiresAt?.toISOString() ?? null,
                          cargoCoverageUsd: carrierInsurance.cargoCoverageUsd,
                          autoLiabilityCoverageUsd: carrierInsurance.autoLiabilityCoverageUsd,
                          coverageVerified: Boolean(
                            load.booking.carrierCompany.insuranceCoverageVerifiedAt,
                          ),
                        }
                      : null
                  }
                  performance={carrierPerformance}
                />
              </div>
            )}

            {load.extendedPosting != null && (isShipperOwner || isRealAdmin || isBookedCarrier) && (
              <ExtendedPostingPanel
                data={load.extendedPosting}
                className="mt-4"
                origin={{ city: load.originCity, state: load.originState, zip: load.originZip }}
                destination={{ city: load.destinationCity, state: load.destinationState, zip: load.destinationZip }}
              />
            )}

            {load.booking && isShipperOwner && (
              <LoadDateChangePanel
                loadId={load.id}
                mode="supplier"
                currentPickup={load.requestedPickupAt.toISOString()}
                currentDelivery={load.requestedDeliveryAt?.toISOString() ?? null}
              />
            )}
            {load.booking && isBookedCarrier && (
              <LoadDateChangePanel
                loadId={load.id}
                mode="carrier"
                currentPickup={load.requestedPickupAt.toISOString()}
                currentDelivery={load.requestedDeliveryAt?.toISOString() ?? null}
              />
            )}

            <div className="mt-6">
              <h2 className="text-sm font-semibold text-zinc-900">Shipment progress</h2>
              <p className="mt-1 text-xs text-zinc-500">
                {load.status === LoadStatus.NEEDS_REPOST
                  ? "This load is off the board until you repost or unlist."
                  : !load.booking
                    ? "Posted and waiting for a carrier to Book (or for you to Accept a bid)."
                    : "Booked → picked up → signed BOL → carrier delivered → supplier confirms delivery."}
              </p>
              {(isShipperOwner || isRealAdmin || isBookedCarrier) && (
                <div className="mt-3">
                  <ShipmentLiveStages
                    postedAt={load.createdAt.toISOString()}
                    bookedAt={load.booking?.bookedAt.toISOString() ?? null}
                    pickupConfirmedAt={load.dispatchLink?.pickupConfirmedAt?.toISOString() ?? null}
                    deliveredAt={load.dispatchLink?.deliveredAt?.toISOString() ?? null}
                    supplierDeliveredAt={load.dispatchLink?.supplierDeliveredAt?.toISOString() ?? null}
                    cancelled={load.status === LoadStatus.CANCELLED}
                    needsRepost={load.status === LoadStatus.NEEDS_REPOST}
                  />
                </div>
              )}
              <LoadTimeline
                load={{
                  status: load.status,
                  createdAt: load.createdAt.toISOString(),
                  uniquePickupCode: load.uniquePickupCode,
                }}
                booking={
                  load.booking
                    ? { bookedAt: load.booking.bookedAt.toISOString() }
                    : null
                }
                dispatch={
                  load.dispatchLink
                    ? {
                        createdAt: load.dispatchLink.createdAt.toISOString(),
                        pickupConfirmedAt: load.dispatchLink.pickupConfirmedAt?.toISOString() ?? null,
                        deliveredAt: load.dispatchLink.deliveredAt?.toISOString() ?? null,
                        supplierDeliveredAt: load.dispatchLink.supplierDeliveredAt?.toISOString() ?? null,
                        status: load.dispatchLink.status,
                        token: load.dispatchLink.token,
                      }
                    : null
                }
              />
            </div>

            {isBookedCarrier && !load.dispatchLink && load.status === LoadStatus.BOOKED && (
              <CreateDispatchForm loadId={load.id} />
            )}

            {load.dispatchLink && isBookedCarrier && (
              <CarrierShipmentCheckIn
                loadId={load.id}
                referenceNumber={load.referenceNumber}
                pickupConfirmedAt={load.dispatchLink.pickupConfirmedAt}
                deliveredAt={load.dispatchLink.deliveredAt}
                supplierDeliveredAt={load.dispatchLink.supplierDeliveredAt}
                signedBolFileUrl={load.dispatchLink.signedBolFileUrl}
                mutualComplete={isShipmentMutuallyComplete({
                  deliveredAt: load.dispatchLink.deliveredAt,
                  supplierDeliveredAt: load.dispatchLink.supplierDeliveredAt,
                })}
              />
            )}

            {load.dispatchLink && isShipperOwner && (
              <SupplierConfirmDelivery
                loadId={load.id}
                referenceNumber={load.referenceNumber}
                pickupConfirmedAt={load.dispatchLink.pickupConfirmedAt}
                carrierDeliveredAt={load.dispatchLink.deliveredAt}
                supplierDeliveredAt={load.dispatchLink.supplierDeliveredAt}
              />
            )}

            {load.dispatchLink && (isBookedCarrier || isRealAdmin) && (
              <DriverLinkPanel
                token={load.dispatchLink.token}
                bolStripHref={`/loads/${load.id}/bol-strip`}
                driverName={load.dispatchLink.driverName}
                driverPhone={load.dispatchLink.driverPhone}
                driverEmail={load.dispatchLink.driverEmail}
                loadReference={load.referenceNumber}
                laneLabel={`${load.originCity}, ${load.originState} → ${load.destinationCity}, ${load.destinationState}`}
              />
            )}
          </div>
          </div>
        </div>
      </div>
    </main>
  );
}
