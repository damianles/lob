"use client";

import { useState } from "react";

import { PlaceAutocomplete } from "@/components/place-autocomplete";
import type { AnalyticsPeriod } from "@/lib/analytics";
import { LUMBER_EQUIPMENT, equipmentLabel } from "@/lib/lumber-equipment";
import { regionCodeForLob } from "@/lib/place-helpers";

type Props = {
  defaultPeriod: AnalyticsPeriod;
  defaultQuickLane: string;
  defaultOriginCity: string;
  defaultOriginState: string;
  defaultDestinationCity: string;
  defaultDestinationState: string;
  defaultEquipmentType: string;
  laneOptions: string[];
};

export function InsightsLanesFilterForm({
  defaultPeriod,
  defaultQuickLane,
  defaultOriginCity,
  defaultOriginState,
  defaultDestinationCity,
  defaultDestinationState,
  defaultEquipmentType,
  laneOptions,
}: Props) {
  const [originCity, setOriginCity] = useState(defaultOriginCity);
  const [originState, setOriginState] = useState(defaultOriginState);
  const [destCity, setDestCity] = useState(defaultDestinationCity);
  const [destState, setDestState] = useState(defaultDestinationState);
  const [quickLane, setQuickLane] = useState(defaultQuickLane);
  const [equipmentType, setEquipmentType] = useState(defaultEquipmentType);

  return (
    <form method="get" action="/insights/lanes" className="mt-5 rounded-lg border bg-white p-4">
      <p className="mb-3 text-xs text-zinc-500">
        Search a city pair and equipment for Market Intel rates. Example:{" "}
        <code className="rounded bg-zinc-100 px-1">Fort McMurray, AB -&gt; Edmonton, AB</code>
      </p>
      <input type="hidden" name="period" value={defaultPeriod} />
      <div className="grid gap-3 md:grid-cols-3">
        <label className="md:col-span-3 block text-xs font-medium text-zinc-700">
          Equipment
          <select
            name="equipmentType"
            value={equipmentType}
            onChange={(e) => setEquipmentType(e.target.value)}
            className="mt-1 w-full rounded border px-3 py-2 text-sm"
          >
            {LUMBER_EQUIPMENT.map((e) => (
              <option key={e.code} value={e.code}>
                {equipmentLabel(e.code)}
              </option>
            ))}
            <option value="*">Any equipment</option>
          </select>
        </label>

        <input
          list="lane-options"
          name="quickLane"
          value={quickLane}
          onChange={(e) => setQuickLane(e.target.value)}
          className="rounded border px-3 py-2 text-sm md:col-span-3"
          placeholder="Fort McMurray, AB -> Edmonton, AB"
        />
        <datalist id="lane-options">
          {laneOptions.map((lane) => (
            <option value={lane} key={lane} />
          ))}
        </datalist>

        <div className="md:col-span-3">
          <PlaceAutocomplete
            mode="geocode"
            label="Search origin (Places)"
            placeholder="City, postal, or address…"
            onResolved={(p) => {
              if (p.city) setOriginCity(p.city);
              if (p.state) setOriginState(regionCodeForLob(p));
            }}
          />
        </div>
        <input
          name="originCity"
          value={originCity}
          onChange={(e) => setOriginCity(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
          placeholder="Origin city"
        />
        <input
          name="originState"
          value={originState}
          onChange={(e) => setOriginState(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
          placeholder="Origin state (WA)"
        />
        <div className="hidden sm:block" aria-hidden />
        <div className="md:col-span-3">
          <PlaceAutocomplete
            mode="geocode"
            label="Search destination (Places)"
            placeholder="City, postal, or address…"
            onResolved={(p) => {
              if (p.city) setDestCity(p.city);
              if (p.state) setDestState(regionCodeForLob(p));
            }}
          />
        </div>
        <input
          name="destinationCity"
          value={destCity}
          onChange={(e) => setDestCity(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
          placeholder="Destination city"
        />
        <input
          name="destinationState"
          value={destState}
          onChange={(e) => setDestState(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
          placeholder="Destination state (ID)"
        />
      </div>
      <button
        type="submit"
        className="mt-3 rounded-md bg-lob-navy px-4 py-2 text-sm font-semibold text-white hover:bg-lob-navy-hover"
      >
        Update report
      </button>
    </form>
  );
}
