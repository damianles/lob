"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { DocumentUploadField } from "@/components/document-upload-field";
import type { CreditFileView } from "@/lib/credit-file-shared";

export type InsuranceAttention = "missing" | "expired" | "expiring" | null;

function parseUsd(raw: string): number | null {
  const n = Number(raw.replace(/[,$]/g, "").trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export function CreditFileForm({
  showInsurance,
  insuranceAttention = null,
}: {
  showInsurance: boolean;
  /** When set, insurance block + Update Insurance button are emphasized. */
  insuranceAttention?: InsuranceAttention;
}) {
  const [w9Url, setW9Url] = useState("");
  const [businessRegistrationUrl, setBusinessRegistrationUrl] = useState("");
  const [creditReferenceUrl, setCreditReferenceUrl] = useState("");
  const [insuranceUrl, setInsuranceUrl] = useState("");
  const [insuranceExpiresAt, setInsuranceExpiresAt] = useState("");
  const [insuranceCargoCoverageUsd, setInsuranceCargoCoverageUsd] = useState("");
  const [insuranceAutoLiabilityCoverageUsd, setInsuranceAutoLiabilityCoverageUsd] = useState("");
  const [file, setFile] = useState<CreditFileView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [insurancePending, setInsurancePending] = useState(false);
  const router = useRouter();

  const needsInsuranceAction = insuranceAttention === "missing" || insuranceAttention === "expired";
  const warnInsurance = insuranceAttention === "expiring";

  useEffect(() => {
    void fetch("/api/companies/me/credit-file")
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { data?: CreditFileView } | null) => {
        if (body?.data) setFile(body.data);
      })
      .catch(() => undefined);
  }, []);

  async function save() {
    setPending(true);
    setMessage(null);
    const res = await fetch("/api/companies/me/credit-file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        w9Url: w9Url.trim() || undefined,
        businessRegistrationUrl: businessRegistrationUrl.trim() || undefined,
        creditReferenceUrl: creditReferenceUrl.trim(),
        ...(showInsurance
          ? {
              insuranceUrl: insuranceUrl.trim(),
              insuranceExpiresAt: insuranceExpiresAt
                ? new Date(`${insuranceExpiresAt}T12:00:00.000Z`).toISOString()
                : undefined,
              insuranceCargoCoverageUsd: Number(insuranceCargoCoverageUsd.replace(/[,$]/g, "")) || undefined,
              insuranceAutoLiabilityCoverageUsd:
                Number(insuranceAutoLiabilityCoverageUsd.replace(/[,$]/g, "")) || undefined,
            }
          : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) {
      setMessage(typeof data.error === "string" ? data.error : "Could not save the credit file.");
      return;
    }
    setFile(data.data ?? null);
    setMessage("Credit file saved. After a booking, the other company may view these documents.");
  }

  async function updateInsuranceOnly() {
    setInsurancePending(true);
    setMessage(null);
    const cargo = parseUsd(insuranceCargoCoverageUsd);
    const auto = parseUsd(insuranceAutoLiabilityCoverageUsd);
    if (!insuranceUrl.trim()) {
      setMessage("Add a certificate of insurance file or https link.");
      setInsurancePending(false);
      return;
    }
    if (!insuranceExpiresAt) {
      setMessage("Insurance expiry date is required.");
      setInsurancePending(false);
      return;
    }
    if (!cargo || !auto) {
      setMessage("Enter cargo and auto liability coverage amounts in USD.");
      setInsurancePending(false);
      return;
    }

    const res = await fetch("/api/carriers/me/insurance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileUrl: insuranceUrl.trim(),
        expiresAt: new Date(`${insuranceExpiresAt}T12:00:00.000Z`).toISOString(),
        cargoCoverageUsd: cargo,
        autoLiabilityCoverageUsd: auto,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setInsurancePending(false);
    if (!res.ok) {
      setMessage(
        typeof data.error === "string"
          ? data.error
          : data.error
            ? JSON.stringify(data.error)
            : "Could not update insurance.",
      );
      return;
    }

    setMessage("Insurance updated. Mills see these limits on your scorecard after booking. LOB will re-confirm the COI.");
    setInsuranceUrl("");
    setInsuranceExpiresAt("");
    setInsuranceCargoCoverageUsd("");
    setInsuranceAutoLiabilityCoverageUsd("");
    const refreshed = await fetch("/api/companies/me/credit-file")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (refreshed?.data) setFile(refreshed.data);
    router.refresh();
  }

  const insurancePanelClass = needsInsuranceAction
    ? "rounded-lg border-2 border-rose-400 bg-rose-50/80 p-3 ring-2 ring-rose-200"
    : warnInsurance
      ? "rounded-lg border-2 border-amber-400 bg-amber-50/80 p-3 ring-2 ring-amber-200"
      : "rounded-lg border border-stone-200 bg-stone-50/50 p-3";

  const updateBtnClass = needsInsuranceAction
    ? "rounded-lg bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-800 disabled:opacity-60"
    : warnInsurance
      ? "rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-800 disabled:opacity-60"
      : "rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-stone-50 disabled:opacity-60";

  return (
    <section id="credit-file" className="mt-6 rounded-lg border bg-white p-4">
      <h2 className="text-lg font-semibold">Credit file</h2>
      <p className="mt-1 text-sm text-zinc-600">
        Prefer PDF/image upload. Credit reference may use a factoring-portal link.
        {showInsurance
          ? " Include your certificate of insurance here. Use Update insurance when only the COI changes."
          : ""}
      </p>
      {file?.documents.length ? (
        <ul className="mt-3 space-y-1 text-sm">
          {file.documents.map((doc) => (
            <li key={doc.id}>
              <a
                href={doc.fileUrl}
                className="font-medium text-lob-navy underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {doc.label}
                {doc.expiresAt ? ` (exp ${doc.expiresAt.slice(0, 10)})` : ""}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-zinc-500">Nothing filed yet.</p>
      )}
      <div className="mt-3 space-y-3">
        <DocumentUploadField label="W-9" kind="W9" value={w9Url} onChange={setW9Url} />
        <DocumentUploadField
          label="Business registration / tax form (CA)"
          kind="BUSINESS_REGISTRATION"
          value={businessRegistrationUrl}
          onChange={setBusinessRegistrationUrl}
          helpText="Canadian BN registration, GST/HST, or provincial business registration."
        />
        <DocumentUploadField
          label="Credit reference"
          kind="CREDIT_REFERENCE"
          value={creditReferenceUrl}
          onChange={setCreditReferenceUrl}
          acceptExternalLink
          helpText="Trade reference letter, factoring approval page, or bank/credit application PDF."
        />
        {showInsurance ? (
          <div id="update-insurance" className={insurancePanelClass}>
            {needsInsuranceAction ? (
              <p className="mb-2 text-sm font-semibold text-rose-950">
                {insuranceAttention === "expired"
                  ? "Your COI is expired. Update insurance below to book again."
                  : "Insurance is missing. Add your COI below, then click Update insurance."}
              </p>
            ) : warnInsurance ? (
              <p className="mb-2 text-sm font-semibold text-amber-950">
                Insurance expires soon. Update insurance now so booking is not interrupted.
              </p>
            ) : (
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
                Certificate of insurance
              </p>
            )}
            <div className="space-y-3">
              <DocumentUploadField
                label="Certificate of insurance"
                kind="INSURANCE"
                value={insuranceUrl}
                onChange={setInsuranceUrl}
                helpText="Should show auto liability and cargo. Add certificate holder if your broker requires it."
              />
              <label className="block text-xs font-medium text-zinc-600">
                Insurance expiry
                <input
                  className="mt-1 w-full rounded border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
                  type="date"
                  value={insuranceExpiresAt}
                  onChange={(e) => setInsuranceExpiresAt(e.target.value)}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-zinc-600">
                  Cargo coverage (USD)
                  <input
                    className="mt-1 w-full rounded border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
                    inputMode="numeric"
                    placeholder="100000"
                    value={insuranceCargoCoverageUsd}
                    onChange={(e) => setInsuranceCargoCoverageUsd(e.target.value)}
                  />
                </label>
                <label className="block text-xs font-medium text-zinc-600">
                  Auto liability (USD)
                  <input
                    className="mt-1 w-full rounded border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
                    inputMode="numeric"
                    placeholder="1000000"
                    value={insuranceAutoLiabilityCoverageUsd}
                    onChange={(e) => setInsuranceAutoLiabilityCoverageUsd(e.target.value)}
                  />
                </label>
              </div>
              <button
                className={updateBtnClass}
                type="button"
                disabled={insurancePending || pending}
                onClick={() => void updateInsuranceOnly()}
              >
                {insurancePending ? "Updating…" : "Update insurance"}
              </button>
              <p className="text-[11px] text-zinc-500">
                Use this when only the COI changed. It does not replace your W-9 or credit reference.
              </p>
            </div>
          </div>
        ) : null}
        <button
          className="rounded bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-60"
          type="button"
          disabled={pending || insurancePending}
          onClick={() => void save()}
        >
          {pending ? "Saving…" : "Save credit file"}
        </button>
      </div>
      {message ? <p className="mt-3 text-sm text-zinc-700">{message}</p> : null}
    </section>
  );
}
