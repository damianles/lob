import { redirect } from "next/navigation";

/** Market Intel hub — lane rates are the primary surface. */
export default function InsightsIndexPage() {
  redirect("/insights/lanes");
}
