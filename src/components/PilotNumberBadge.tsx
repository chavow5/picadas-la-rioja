import React from "react";
import type { Discipline } from "@/types/racing";

interface PilotNumberBadgeProps {
  number: string;
  discipline: Discipline;
  size?: "sm" | "md" | "lg" | "xl";
  winner?: boolean;
  muted?: boolean;
}

export function PilotNumberBadge({
  number,
  discipline,
  size = "md",
  winner = false,
  muted = false,
}: PilotNumberBadgeProps) {
  const sizeClasses = {
    sm: "min-w-[2.2rem] h-7 px-1.5 text-sm rounded-md",
    md: "min-w-[2.75rem] h-8 px-2 text-base rounded-lg",
    lg: "min-w-[3.4rem] h-10 px-2.5 text-xl rounded-lg",
    xl: "min-w-[4.5rem] h-14 px-3 text-3xl rounded-xl",
  }[size];

  let colorClasses =
    discipline === "motos"
      ? "bg-amber-50 text-amber-800 border-amber-300"
      : "bg-red-50 text-red-700 border-red-200";

  if (winner) {
    colorClasses = "bg-emerald-600 text-white border-emerald-700 shadow-xs";
  } else if (muted) {
    colorClasses = "bg-slate-100 text-slate-400 border-slate-200";
  }

  return (
    <span
      className={`font-display font-extrabold italic inline-flex items-center justify-center border tracking-wide shrink-0 tabular-nums ${sizeClasses} ${colorClasses}`}
    >
      #{number}
    </span>
  );
}
