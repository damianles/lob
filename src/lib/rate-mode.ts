import { MAX_BID_WINDOW_HOURS } from "@/lib/board-visibility";

export type LoadRateMode = "TAKE_IT" | "OPEN_BID";
export type LoadBidKind = "BID" | "COUNTER" | "TAKE";

export const RATE_MODE_TAKE_IT = "TAKE_IT" as const;
export const RATE_MODE_OPEN_BID = "OPEN_BID" as const;

/** Customer-facing name for a firm posted rate. */
export const TAKE_IT_LABEL = "Firm Rate";
export const OPEN_BID_LABEL = "Open Bid";

export function rateModeLabel(mode: LoadRateMode | string | null | undefined): string {
  if (mode === "OPEN_BID") return OPEN_BID_LABEL;
  return TAKE_IT_LABEL;
}

export function rateModeHint(mode: LoadRateMode, allowCounters: boolean): string {
  if (mode === "OPEN_BID") {
    return `Carriers submit bids for up to ${MAX_BID_WINDOW_HOURS}h. You Accept one before the window closes.`;
  }
  if (allowCounters) {
    return `Posted ${TAKE_IT_LABEL}. Carriers request the rate or send a counter — you Confirm the carrier before it Books.`;
  }
  return `Posted ${TAKE_IT_LABEL}. Carriers request this rate; you Accept or Decline the carrier before it Books.`;
}

export function bidKindLabel(kind: LoadBidKind | string): string {
  if (kind === "COUNTER") return "Counter";
  if (kind === "TAKE") return "Firm Rate request";
  return "Bid";
}

export function bidStatusLabel(status: string): string {
  switch (status) {
    case "PENDING":
      return "Waiting on mill";
    case "ACCEPTED":
      return "Booked";
    case "DECLINED":
      return "Not accepted";
    case "EXPIRED":
      return "Expired";
    case "WITHDRAWN":
      return "Withdrawn";
    default:
      return status.toLowerCase();
  }
}

export const BID_WINDOW_PRESETS_HOURS = [4, 8, 12, 24, 48, 72] as const;

export function formatBidWindowHours(hours: number): string {
  if (hours < 24) return `${hours}h`;
  if (hours % 24 === 0) {
    const d = hours / 24;
    return d === 1 ? "1 day" : `${d} days`;
  }
  return `${hours}h`;
}

/**
 * Open bid window end — hard-capped at 72h from now (never "until pickup" beyond that).
 */
export function computeBidWindowExpiresAt(args: {
  now?: Date;
  pickupAt: Date;
  bidUntilPickup?: boolean;
  bidWindowHours?: number | null;
}): Date {
  const now = args.now ?? new Date();
  const hoursRaw = args.bidWindowHours && args.bidWindowHours > 0 ? args.bidWindowHours : 24;
  const hours = Math.min(MAX_BID_WINDOW_HOURS, Math.max(1, hoursRaw));
  const fromHours = new Date(now.getTime() + hours * 60 * 60 * 1000);
  const hardCap = new Date(now.getTime() + MAX_BID_WINDOW_HOURS * 60 * 60 * 1000);
  // Legacy bidUntilPickup: still hard-capped at 72h.
  if (args.bidUntilPickup) {
    return new Date(Math.min(args.pickupAt.getTime(), hardCap.getTime()));
  }
  return new Date(Math.min(fromHours.getTime(), hardCap.getTime()));
}

/** Short remaining-time label for bid windows (`3h left`, `ended`). */
export function formatTimeRemaining(iso: string | Date | null | undefined, now = new Date()): string | null {
  if (iso == null) return null;
  const t = typeof iso === "string" ? new Date(iso) : iso;
  if (!Number.isFinite(t.getTime())) return null;
  const ms = t.getTime() - now.getTime();
  if (ms <= 0) return "ended";
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m left`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h left`;
  const days = Math.round(hours / 24);
  return `${days}d left`;
}
