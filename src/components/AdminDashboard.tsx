"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bike,
  Car,
  Users,
  GitBranch,
  Sliders,
  Layers,
  Plus,
  Shuffle,
  ListOrdered,
  ArrowLeftRight,
  Trash2,
  Printer,
  ExternalLink,
  CheckCircle2,
  Circle,
  Edit3,
  Save,
  X,
  Download,
  Upload,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  Lock,
  Search,
  RefreshCw,
  Timer,
  Play,
  Square,
  Radio,
} from "lucide-react";
import type {
  AppState,
  Category,
  Discipline,
  EventInfo,
  Match,
  Pilot,
} from "@/types/racing";
import { BrandLogo } from "@/components/BrandLogo";
import { PilotNumberBadge } from "@/components/PilotNumberBadge";
import { BracketView } from "@/components/BracketView";
import { parseRaceTime, sanitizeRaceTimeInput } from "@/lib/bracket-engine";

type AdminTab = "brackets" | "pilots" | "categories" | "event";

export function AdminDashboard() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Optional PIN lock
  const [pinInput, setPinInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);

  const [tab, setTab] = useState<AdminTab>("brackets");

  // Bracket management state
  const [bracketDiscipline, setBracketDiscipline] =
    useState<Discipline>("autos");
  const [bracketCategoryId, setBracketCategoryId] = useState<string>("");
  const [onlyCheckedIn, setOnlyCheckedIn] = useState(true);
  const [swapMode, setSwapMode] = useState(false);

  // Pilot form state
  const [pilotFormDiscipline, setPilotFormDiscipline] =
    useState<Discipline>("autos");
  const [pilotNumber, setPilotNumber] = useState("");
  const [pilotName, setPilotName] = useState("");
  const [pilotVehicle, setPilotVehicle] = useState("");
  const [pilotCity, setPilotCity] = useState("La Rioja Capital");
  const [pilotCategoryId, setPilotCategoryId] = useState("");
  const [pilotCheckedIn, setPilotCheckedIn] = useState(true);
  const [editingPilotId, setEditingPilotId] = useState<string | null>(null);

  // Pilot list filters
  const [pilotSearch, setPilotSearch] = useState("");
  const [pilotFilterDiscipline, setPilotFilterDiscipline] = useState<
    "all" | Discipline
  >("all");
  const [pilotFilterCategory, setPilotFilterCategory] = useState<string>("all");

  // Category creation & inline minTime edits
  const [newCatName, setNewCatName] = useState("");
  const [newCatDiscipline, setNewCatDiscipline] =
    useState<Discipline>("motos");
  const [newCatMinTime, setNewCatMinTime] = useState("");
  const [minTimeDrafts, setMinTimeDrafts] = useState<Record<string, string>>(
    {}
  );

  // Event form draft
  const [eventDraft, setEventDraft] = useState<EventInfo | null>(null);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AppState;
      setState(data);
      setEventDraft(data.event);
      if (!data.event.adminPin) {
        setUnlocked(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Derived maps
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

  const bracketCategories = useMemo(() => {
    if (!state) return [];
    return state.categories
      .filter((c) => c.active && c.discipline === bracketDiscipline)
      .sort((a, b) => a.order - b.order);
  }, [state, bracketDiscipline]);

  const effectiveBracketCategoryId = useMemo(() => {
    if (!state || bracketCategories.length === 0) return "";
    if (bracketCategories.some((c) => c.id === bracketCategoryId)) {
      return bracketCategoryId;
    }
    const withBracket = bracketCategories.find((c) => state.brackets[c.id]);
    return (withBracket ?? bracketCategories[0]).id;
  }, [state, bracketCategories, bracketCategoryId]);

  const pilotFormCategories = useMemo(() => {
    if (!state) return [];
    return state.categories
      .filter((c) => c.active && c.discipline === pilotFormDiscipline)
      .sort((a, b) => a.order - b.order);
  }, [state, pilotFormDiscipline]);

  const effectivePilotCategoryId = useMemo(() => {
    if (pilotFormCategories.length === 0) return "";
    if (pilotFormCategories.some((c) => c.id === pilotCategoryId)) {
      return pilotCategoryId;
    }
    return pilotFormCategories[0].id;
  }, [pilotFormCategories, pilotCategoryId]);

  // Duplicate pilot number detection inside the same category
  const duplicateNumberWarning = useMemo(() => {
    if (!state || !pilotNumber.trim() || !effectivePilotCategoryId) return false;
    const norm = pilotNumber.trim().toLowerCase();
    return state.pilots.some(
      (p) =>
        p.categoryId === effectivePilotCategoryId &&
        p.number.trim().toLowerCase() === norm &&
        p.id !== editingPilotId
    );
  }, [state, pilotNumber, effectivePilotCategoryId, editingPilotId]);

  // Helper to call API and update state
  async function apiCall(
    url: string,
    method: "POST" | "PATCH" | "PUT" | "DELETE",
    body?: unknown,
    successMsg?: string
  ): Promise<boolean> {
    setSaving(true);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "Ocurrió un error");
        return false;
      }
      setState(data as AppState);
      setEventDraft((data as AppState).event);
      if (successMsg) showToast("ok", successMsg);
      return true;
    } catch {
      showToast("err", "Error de conexión con el servidor");
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Pilot CRUD handlers
  async function handleSavePilot(e: React.FormEvent) {
    e.preventDefault();
    if (!pilotNumber.trim() || !pilotName.trim() || !effectivePilotCategoryId) {
      showToast("err", "Completá número, nombre y categoría");
      return;
    }

    if (editingPilotId) {
      const ok = await apiCall(
        "/api/pilots",
        "PATCH",
        {
          id: editingPilotId,
          number: pilotNumber,
          name: pilotName,
          vehicle: pilotVehicle,
          city: pilotCity,
          categoryId: effectivePilotCategoryId,
          checkedIn: pilotCheckedIn,
        },
        "Piloto actualizado"
      );
      if (ok) resetPilotForm();
    } else {
      const ok = await apiCall(
        "/api/pilots",
        "POST",
        {
          number: pilotNumber,
          name: pilotName,
          vehicle: pilotVehicle,
          city: pilotCity,
          categoryId: effectivePilotCategoryId,
          checkedIn: pilotCheckedIn,
        },
        `Piloto #${pilotNumber.trim()} inscripto`
      );
      if (ok) {
        setPilotNumber("");
        setPilotName("");
        setPilotVehicle("");
      }
    }
  }

  function startEditPilot(p: Pilot) {
    setEditingPilotId(p.id);
    setPilotFormDiscipline(p.discipline);
    setPilotCategoryId(p.categoryId);
    setPilotNumber(p.number);
    setPilotName(p.name);
    setPilotVehicle(p.vehicle);
    setPilotCity(p.city);
    setPilotCheckedIn(p.checkedIn);
  }

  function resetPilotForm() {
    setEditingPilotId(null);
    setPilotNumber("");
    setPilotName("");
    setPilotVehicle("");
    setPilotCity("La Rioja Capital");
    setPilotCheckedIn(true);
  }

  async function handleToggleCheckedIn(pilot: Pilot) {
    await apiCall("/api/pilots", "PATCH", {
      id: pilot.id,
      checkedIn: !pilot.checkedIn,
    });
  }

  async function handleDeletePilot(pilot: Pilot) {
    if (!window.confirm(`¿Eliminar al piloto #${pilot.number} ${pilot.name}?`)) {
      return;
    }
    await apiCall(
      `/api/pilots?id=${encodeURIComponent(pilot.id)}`,
      "DELETE",
      undefined,
      "Piloto eliminado"
    );
  }

  // Bracket actions
  async function handleGenerateBracket(mode: "random" | "seeded") {
    if (!effectiveBracketCategoryId) return;
    if (
      state?.brackets[effectiveBracketCategoryId] &&
      !window.confirm(
        "Ya existe una llave para esta categoría. ¿Querés reemplazarla con un nuevo armado?"
      )
    ) {
      return;
    }
    setSwapMode(false);
    await apiCall(
      "/api/brackets",
      "POST",
      {
        action: "generate",
        categoryId: effectiveBracketCategoryId,
        mode,
        onlyCheckedIn,
      },
      mode === "random"
        ? "Llave sorteada aleatoriamente"
        : "Llave armada por número de piloto"
    );
  }

  async function handleRecordResult(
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
  ) {
    await apiCall(
      "/api/brackets",
      "POST",
      {
        action: "recordResult",
        categoryId: effectiveBracketCategoryId,
        matchId,
        ...payload,
      },
      "Resultado calculado y guardado"
    );
  }

  async function handleClearResult(matchId: string) {
    await apiCall(
      "/api/brackets",
      "POST",
      {
        action: "clearResult",
        categoryId: effectiveBracketCategoryId,
        matchId,
      },
      "Resultado del cruce reiniciado"
    );
  }

  async function handleToggleLive(match: Match) {
    const nextStatus =
      match.status === "live"
        ? match.winnerId
          ? "finished"
          : "pending"
        : "live";
    await apiCall(
      "/api/brackets",
      "POST",
      {
        action: "updateMatch",
        categoryId: effectiveBracketCategoryId,
        matchId: match.id,
        status: nextStatus,
        exclusiveLive: true,
      },
      nextStatus === "live"
        ? "Cruce marcado EN PISTA en la vista pública"
        : "Cruce quitado de pista"
    );
  }

  async function handleAutoLiveMatch(match: Match) {
    if (match.status === "live" || match.winnerId) return;
    await apiCall("/api/brackets", "POST", {
      action: "updateMatch",
      categoryId: effectiveBracketCategoryId,
      matchId: match.id,
      status: "live",
      exclusiveLive: true,
    });
  }

  async function handleSwapSlots(
    slotA: { matchIndex: number; lane: 1 | 2 },
    slotB: { matchIndex: number; lane: 1 | 2 }
  ) {
    await apiCall(
      "/api/brackets",
      "POST",
      {
        action: "swapSlots",
        categoryId: effectiveBracketCategoryId,
        slotA,
        slotB,
      },
      "Pilotos intercambiados en la llave"
    );
  }

  async function handleDeleteBracket() {
    if (!effectiveBracketCategoryId) return;
    if (!window.confirm("¿Eliminar esta llave?")) return;
    setSwapMode(false);
    await apiCall(
      "/api/brackets",
      "POST",
      { action: "delete", categoryId: effectiveBracketCategoryId },
      "Llave eliminada"
    );
  }

  async function handleGenerateAndStartLive() {
    if (!effectiveBracketCategoryId) return;
    const cat = categoriesById[effectiveBracketCategoryId];
    setSwapMode(false);
    await apiCall(
      "/api/brackets",
      "POST",
      {
        action: "generate",
        categoryId: effectiveBracketCategoryId,
        mode: "random",
        onlyCheckedIn,
        startLive: true,
      },
      cat
        ? `Llave iniciada EN VIVO: ${cat.discipline === "motos" ? "Motos" : "Autos"} · ${cat.name}`
        : "Llave iniciada en vivo"
    );
  }

  async function handleStartLiveBracket(categoryId: string) {
    const cat = categoriesById[categoryId];
    await apiCall(
      "/api/brackets",
      "POST",
      { action: "setLiveCategory", categoryId },
      cat
        ? `Llave iniciada EN VIVO: ${cat.discipline === "motos" ? "Motos" : "Autos"} · ${cat.name}`
        : "Llave iniciada en vivo"
    );
  }

  async function handleStopLiveBracket() {
    await apiCall(
      "/api/brackets",
      "POST",
      { action: "stopLiveCategory" },
      "Llave en vivo detenida"
    );
  }

  // Category handlers
  function parseMinTimeInput(raw: string): number | null {
    return parseRaceTime(raw);
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const parsedMinTime = parseMinTimeInput(newCatMinTime);
    const ok = await apiCall(
      "/api/categories",
      "POST",
      {
        name: newCatName.trim(),
        discipline: newCatDiscipline,
        minTime: parsedMinTime,
      },
      "Categoría agregada"
    );
    if (ok) {
      setNewCatName("");
      setNewCatMinTime("");
    }
  }

  async function handleUpdateCategoryMinTime(cat: Category, rawValue: string) {
    const parsed = parseMinTimeInput(rawValue);
    const currentVal = cat.minTime ?? null;
    if (parsed === currentVal) {
      setMinTimeDrafts((prev) => {
        const next = { ...prev };
        delete next[cat.id];
        return next;
      });
      return;
    }
    const ok = await apiCall(
      "/api/categories",
      "PATCH",
      { id: cat.id, minTime: parsed },
      parsed
        ? `Tope de ${cat.name}: ${parsed.toFixed(2)}s (menor = se pasa)`
        : `${cat.name} configurada sin tope (Libre)`
    );
    if (ok) {
      setMinTimeDrafts((prev) => {
        const next = { ...prev };
        delete next[cat.id];
        return next;
      });
    }
  }

  async function handleToggleCategory(cat: Category) {
    await apiCall("/api/categories", "PATCH", {
      id: cat.id,
      active: !cat.active,
    });
  }

  async function handleDeleteCategory(cat: Category) {
    if (
      !window.confirm(
        `¿Eliminar la categoría "${cat.name}" y todos sus pilotos/llave?`
      )
    ) {
      return;
    }
    await apiCall(
      `/api/categories?id=${encodeURIComponent(cat.id)}`,
      "DELETE",
      undefined,
      "Categoría eliminada"
    );
  }

  // Event & backup handlers
  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!eventDraft) return;
    await apiCall("/api/event", "PATCH", eventDraft, "Evento actualizado");
  }

  function handleExportJson() {
    if (!state) return;
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `picadas-la-rioja-${state.event.date || "backup"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiCall("/api/state", "PUT", parsed, "Respaldo importado con éxito");
    } catch {
      showToast("err", "El archivo JSON no es válido");
    } finally {
      e.target.value = "";
    }
  }

  async function handleReset(mode: "clean" | "demo") {
    const msg =
      mode === "clean"
        ? "¿Vaciar todos los pilotos y llaves para empezar una fecha limpia desde cero? (Se conservan las categorías de Motos y Autos)"
        : "¿Restaurar los datos de ejemplo con pilotos y llaves de demostración?";
    if (!window.confirm(msg)) return;
    await apiCall(
      "/api/reset",
      "POST",
      { mode },
      mode === "clean"
        ? "Fecha limpia lista para nuevas inscripciones"
        : "Datos de ejemplo restaurados"
    );
  }

  // Filtered pilots for Pilots table
  const filteredPilots = useMemo(() => {
    if (!state) return [];
    const q = pilotSearch.trim().toLowerCase().replace(/^#/, "");
    return state.pilots
      .filter((p) => {
        if (
          pilotFilterDiscipline !== "all" &&
          p.discipline !== pilotFilterDiscipline
        ) {
          return false;
        }
        if (
          pilotFilterCategory !== "all" &&
          p.categoryId !== pilotFilterCategory
        ) {
          return false;
        }
        if (
          q &&
          !p.number.toLowerCase().includes(q) &&
          !p.name.toLowerCase().includes(q) &&
          !p.vehicle.toLowerCase().includes(q) &&
          !p.city.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.discipline !== b.discipline) {
          return a.discipline.localeCompare(b.discipline);
        }
        if (a.categoryId !== b.categoryId) {
          return a.categoryId.localeCompare(b.categoryId);
        }
        const na = parseInt(a.number.replace(/\D/g, ""), 10);
        const nb = parseInt(b.number.replace(/\D/g, ""), 10);
        if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
        return a.number.localeCompare(b.number, "es");
      });
  }, [state, pilotSearch, pilotFilterDiscipline, pilotFilterCategory]);

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA]">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <RefreshCw className="h-7 w-7 animate-spin text-red-600" />
          <p className="text-sm font-medium">Cargando panel de gestión...</p>
        </div>
      </div>
    );
  }

  // Optional PIN Screen
  if (state.event.adminPin && !unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-col items-center text-center gap-3">
            <BrandLogo compact />
            <div className="h-11 w-11 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold uppercase text-slate-900">
                Acceso Gestión Interna
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Ingresá el PIN configurado por la organización.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pinInput === state.event.adminPin) {
                setUnlocked(true);
              } else {
                showToast("err", "PIN incorrecto");
              }
            }}
            className="space-y-3"
          >
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Ingresar PIN..."
              autoFocus
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center text-lg tracking-widest font-mono text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
            />
            {toast && (
              <p className="text-center text-xs font-semibold text-red-600">
                {toast.text}
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 transition-colors"
            >
              Ingresar
            </button>
          </form>

          <div className="text-center">
            <Link
              href="/"
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline"
            >
              Volver a la vista pública
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const selectedBracketCategory = effectiveBracketCategoryId
    ? categoriesById[effectiveBracketCategoryId] ?? null
    : null;
  const currentBracket = effectiveBracketCategoryId
    ? state.brackets[effectiveBracketCategoryId]
    : undefined;
  const liveCategory = state.event.liveCategoryId
    ? categoriesById[state.event.liveCategoryId] ?? null
    : null;
  const isCurrentBracketLive =
    Boolean(effectiveBracketCategoryId) &&
    state.event.liveCategoryId === effectiveBracketCategoryId;
  const currentCategoryPilots = state.pilots.filter(
    (p) => p.categoryId === effectiveBracketCategoryId
  );
  const currentEligiblePilots = onlyCheckedIn
    ? currentCategoryPilots.filter((p) => p.checkedIn)
    : currentCategoryPilots;

  // Quick KPIs
  const totalPilots = state.pilots.length;
  const verifiedPilots = state.pilots.filter((p) => p.checkedIn).length;
  const activeCategoriesCount = state.categories.filter((c) => c.active).length;
  const activeBracketsCount = Object.keys(state.brackets).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-slate-900">
      {/* Top Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-slate-900 via-red-600 to-amber-500 no-print" />

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm no-print">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo compact />
            <span className="rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-red-700">
              Gestión Interna
            </span>
          </div>

          <div className="flex items-center gap-2">
            {saving && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-1">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-red-600" />
                Guardando...
              </span>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Vista Pública
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 border-t border-slate-100 flex items-center gap-1 overflow-x-auto">
          {[
            {
              id: "brackets" as const,
              label: "Armador de Llaves",
              icon: GitBranch,
              badge: activeBracketsCount,
            },
            {
              id: "pilots" as const,
              label: "Pilotos e Inscripciones",
              icon: Users,
              badge: totalPilots,
            },
            {
              id: "categories" as const,
              label: "Categorías",
              icon: Layers,
              badge: state.categories.filter((c) => c.active).length,
            },
            {
              id: "event" as const,
              label: "Evento y Respaldo",
              icon: Sliders,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? "border-red-600 text-red-600"
                    : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      active
                        ? "bg-red-50 text-red-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 no-print">
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ${
              toast.type === "ok"
                ? "border-emerald-200 bg-white text-emerald-800"
                : "border-red-200 bg-white text-red-700"
            }`}
          >
            {toast.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-6">
        {/* KPI Summary Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pilotos Inscriptos
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-slate-900">
              {totalPilots}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {state.pilots.filter((p) => p.discipline === "autos").length}{" "}
              autos ·{" "}
              {state.pilots.filter((p) => p.discipline === "motos").length}{" "}
              motos
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Presentes / Verificados
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-emerald-600">
              {verifiedPilots}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Listos para entrar a llave
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Categorías Activas
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-slate-900">
              {activeCategoriesCount}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {state.categories.filter((c) => c.active && c.discipline === "motos").length}{" "}
              motos ·{" "}
              {state.categories.filter((c) => c.active && c.discipline === "autos").length}{" "}
              autos
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Llaves Activas
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-red-600">
              {activeBracketsCount}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Visibles en tiempo real al público
            </p>
          </div>
        </section>

        {/* ===================== TAB 1: BRACKETS ===================== */}
        {tab === "brackets" && (
          <div className="space-y-5">
            {/* Active Live Bracket Status Banner */}
            <section
              className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print ${
                liveCategory
                  ? "border-red-200 bg-red-50/80 text-red-950"
                  : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {liveCategory ? (
                  <>
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
                    </span>
                    <Radio className="h-4 w-4 text-red-600 shrink-0" />
                    <span className="text-sm font-semibold">
                      Llave activa en vivo:{" "}
                      <strong className="uppercase">
                        {liveCategory.discipline === "motos"
                          ? "Motos"
                          : "Autos"}{" "}
                        · {liveCategory.name}
                      </strong>
                    </span>
                  </>
                ) : (
                  <>
                    <Radio className="h-4 w-4 text-slate-400 shrink-0" />
                    <span className="text-sm font-medium text-slate-600">
                      Ninguna llave iniciada en vivo. Seleccioná una categoría y
                      tocá <strong>Iniciar Llave</strong> para activarla en la
                      vista pública.
                    </span>
                  </>
                )}
              </div>

              {liveCategory && (
                <div className="flex items-center gap-2">
                  {liveCategory.id !== effectiveBracketCategoryId && (
                    <button
                      type="button"
                      onClick={() => {
                        setBracketDiscipline(liveCategory.discipline);
                        setBracketCategoryId(liveCategory.id);
                        setSwapMode(false);
                      }}
                      className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
                    >
                      Ir a la llave en vivo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleStopLiveBracket}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Detener en vivo
                  </button>
                </div>
              )}
            </section>

            {/* Discipline & Category Picker */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4 no-print">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setBracketDiscipline("autos")}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
                      bracketDiscipline === "autos"
                        ? "bg-white text-red-600 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Car className="h-4 w-4" />
                    Autos
                    {liveCategory?.discipline === "autos" && (
                      <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBracketDiscipline("motos")}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
                      bracketDiscipline === "motos"
                        ? "bg-white text-amber-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Bike className="h-4 w-4" />
                    Motos
                    {liveCategory?.discipline === "motos" && (
                      <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse" />
                    )}
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyCheckedIn}
                    onChange={(e) => setOnlyCheckedIn(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  Incluir solo pilotos verificados/presentes al armar llave
                </label>
              </div>

              <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible items-center gap-2 pt-2 border-t border-slate-100 -mx-4 px-4 sm:mx-0 sm:px-0">
                {bracketCategories.map((cat) => {
                  const count = state.pilots.filter(
                    (p) => p.categoryId === cat.id
                  ).length;
                  const hasBracket = Boolean(state.brackets[cat.id]);
                  const isCatLive = state.event.liveCategoryId === cat.id;
                  const selected = cat.id === effectiveBracketCategoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setBracketCategoryId(cat.id);
                        setSwapMode(false);
                      }}
                      className={`inline-flex items-center gap-2 shrink-0 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-all ${
                        selected
                          ? bracketDiscipline === "motos"
                            ? "border-amber-500 bg-amber-50 text-amber-900"
                            : "border-red-600 bg-red-600 text-white"
                          : isCatLive
                            ? "border-red-400 bg-red-50 text-red-900 hover:bg-red-100"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span>{cat.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                          selected
                            ? bracketDiscipline === "motos"
                              ? "bg-amber-200 text-amber-950"
                              : "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {count}
                      </span>
                      {isCatLive ? (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                            selected && bracketDiscipline === "autos"
                              ? "bg-white text-red-600"
                              : "bg-red-600 text-white"
                          }`}
                        >
                          EN VIVO
                        </span>
                      ) : hasBracket ? (
                        <span
                          title="Llave armada (en espera)"
                          className={`h-2 w-2 rounded-full ${
                            selected && bracketDiscipline === "autos"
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

            {/* Bracket Workspace */}
            {selectedBracketCategory && (
              <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden print-expand">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-4 no-print">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-display text-2xl font-extrabold uppercase text-slate-900">
                        {selectedBracketCategory.discipline === "motos"
                          ? "Motos"
                          : "Autos"}{" "}
                        — {selectedBracketCategory.name}
                      </h2>

                      {/* Inline Quick-Edit Category Breakout Limit (Tope) */}
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50/80 px-2.5 py-1">
                        <Timer className="h-3.5 w-3.5 text-orange-700 shrink-0" />
                        <span className="text-[11px] font-bold uppercase tracking-wide text-orange-900">
                          Se pasa (&lt; seg):
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          maxLength={6}
                          value={
                            minTimeDrafts[selectedBracketCategory.id] ??
                            (selectedBracketCategory.minTime != null
                              ? selectedBracketCategory.minTime.toFixed(2)
                              : "")
                          }
                          onChange={(e) =>
                            setMinTimeDrafts((prev) => {
                              const currentVal =
                                prev[selectedBracketCategory.id] ??
                                (selectedBracketCategory.minTime != null
                                  ? selectedBracketCategory.minTime.toFixed(2)
                                  : "");
                              return {
                                ...prev,
                                [selectedBracketCategory.id]:
                                  sanitizeRaceTimeInput(
                                    e.target.value,
                                    currentVal
                                  ),
                              };
                            })
                          }
                          onBlur={(e) =>
                            handleUpdateCategoryMinTime(
                              selectedBracketCategory,
                              e.target.value
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.currentTarget.blur();
                            }
                          }}
                          placeholder="Libre"
                          className="w-16 rounded border border-orange-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-bold text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                        <span className="text-[11px] font-semibold text-orange-800">
                          s
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {currentEligiblePilots.length} pilotos disponibles para
                      llave ({currentCategoryPilots.length} inscriptos totales)
                      {selectedBracketCategory.minTime
                        ? ` · Tope actual: ${selectedBracketCategory.minTime.toFixed(2)}s (si hace menos, SE PASÓ)`
                        : " · Categoría Libre (sin tope de tiempo)"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {currentBracket &&
                      (isCurrentBracketLive ? (
                        <button
                          type="button"
                          onClick={handleStopLiveBracket}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide text-white shadow-xs hover:bg-red-700 transition-colors"
                        >
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                          </span>
                          En Vivo · Detener
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleStartLiveBracket(effectiveBracketCategoryId)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white shadow-xs hover:bg-emerald-700 transition-colors"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Iniciar Llave en Vivo
                        </button>
                      ))}

                    <button
                      type="button"
                      onClick={() => handleGenerateBracket("random")}
                      disabled={currentEligiblePilots.length < 2}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      Sortear Aleatorio
                    </button>

                    <button
                      type="button"
                      onClick={() => handleGenerateBracket("seeded")}
                      disabled={currentEligiblePilots.length < 2}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <ListOrdered className="h-3.5 w-3.5" />
                      Armar por N°
                    </button>

                    {currentBracket && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSwapMode((v) => !v)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                            swapMode
                              ? "border-amber-500 bg-amber-100 text-amber-900"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          {swapMode ? "Listo Intercambio" : "Intercambiar"}
                        </button>

                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Imprimir
                        </button>

                        <button
                          type="button"
                          onClick={handleDeleteBracket}
                          title="Borrar llave"
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-5">
                  {currentBracket ? (
                    <div className="relative">
                      <div
                        className={
                          !isCurrentBracketLive && !swapMode
                            ? "opacity-30 pointer-events-none select-none transition-opacity duration-200 print:opacity-100"
                            : "transition-opacity duration-200"
                        }
                      >
                        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 no-print">
                          <strong>Control por tiempo:</strong> cargá los segundos
                          de Carril 1 y Carril 2 y tocá{" "}
                          <strong className="text-slate-900">Definir</strong> (o
                          presioná Enter). El sistema avanza automáticamente al
                          ganador y detecta si algún piloto{" "}
                          <strong className="text-orange-700">SE PASÓ</strong> del
                          tope de la categoría. Usá{" "}
                          <strong className="text-red-700">R</strong> (Rojo),{" "}
                          <strong className="text-slate-800">NL</strong> (No
                          largó) o{" "}
                          <strong className="text-amber-700">DNF</strong> (No
                          finalizó).
                        </div>

                        <BracketView
                          bracket={currentBracket}
                          category={selectedBracketCategory}
                          pilotsById={pilotsById}
                          mode="admin"
                          swapMode={swapMode}
                          onRecordResult={handleRecordResult}
                          onClearResult={handleClearResult}
                          onToggleLive={handleToggleLive}
                          onAutoLive={handleAutoLiveMatch}
                          onSwapSlots={handleSwapSlots}
                        />
                      </div>

                      {!isCurrentBracketLive && !swapMode && (
                        <div className="absolute inset-0 z-10 flex items-start justify-center pt-8 sm:pt-20 px-4 no-print">
                          <div className="flex flex-col items-center text-center rounded-2xl border border-slate-200/90 bg-white/85 backdrop-blur-xs px-7 py-6 shadow-xl">
                            <button
                              type="button"
                              onClick={() =>
                                handleStartLiveBracket(
                                  effectiveBracketCategoryId
                                )
                              }
                              disabled={saving}
                              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
                            >
                              <Play className="h-4 w-4 fill-current" />
                              Iniciar Llave
                            </button>
                            <p className="mt-2.5 text-xs font-medium text-slate-600 max-w-xs">
                              Activá esta llave para mostrarla en vivo al público
                              y cargar los tiempos.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-14 px-6 text-center flex flex-col items-center">
                      {currentEligiblePilots.length >= 2 ? (
                        <button
                          type="button"
                          onClick={handleGenerateAndStartLive}
                          disabled={saving}
                          className="mb-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          Iniciar Llave
                        </button>
                      ) : (
                        <GitBranch className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                      )}
                      <h3 className="font-display text-xl font-bold uppercase text-slate-700">
                        Sin llave generada en {selectedBracketCategory.name}
                      </h3>
                      <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                        {currentEligiblePilots.length >= 2
                          ? `Tenés ${currentEligiblePilots.length} pilotos listos. Presioná "Iniciar Llave" para generarla y mostrarla en vivo al instante, o usá "Sortear Aleatorio" / "Armar por N°".`
                          : "Se necesitan al menos 2 pilotos disponibles en esta categoría para armar la llave."}
                      </p>
                      {currentEligiblePilots.length < 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPilotFormDiscipline(
                              selectedBracketCategory.discipline
                            );
                            setPilotCategoryId(selectedBracketCategory.id);
                            setTab("pilots");
                          }}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Cargar pilotos en {selectedBracketCategory.name}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* ===================== TAB 2: PILOTS ===================== */}
        {tab === "pilots" && (
          <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
            {/* Registration / Edit Form */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:sticky lg:top-32">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-xl font-extrabold uppercase text-slate-900">
                  {editingPilotId ? "Editar Piloto" : "Inscribir Piloto"}
                </h2>
                {editingPilotId && (
                  <button
                    type="button"
                    onClick={resetPilotForm}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancelar
                  </button>
                )}
              </div>

              <form onSubmit={handleSavePilot} className="space-y-3.5">
                {/* Discipline toggle */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPilotFormDiscipline("autos")}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-colors ${
                      pilotFormDiscipline === "autos"
                        ? "border-red-600 bg-red-50 text-red-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Car className="h-4 w-4" />
                    Autos
                  </button>
                  <button
                    type="button"
                    onClick={() => setPilotFormDiscipline("motos")}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-colors ${
                      pilotFormDiscipline === "motos"
                        ? "border-amber-500 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Bike className="h-4 w-4" />
                    Motos
                  </button>
                </div>

                <div className="grid grid-cols-[110px_1fr] gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      N° Piloto *
                    </label>
                    <input
                      type="text"
                      value={pilotNumber}
                      onChange={(e) => setPilotNumber(e.target.value)}
                      placeholder="ej: 14"
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-lg font-extrabold italic text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Categoría *
                    </label>
                    <select
                      value={effectivePilotCategoryId}
                      onChange={(e) => setPilotCategoryId(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
                    >
                      {pilotFormCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {duplicateNumberWarning && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>
                      Ya existe el número #{pilotNumber} en esta categoría.
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre y Apellido *
                  </label>
                  <input
                    type="text"
                    value={pilotName}
                    onChange={(e) => setPilotName(e.target.value)}
                    placeholder="ej: Lucas Ferreyra"
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehículo / Moto
                  </label>
                  <input
                    type="text"
                    value={pilotVehicle}
                    onChange={(e) => setPilotVehicle(e.target.value)}
                    placeholder={
                      pilotFormDiscipline === "motos"
                        ? "ej: Honda Wave 110"
                        : "ej: Fiat 147 1.6"
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Localidad
                  </label>
                  <input
                    type="text"
                    value={pilotCity}
                    onChange={(e) => setPilotCity(e.target.value)}
                    placeholder="ej: La Rioja Capital"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
                  />
                </div>

                <div className="flex items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pilotCheckedIn}
                      onChange={(e) => setPilotCheckedIn(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Verificado / Presente en pista
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-red-700 transition-colors"
                >
                  {editingPilotId ? (
                    <>
                      <Save className="h-4 w-4" />
                      Guardar Cambios
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Agregar Piloto
                    </>
                  )}
                </button>
              </form>
            </section>

            {/* Registered Pilots List */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-extrabold uppercase text-slate-900">
                    Listado de Pilotos ({filteredPilots.length})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pilotFilterDiscipline}
                      onChange={(e) => {
                        setPilotFilterDiscipline(
                          e.target.value as "all" | Discipline
                        );
                        setPilotFilterCategory("all");
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      <option value="all">Todas las disciplinas</option>
                      <option value="autos">Solo Autos</option>
                      <option value="motos">Solo Motos</option>
                    </select>

                    <select
                      value={pilotFilterCategory}
                      onChange={(e) => setPilotFilterCategory(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      <option value="all">Todas las categorías</option>
                      {state.categories
                        .filter(
                          (c) =>
                            pilotFilterDiscipline === "all" ||
                            c.discipline === pilotFilterDiscipline
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.discipline === "motos" ? "Motos" : "Autos"} —{" "}
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={pilotSearch}
                    onChange={(e) => setPilotSearch(e.target.value)}
                    placeholder="Buscar por número, piloto, vehículo o localidad..."
                    className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              {filteredPilots.length === 0 ? (
                <div className="py-12 px-6 text-center text-sm text-slate-500">
                  No se encontraron pilotos con los filtros actuales.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">N°</th>
                        <th className="py-3 px-4">Piloto / Vehículo</th>
                        <th className="py-3 px-4">Categoría</th>
                        <th className="py-3 px-4 text-center">Estado</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredPilots.map((pilot) => {
                        const cat = categoriesById[pilot.categoryId];
                        return (
                          <tr
                            key={pilot.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <PilotNumberBadge
                                number={pilot.number}
                                discipline={pilot.discipline}
                                size="md"
                              />
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-bold text-slate-900">
                                {pilot.name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {pilot.vehicle} · {pilot.city}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                                  pilot.discipline === "motos"
                                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                                    : "bg-red-50 text-red-700 border border-red-200"
                                }`}
                              >
                                {pilot.discipline === "motos"
                                  ? "Motos"
                                  : "Autos"}{" "}
                                · {cat?.name ?? "—"}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleCheckedIn(pilot)}
                                  title="Cambiar verificación técnica / presencia"
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                    pilot.checkedIn
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                      : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                  }`}
                                >
                                  {pilot.checkedIn ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : (
                                    <Circle className="h-3 w-3" />
                                  )}
                                  {pilot.checkedIn ? "Presente" : "Ausente"}
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditPilot(pilot)}
                                  title="Editar piloto"
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePilot(pilot)}
                                  title="Eliminar piloto"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ===================== TAB 3: CATEGORIES ===================== */}
        {tab === "categories" && (
          <div className="space-y-6">
            {/* Add Category Bar */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h2 className="font-display text-lg font-extrabold uppercase text-slate-900 mb-3">
                Agregar Nueva Categoría
              </h2>
              <form
                onSubmit={handleAddCategory}
                className="flex flex-wrap items-center gap-3"
              >
                <select
                  value={newCatDiscipline}
                  onChange={(e) =>
                    setNewCatDiscipline(e.target.value as Discipline)
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
                >
                  <option value="motos">Motos</option>
                  <option value="autos">Autos</option>
                </select>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Nombre de la categoría (ej: Clase 9, Damas, Radialeros...)"
                  className="flex-1 min-w-[220px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                />
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2">
                  <Timer className="h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    inputMode="decimal"
                    maxLength={6}
                    value={newCatMinTime}
                    onChange={(e) =>
                      setNewCatMinTime((prev) =>
                        sanitizeRaceTimeInput(e.target.value, prev)
                      )
                    }
                    placeholder="Tope seg (vacío = Libre)"
                    className="w-40 text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  Agregar
                </button>
              </form>
            </section>

            {/* Motos & Autos Columns */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(["motos", "autos"] as const).map((disc) => {
                const list = state.categories
                  .filter((c) => c.discipline === disc)
                  .sort((a, b) => a.order - b.order);

                return (
                  <section
                    key={disc}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                  >
                    <div
                      className={`flex items-center justify-between px-5 py-3.5 border-b ${
                        disc === "motos"
                          ? "bg-amber-50/70 border-amber-200"
                          : "bg-red-50/70 border-red-200"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {disc === "motos" ? (
                          <Bike className="h-5 w-5 text-amber-700" />
                        ) : (
                          <Car className="h-5 w-5 text-red-600" />
                        )}
                        <h3 className="font-display text-xl font-extrabold uppercase text-slate-900">
                          {disc === "motos"
                            ? "Categorías Motos"
                            : "Categoría Autos"}
                        </h3>
                      </div>
                      <span className="text-xs font-bold text-slate-600">
                        {list.length} categorías
                      </span>
                    </div>

                    <ul className="divide-y divide-slate-100">
                      {list.map((cat) => {
                        const count = state.pilots.filter(
                          (p) => p.categoryId === cat.id
                        ).length;
                        return (
                          <li
                            key={cat.id}
                            className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/60"
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={cat.active}
                                onChange={() => handleToggleCategory(cat)}
                                title="Mostrar u ocultar en la vista pública"
                                className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                              />
                              <div>
                                <p
                                  className={`text-sm font-bold ${
                                    cat.active
                                      ? "text-slate-900"
                                      : "text-slate-400 line-through"
                                  }`}
                                >
                                  {cat.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {count} pilotos ·{" "}
                                  {state.brackets[cat.id]
                                    ? "Llave activa"
                                    : "Sin llave"}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <div
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1"
                                title="Tiempo mínimo en segundos. Si un piloto hace menos, SE PASÓ. Dejar vacío para Libre."
                              >
                                <span className="text-[11px] font-semibold text-slate-500">
                                  Tope:
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  maxLength={6}
                                  value={
                                    minTimeDrafts[cat.id] ??
                                    (cat.minTime != null
                                      ? cat.minTime.toFixed(2)
                                      : "")
                                  }
                                  onChange={(e) =>
                                    setMinTimeDrafts((prev) => {
                                      const currentVal =
                                        prev[cat.id] ??
                                        (cat.minTime != null
                                          ? cat.minTime.toFixed(2)
                                          : "");
                                      return {
                                        ...prev,
                                        [cat.id]: sanitizeRaceTimeInput(
                                          e.target.value,
                                          currentVal
                                        ),
                                      };
                                    })
                                  }
                                  onBlur={(e) =>
                                    handleUpdateCategoryMinTime(
                                      cat,
                                      e.target.value
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  placeholder="Libre"
                                  className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                                />
                                <span className="text-[11px] font-semibold text-slate-500">
                                  s
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat)}
                                title="Eliminar categoría"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {/* ===================== TAB 4: EVENT & BACKUP ===================== */}
        {tab === "event" && eventDraft && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Event Info Form */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h2 className="font-display text-xl font-extrabold uppercase text-slate-900 mb-4">
                Configuración de la Fecha
              </h2>

              <form onSubmit={handleSaveEvent} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre del Evento / Fecha
                  </label>
                  <input
                    type="text"
                    value={eventDraft.name}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, name: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fecha
                    </label>
                    <input
                      type="date"
                      value={eventDraft.date}
                      onChange={(e) =>
                        setEventDraft({ ...eventDraft, date: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Estado del Evento
                    </label>
                    <select
                      value={eventDraft.status}
                      onChange={(e) =>
                        setEventDraft({
                          ...eventDraft,
                          status: e.target.value as EventInfo["status"],
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                    >
                      <option value="inscripciones">
                        Inscripciones Abiertas
                      </option>
                      <option value="en_vivo">Evento en Vivo</option>
                      <option value="finalizado">Fecha Finalizada</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ubicación / Picódromo
                  </label>
                  <input
                    type="text"
                    value={eventDraft.location}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, location: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Llamado (aviso corto para el público)
                  </label>
                  <input
                    type="text"
                    value={eventDraft.announcement}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        announcement: e.target.value,
                      })
                    }
                    placeholder="ej: Autos Clase 4 · Motos 110 Libre (vacío = ocultar)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PIN opcional para proteger Gestión Interna
                  </label>
                  <input
                    type="text"
                    value={eventDraft.adminPin}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, adminPin: e.target.value })
                    }
                    placeholder="Vacío = sin PIN"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Si configurás un PIN, nadie del público podrá entrar a{" "}
                    <code>/admin</code> sin la clave.
                  </p>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700 transition-colors"
                >
                  <Save className="h-4 w-4" />
                  Guardar Configuración
                </button>
              </form>
            </section>

            {/* Backup & Reset Tools */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-5">
              <div>
                <h2 className="font-display text-xl font-extrabold uppercase text-slate-900">
                  Respaldo y Reinicio de Fecha
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Todos los datos se guardan automáticamente en el servidor
                  local para que la vista pública y las pantallas se actualicen
                  al instante.
                </p>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Exportar respaldo JSON
                    </p>
                    <p className="text-xs text-slate-500">
                      Descargá una copia de pilotos, categorías y llaves.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar JSON
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Importar respaldo JSON
                    </p>
                    <p className="text-xs text-slate-500">
                      Restaurá una fecha guardada anteriormente.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    Subir JSON
                    <input
                      type="file"
                      accept="application/json"
                      onChange={handleImportJson}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-amber-950">
                      Empezar Fecha Limpia
                    </p>
                    <p className="text-xs text-amber-800">
                      Borra los pilotos y llaves de prueba, conservando todas
                      las categorías de Motos y Autos.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReset("clean")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpiar Fecha
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Cargar Datos de Demostración
                    </p>
                    <p className="text-xs text-slate-500">
                      Restaura pilotos y llaves de ejemplo para probar el
                      sistema.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReset("demo")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Cargar Demo
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
