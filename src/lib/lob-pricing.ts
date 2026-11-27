/**
 * Canonical LOB commercial model (amounts in USD).
 * Payment collection (Stripe / Clerk Billing) is not wired yet — these constants
 * drive copy, entitlement messaging, and future checkout products.
 */

export const PLATFORM_PRODUCT_NAME = "Lumber One Board";
export const MARKET_INTEL_PRODUCT_NAME = "Market Intel";

/** Base platform subscription after trial. */
export const PLATFORM_MONTHLY_USD = 250;

/** Optional add-on: lane rates, trends, chips, decision stats. */
export const MARKET_INTEL_ADDON_MONTHLY_USD = 100;

/** Free platform access window before auto-billing is intended to start. */
export const TRIAL_DAYS = 90;

export type MonthlyPlanSelection = {
  /** When true, total includes Market Intel add-on. */
  marketIntel: boolean;
};

export function trialEndsAt(companyCreatedAt: Date): Date {
  return new Date(companyCreatedAt.getTime() + TRIAL_DAYS * 86400000);
}

export function isInTrial(now: Date, companyCreatedAt: Date): boolean {
  return now.getTime() < trialEndsAt(companyCreatedAt).getTime();
}

export function daysRemainingInTrial(now: Date, companyCreatedAt: Date): number {
  const ms = trialEndsAt(companyCreatedAt).getTime() - now.getTime();
  if (ms <= 0) return 0;
  return Math.ceil(ms / 86400000);
}

/** Monthly total for the selected plan pieces (platform always included). */
export function monthlyTotalUsd(selection: MonthlyPlanSelection): number {
  return PLATFORM_MONTHLY_USD + (selection.marketIntel ? MARKET_INTEL_ADDON_MONTHLY_USD : 0);
}

export function formatUsdMonthly(amount: number): string {
  return `$${amount.toLocaleString("en-US")}/mo`;
}
