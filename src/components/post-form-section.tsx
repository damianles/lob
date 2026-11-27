"use client";

import type { ReactNode } from "react";

type Props = {
  id: string;
  title: string;
  /** When false, always expanded (no toggle chrome). */
  collapsible?: boolean;
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional one-line summary when collapsed. */
  summary?: string;
  children: ReactNode;
  className?: string;
  tone?: "default" | "warn";
};

/**
 * Post-load section shell — flat always-open, or accordion with chevron.
 */
export function PostFormSection({
  id,
  title,
  collapsible = true,
  open,
  onOpenChange,
  summary,
  children,
  className = "",
  tone = "default",
}: Props) {
  const border =
    tone === "warn"
      ? "border-amber-200 bg-amber-50/80"
      : "border-stone-200 bg-white";

  if (!collapsible) {
    return (
      <section id={id} className={`rounded-xl border ${border} p-3 sm:p-4 ${className}`}>
        <h4 className={`text-xs font-bold uppercase tracking-wide ${tone === "warn" ? "text-amber-900" : "text-stone-800"}`}>
          {title}
        </h4>
        <div className="mt-3">{children}</div>
      </section>
    );
  }

  return (
    <section id={id} className={`rounded-xl border ${border} ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => onOpenChange?.(!open)}
        className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left sm:px-4"
      >
        <span className="min-w-0">
          <span className={`block text-xs font-bold uppercase tracking-wide ${tone === "warn" ? "text-amber-900" : "text-stone-800"}`}>
            {title}
          </span>
          {!open && summary ? (
            <span className="mt-0.5 block truncate text-xs text-stone-500">{summary}</span>
          ) : null}
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-stone-500 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {open ? (
        <div id={`${id}-body`} className="border-t border-stone-100 px-3 pb-3 pt-3 sm:px-4 sm:pb-4">
          {children}
        </div>
      ) : null}
    </section>
  );
}
