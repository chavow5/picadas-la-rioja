"use client";

import React, { useRef, useState } from "react";
import {
  Trophy,
  Radio,
  Check,
  Clock,
  ArrowLeftRight,
  RotateCcw,
  Award,
  CheckCircle2,
  AlertTriangle,
  Flag,
} from "lucide-react";
import type { Bracket, Category, Match, Pilot } from "@/types/racing";
import {
  evaluateMatchTimes,
  getBracketStandings,
  sanitizeRaceTimeInput,
} from "@/lib/bracket-engine";
import { PilotNumberBadge } from "@/components/PilotNumberBadge";

interface SlotRef {
  matchIndex: number;
  lane: 1 | 2;
}

interface MatchDraft {
  time1: string;
  time2: string;
  foul1: boolean;
  foul2: boolean;
  dns1: boolean;
  dns2: boolean;
  dnf1: boolean;
  dnf2: boolean;
}

interface BracketViewProps {
  bracket: Bracket;
  category: Category;
  pilotsById: Record<string, Pilot>;
  mode: "public" | "admin";
  tvMode?: boolean;
  highlightPilotId?: string | null;
  swapMode?: boolean;
  onRecordResult?: (
    matchId: string,
    payload: {
      time1: string;
      time2: string;
      foul1: boolean;
      foul2: boolean;
      dns1: boolean;
      dns2: boolean;
      dnf1: boolean;
      dnf2: boolean;
    }
  ) => Promise<boolean>;
  onClearResult?: (matchId: string) => Promise<boolean>;
  onToggleLive?: (match: Match) => Promise<void>;
  onAutoLive?: (match: Match) => Promise<void>;
  onSwapSlots?: (slotA: SlotRef, slotB: SlotRef) => Promise<void>;
}

export function BracketView({
  bracket,
  category,
  pilotsById,
  mode,
  tvMode = false,
  highlightPilotId = null,
  swapMode = false,
  onRecordResult,
  onClearResult,
  onToggleLive,
  onAutoLive,
  onSwapSlots,
}: BracketViewProps) {
  const [selectedSwapSlot, setSelectedSwapSlot] = useState<SlotRef | null>(null);
  const [prevSwapMode, setPrevSwapMode] = useState(swapMode);
  if (prevSwapMode !== swapMode) {
    setPrevSwapMode(swapMode);
    if (!swapMode) setSelectedSwapSlot(null);
  }
  const [drafts, setDrafts] = useState<Record<string, MatchDraft>>({});
  const [editingFinishedIds, setEditingFinishedIds] = useState<
    Record<string, boolean>
  >({});
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const autoLiveInFlightRef = useRef<string | null>(null);
  const [mobileSelection, setMobileSelection] = useState<
    number | "podium" | null
  >(null);
  const [mobileTreeMode, setMobileTreeMode] = useState(false);

  const standings = getBracketStandings(bracket);
  const champion = standings.places[0]
    ? pilotsById[standings.places[0].pilotId] ?? null
    : null;

  const hasTimeLimit =
    typeof category.minTime === "number" && category.minTime > 0;
  const cardWidth = tvMode
    ? "w-[330px]"
    : mode === "admin"
      ? "w-[310px]"
      : "w-[290px]";
  const responsiveCardWidth = tvMode
    ? "w-full md:w-[330px]"
    : mode === "admin"
      ? "w-full md:w-[310px]"
      : "w-full md:w-[290px]";

  // Pick the most relevant round by default on mobile (live round -> highlighted pilot -> first open round -> final)
  const defaultMobileTab: number | "podium" = (() => {
    if (highlightPilotId) {
      for (let i = bracket.rounds.length - 1; i >= 0; i--) {
        if (
          bracket.rounds[i].matches.some(
            (m) =>
              m.pilot1Id === highlightPilotId ||
              m.pilot2Id === highlightPilotId
          )
        ) {
          return i;
        }
      }
    }
    const liveIdx = bracket.rounds.findIndex((r) =>
      r.matches.some((m) => m.status === "live")
    );
    if (liveIdx >= 0) return liveIdx;
    const openIdx = bracket.rounds.findIndex((r) =>
      r.matches.some((m) => !m.isBye && m.status !== "finished")
    );
    if (openIdx >= 0) return openIdx;
    return Math.max(0, bracket.rounds.length - 1);
  })();

  const activeMobileTab: number | "podium" =
    mobileSelection ?? defaultMobileTab;

  function getDraft(match: Match): MatchDraft {
    if (drafts[match.id]) return drafts[match.id];
    return {
      time1: (match.time1 ?? "").replace(/s$/i, ""),
      time2: (match.time2 ?? "").replace(/s$/i, ""),
      foul1: Boolean(match.foul1),
      foul2: Boolean(match.foul2),
      dns1: Boolean(match.dns1),
      dns2: Boolean(match.dns2),
      dnf1: Boolean(match.dnf1),
      dnf2: Boolean(match.dnf2),
    };
  }

  function updateDraft(match: Match, patch: Partial<MatchDraft>) {
    const current = getDraft(match);
    setDrafts((prev) => ({
      ...prev,
      [match.id]: { ...current, ...patch },
    }));
  }

  async function handleSlotClickForSwap(matchIndex: number, lane: 1 | 2) {
    if (!swapMode || !onSwapSlots) return;
    if (!selectedSwapSlot) {
      setSelectedSwapSlot({ matchIndex, lane });
      return;
    }
    if (
      selectedSwapSlot.matchIndex === matchIndex &&
      selectedSwapSlot.lane === lane
    ) {
      setSelectedSwapSlot(null);
      return;
    }
    const first = selectedSwapSlot;
    setSelectedSwapSlot(null);
    await onSwapSlots(first, { matchIndex, lane });
  }

  async function handleSubmitTimes(match: Match) {
    if (!onRecordResult) return;
    const draft = getDraft(match);
    setBusyMatchId(match.id);
    try {
      const ok = await onRecordResult(match.id, draft);
      if (!ok) return;
      setEditingFinishedIds((prev) => ({ ...prev, [match.id]: false }));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[match.id];
        return next;
      });
    } finally {
      setBusyMatchId(null);
    }
  }

  async function handleClear(match: Match) {
    if (!onClearResult) return;
    setBusyMatchId(match.id);
    try {
      const ok = await onClearResult(match.id);
      if (!ok) return;
      setEditingFinishedIds((prev) => ({ ...prev, [match.id]: false }));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[match.id];
        return next;
      });
    } finally {
      setBusyMatchId(null);
    }
  }

  async function handleLiveClick(match: Match) {
    if (!onToggleLive) return;
    setBusyMatchId(match.id);
    try {
      await onToggleLive(match);
    } finally {
      setBusyMatchId(null);
    }
  }

  function ensureMatchLive(match: Match) {
    if (
      mode !== "admin" ||
      !onAutoLive ||
      match.status === "live" ||
      match.status === "finished" ||
      autoLiveInFlightRef.current === match.id
    ) {
      return;
    }
    autoLiveInFlightRef.current = match.id;
    void onAutoLive(match).finally(() => {
      if (autoLiveInFlightRef.current === match.id) {
        autoLiveInFlightRef.current = null;
      }
    });
  }

  return (
    <div className="w-full">
      {/* Swap Mode Banner in Admin */}
      {mode === "admin" && swapMode && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 no-print">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>Modo intercambio manual activo:</strong> hacé clic en dos
              carriles de la primera ronda para intercambiar los pilotos de
              lugar.
              {selectedSwapSlot
                ? ` (Seleccionado: Cruce #${selectedSwapSlot.matchIndex + 1} — Carril ${selectedSwapSlot.lane})`
                : ""}
            </span>
          </div>
          {selectedSwapSlot && (
            <button
              type="button"
              onClick={() => setSelectedSwapSlot(null)}
              className="text-xs font-semibold text-amber-800 underline hover:text-amber-950"
            >
              Cancelar selección
            </button>
          )}
        </div>
      )}

      {/* Printable Header (only visible on print) */}
      <div className="hidden print-only mb-4 pb-3 border-b-2 border-slate-900">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-3xl font-extrabold italic uppercase">
            PICADAS LA RIOJA —{" "}
            {category.discipline === "motos" ? "MOTOS" : "AUTOS"}:{" "}
            {category.name}
          </h2>
          <span className="text-sm font-semibold text-slate-600">
            {hasTimeLimit
              ? `Tope: ${category.minTime!.toFixed(2)}s (menor = se pasa)`
              : "Sin tope (Libre)"}{" "}
            · Llave de {bracket.size} lugares
          </span>
        </div>
      </div>

      {/* Mobile Round Selector (clean 1-round-at-a-time view on phones) */}
      <div className="md:hidden mb-3 flex items-center gap-2 no-print">
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {bracket.rounds.map((round, rIdx) => {
            const hasLive = round.matches.some((m) => m.status === "live");
            const selected = !mobileTreeMode && activeMobileTab === rIdx;
            return (
              <button
                key={round.index}
                type="button"
                onClick={() => {
                  setMobileTreeMode(false);
                  setMobileSelection(rIdx);
                }}
                className={`inline-flex items-center gap-1.5 shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  selected
                    ? "bg-slate-900 text-white shadow-2xs"
                    : hasLive
                      ? "bg-red-50 text-red-700 border border-red-200"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {hasLive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                )}
                <span>{round.name}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMobileTreeMode(false);
              setMobileSelection("podium");
            }}
            className={`inline-flex items-center gap-1 shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
              !mobileTreeMode && activeMobileTab === "podium"
                ? "bg-amber-500 text-white shadow-2xs"
                : champion
                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Trophy className="h-3 w-3" />
            <span>Podio</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileTreeMode((v) => !v)}
          className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
            mobileTreeMode
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-200 bg-white text-slate-600"
          }`}
        >
          {mobileTreeMode ? "Rondas" : "Árbol"}
        </button>
      </div>

      {/* Horizontal Bracket Tree (Desktop / Print / Mobile Tree Mode) & Full-Width Round Cards (Mobile Default) */}
      <div
        className={
          mobileTreeMode
            ? "bracket-scroll overflow-x-auto pb-4 print-expand"
            : "md:bracket-scroll md:overflow-x-auto pb-2 md:pb-4 print-expand"
        }
      >
        <div
          className={
            mobileTreeMode
              ? "inline-flex items-stretch gap-6 md:gap-8 min-w-full px-1 py-2"
              : "flex flex-col md:inline-flex md:flex-row md:items-stretch md:gap-8 md:min-w-full md:px-1 md:py-2"
          }
        >
          {bracket.rounds.map((round, rIdx) => {
            const isFirstRound = rIdx === 0;
            const isFinal = rIdx === bracket.rounds.length - 1;
            const showOnMobile = mobileTreeMode || activeMobileTab === rIdx;

            return (
              <div
                key={round.index}
                className={`${
                  showOnMobile ? "flex" : "hidden md:flex print:flex"
                } flex-col shrink-0 ${
                  mobileTreeMode ? cardWidth : responsiveCardWidth
                }`}
              >
                {/* Round Header */}
                <div
                  className={`${
                    mobileTreeMode ? "flex" : "hidden md:flex print:flex"
                  } mb-4 items-center justify-between rounded-lg bg-white border border-slate-200 px-3 py-2 shadow-2xs`}
                >
                  <span className="font-display font-bold uppercase tracking-wider text-sm text-slate-800">
                    {round.name}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {round.matches.length}{" "}
                    {round.matches.length === 1 ? "cruce" : "cruces"}
                  </span>
                </div>

                {/* Matches Column */}
                <div className="flex-1 flex flex-col justify-around gap-3.5 md:gap-5">
                  {round.matches.map((match) => {
                    const pilot1 = match.pilot1Id
                      ? pilotsById[match.pilot1Id] ?? null
                      : null;
                    const pilot2 = match.pilot2Id
                      ? pilotsById[match.pilot2Id] ?? null
                      : null;

                    const isLive = match.status === "live";
                    const isFinished = match.status === "finished";
                    const isDoubleBreakoutFinal =
                      isFinal &&
                      isFinished &&
                      !match.winnerId &&
                      Boolean(match.breakout1) &&
                      Boolean(match.breakout2);
                    const bothReady =
                      !match.isBye && Boolean(pilot1) && Boolean(pilot2);
                    const isBusy = busyMatchId === match.id;

                    const showTimeEditor =
                      mode === "admin" &&
                      !swapMode &&
                      bothReady &&
                      (!isFinished || Boolean(editingFinishedIds[match.id]));

                    const draft = getDraft(match);
                    const previewEval = showTimeEditor
                      ? evaluateMatchTimes({
                          pilot1Id: match.pilot1Id,
                          pilot2Id: match.pilot2Id,
                          time1: draft.time1,
                          time2: draft.time2,
                          foul1: draft.foul1,
                          foul2: draft.foul2,
                          dns1: draft.dns1,
                          dns2: draft.dns2,
                          dnf1: draft.dnf1,
                          dnf2: draft.dnf2,
                          minTime: category.minTime,
                          isFinal,
                        })
                      : null;

                    const canSubmitDraft =
                      Boolean(previewEval?.winnerId) ||
                      Boolean(isFinal && previewEval?.reason === "double_breakout");

                    const isSlot1Selected =
                      swapMode &&
                      isFirstRound &&
                      selectedSwapSlot?.matchIndex === match.matchIndex &&
                      selectedSwapSlot?.lane === 1;
                    const isSlot2Selected =
                      swapMode &&
                      isFirstRound &&
                      selectedSwapSlot?.matchIndex === match.matchIndex &&
                      selectedSwapSlot?.lane === 2;

                    const renderSlot = (
                      lane: 1 | 2,
                      pilot: Pilot | null,
                      savedTime: string | undefined,
                      savedBreakout: boolean | undefined,
                      savedFoul: boolean | undefined,
                      savedDns: boolean | undefined,
                      savedDnf: boolean | undefined,
                      isSelectedForSwap: boolean
                    ) => {
                      const isWinner =
                        Boolean(pilot) && match.winnerId === pilot?.id;
                      const isLoser =
                        Boolean(pilot) &&
                        Boolean(match.winnerId) &&
                        match.winnerId !== pilot?.id;
                      const isHighlighted =
                        Boolean(pilot) && highlightPilotId === pilot?.id;
                      const isClickableSwap =
                        mode === "admin" && swapMode && isFirstRound;

                      const laneDraftTime =
                        lane === 1 ? draft.time1 : draft.time2;
                      const laneDraftFoul =
                        lane === 1 ? draft.foul1 : draft.foul2;
                      const laneDraftDns =
                        lane === 1 ? draft.dns1 : draft.dns2;
                      const laneDraftDnf =
                        lane === 1 ? draft.dnf1 : draft.dnf2;
                      const lanePreviewBreakout =
                        lane === 1
                          ? previewEval?.breakout1
                          : previewEval?.breakout2;
                      const laneNoTime = laneDraftDns || laneDraftDnf;

                      const toggleLaneStatus = (
                        status: "foul" | "dns" | "dnf"
                      ) => {
                        ensureMatchLive(match);
                        const nextFoul = status === "foul" ? !laneDraftFoul : false;
                        const nextDns = status === "dns" ? !laneDraftDns : false;
                        const nextDnf = status === "dnf" ? !laneDraftDnf : false;
                        const clearTime = nextDns || nextDnf;
                        updateDraft(
                          match,
                          lane === 1
                            ? {
                                foul1: nextFoul,
                                dns1: nextDns,
                                dnf1: nextDnf,
                                ...(clearTime ? { time1: "" } : {}),
                              }
                            : {
                                foul2: nextFoul,
                                dns2: nextDns,
                                dnf2: nextDnf,
                                ...(clearTime ? { time2: "" } : {}),
                              }
                        );
                      };

                      return (
                        <div
                          onClick={() => {
                            if (isClickableSwap) {
                              handleSlotClickForSwap(match.matchIndex, lane);
                            }
                          }}
                          className={`relative flex items-center gap-2 px-3 py-2.5 transition-colors ${
                            lane === 1 && !showTimeEditor
                              ? "border-b border-slate-100"
                              : ""
                          } ${
                            isSelectedForSwap
                              ? "bg-amber-100 ring-2 ring-inset ring-amber-500"
                              : isWinner && !showTimeEditor
                                ? "bg-emerald-50/90"
                                : (savedBreakout || savedFoul) &&
                                    !showTimeEditor
                                  ? "bg-orange-50/60"
                                  : savedDnf && !showTimeEditor
                                    ? "bg-amber-50/60"
                                    : savedDns && !showTimeEditor
                                      ? "bg-slate-100/80"
                                      : isHighlighted
                                        ? "bg-red-50/80 ring-2 ring-inset ring-red-400"
                                        : isClickableSwap
                                          ? "bg-white hover:bg-amber-50 cursor-pointer"
                                          : "bg-white"
                          }`}
                        >
                          {/* Lane tag */}
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 bg-slate-100 text-slate-600"
                            title={`Carril ${lane}`}
                          >
                            C{lane}
                          </span>

                          {pilot ? (
                            <>
                              <PilotNumberBadge
                                number={pilot.number}
                                discipline={category.discipline}
                                size={tvMode ? "lg" : "md"}
                                winner={isWinner && !showTimeEditor}
                                muted={isLoser && !showTimeEditor}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <p
                                    className={`truncate font-semibold leading-tight ${
                                      tvMode ? "text-base" : "text-sm"
                                    } ${
                                      isWinner && !showTimeEditor
                                        ? "text-emerald-950"
                                        : isLoser && !showTimeEditor
                                          ? "text-slate-400 line-through"
                                          : "text-slate-900"
                                    }`}
                                  >
                                    {pilot.name}
                                  </p>
                                  {isWinner && !showTimeEditor && (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                  )}
                                </div>
                                <p
                                  className={`truncate text-xs ${
                                    isLoser && !showTimeEditor
                                      ? "text-slate-400"
                                      : "text-slate-500"
                                  }`}
                                >
                                  {pilot.vehicle}
                                </p>
                              </div>

                              {/* Right side: Inline Time Editor (Admin) OR Saved Time + Badges */}
                              {showTimeEditor ? (
                                <div className="flex flex-col items-end gap-1 shrink-0 no-print">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    maxLength={6}
                                    disabled={laneNoTime}
                                    value={laneNoTime ? "" : laneDraftTime}
                                    onFocus={() => ensureMatchLive(match)}
                                    onChange={(e) => {
                                      ensureMatchLive(match);
                                      const formatted = sanitizeRaceTimeInput(
                                        e.target.value,
                                        laneDraftTime
                                      );
                                      updateDraft(
                                        match,
                                        lane === 1
                                          ? { time1: formatted }
                                          : { time2: formatted }
                                      );
                                    }}
                                    onKeyDown={(e) => {
                                      if (
                                        e.key === "Enter" &&
                                        canSubmitDraft
                                      ) {
                                        e.preventDefault();
                                        handleSubmitTimes(match);
                                      }
                                    }}
                                    placeholder={
                                      laneDraftDns
                                        ? "NO LARGÓ"
                                        : laneDraftDnf
                                          ? "DNF"
                                          : hasTimeLimit
                                            ? category.minTime!.toFixed(3)
                                            : "00.000"
                                    }
                                    aria-label={`Tiempo Carril ${lane}`}
                                    className={`w-[86px] md:w-[82px] rounded-md border px-2 md:px-1.5 py-1.5 md:py-1 text-right font-mono text-base md:text-xs font-bold focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:placeholder:text-[10px] ${
                                      lanePreviewBreakout
                                        ? "border-orange-500 bg-orange-50 text-orange-900 focus:ring-2 focus:ring-orange-300"
                                        : "border-slate-300 bg-white text-slate-900 focus:border-red-500 focus:ring-2 focus:ring-red-500/15"
                                    }`}
                                  />
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => toggleLaneStatus("foul")}
                                      title="Falsa largada (Rojo)"
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase transition-colors ${
                                        laneDraftFoul
                                          ? "border-red-600 bg-red-600 text-white"
                                          : "border-slate-200 bg-slate-50 text-slate-500 hover:border-red-300 hover:text-red-600"
                                      }`}
                                    >
                                      R
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleLaneStatus("dns")}
                                      title="No largó (DNS)"
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase transition-colors ${
                                        laneDraftDns
                                          ? "border-slate-800 bg-slate-800 text-white"
                                          : "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-400 hover:text-slate-800"
                                      }`}
                                    >
                                      NL
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleLaneStatus("dnf")}
                                      title="No finalizó (DNF)"
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase transition-colors ${
                                        laneDraftDnf
                                          ? "border-amber-600 bg-amber-600 text-white"
                                          : "border-slate-200 bg-slate-50 text-slate-500 hover:border-amber-400 hover:text-amber-700"
                                      }`}
                                    >
                                      DNF
                                    </button>
                                  </div>
                                  {lanePreviewBreakout && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-orange-800">
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      Se pasó
                                    </span>
                                  )}
                                  {laneDraftFoul && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-red-700">
                                      <Flag className="h-2.5 w-2.5" />
                                      Rojo
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="flex flex-col items-end gap-0.5 shrink-0">
                                  {savedTime && !savedDns && !savedDnf && (
                                    <span
                                      className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded ${
                                        isWinner
                                          ? "bg-emerald-100 text-emerald-800"
                                          : savedBreakout
                                            ? "bg-orange-100 text-orange-800 line-through"
                                            : "bg-slate-100 text-slate-600"
                                      }`}
                                    >
                                      {savedTime}
                                    </span>
                                  )}
                                  {savedBreakout && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-orange-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                      SE PASÓ
                                    </span>
                                  )}
                                  {savedFoul && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                      ROJO
                                    </span>
                                  )}
                                  {savedDns && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                      NO LARGÓ
                                    </span>
                                  )}
                                  {savedDnf && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                      DNF
                                    </span>
                                  )}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="flex-1 flex items-center justify-between py-1">
                              <span className="text-xs font-medium italic text-slate-400">
                                {match.isBye &&
                                ((lane === 2 && (pilot1 || !isFirstRound)) ||
                                  (lane === 1 && !pilot1 && pilot2))
                                  ? "Pase libre (BYE)"
                                  : "A definir..."}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    };

                    return (
                      <div key={match.id} className="relative">
                        <div
                          className={`overflow-hidden rounded-xl border bg-white transition-all ${
                            isLive
                              ? "border-red-500 ring-2 ring-red-500/20 shadow-md"
                              : isFinal
                                ? "border-amber-300 shadow-sm"
                                : "border-slate-200 shadow-xs"
                          } ${isBusy ? "opacity-70 pointer-events-none" : ""}`}
                        >
                          {/* Match Top Bar */}
                          <div
                            className={`flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold border-b ${
                              isLive
                                ? "bg-red-600 text-white border-red-600"
                                : isFinal
                                  ? "bg-amber-50 text-amber-900 border-amber-200"
                                  : "bg-slate-50 text-slate-600 border-slate-100"
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              {isLive ? (
                                <>
                                  <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                                  </span>
                                  <span className="uppercase tracking-wider">
                                    En Pista Ahora
                                  </span>
                                </>
                              ) : isFinal ? (
                                <>
                                  <Trophy className="h-3.5 w-3.5 text-amber-600" />
                                  <span className="uppercase tracking-wider">
                                    Gran Final
                                  </span>
                                </>
                              ) : (
                                <span>Cruce #{match.matchIndex + 1}</span>
                              )}
                            </div>

                            {match.isBye ? (
                              <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] text-slate-600">
                                PASE LIBRE
                              </span>
                            ) : isDoubleBreakoutFinal ? (
                              <span className="rounded bg-orange-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                AMBOS CAÍDOS
                              </span>
                            ) : isFinished ? (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] ${
                                  isLive
                                    ? "bg-white/20 text-white"
                                    : "bg-emerald-100 text-emerald-700"
                                }`}
                              >
                                FINALIZADO
                              </span>
                            ) : null}
                          </div>

                          {/* Lane 1 */}
                          {renderSlot(
                            1,
                            pilot1,
                            match.time1,
                            match.breakout1,
                            match.foul1,
                            match.dns1,
                            match.dnf1,
                            isSlot1Selected
                          )}

                          {/* Admin Action Bar (En Pista / Definir) right between both pilots */}
                          {showTimeEditor && (
                            <div className="border-y border-slate-100 bg-slate-50/90 px-2.5 py-2 space-y-1.5 no-print">
                              {/* Live evaluation preview line */}
                              {previewEval &&
                                previewEval.reason !== "incomplete" && (
                                  <div
                                    className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                                      previewEval.reason === "tie"
                                        ? "bg-amber-50 text-amber-800 border border-amber-200"
                                        : isFinal &&
                                            previewEval.reason ===
                                              "double_breakout"
                                          ? "bg-orange-50 text-orange-900 border border-orange-200"
                                          : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    }`}
                                  >
                                    {previewEval.reason === "tie" ? (
                                      "Empate exacto — ajustar tiempo para desempatar"
                                    ) : isFinal &&
                                      previewEval.reason ===
                                        "double_breakout" ? (
                                      "Ambos se cayeron de tiempo — quedan fuera del podio y suben los de la ronda anterior"
                                    ) : (
                                      <>
                                        Avanza:{" "}
                                        <strong>
                                          #
                                          {
                                            pilotsById[previewEval.winnerId!]
                                              ?.number
                                          }{" "}
                                          {
                                            pilotsById[previewEval.winnerId!]
                                              ?.name
                                          }
                                        </strong>
                                        {previewEval.reason === "breakout"
                                          ? " (rival se pasó)"
                                          : previewEval.reason ===
                                              "double_breakout"
                                            ? " (ambos pasaron, más cerca del tope)"
                                            : previewEval.reason === "dns"
                                              ? " (rival no largó)"
                                              : previewEval.reason === "dnf"
                                                ? " (rival no finalizó / DNF)"
                                                : previewEval.reason === "foul"
                                                  ? " (rival rojo)"
                                                  : " (mejor tiempo)"}
                                      </>
                                    )}
                                  </div>
                                )}

                              <div className="flex items-center justify-between gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleLiveClick(match)}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                                    isLive
                                      ? "bg-red-600 text-white hover:bg-red-700"
                                      : "bg-white border border-slate-200 text-slate-700 hover:border-red-300 hover:text-red-700"
                                  }`}
                                >
                                  <Radio className="h-3 w-3" />
                                  {isLive ? "Quitar" : "En Pista"}
                                </button>

                                <div className="flex items-center gap-1">
                                  {isFinished && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingFinishedIds((prev) => ({
                                          ...prev,
                                          [match.id]: false,
                                        }))
                                      }
                                      className="rounded-md px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
                                    >
                                      Cancelar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={!canSubmitDraft}
                                    onClick={() => handleSubmitTimes(match)}
                                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                  >
                                    <Check className="h-3 w-3" />
                                    Definir
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Lane 2 */}
                          {renderSlot(
                            2,
                            pilot2,
                            match.time2,
                            match.breakout2,
                            match.foul2,
                            match.dns2,
                            match.dnf2,
                            isSlot2Selected
                          )}

                          {/* Finished Match Admin Bar */}
                          {mode === "admin" &&
                            !swapMode &&
                            bothReady &&
                            !showTimeEditor && (
                              <div className="border-t border-slate-100 bg-slate-50/90 px-2.5 py-2 no-print">
                                <div className="flex items-center justify-between gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingFinishedIds((prev) => ({
                                        ...prev,
                                        [match.id]: true,
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                  >
                                    <Clock className="h-3 w-3" />
                                    Editar tiempos
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleClear(match)}
                                    title="Borrar resultado y tiempos"
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    Limpiar
                                  </button>
                                </div>
                              </div>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Champion / Top-4 Podium Column */}
          <div
            className={`${
              mobileTreeMode || activeMobileTab === "podium"
                ? "flex"
                : "hidden md:flex print:flex"
            } flex-col justify-center shrink-0 ${
              mobileTreeMode ? "w-[270px]" : "w-full md:w-[270px]"
            }`}
          >
            <div className="mb-4 flex items-center justify-between rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
              <span className="font-display font-bold uppercase tracking-wider text-sm text-amber-900 flex items-center gap-1.5">
                <Trophy className="h-4 w-4 text-amber-600" />
                Podio (1° al 4°)
              </span>
              <span className="text-xs font-semibold text-amber-700">
                {category.name}
              </span>
            </div>

            <div className="flex-1 flex flex-col justify-center">
              {standings.finished ? (
                <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-50 to-white p-4 shadow-sm space-y-3">
                  {standings.places.length === 0 ? (
                    <div className="text-center py-2 space-y-1">
                      <AlertTriangle className="h-7 w-7 text-orange-500 mx-auto" />
                      <p className="font-display text-sm font-extrabold uppercase text-orange-900">
                        Podio desierto
                      </p>
                      <p className="text-xs text-slate-500">
                        Todos los finalistas se cayeron de tiempo sin pilotos
                        válidos en rondas anteriores.
                      </p>
                    </div>
                  ) : (
                    standings.places.map((place) => {
                      const pilot = pilotsById[place.pilotId];
                      if (!pilot) return null;
                      const isFirst = place.position === 1;
                      const title =
                        place.position === 1
                          ? "1° Puesto — Campeón"
                          : place.position === 2
                            ? "2° Puesto — Subcampeón"
                            : `${place.position}° Puesto`;

                      return (
                        <div
                          key={place.position}
                          className={
                            isFirst
                              ? ""
                              : "pt-3 border-t border-amber-200/70"
                          }
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div
                              className={`flex items-center gap-1.5 ${
                                isFirst
                                  ? "text-amber-700"
                                  : place.position === 2
                                    ? "text-slate-600"
                                    : place.position === 3
                                      ? "text-amber-800"
                                      : "text-slate-500"
                              }`}
                            >
                              {isFirst ? (
                                <Trophy className="h-4 w-4 text-amber-500 shrink-0" />
                              ) : place.position === 2 ? (
                                <Award className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[10px] font-extrabold text-slate-700 shrink-0">
                                  {place.position}
                                </span>
                              )}
                              <span
                                className={`font-display font-extrabold uppercase tracking-wider ${
                                  isFirst ? "text-sm" : "text-xs"
                                }`}
                              >
                                {title}
                              </span>
                            </div>

                            {place.time && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700 shrink-0">
                                {place.time}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5">
                            <PilotNumberBadge
                              number={pilot.number}
                              discipline={category.discipline}
                              size={isFirst ? "lg" : "sm"}
                              winner={isFirst}
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={`truncate ${
                                  isFirst
                                    ? "font-bold text-slate-900"
                                    : "text-sm font-semibold text-slate-800"
                                }`}
                              >
                                {pilot.name}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {pilot.vehicle}
                              </p>
                              {isFirst && (
                                <p className="text-[11px] text-slate-400 truncate">
                                  {pilot.city}
                                </p>
                              )}
                            </div>
                          </div>

                          {place.promotedByBreakout ? (
                            <p className="mt-1.5 inline-flex items-center gap-1 rounded bg-orange-50 border border-orange-200 px-1.5 py-0.5 text-[10px] font-bold text-orange-800">
                              <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                              Subió por caída de tiempo ({place.roundName})
                            </p>
                          ) : (
                            place.position >= 3 && (
                              <p className="mt-1 text-[10px] font-medium text-slate-400">
                                Desde {place.roundName}
                              </p>
                            )
                          )}
                        </div>
                      );
                    })
                  )}

                  {standings.disqualified.length > 0 && (
                    <div className="pt-3 border-t border-orange-200/80 space-y-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-800 flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        Caídos de tiempo (sin puesto)
                      </p>
                      <div className="space-y-1">
                        {standings.disqualified.map((d) => {
                          const p = pilotsById[d.pilotId];
                          if (!p) return null;
                          return (
                            <div
                              key={d.pilotId}
                              className="flex items-center justify-between gap-2 rounded-md bg-orange-50/80 px-2 py-1 text-[11px] text-orange-950"
                            >
                              <span className="truncate font-semibold">
                                #{p.number} {p.name}
                              </span>
                              <span className="font-mono text-[10px] text-orange-700 shrink-0">
                                {d.time ? `${d.time} · ` : ""}
                                {d.roundName}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
                  <Trophy className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-display font-bold uppercase text-sm text-slate-500">
                    Podio 1° al 4° a definir
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Se completará automáticamente al finalizar la Gran Final.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
