import { redirect } from "next/navigation";

/** Fuel Market Intel remains unlinked until diesel data is reliable. */
export default function FuelInsightsRemovedPage() {
  redirect("/insights/lanes");
}
