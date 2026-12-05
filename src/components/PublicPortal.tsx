"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bike,
  Car,
  Search,
  RefreshCw,
  Monitor,
  Settings,
  Radio,
  MapPin,
  Calendar,
  Users,
  GitBranch,
  Printer,
  Megaphone,
  ArrowRight,
  X,
  CheckCircle2,
  Timer,
  Flag,
  ChevronDown,
  AlertTriangle,
} from "lucide-react";
import type { AppState, Category, Discipline, Match, Pilot } from "@/types/racing";
import { BrandLogo } from "@/components/BrandLogo";
import { PilotNumberBadge } from "@/components/PilotNumberBadge";
import { BracketView } from "@/components/BracketView";
import { FreeRunCard } from "@/components/FreeRunCard";
import { comparePilotNumbers } from "@/lib/bracket-engine";
import { fetchRaceState, subscribeRaceState } from "@/lib/firestore-store";

interface LiveMatchEntry {
  category: Category;
  roundName: string;
  match: Match;
  pilot1: Pilot | null;
  pilot2: Pilot | null;
}

interface RecentRunEntry {
  category: Category;
  roundName: string;
  match: Match;
  pilot1: Pilot | null;
  pilot2: Pilot | null;
  finishedMs: number;
}

export function PublicPortal() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [tvMode, setTvMode] = useState(false);

  const [discipline, setDiscipline] = useState<Discipline>("autos");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [followingLive, setFollowingLive] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<"bracket" | "pilots">("bracket");
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightPilotId, setHighlightPilotId] = useState<string | null>(null);
  const [lastSyncText, setLastSyncText] = useState<string>("");
  const [recentFilter, setRecentFilter] = useState<"all" | Discipline>("all");
  const [recentRunsOpen, setRecentRunsOpen] = useState(false);
  const [claimsNoticeOpen, setClaimsNoticeOpen] = useState(false);
  const [freeRunFilter, setFreeRunFilter] = useState<"all" | Discipline>("all");
  const [freeRunSearch, setFreeRunSearch] = useState("");
  const [showAllFreeRuns, setShowAllFreeRuns] = useState(false);

  const applyState = useCallback((data: AppState) => {
    setState(data);
    setLastSyncText(
      new Date().toLocaleTimeString("es-AR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    );
  }, []);

  useEffect(() => {
    let active = true;

    if (!autoRefresh) {
      fetchRaceState()
        .then((data) => {
          if (active) applyState(data);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    const unsubscribe = subscribeRaceState(
      (data) => {
        if (!active) return;
        applyState(data);
        setLoading(false);
      },
      () => {
        if (active) setLoading(false);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [autoRefresh, applyState]);

  const pilotsById = useMemo(() => {
    const map: Record<string, Pilot> = {};
    if (state) {
      for (const p of state.pilots) map[p.id] = p;
    }
    return map;
  }, [state]);

  const categoriesById = useMemo(() => {
    const map: Record<string, Category> = {};
    if (state) {
      for (const c of state.categories) map[c.id] = c;
    }
    return map;
  }, [state]);

  const liveCategory = useMemo(() => {
    if (!state?.event.liveCategoryId) return null;
    const cat = categoriesById[state.event.liveCategoryId];
    if (!cat || !cat.active || !state.brackets[cat.id]) return null;
    return cat;
  }, [state, categoriesById]);

  const effectiveDiscipline: Discipline =
    followingLive && liveCategory ? liveCategory.discipline : discipline;

  const activeCategories = useMemo(() => {
    if (!state) return [];
    return state.categories
      .filter((c) => c.active && c.discipline === effectiveDiscipline)
      .sort((a, b) => a.order - b.order);
  }, [state, effectiveDiscipline]);

  const effectiveCategoryId = useMemo(() => {
    if (!state || activeCategories.length === 0) return "";
    if (followingLive && liveCategory) {
      return liveCategory.id;
    }
    if (activeCategories.some((c) => c.id === selectedCategoryId)) {
      return selectedCategoryId;
    }
    const withBracket = activeCategories.find((c) => state.brackets[c.id]);
    return (withBracket ?? activeCategories[0]).id;
  }, [state, activeCategories, selectedCategoryId, followingLive, liveCategory]);

  const liveMatches = useMemo<LiveMatchEntry[]>(() => {
    if (!state) return [];
    const results: LiveMatchEntry[] = [];
    for (const [catId, bracket] of Object.entries(state.brackets)) {
      const category = categoriesById[catId];
      if (!category) continue;
      for (const round of bracket.rounds) {
        for (const match of round.matches) {
          if (match.status === "live") {
            results.push({
              category,
              roundName: round.name,
              match,
              pilot1: match.pilot1Id ? pilotsById[match.pilot1Id] ?? null : null,
              pilot2: match.pilot2Id ? pilotsById[match.pilot2Id] ?? null : null,
            });
          }
        }
      }
    }
    return results;
  }, [state, categoriesById, pilotsById]);

  const recentRuns = useMemo<RecentRunEntry[]>(() => {
    if (!state) return [];
    const results: RecentRunEntry[] = [];
    for (const [catId, bracket] of Object.entries(state.brackets)) {
      const category = categoriesById[catId];
      if (!category || !category.active) continue;
      for (const round of bracket.rounds) {
        for (const match of round.matches) {
          if (
            match.isBye ||
            match.status !== "finished" ||
            (!match.winnerId && !(match.breakout1 && match.breakout2)) ||
            !match.pilot1Id ||
            !match.pilot2Id
          ) {
            continue;
          }
          const finishedMs = match.finishedAt
            ? Date.parse(match.finishedAt)
            : Date.parse(bracket.updatedAt) || 0;
          results.push({
            category,
            roundName: round.name,
            match,
            pilot1: pilotsById[match.pilot1Id] ?? null,
            pilot2: pilotsById[match.pilot2Id] ?? null,
            finishedMs,
          });
        }
      }
    }
    results.sort((a, b) => b.finishedMs - a.finishedMs);
    return results;
  }, [state, categoriesById, pilotsById]);

  const filteredRecentRuns = useMemo(() => {
    if (recentFilter === "all") return recentRuns;
    return recentRuns.filter((r) => r.category.discipline === recentFilter);
  }, [recentRuns, recentFilter]);

  const visibleRecentRuns = filteredRecentRuns.slice(0, 5);

  const freeRuns = useMemo(() => state?.freeRuns ?? [], [state]);
  const freeRunSearchNorm = freeRunSearch.trim().toLowerCase().replace(/^#/, "");
  const filteredFreeRuns = useMemo(() => {
    return freeRuns.filter((r) => {
      if (freeRunFilter !== "all" && r.discipline !== freeRunFilter) {
        return false;
      }
      if (!freeRunSearchNorm) return true;
      const lanes = r.lane2 ? [r.lane1, r.lane2] : [r.lane1];
      return lanes.some(
        (l) =>
          l.number.toLowerCase().includes(freeRunSearchNorm) ||
          l.name.toLowerCase().includes(freeRunSearchNorm) ||
          l.vehicle.toLowerCase().includes(freeRunSearchNorm)
      );
    });
  }, [freeRuns, freeRunFilter, freeRunSearchNorm]);
  const visibleFreeRuns = showAllFreeRuns
    ? filteredFreeRuns
    : filteredFreeRuns.slice(0, 10);

  const searchResults = useMemo(() => {
    if (!state || !searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase().replace(/^#/, "");
    return state.pilots
      .filter(
        (p) =>
          p.number.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.vehicle.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [state, searchQuery]);

  const selectedCategory = effectiveCategoryId
    ? categoriesById[effectiveCategoryId] ?? null
    : null;
  const selectedBracket =
    state && effectiveCategoryId ? state.brackets[effectiveCategoryId] : undefined;
  const selectedCategoryPilots = useMemo(() => {
    if (!state || !effectiveCategoryId) return [];
    return state.pilots
      .filter((p) => p.categoryId === effectiveCategoryId)
      .sort(comparePilotNumbers);
  }, [state, effectiveCategoryId]);

  function jumpToPilot(pilot: Pilot) {
    setFollowingLive(liveCategory?.id === pilot.categoryId);
    setDiscipline(pilot.discipline);
    setSelectedCategoryId(pilot.categoryId);
    setHighlightPilotId(pilot.id);
    if (state?.brackets[pilot.categoryId]) {
      setActiveTab("bracket");
    } else {
      setActiveTab("pilots");
    }
    setSearchQuery("");
  }

  function jumpToCategory(category: Category) {
    setFollowingLive(liveCategory?.id === category.id);
    setDiscipline(category.discipline);
    setSelectedCategoryId(category.id);
    setActiveTab("bracket");
    const el = document.getElementById("explorar-categoria");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function jumpToLiveBracket() {
    if (liveCategory) jumpToCategory(liveCategory);
  }

  function formatRunClock(iso?: string): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA]">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <RefreshCw className="h-7 w-7 animate-spin text-red-600" />
          <p className="text-sm font-medium">Cargando llaves en vivo...</p>
        </div>
      </div>
    );
  }

  const eventStatusBadge = {
    inscripciones: {
      label: "Inscripciones Abiertas",
      cls: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
    },
    en_vivo: {
      label: "Evento en Vivo",
      cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dot: "bg-emerald-500",
    },
    finalizado: {
      label: "Fecha Finalizada",
      cls: "bg-slate-100 text-slate-700 border-slate-200",
      dot: "bg-slate-400",
    },
  }[state.event.status];

  const freeRunsSection = freeRuns.length > 0 && (
    <section
      id="tiradas-libres"
      className="scroll-mt-20 sm:scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4 no-print"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-700 shrink-0">
            <Timer className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-slate-900 leading-none">
              Tiradas Libres ({filteredFreeRuns.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Historial de piques libres y tiempos en pista
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "autos", label: "Autos" },
              { id: "motos", label: "Motos" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFreeRunFilter(opt.id)}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                freeRunFilter === opt.id
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {!tvMode && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={freeRunSearch}
            onChange={(e) => setFreeRunSearch(e.target.value)}
            placeholder="Buscar tiradas por # de piloto, nombre o vehículo..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
          />
          {freeRunSearch && (
            <button
              type="button"
              onClick={() => setFreeRunSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Limpiar búsqueda de tiradas libres"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {visibleFreeRuns.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          No hay tiradas libres con el filtro actual.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleFreeRuns.map((run, idx) => (
              <FreeRunCard
                key={run.id}
                run={run}
                isNewest={
                  idx === 0 && freeRunFilter === "all" && !freeRunSearchNorm
                }
                tvMode={tvMode}
              />
            ))}
          </div>

          {filteredFreeRuns.length > 10 && (
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllFreeRuns((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                {showAllFreeRuns
                  ? "Mostrar solo las últimas 10"
                  : `Ver todas las tiradas (${filteredFreeRuns.length})`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-slate-900">
      {/* Subtle racing top accent strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-red-600 via-red-500 to-amber-500 no-print" />

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm no-print">
        <div
          className={`mx-auto flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 py-2.5 sm:py-3 ${
            tvMode ? "max-w-[1800px]" : "max-w-7xl"
          }`}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <BrandLogo compact={tvMode} />
            <div className="hidden md:block h-8 w-px bg-slate-200" />
            <div className="hidden md:flex flex-col">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-slate-900">
                  {state.event.name}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${eventStatusBadge.cls}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${eventStatusBadge.dot}`}
                  />
                  {eventStatusBadge.label}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {state.event.date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {state.event.location}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              title="Actualización en tiempo real desde Firestore"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                autoRefresh
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {autoRefresh ? "En vivo" : "Pausado"}
              </span>
              {lastSyncText && (
                <span className="hidden lg:inline font-mono text-[11px] opacity-75">
                  · {lastSyncText}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTvMode((v) => !v)}
              className={`hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                tvMode
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>{tvMode ? "Salir Modo TV" : "Modo Pantalla"}</span>
            </button>

            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:border-transparent sm:bg-slate-900 sm:px-3 sm:text-white sm:shadow-xs sm:hover:bg-slate-800 transition-colors"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="sm:hidden">Admin</span>
              <span className="hidden sm:inline">Gestión Interna</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`mx-auto w-full flex-1 px-3 sm:px-4 py-3.5 sm:py-6 space-y-3.5 sm:space-y-6 ${
          tvMode ? "max-w-[1800px]" : "max-w-7xl"
        }`}
      >
        {/* Announcement & Live Category Banners */}
        {(state.event.announcement?.trim() || liveCategory) && (
          <div className="space-y-2.5 sm:space-y-3 no-print">
            {state.event.announcement?.trim() && (
              <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 sm:px-3.5 py-2 text-xs sm:text-sm text-amber-950 shadow-2xs">
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-white shrink-0">
                  <Megaphone className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  Llamado
                </span>
                <p className="font-semibold leading-snug truncate">
                  {state.event.announcement}
                </p>
              </div>
            )}

            {liveCategory && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3 sm:px-3.5 py-2 text-xs sm:text-sm text-red-950 shadow-2xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-80" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
                  </span>
                  <span className="rounded-md bg-red-600 px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-white shrink-0">
                    En Vivo
                  </span>
                  <span className="font-bold uppercase tracking-tight truncate">
                    {liveCategory.discipline === "motos" ? "Motos" : "Autos"} ·{" "}
                    {liveCategory.name}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {freeRuns.length > 0 && (
                    <a
                      href="#tiradas-libres"
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors"
                    >
                      <Timer className="h-3.5 w-3.5" />
                      Tiradas ({freeRuns.length})
                    </a>
                  )}
                  {effectiveCategoryId !== liveCategory.id && (
                    <button
                      type="button"
                      onClick={jumpToLiveBracket}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 sm:px-3 py-1 text-xs font-bold text-white hover:bg-red-700 transition-colors shrink-0"
                    >
                      Ver en vivo
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {!liveCategory && freeRuns.length === 0 && (
          <div className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-500 no-print">
            <Radio className="h-3.5 w-3.5 text-slate-400" />
            <span>Esperando inicio de llave en vivo en pista</span>
          </div>
        )}

        {/* When no live bracket is active yet, show Tiradas Libres first */}
        {!liveCategory && freeRunsSection}

        {/* Controls Bar: Discipline Tabs + Quick Pilot Number Finder */}
        <section
          id="explorar-categoria"
          className="scroll-mt-20 sm:scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-2xs space-y-3 sm:space-y-4 no-print"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
            {/* Discipline Switcher */}
            <div className="grid grid-cols-2 w-full sm:inline-flex sm:w-auto rounded-xl bg-slate-100 p-1 border border-slate-200/80 sm:self-start">
              <button
                type="button"
                onClick={() => {
                  setFollowingLive(false);
                  setDiscipline("autos");
                  setHighlightPilotId(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg px-3 sm:px-4 py-2 text-sm font-bold transition-all ${
                  effectiveDiscipline === "autos"
                    ? "bg-white text-red-600 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Car className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Autos</span>
                <span className="hidden sm:inline">Categoría Autos</span>
                <span className="rounded-full bg-slate-100 px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-xs font-semibold text-slate-600">
                  {state.pilots.filter((p) => p.discipline === "autos").length}
                </span>
                {liveCategory?.discipline === "autos" && (
                  <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setFollowingLive(false);
                  setDiscipline("motos");
                  setHighlightPilotId(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg px-3 sm:px-4 py-2 text-sm font-bold transition-all ${
                  effectiveDiscipline === "motos"
                    ? "bg-white text-amber-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Bike className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Motos</span>
                <span className="hidden sm:inline">Categorías Motos</span>
                <span className="rounded-full bg-slate-100 px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-xs font-semibold text-slate-600">
                  {state.pilots.filter((p) => p.discipline === "motos").length}
                </span>
                {liveCategory?.discipline === "motos" && (
                  <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse shrink-0" />
                )}
              </button>
            </div>

            {/* Quick Pilot Search */}
            {!tvMode && (
              <div className="relative w-full lg:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar piloto por # o nombre..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}

                {searchResults.length > 0 && (
                  <div className="absolute right-0 left-0 top-full mt-1.5 z-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                    {searchResults.map((p) => {
                      const cat = categoriesById[p.categoryId];
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => jumpToPilot(p)}
                          className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 transition-colors"
                        >
                          <PilotNumberBadge
                            number={p.number}
                            discipline={p.discipline}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {p.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {p.discipline === "motos" ? "Motos" : "Autos"} ·{" "}
                              {cat?.name ?? "Categoría"} — {p.vehicle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Category Selector Pills (1 horizontal swipeable row on mobile, wrapped on sm+) */}
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible items-center gap-2 pt-2 border-t border-slate-100 -mx-3 px-3 sm:mx-0 sm:px-0">
            {activeCategories.map((cat) => {
              const count = state.pilots.filter(
                (p) => p.categoryId === cat.id
              ).length;
              const hasBracket = Boolean(state.brackets[cat.id]);
              const isCatLive = liveCategory?.id === cat.id;
              const isSelected = cat.id === effectiveCategoryId;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setFollowingLive(isCatLive);
                    setDiscipline(cat.discipline);
                    setSelectedCategoryId(cat.id);
                    setHighlightPilotId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 sm:gap-2 shrink-0 rounded-xl border px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all ${
                    isSelected
                      ? effectiveDiscipline === "motos"
                        ? "border-amber-500 bg-amber-50 text-amber-900 shadow-2xs"
                        : "border-red-600 bg-red-600 text-white shadow-2xs"
                      : isCatLive
                        ? "border-red-400 bg-red-50 text-red-900 hover:bg-red-100"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span>{cat.name}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                      isSelected
                        ? effectiveDiscipline === "motos"
                          ? "bg-amber-200/80 text-amber-950"
                          : "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {count}
                  </span>
                  {isCatLive ? (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        isSelected && effectiveDiscipline === "autos"
                          ? "bg-white text-red-600"
                          : "bg-red-600 text-white"
                      }`}
                    >
                      EN VIVO
                    </span>
                  ) : hasBracket ? (
                    <span
                      title="Llave armada"
                      className={`h-2 w-2 rounded-full ${
                        isSelected && effectiveDiscipline === "autos"
                          ? "bg-emerald-300"
                          : "bg-emerald-500"
                      }`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Category Content: Bracket or Pilots List */}
        {selectedCategory && (
          <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden print-expand">
            {/* Category Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 bg-slate-50/70 px-3.5 py-3 sm:px-5 sm:py-4 no-print">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                      selectedCategory.discipline === "motos"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {selectedCategory.discipline === "motos" ? (
                      <Bike className="h-3.5 w-3.5" />
                    ) : (
                      <Car className="h-3.5 w-3.5" />
                    )}
                    {selectedCategory.discipline === "motos" ? "Motos" : "Autos"}
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-slate-900">
                    {selectedCategory.name}
                  </h2>
                  {liveCategory?.id === selectedCategory.id && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-white">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                      </span>
                      En Vivo
                    </span>
                  )}
                  {selectedCategory.minTime != null &&
                  selectedCategory.minTime > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-xs font-bold text-orange-800">
                      <Timer className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      <span>Tope: {selectedCategory.minTime.toFixed(2)}s</span>
                      <span className="hidden sm:inline">(menor = se pasó)</span>
                    </span>
                  ) : (
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                      <Timer className="h-3.5 w-3.5 text-slate-400" />
                      Sin tope (Libre)
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                  {selectedCategoryPilots.length}{" "}
                  {selectedCategoryPilots.length === 1
                    ? "piloto"
                    : "pilotos"}
                  {selectedBracket
                    ? ` · Llave de ${selectedBracket.size}`
                    : " · Pendiente de sorteo"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {highlightPilotId && (
                  <button
                    type="button"
                    onClick={() => setHighlightPilotId(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Quitar resaltado
                  </button>
                )}

                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("bracket")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                      activeTab === "bracket"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    Llave
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("pilots")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                      activeTab === "pilots"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Pilotos ({selectedCategoryPilots.length})
                  </button>
                </div>

                {selectedBracket && activeTab === "bracket" && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir
                  </button>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-3 sm:p-5">
              {activeTab === "bracket" ? (
                selectedBracket ? (
                  <BracketView
                    key={selectedBracket.categoryId}
                    bracket={selectedBracket}
                    category={selectedCategory}
                    pilotsById={pilotsById}
                    mode="public"
                    tvMode={tvMode}
                    highlightPilotId={highlightPilotId}
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-14 px-6 text-center">
                    <GitBranch className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="font-display text-xl font-bold uppercase text-slate-700">
                      Llave pendiente de sorteo
                    </h3>
                    <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                      {selectedCategoryPilots.length > 0
                        ? `Hay ${selectedCategoryPilots.length} pilotos anotados en ${selectedCategory.name}. En cuanto la organización sortee la llave, aparecerá acá automáticamente.`
                        : `Todavía no hay pilotos inscriptos ni llave generada para ${selectedCategory.name}.`}
                    </p>
                    {selectedCategoryPilots.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("pilots")}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Users className="h-3.5 w-3.5" />
                        Ver pilotos inscriptos ({selectedCategoryPilots.length})
                      </button>
                    )}
                  </div>
                )
              ) : selectedCategoryPilots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-12 px-6 text-center">
                  <Users className="h-9 w-9 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-600">
                    No hay pilotos registrados en {selectedCategory.name} todavía.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {selectedCategoryPilots.map((pilot) => {
                    const isHighlighted = highlightPilotId === pilot.id;
                    return (
                      <div
                        key={pilot.id}
                        className={`flex items-center gap-3.5 rounded-xl border p-3.5 transition-all ${
                          isHighlighted
                            ? "border-red-400 bg-red-50/60 ring-2 ring-red-200"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <PilotNumberBadge
                          number={pilot.number}
                          discipline={pilot.discipline}
                          size="lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-slate-900 truncate">
                              {pilot.name}
                            </p>
                            {pilot.checkedIn && (
                              <span title="Presente / Verificado">
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-slate-600 truncate">
                            {pilot.vehicle}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {pilot.city}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* LIVE ON TRACK SPOTLIGHT */}
        {liveMatches.length > 0 && (
          <section className="space-y-3 no-print">
            {liveMatches.map((entry) => (
              <div
                key={entry.match.id}
                className="overflow-hidden rounded-2xl border-2 border-red-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 bg-red-600 px-4 py-2 text-white">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                    </span>
                    <Radio className="h-4 w-4" />
                    <span className="font-display font-extrabold uppercase tracking-wider text-sm">
                      En Pista Ahora —{" "}
                      {entry.category.discipline === "motos" ? "Motos" : "Autos"}{" "}
                      · {entry.category.name} ({entry.roundName})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToCategory(entry.category)}
                    className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25 transition-colors"
                  >
                    Ver llave
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 p-4 sm:p-5">
                  {(
                    [
                      { lane: 1, pilot: entry.pilot1 },
                      { lane: 2, pilot: entry.pilot2 },
                    ] as const
                  ).map(({ lane, pilot }) => (
                    <React.Fragment key={lane}>
                      {lane === 2 && (
                        <div className="flex items-center justify-center">
                          <span className="font-display font-extrabold italic text-xl text-red-600 bg-red-50 border border-red-200 rounded-full h-11 w-11 flex items-center justify-center">
                            VS
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <span className="rounded-md bg-slate-200 px-2 py-1 text-xs font-bold text-slate-700">
                          C{lane}
                        </span>
                        {pilot ? (
                          <>
                            <PilotNumberBadge
                              number={pilot.number}
                              discipline={entry.category.discipline}
                              size={tvMode ? "xl" : "lg"}
                            />
                            <div className="min-w-0">
                              <p
                                className={`font-bold text-slate-900 truncate ${
                                  tvMode ? "text-2xl" : "text-lg"
                                }`}
                              >
                                {pilot.name}
                              </p>
                              <p className="text-xs sm:text-sm text-slate-500 truncate">
                                {pilot.vehicle} · {pilot.city}
                              </p>
                            </div>
                          </>
                        ) : (
                          <span className="text-sm italic text-slate-400">
                            A definir
                          </span>
                        )}
                      </div>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* RECENT DRAG RACE RESULTS FEED */}
        {recentRuns.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden no-print">
            <button
              type="button"
              onClick={() => setRecentRunsOpen((v) => !v)}
              aria-expanded={recentRunsOpen}
              aria-controls="ultimos-piques-contenido"
              className="w-full flex items-center justify-between gap-3 p-4 sm:p-5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 shrink-0">
                  <Flag className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-slate-900 leading-none">
                    Últimos Piques
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {recentRunsOpen
                      ? 'Historial reciente en pista · Tocá "Ver llave" para abrir la categoría arriba'
                      : "Historial reciente en pista · Tocá para desplegar"}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 shrink-0">
                <span>{recentRunsOpen ? "Ocultar" : "Ver"}</span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
                    recentRunsOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>

            {recentRunsOpen && (
              <div
                id="ultimos-piques-contenido"
                className="border-t border-slate-100 px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 space-y-4"
              >
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80">
                  {(
                    [
                      { id: "all", label: "Todos" },
                      { id: "autos", label: "Autos" },
                      { id: "motos", label: "Motos" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRecentFilter(opt.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                        recentFilter === opt.id
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {visibleRecentRuns.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Todavía no hay piques finalizados en esta disciplina.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {visibleRecentRuns.map((run, idx) => {
                      const isNewest = idx === 0 && recentFilter === "all";
                      const p1Won = run.match.winnerId === run.pilot1?.id;
                      const p2Won = run.match.winnerId === run.pilot2?.id;
                      const clock = formatRunClock(run.match.finishedAt);

                      const renderRecentLane = (
                        lane: 1 | 2,
                        pilot: Pilot | null,
                        won: boolean,
                        time: string | undefined,
                        breakout: boolean | undefined,
                        foul: boolean | undefined,
                        dns: boolean | undefined,
                        dnf: boolean | undefined
                      ) => (
                        <div
                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 ${
                            won
                              ? "bg-emerald-50 border border-emerald-200/90"
                              : breakout || foul
                                ? "bg-orange-50/70 border border-orange-200/70"
                                : dnf
                                  ? "bg-amber-50/70 border border-amber-200/70"
                                  : dns
                                    ? "bg-slate-100/80 border border-slate-200"
                                    : "bg-slate-50/80 border border-slate-100"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
                              C{lane}
                            </span>
                            {pilot && (
                              <>
                                <PilotNumberBadge
                                  number={pilot.number}
                                  discipline={run.category.discipline}
                                  size={tvMode ? "md" : "sm"}
                                  winner={won}
                                  muted={!won}
                                />
                                <div className="min-w-0">
                                  <p
                                    className={`truncate font-bold leading-tight ${
                                      tvMode ? "text-base" : "text-sm"
                                    } ${
                                      won
                                        ? "text-emerald-950"
                                        : "text-slate-500"
                                    }`}
                                  >
                                    {pilot.name}
                                  </p>
                                  <p className="truncate text-[11px] text-slate-500">
                                    {pilot.vehicle}
                                  </p>
                                </div>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {time && (
                              <span
                                className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded ${
                                  won
                                    ? "bg-emerald-100 text-emerald-800"
                                    : breakout
                                      ? "bg-orange-100 text-orange-800 line-through"
                                      : "bg-white border border-slate-200 text-slate-600"
                                }`}
                              >
                                {time}
                              </span>
                            )}
                            {won && (
                              <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                GANÓ
                              </span>
                            )}
                            {breakout && (
                              <span className="rounded bg-orange-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                SE PASÓ
                              </span>
                            )}
                            {foul && (
                              <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                ROJO
                              </span>
                            )}
                            {dns && (
                              <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                NO LARGÓ
                              </span>
                            )}
                            {dnf && (
                              <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                DNF
                              </span>
                            )}
                          </div>
                        </div>
                      );

                      return (
                        <div
                          key={run.match.id}
                          className={`rounded-xl border p-3 transition-all ${
                            isNewest
                              ? "border-emerald-300 bg-gradient-to-b from-emerald-50/40 to-white shadow-xs"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              {isNewest && (
                                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                                  Último pique
                                </span>
                              )}
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  run.category.discipline === "motos"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-red-100 text-red-800"
                                }`}
                              >
                                {run.category.discipline === "motos"
                                  ? "Motos"
                                  : "Autos"}{" "}
                                · {run.category.name}
                              </span>
                              <span className="text-[11px] font-medium text-slate-500 truncate">
                                {run.roundName}
                              </span>
                              {clock && (
                                <span className="text-[11px] font-mono text-slate-400">
                                  · {clock} hs
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => jumpToCategory(run.category)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-red-300 hover:text-red-700 shrink-0 transition-colors"
                            >
                              Ver llave
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            {renderRecentLane(
                              1,
                              run.pilot1,
                              p1Won,
                              run.match.time1,
                              run.match.breakout1,
                              run.match.foul1,
                              run.match.dns1,
                              run.match.dnf1
                            )}
                            {renderRecentLane(
                              2,
                              run.pilot2,
                              p2Won,
                              run.match.time2,
                              run.match.breakout2,
                              run.match.foul2,
                              run.match.dns2,
                              run.match.dnf2
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* When a live bracket is running, keep Tiradas Libres history right below */}
        {liveCategory && freeRunsSection}

        {/* Official Claims & Rules Notice */}
        <section
          aria-label="Aviso importante sobre reclamos"
          className="rounded-2xl border border-amber-200/90 bg-amber-50/70 shadow-2xs overflow-hidden no-print"
        >
          <button
            type="button"
            onClick={() => setClaimsNoticeOpen((v) => !v)}
            aria-expanded={claimsNoticeOpen}
            aria-controls="aviso-reclamos-contenido"
            className="w-full flex items-center justify-between gap-3 p-4 sm:p-5 text-left hover:bg-amber-100/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 border border-amber-200 text-amber-800 shrink-0">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-amber-950 leading-none">
                  Aviso Importante · Reclamos
                </h2>
                <p className="text-xs text-amber-800/90 mt-0.5">
                  {claimsNoticeOpen
                    ? "Reglamento de mesa de control y organización"
                    : "Plazo de 5 min · Piloto o mecánico · Tocá para desplegar"}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white/80 px-2.5 py-1.5 text-xs font-bold text-amber-900 shrink-0">
              <span>{claimsNoticeOpen ? "Ocultar" : "Ver"}</span>
              <ChevronDown
                className={`h-4 w-4 text-amber-700 transition-transform duration-200 ${
                  claimsNoticeOpen ? "rotate-180" : ""
                }`}
              />
            </span>
          </button>

          {claimsNoticeOpen && (
            <div
              id="aviso-reclamos-contenido"
              className="border-t border-amber-200/70 px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4"
            >
              <ul className="space-y-1.5 text-xs sm:text-sm text-amber-950/90 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-600 shrink-0" />
                  <span>
                    <strong className="font-bold text-amber-950">
                      Hasta 5 minutos para reclamar:
                    </strong>{" "}
                    cualquier reclamo sobre resultados, tiempos o cruces debe
                    realizarse dentro de los{" "}
                    <strong className="font-bold text-amber-950">
                      5 minutos
                    </strong>{" "}
                    posteriores al cierre del pique.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-600 shrink-0" />
                  <span>
                    <strong className="font-bold text-amber-950">
                      Pasado ese plazo no hay lugar a reclamo:
                    </strong>{" "}
                    si ya transcurrieron los 5 minutos —o si ya avanzó la
                    siguiente ronda— el resultado queda firme y{" "}
                    <strong className="font-bold text-amber-950">
                      no se puede modificar
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-600 shrink-0" />
                  <span>
                    <strong className="font-bold text-amber-950">
                      Piloto o mecánico:
                    </strong>{" "}
                    el reclamo puede presentarlo el{" "}
                    <strong className="font-bold text-amber-950">
                      piloto o su mecánico
                    </strong>
                    , acercándose personalmente a la mesa de control.
                  </span>
                </li>
              </ul>
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 no-print">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong>Picadas La Rioja</strong> — Sistema de Llaves y Pilotos en
            Vivo
          </span>
          <span>Actualización automática para público y pantallas</span>
        </div>
      </footer>
    </div>
  );
}
