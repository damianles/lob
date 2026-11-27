# LOB — where we are

**As of:** 26 Nov 2026 (Market Intel restored as paid add-on; pricing constants $250 / $100 / 90-day trial; billing not live)  
**This file is the product snapshot.** `AGENTS.md` is the code map. Do not treat chat history as current.

Update this file when something **material** changes (shipped feature, explicit deferral, launch blocker). Skip drive-by session notes.

---

## What it is

**Lumber One Board** is a B2B load board for forest products freight. Suppliers (mills / wholesalers) post loads. Carriers (asset-based, brokers, owner-ops) book or bid. Ops then run **dispatch → carrier pickup check-in → delivery check-in**.

Signup collects a W-9 and credit reference (insurance for carriers), business phone, optional billing address, and clickwrap legal acceptances. After a booking, each side can open the other’s credit file. LOB does not score credit. Admin must mark credit docs verified before Approve.

**Core lifecycle:** post load → carrier submits a **Firm Rate request** or **Open Bid** → **supplier Accept / Decline that carrier** → dispatch packet → carrier marks picked up → carrier uploads signed BOL → carrier marks delivered → **supplier confirms delivery**.

LOB tracks status only. It is not part of freight settlement (no platform completion invoice in the product path). Rate-con / BOL / haul sheet stay as downloadable paperwork parties attach in Outlook themselves. There is **no in-app chat** on offers.

Firm Rate is not an instant book. `POST /api/loads/:id/book` creates a pending `LoadBid` (`kind: TAKE`) at the posted rate; Accept creates the `Booking`. Open Bid and counters use the same Accept / Decline path. Decline leaves the load open. Optional follow-ups on Decline: **Leave Alone**, **Exclude**, or **Set Tier**. Credit file access remains post-booking only.

**UI copy:** capitalize product actions in customer-facing text (**Accept**, **Decline**, **Exclude**, **Set Tier**, **Leave Alone**, **Book**). Prefer **Firm Rate request(s)** over jargon like “takes.” Prefer **Pending Bids** when naming the pending queue.

---

## Who uses it

| Persona | App role | What they do |
|---------|----------|----------------|
| Mill / wholesaler | `SHIPPER` | **Post a Load** (Firm Rate or Open Bid), review **Load Offers**, browse **Carrier Capacity**, manage **Carrier Preferences** (Exclude + T1/T2/T3), track **Shipments** (Posted → Booked → Picked up → Delivered), confirm delivery, optional **Market Intel** add-on |
| Carrier dispatcher | `DISPATCHER` | Browse **Open Loads**, Firm Rate request or bid, post **Capacity**, review capacity requests, dispatch drivers, mark picked up / delivered, **Carrier Profile** (DOT/MC/fleet + insurance), optional **Market Intel** add-on |
| Driver | token links, no account | Driver haul sheet (rates never shown) |
| Damia / ops | `ADMIN` | Approve carriers and suppliers (docs-verified gate), companies, Test Lab persona preview |

### Supplier nav (SHIPPER)

| Label | Route / role |
|-------|----------------|
| Shipments | `/shipments` |
| Post a Load | `/post` |
| Load Offers | `/bids` (pending bids + Firm Rate requests) |
| Carrier Capacity | `/capacity` (supplier-facing title; carriers still see Capacity) |
| Carrier Preferences | `/shipper/carrier-preferences` |
| Market Intel | `/insights` (paid add-on; `analyticsSubscriber`) |
| Email alerts | `/settings/notifications` |

Diligence / scorecard pack is available on Accept / Decline and on Carrier Preferences (compliance, coverage, performance). Do not require a separate mandatory carrier roster for MVP.

Onboarding is at `/onboarding` after Clerk sign-up. Production company create requires a signed-in Clerk user.

Production topology: **Vercel** (`lob`) + **Supabase Postgres** + **Clerk** (`app_3B0GZBYUj2l8zOryfv6HA27cfQh`). Local: native Postgres `lob` on `localhost:5432`, **no Docker**.

---

## Legal (clickwrap)

Platform Terms, Privacy Policy, Supplier Agreement, and Carrier Agreement ship as version **`2026.09.30-draft`** (`isDraft: true`) in `src/lib/legal/documents.ts`. Acceptances store document key, version, IP, and user agent. **Counsel review is still pending** — bump version and clear `isDraft` when counsel signs off.

---

## Marketplace safety gates

| Gate | Behavior |
|------|----------|
| Auto-approve | `LOB_AUTO_APPROVE_*` ignored on Vercel Production (unless preview-admin tools explicitly allowed). Prod project currently has these vars unset. |
| Admin approve | Requires `creditDocsVerifiedAt` after opening W-9 / credit (and insurance for carriers). |
| Admin signup email | On company create, SMTP email to `LOB_ADMIN_NOTIFY_EMAILS` (else auto-admin emails) plus DB `ADMIN` users, with link to `/admin/carriers` or `/admin/suppliers`. |
| Post / book | Company `verificationStatus === APPROVED`. |
| Carrier insurance | Latest `INSURANCE` COI must be unexpired (UTC) to book, bid, or post capacity. Email at ≤30 days via daily cron `/api/cron/insurance-expiry` (`CRON_SECRET`). COI filing stores cargo + auto liability USD limits. Admin must **Confirm insurance matches input** (open COI, match amounts) before Mark docs verified / Approve; re-upload clears verification. Scorecard shows LOB-confirmed vs pending. Carrier UI: insurance lives in one credit-file section with Update insurance. |
| Carrier scorecard | After book (and on supplier diligence): compliance passport (status only), coverage limits, booked/delivered/delivery %, on-time check-in % (requested day windows, not GPS). Client bundles must not import Prisma (use `*-shared` modules). |
| Credit file | Counterparty only after a shared booking; HTTPS links required. |
| Unsigned create | Blocked outside local/dev (`allowUnsignedCompanyCreate`). |

---

## Explicitly deferred

| Item | Rule |
|------|------|
| In-app email for PDF packets | Load alert email may be live when Google SMTP is set. PDF packets are still downloaded and attached in Outlook by hand. Do not push SMTP/Resend for haul docs unless asked. |
| In-app chat on offers | Not in product. Accept / Decline (+ decline follow-ups) only. |
| Platform + Market Intel **card billing** | Pricing model lives in `src/lib/lob-pricing.ts` (90-day free trial → **$250/mo** platform + optional **$100/mo** Market Intel). Stripe / Clerk Billing not wired. Do not claim auto-charge in customer copy until payments ship. |
| Hard lockout after trial | Not enforced. Load board stays usable; Market Intel stays behind `Company.analyticsSubscriber` (admin toggle). |
| Facility / yard / driver QR | Deferred. No pickup/delivery/driver QR in product UI. `/scan/*` and `/facility/*` redirect. Carrier check-in + required signed BOL + supplier confirm delivery. |
| Completion invoice in product path | Deferred / out of product. LOB does not settle or invoice the move. `/loads/:id/invoice` may still exist in code; no UI CTAs. Supplier confirm delivery closes the shipment status. |
| Docker on this machine | Virtualization disabled. Native Postgres. |

## Open product polish (not blockers)

- Remaining page subtitles / intros: keep vs cut still open for some surfaces (Shipments trim done; Load Offers subtitle shortened). Decide per page; do not mass-delete copy without a product call.

## Market Intel (customer add-on) + internal ops intel

- **Customer product:** nav **Market Intel** → `/insights` (lanes). Gated by `Company.analyticsSubscriber` (admin Enable/Disable). Equipment filter (exact `LaneRateObservation.equipmentNorm` first; any-equipment fallback marked thin). Visible lane chips / `LaneDecisionStats` only when entitled. Rate bands still enforce for everyone.
- **Pricing (not charged yet):** `src/lib/lob-pricing.ts` — 90-day trial, then $250/mo platform + $100/mo Market Intel.
- **DB:** every post/book still writes/updates `LaneRateObservation` (and static `data/market-benchmarks.json` remains).
- **Admin UI:** `/admin/marketplace-intel` — top lanes, active shippers/carriers, thin lanes (ADMIN only ops targeting).
- **CLI:** `npm run report:marketplace-intel` (optional `DAYS=30`) for JSON export used in targeting.

---

## How a new chat should use this

Agents in this repo **must** read `AGENTS.md` and this file at the start of a conversation (see `.cursor/rules/lob-core.mdc`). Preferred first user message:

```
Read AGENTS.md and docs/STATUS.md.
Task: [one sentence — what + where]
Do not change: [auth / schema / unrelated files]
```

If this file disagrees with the code, **the code and `git status` win**. Then update this file.
