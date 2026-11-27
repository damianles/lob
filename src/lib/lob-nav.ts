import { TAKE_IT_LABEL } from "@/lib/rate-mode";
import type { ViewerKind } from "@/lib/viewer-role";

export type LobNavId =
  | "loads"
  | "capacity"
  | "insights"
  | "shipments"
  | "postLoad"
  | "openBids"
  | "facilityPickup"
  | "facilityDelivery"
  | "carrierProfile"
  | "carrierPrefs"
  | "notifications"
  | "onboarding";

export type LobNavItem = {
  id: LobNavId;
  href: string;
  label: string;
  hint: string;
};

/** Order here is display order. Shipments is first for every persona that has it. */
export const LOB_NAV_ITEMS: LobNavItem[] = [
  {
    id: "shipments",
    href: "/shipments",
    label: "Shipments",
    hint: "Track your shipments — sortable, filterable, exportable",
  },
  {
    id: "postLoad",
    href: "/post",
    label: "Post a Load",
    hint: "Post Firm Rate or Open Bid freight for carriers",
  },
  {
    id: "openBids",
    href: "/bids",
    label: "Load Offers",
    hint: `${TAKE_IT_LABEL} takes and open-bid offers waiting on a decision`,
  },
  {
    id: "loads",
    href: "/",
    label: "Open Loads",
    hint: "Posted loads from mills & wholesalers available to book",
  },
  {
    id: "capacity",
    href: "/capacity",
    label: "Capacity",
    hint: "Carrier truck availability by lane & dates",
  },
  {
    id: "insights",
    href: "/insights",
    label: "Market Intel",
    hint: "Lane rates, trends, and market context (paid add-on)",
  },
  {
    id: "carrierProfile",
    href: "/carrier/compliance",
    label: "Carrier Profile",
    hint: "DOT/MC, insurance, fleet & equipment for shippers",
  },
  {
    id: "carrierPrefs",
    href: "/shipper/carrier-preferences",
    label: "Carrier Preferences",
    hint: "Exclude carriers from capacity & your loads; use with per-load tiers when posting",
  },
  {
    id: "notifications",
    href: "/settings/notifications",
    label: "Email alerts",
    hint: "Choose which load events email the sign-up address and any extra inboxes",
  },
  { id: "onboarding", href: "/onboarding", label: "Account Setup", hint: "Link supplier or carrier company" },
];

const CARRIER_IDS: LobNavId[] = [
  "shipments",
  "loads",
  "openBids",
  "capacity",
  "insights",
  "carrierProfile",
  "notifications",
  "onboarding",
];

const SHIPPER_IDS: LobNavId[] = [
  "shipments",
  "postLoad",
  "openBids",
  "capacity",
  "insights",
  "carrierPrefs",
  "notifications",
  "onboarding",
];

const SETUP_IDS: LobNavId[] = ["shipments", "capacity", "onboarding"];

function navIdsForKind(kind: ViewerKind): Set<LobNavId> {
  switch (kind) {
    case "CARRIER":
      return new Set(CARRIER_IDS);
    case "SHIPPER":
      return new Set(SHIPPER_IDS);
    case "SETUP":
      return new Set(SETUP_IDS);
    case "ADMIN":
      return new Set(LOB_NAV_ITEMS.map((i) => i.id));
    default:
      return new Set(["shipments", "loads", "capacity", "onboarding"]);
  }
}

export function lobNavItemsForViewer(
  kind: ViewerKind,
  opts?: { showOnboarding?: boolean },
): LobNavItem[] {
  const allowed = navIdsForKind(kind);
  const showOnboarding = opts?.showOnboarding ?? true;

  return LOB_NAV_ITEMS.filter((item) => {
    if (item.id === "onboarding" && !showOnboarding) return false;
    return allowed.has(item.id);
  }).map((item) => {
    if (item.id === "loads") {
      return {
        ...item,
        hint: "Browse open freight posted by mills and wholesalers (unless you are excluded)",
      };
    }
    if (item.id === "shipments" && kind === "SHIPPER") {
      return { ...item, hint: "Track your company's loads — booked through delivered" };
    }
    if (item.id === "shipments" && kind === "CARRIER") {
      return { ...item, hint: "Your booked shipments — dispatch, pickup, and delivery history" };
    }
    if (item.id === "postLoad") {
      return { ...item, hint: "Create a new Firm Rate or Open Bid load" };
    }
    if (item.id === "openBids" && kind === "SHIPPER") {
      return {
        ...item,
        label: "Load Offers",
        hint: `Pending Bids and ${TAKE_IT_LABEL} requests waiting for your Accept or Decline`,
      };
    }
    if (item.id === "openBids" && kind === "CARRIER") {
      return { ...item, label: "Open Bids", hint: "Open Bid freight and your Pending Bids or counters" };
    }
    if (item.id === "capacity" && kind === "SHIPPER") {
      return {
        ...item,
        label: "Carrier Capacity",
        hint: "Browse carrier truck availability by lane and dates",
      };
    }
    return item;
  });
}

/** Top masthead links (mobile / compact). */
export function lobTopNavLinksForViewer(kind: ViewerKind): { href: string; label: string }[] {
  const sidebar = lobNavItemsForViewer(kind, {
    showOnboarding: kind === "SETUP" || kind === "GUEST",
  });
  return sidebar.map((i) => ({ href: i.href, label: i.label }));
}
