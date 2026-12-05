import React from "react";
import { Trash2 } from "lucide-react";
import type { FreeRun, FreeRunLane } from "@/types/racing";
import { PilotNumberBadge } from "@/components/PilotNumberBadge";

interface FreeRunCardProps {
  run: FreeRun;
  isNewest?: boolean;
  tvMode?: boolean;
  onDelete?: (run: FreeRun) => void;
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}

export function FreeRunCard({
  run,
  isNewest = false,
  tvMode = false,
  onDelete,
}: FreeRunCardProps) {
  const clock = formatClock(run.createdAt);
  const isSolo = !run.lane2;

  const renderLane = (laneNum: 1 | 2, lane: FreeRunLane) => {
    const won = run.winnerLane === laneNum;
    const lost = run.winnerLane !== null && run.winnerLane !== undefined && !won;

    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 ${
          won
            ? "bg-emerald-50 border border-emerald-200/90"
            : lane.foul
              ? "bg-orange-50/70 border border-orange-200/70"
              : lane.dnf
                ? "bg-amber-50/70 border border-amber-200/70"
                : "bg-slate-50/80 border border-slate-100"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
            C{laneNum}
          </span>
          <PilotNumberBadge
            number={lane.number}
            discipline={run.discipline}
            size={tvMode ? "md" : "sm"}
            winner={won}
            muted={lost}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <p
                className={`truncate font-bold leading-tight ${
                  tvMode ? "text-base" : "text-sm"
                } ${
                  won
                    ? "text-emerald-950"
                    : lost
                      ? "text-slate-500"
                      : "text-slate-900"
                }`}
              >
                {lane.name}
              </p>
              {lane.categoryName && (
                <span className="hidden sm:inline rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                  {lane.categoryName}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-slate-500">
              {lane.vehicle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {lane.time && !lane.dnf && (
            <span
              className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded ${
                won
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {lane.time}
            </span>
          )}
          {won && (
            <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
              GANÓ
            </span>
          )}
          {lane.foul && (
            <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
              ROJO
            </span>
          )}
          {lane.dnf && (
            <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
              DNF
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`rounded-xl border p-3 transition-all ${
        isNewest
          ? "border-amber-300 bg-gradient-to-b from-amber-50/40 to-white shadow-xs"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {isNewest && (
            <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
              Última tirada
            </span>
          )}
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
              run.discipline === "motos"
                ? "bg-amber-100 text-amber-900"
                : "bg-red-100 text-red-800"
            }`}
          >
            {run.discipline === "motos" ? "Motos" : "Autos"}
          </span>
          <span className="text-[11px] font-medium text-slate-500">
            {isSolo ? "Tirada individual" : "Pique libre"}
          </span>
          {clock && (
            <span className="text-[11px] font-mono text-slate-400">
              · {clock} hs
            </span>
          )}
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(run)}
            title="Eliminar tirada"
            className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {renderLane(1, run.lane1)}
        {run.lane2 && renderLane(2, run.lane2)}
      </div>
    </div>
  );
}
