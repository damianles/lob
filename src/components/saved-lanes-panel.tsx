"use client";

import { useEffect, useMemo, useState } from "react";

import type { CurrentFormSnapshot } from "@/components/load-templates-panel";
import type { LumberSpec } from "@/lib/lumber-spec";

/**
 * Saved lanes for shippers — address-only by default, optional products via LoadTemplate API.
 * Dates are never saved; they are always entered per shipment.
 */

export type SavedLane = {
  id: string;
  label: string | null;
  originCity: string;
  originState: string;
  originZip: string;
  originAddress: string | null;
  originPhone: string | null;
  originCompanyName?: string | null;
  destinationCity: string;
  destinationState: string;
  destinationZip: string;
  destinationAddress: string | null;
  destinationPhone: string | null;
  destinationCompanyName?: string | null;
  useCount: number;
  lastUsedAt: string | null;
  createdAt: string;
};

export type LaneOnlySnapshot = {
  originCity: string;
  originState: string;
  originZip: string;
  originAddress?: string;
  originPhone?: string;
  originCompanyName?: string;
  destinationCity: string;
  destinationState: string;
  destinationZip: string;
  destinationAddress?: string;
  destinationPhone?: string;
  destinationCompanyName?: string;
};

export const LANE_REQUIRED_KEYS = [
  "originCity",
  "originState",
  "originZip",
  "destinationCity",
  "destinationState",
  "destinationZip",
] as const;

export type LaneRequiredKey = (typeof LANE_REQUIRED_KEYS)[number];

type Props = {
  onPick: (l: SavedLane) => void;
  getCurrentLane: () => LaneOnlySnapshot;
  /**
   * When provided (form footer), shipper can also save products/equipment/rate
   * as a LoadTemplate — still never saves dates.
   */
  getProductSnapshot?: () => CurrentFormSnapshot;
  /** Highlight missing city/state/zip fields on the post form. */
  onIncompleteLane?: (missing: LaneRequiredKey[]) => void;
  variant?: "full" | "picker" | "save-only";
};

function laneSummary(l: SavedLane): string {
  return `${l.originCity}, ${l.originState} → ${l.destinationCity}, ${l.destinationState}`;
}

export function missingLaneRequiredFields(s: LaneOnlySnapshot): LaneRequiredKey[] {
  return LANE_REQUIRED_KEYS.filter((k) => !String(s[k] ?? "").trim());
}

function laneIsComplete(s: LaneOnlySnapshot): boolean {
  return missingLaneRequiredFields(s).length === 0;
}

function hasAnyLumberSpec(spec: LumberSpec): boolean {
  return Object.values(spec).some((v) => {
    if (v === undefined || v === null || v === "") return false;
    if (Array.isArray(v)) return v.length > 0;
    return true;
  });
}

export function SavedLanesPanel({
  onPick,
  getCurrentLane,
  getProductSnapshot,
  onIncompleteLane,
  variant = "full",
}: Props) {
  const [list, setList] = useState<SavedLane[]>([]);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState("");
  const [showSave, setShowSave] = useState(variant === "save-only");
  const [name, setName] = useState("");
  const [includeProducts, setIncludeProducts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [msgTone, setMsgTone] = useState<"ok" | "error">("ok");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const r = await fetch("/api/lanes");
        if (!r.ok) return;
        const j = await r.json();
        if (!cancelled) setList(Array.isArray(j.data) ? j.data : []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function refresh() {
    void (async () => {
      const r = await fetch("/api/lanes");
      if (r.ok) {
        const j = await r.json();
        setList(j.data ?? []);
      }
    })();
  }

  function applyPicked() {
    const lane = list.find((x) => x.id === picked);
    if (!lane) return;
    onPick(lane);
    setMsg(`Loaded "${lane.label ?? laneSummary(lane)}".`);
    void fetch(`/api/lanes/${lane.id}/used`, { method: "POST" }).catch(() => {});
  }

  async function onSaveCurrent() {
    const snap = getCurrentLane();
    const missing = missingLaneRequiredFields(snap);
    if (missing.length > 0) {
      setMsgTone("error");
      setMsg("Fill origin + destination city, state, and zip before saving.");
      onIncompleteLane?.(missing);
      return;
    }
    setSaving(true);
    setMsg(null);
    setMsgTone("ok");
    onIncompleteLane?.([]);
    try {
      const includeCompany = Boolean(
        snap.originCompanyName?.trim() || snap.destinationCompanyName?.trim(),
      );
      const r = await fetch("/api/lanes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: name.trim() || undefined,
          originCity: snap.originCity,
          originState: snap.originState,
          originZip: snap.originZip,
          originAddress: snap.originAddress?.trim() || undefined,
          originPhone: snap.originPhone?.trim() || undefined,
          originCompanyName: includeCompany ? snap.originCompanyName?.trim() || null : null,
          destinationCity: snap.destinationCity,
          destinationState: snap.destinationState,
          destinationZip: snap.destinationZip,
          destinationAddress: snap.destinationAddress?.trim() || undefined,
          destinationPhone: snap.destinationPhone?.trim() || undefined,
          destinationCompanyName: includeCompany ? snap.destinationCompanyName?.trim() || null : null,
          includeCompany,
        }),
      });
      const j = await r.json();
      if (!r.ok) {
        setMsgTone("error");
        setMsg(typeof j.error === "string" ? j.error : "Save failed.");
        return;
      }

      let productNote = "";
      if (includeProducts && getProductSnapshot) {
        const p = getProductSnapshot();
        const productName = name.trim() || `${snap.originCity} → ${snap.destinationCity}`;
        const tr = await fetch("/api/templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: productName,
            originCity: p.originCity || undefined,
            originState: p.originState || undefined,
            originZip: p.originZip || undefined,
            destinationCity: p.destinationCity || undefined,
            destinationState: p.destinationState || undefined,
            destinationZip: p.destinationZip || undefined,
            equipmentType: p.equipmentType || undefined,
            weightLbs:
              p.weightLbs && Number.isFinite(Number(p.weightLbs)) ? Number(p.weightLbs) : undefined,
            isRush: p.isRush,
            isPrivate: p.isPrivate,
            defaultRateUsd:
              p.rateUsd && Number.isFinite(Number(p.rateUsd)) ? Number(p.rateUsd) : undefined,
            defaultCurrency: p.currency,
            notes: p.notes || undefined,
            lumberSpec: hasAnyLumberSpec(p.lumber) ? p.lumber : undefined,
          }),
        });
        const tj = await tr.json().catch(() => ({}));
        productNote = tr.ok
          ? " Products/equipment also saved (dates never saved)."
          : ` Lane saved, but products failed: ${typeof tj.error === "string" ? tj.error : "error"}.`;
      }

      setName("");
      setShowSave(variant === "save-only");
      setIncludeProducts(false);
      setMsgTone("ok");
      setMsg(
        (j.deduped ? "Updated existing saved lane." : "Saved lane.") + productNote,
      );
      refresh();
    } finally {
      setSaving(false);
    }
  }

  async function onDeletePicked() {
    if (!picked) return;
    const lane = list.find((x) => x.id === picked);
    if (!lane) return;
    if (!confirm(`Delete saved lane "${lane.label ?? laneSummary(lane)}"?`)) return;
    const r = await fetch(`/api/lanes/${lane.id}`, { method: "DELETE" });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setMsg(j.error ?? "Delete failed.");
      return;
    }
    setPicked("");
    setMsg(`Deleted "${lane.label ?? laneSummary(lane)}".`);
    refresh();
  }

  const pickedDetails = useMemo(() => {
    const l = list.find((x) => x.id === picked);
    if (!l) return null;
    const bits: string[] = [];
    if (l.originCompanyName) bits.push(`PU co: ${l.originCompanyName}`);
    if (l.originAddress) bits.push(`PU: ${l.originAddress}`);
    if (l.destinationCompanyName) bits.push(`DEL co: ${l.destinationCompanyName}`);
    if (l.destinationAddress) bits.push(`DEL: ${l.destinationAddress}`);
    if (l.useCount > 0) bits.push(`${l.useCount}× used`);
    return bits.join(" · ");
  }, [list, picked]);

  const saveControls = (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {msg && (
        <p className={`w-full text-[11px] ${msgTone === "error" ? "font-medium text-red-700" : "text-emerald-800"}`}>
          {msg}
        </p>
      )}
      {!showSave ? (
        <button
          type="button"
          onClick={() => setShowSave(true)}
          className={
            variant === "save-only"
              ? "rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
              : "rounded-md border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          }
        >
          + Save current lane
        </button>
      ) : (
        <>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Optional label (e.g. PG → Boise)"
            className="min-w-[12rem] flex-1 rounded border border-emerald-300 px-2 py-1.5 text-sm"
          />
          {getProductSnapshot ? (
            <label className="flex items-center gap-1.5 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={includeProducts}
                onChange={(e) => setIncludeProducts(e.target.checked)}
              />
              Also save products
            </label>
          ) : null}
          <button
            type="button"
            onClick={onSaveCurrent}
            disabled={saving}
            className="rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save lane"}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSave(false);
              setName("");
              setIncludeProducts(false);
              setMsg(null);
              setMsgTone("ok");
              onIncompleteLane?.([]);
            }}
            className="rounded border border-stone-300 px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
          <p className="w-full text-[11px] text-zinc-500">
            Saves addresses only by default. Dates are never saved — enter them each post.
          </p>
        </>
      )}
    </div>
  );

  if (variant === "save-only") {
    return <div className="flex flex-wrap items-center gap-2">{saveControls}</div>;
  }

  if (variant === "picker") {
    return (
      <section className="rounded border border-emerald-200 bg-white/90 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-emerald-900">Saved lanes</h4>
          <p className="text-[11px] text-zinc-500">
            Address only — products, dates, and price stay blank until you enter them.
          </p>
        </div>
        {msg && (
          <p className={`mt-2 text-[11px] ${msgTone === "error" ? "font-medium text-red-700" : "text-emerald-800"}`}>
            {msg}
          </p>
        )}
        <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
          <select
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
            className="rounded border border-emerald-300 px-2 py-2 text-sm"
            disabled={loading}
          >
            <option value="">
              {loading ? "Loading lanes…" : list.length ? "Pick a saved lane…" : "No saved lanes yet"}
            </option>
            {list.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label ? `${l.label} — ${laneSummary(l)}` : laneSummary(l)}
                {l.useCount > 0 ? ` (${l.useCount}×)` : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={applyPicked}
            disabled={!picked}
            className="rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Use lane
          </button>
          <button
            type="button"
            onClick={onDeletePicked}
            disabled={!picked}
            className="rounded border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Delete
          </button>
        </div>
        {pickedDetails && <p className="mt-1 text-[11px] text-zinc-500">{pickedDetails}</p>}
        <p className="mt-2 text-[11px] text-zinc-500">
          To save a new lane, fill the post form first, then use Save current lane next to Publish.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded border border-emerald-200 bg-white/90 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-emerald-900">Saved lanes</h4>
        <p className="text-[11px] text-zinc-500">
          Pick a lane → only fills the addresses. You enter products, dates, and price fresh each time.
        </p>
      </div>
      {msg && !showSave && (
        <p className={`mt-2 text-[11px] ${msgTone === "error" ? "font-medium text-red-700" : "text-emerald-800"}`}>
          {msg}
        </p>
      )}

      <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
        <select
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
          className="rounded border border-emerald-300 px-2 py-2 text-sm"
          disabled={loading}
        >
          <option value="">
            {loading ? "Loading lanes…" : list.length ? "Pick a saved lane…" : "No saved lanes yet"}
          </option>
          {list.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label ? `${l.label} — ${laneSummary(l)}` : laneSummary(l)}
              {l.useCount > 0 ? ` (${l.useCount}×)` : ""}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={applyPicked}
          disabled={!picked}
          className="rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Use lane
        </button>
        <button
          type="button"
          onClick={onDeletePicked}
          disabled={!picked}
          className="rounded border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Delete
        </button>
      </div>
      {pickedDetails && <p className="mt-1 text-[11px] text-zinc-500">{pickedDetails}</p>}
      {saveControls}
    </section>
  );
}
