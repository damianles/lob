"use client";

import { useEffect, useState } from "react";

export type SaveLaneDraft = {
  label: string;
  originCity: string;
  originState: string;
  originZip: string;
  originAddress: string;
  originPhone: string;
  originCompanyName: string;
  destinationCity: string;
  destinationState: string;
  destinationZip: string;
  destinationAddress: string;
  destinationPhone: string;
  destinationCompanyName: string;
};

type Props = {
  open: boolean;
  initial: SaveLaneDraft;
  onSkip: () => void;
  onSaved: () => void;
};

/**
 * Shown after a successful publish — optional save of the posted route.
 * Lane only clears company names; Lane + Company keeps editable company fields.
 */
export function SaveLaneAfterPostModal({ open, initial, onSkip, onSaved }: Props) {
  const [draft, setDraft] = useState<SaveLaneDraft>(initial);
  const [mode, setMode] = useState<"lane" | "lane_company">("lane");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(initial);
    setMode(initial.originCompanyName.trim() || initial.destinationCompanyName.trim() ? "lane_company" : "lane");
    setErr(null);
    setBusy(false);
    // Reset only when the dialog opens; parent passes a fresh draft each publish.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  function patch(p: Partial<SaveLaneDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }

  async function confirm() {
    setErr(null);
    if (
      !draft.originCity.trim() ||
      !draft.originState.trim() ||
      !draft.originZip.trim() ||
      !draft.destinationCity.trim() ||
      !draft.destinationState.trim() ||
      !draft.destinationZip.trim()
    ) {
      setErr("Origin and destination city, state, and zip are required to save a lane.");
      return;
    }
    setBusy(true);
    try {
      const includeCompany = mode === "lane_company";
      const res = await fetch("/api/lanes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: draft.label.trim() || undefined,
          originCity: draft.originCity.trim(),
          originState: draft.originState.trim(),
          originZip: draft.originZip.trim(),
          originAddress: draft.originAddress.trim() || null,
          originPhone: draft.originPhone.trim() || null,
          originCompanyName: includeCompany ? draft.originCompanyName.trim() || null : null,
          destinationCity: draft.destinationCity.trim(),
          destinationState: draft.destinationState.trim(),
          destinationZip: draft.destinationZip.trim(),
          destinationAddress: draft.destinationAddress.trim() || null,
          destinationPhone: draft.destinationPhone.trim() || null,
          destinationCompanyName: includeCompany ? draft.destinationCompanyName.trim() || null : null,
          includeCompany,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof j.error === "string" ? j.error : "Could not save lane.");
        return;
      }
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  const field =
    "mt-0.5 w-full rounded border border-stone-300 px-2 py-1.5 text-sm text-stone-900 placeholder:text-stone-400";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 p-3 sm:items-center" role="dialog" aria-modal aria-labelledby="save-lane-title">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl">
        <h2 id="save-lane-title" className="text-lg font-semibold text-zinc-900">
          Save this lane?
        </h2>
        <p className="mt-1 text-sm text-zinc-600">
          Order numbers are not saved. You can store the route only, or the route plus company names for next time.
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode("lane")}
            className={`rounded-xl border px-3 py-3 text-left text-sm ${
              mode === "lane"
                ? "border-lob-navy bg-lob-navy/[0.06] ring-1 ring-lob-navy/20"
                : "border-stone-200 hover:border-stone-300"
            }`}
          >
            <span className="font-semibold text-stone-900">Save Lane</span>
            <span className="mt-0.5 block text-xs text-stone-500">City, state, zip, street, phone</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("lane_company")}
            className={`rounded-xl border px-3 py-3 text-left text-sm ${
              mode === "lane_company"
                ? "border-lob-navy bg-lob-navy/[0.06] ring-1 ring-lob-navy/20"
                : "border-stone-200 hover:border-stone-300"
            }`}
          >
            <span className="font-semibold text-stone-900">Save Lane and Company</span>
            <span className="mt-0.5 block text-xs text-stone-500">Includes pickup and delivery company names</span>
          </button>
        </div>

        <div className="mt-4 space-y-3 rounded-xl border border-stone-100 bg-stone-50/80 p-3">
          <label className="block text-xs font-medium text-zinc-600">
            Label (optional)
            <input
              className={field}
              value={draft.label}
              onChange={(e) => patch({ label: e.target.value })}
              placeholder="e.g. PG Mill → Boise yard"
            />
          </label>

          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Pickup</p>
          {mode === "lane_company" ? (
            <label className="block text-xs font-medium text-zinc-600">
              Company
              <input
                className={field}
                value={draft.originCompanyName}
                onChange={(e) => patch({ originCompanyName: e.target.value })}
                placeholder="Mill / yard / shipper site"
              />
            </label>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block text-xs font-medium text-zinc-600">
              City
              <input className={field} value={draft.originCity} onChange={(e) => patch({ originCity: e.target.value })} />
            </label>
            <label className="block text-xs font-medium text-zinc-600">
              State
              <input className={field} maxLength={2} value={draft.originState} onChange={(e) => patch({ originState: e.target.value })} />
            </label>
            <label className="block text-xs font-medium text-zinc-600">
              Zip
              <input className={field} value={draft.originZip} onChange={(e) => patch({ originZip: e.target.value })} />
            </label>
          </div>
          <label className="block text-xs font-medium text-zinc-600">
            Street
            <input className={field} value={draft.originAddress} onChange={(e) => patch({ originAddress: e.target.value })} />
          </label>
          <label className="block text-xs font-medium text-zinc-600">
            Phone
            <input className={field} value={draft.originPhone} onChange={(e) => patch({ originPhone: e.target.value })} />
          </label>

          <p className="pt-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">Delivery</p>
          {mode === "lane_company" ? (
            <label className="block text-xs font-medium text-zinc-600">
              Company
              <input
                className={field}
                value={draft.destinationCompanyName}
                onChange={(e) => patch({ destinationCompanyName: e.target.value })}
                placeholder="Customer / receiver / yard"
              />
            </label>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block text-xs font-medium text-zinc-600">
              City
              <input className={field} value={draft.destinationCity} onChange={(e) => patch({ destinationCity: e.target.value })} />
            </label>
            <label className="block text-xs font-medium text-zinc-600">
              State
              <input className={field} maxLength={2} value={draft.destinationState} onChange={(e) => patch({ destinationState: e.target.value })} />
            </label>
            <label className="block text-xs font-medium text-zinc-600">
              Zip
              <input className={field} value={draft.destinationZip} onChange={(e) => patch({ destinationZip: e.target.value })} />
            </label>
          </div>
          <label className="block text-xs font-medium text-zinc-600">
            Street
            <input className={field} value={draft.destinationAddress} onChange={(e) => patch({ destinationAddress: e.target.value })} />
          </label>
          <label className="block text-xs font-medium text-zinc-600">
            Phone
            <input className={field} value={draft.destinationPhone} onChange={(e) => patch({ destinationPhone: e.target.value })} />
          </label>
        </div>

        {err ? <p className="mt-3 text-sm text-red-700">{err}</p> : null}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className="rounded-lg bg-lob-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-lob-navy-hover disabled:opacity-50"
          >
            {busy ? "Saving…" : "Confirm save"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSkip}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}
