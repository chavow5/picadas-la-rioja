import React from "react";

interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      {/* Checkered Flag Emblem */}
      <div
        className={`relative flex items-center justify-center rounded-xl bg-red-600 text-white shadow-sm shadow-red-600/20 shrink-0 ${
          compact ? "h-9 w-9" : "h-11 w-11"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={compact ? "h-5 w-5" : "h-6 w-6"}
          aria-hidden="true"
        >
          <path
            d="M4 21V4M4 4h14l-2.5 5L18 14H4"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="6" y="6" width="3" height="3" fill="currentColor" />
          <rect x="12" y="6" width="3" height="3" fill="currentColor" />
          <rect x="9" y="9" width="3" height="3" fill="currentColor" />
        </svg>
      </div>

      {/* Wordmark inspired by Picadas La Rioja poster, tailored for crisp Light Mode */}
      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold italic uppercase tracking-tight text-slate-900 ${
            compact ? "text-2xl" : "text-3xl"
          }`}
        >
          Picadas
        </span>
        <div className="flex items-center gap-1.5 -mt-0.5">
          <div className="flex flex-col gap-[2px] w-9">
            <span className="h-[2px] w-full bg-red-600 rounded-full" />
            <span className="h-[2px] w-4/5 bg-red-500/80 rounded-full" />
            <span className="h-[2px] w-3/5 bg-red-400/70 rounded-full" />
          </div>
          <span
            className={`font-display font-bold italic tracking-wide text-red-600 uppercase ${
              compact ? "text-xs" : "text-sm"
            }`}
          >
            La Rioja
          </span>
        </div>
      </div>
    </div>
  );
}
