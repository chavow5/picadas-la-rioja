"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  FreeRun,
  Match,
  Pilot,
} from "@/types/racing";
import { BrandLogo } from "@/components/BrandLogo";
import { PilotNumberBadge } from "@/components/PilotNumberBadge";
import { BracketView } from "@/components/BracketView";
import { FreeRunCard } from "@/components/FreeRunCard";
import {
  comparePilotNumbers,
  evaluateMatchTimes,
  findPilotsByNumber,
  getBracketPilotIds,
  parseRaceTime,
  sanitizeRaceTimeInput,
} from "@/lib/bracket-engine";
import {
  AdminAuthError,
  createCategory,
  createFreeRun,
  createPilot,
  deleteCategory,
  deleteFreeRun,
  deletePilot,
  fetchRaceState,
  importRaceState,
  resetRaceState,
  runBracketAction,
  saveEventInfo,
  updateCategory,
  updatePilot,
  verifyAdminPassword,
} from "@/lib/firestore-store";

const ADMIN_SESSION_STORAGE_KEY = "picadas_admin_password";

type AdminTab = "brackets" | "free_runs" | "pilots" | "categories" | "event";

interface FreeRunLaneDraft {
  number: string;
  selectedPilotId: string | null;
  customName: string;
  customVehicle: string;
  time: string;
  foul: boolean;
  dnf: boolean;
}

const EMPTY_FREE_LANE: FreeRunLaneDraft = {
  number: "",
  selectedPilotId: null,
  customName: "",
  customVehicle: "",
  time: "",
  foul: false,
  dnf: false,
};

export function AdminDashboard() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Optional PIN lock
  const [pinInput, setPinInput] = useState("");
  const [activePin, setActivePin] = useState("");
  const [unlocked, setUnlocked] = useState(false);

  const [tab, setTab] = useState<AdminTab>("brackets");

  // Bracket management state
  const [bracketDiscipline, setBracketDiscipline] =
    useState<Discipline>("autos");
  const [bracketCategoryId, setBracketCategoryId] = useState<string>("");
  const [onlyCheckedIn, setOnlyCheckedIn] = useState(true);
  const [swapMode, setSwapMode] = useState(false);
  const [showQuickAddPilot, setShowQuickAddPilot] = useState(false);
  const [quickSourceCategoryId, setQuickSourceCategoryId] = useState("");
  const [quickExistingSearch, setQuickExistingSearch] = useState("");
  const [quickPilotNumber, setQuickPilotNumber] = useState("");
  const [quickPilotName, setQuickPilotName] = useState("");
  const [quickPilotVehicle, setQuickPilotVehicle] = useState("");
  const [quickPilotCity, setQuickPilotCity] = useState("La Rioja Capital");

  // Free runs (tiradas libres) state
  const [freeRunDiscipline, setFreeRunDiscipline] =
    useState<Discipline>("autos");
  const [freeLane1, setFreeLane1] = useState<FreeRunLaneDraft>(EMPTY_FREE_LANE);
  const [freeLane2, setFreeLane2] = useState<FreeRunLaneDraft>(EMPTY_FREE_LANE);
  const [freeRunFilter, setFreeRunFilter] = useState<"all" | Discipline>("all");
  const [freeRunSearch, setFreeRunSearch] = useState("");
  const freeLane1InputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const data = await fetchRaceState();
        if (!active) return;
        setState(data);
        setEventDraft(data.event);

        const savedPassword =
          typeof window !== "undefined"
            ? window.sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY)
            : null;
        if (savedPassword) {
          try {
            const valid = await verifyAdminPassword(savedPassword);
            if (!active) return;
            if (valid) {
              setActivePin(savedPassword);
              setUnlocked(true);
            } else {
              window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
            }
          } catch {
            window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
          }
        }
      } catch {
        if (active) showToast("err", "No se pudo conectar con Firestore");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [showToast]);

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

  // Helper to execute Firestore mutations and update state
  async function runAction(
    action: (password: string) => Promise<AppState>,
    successMsg?: string
  ): Promise<boolean> {
    setSaving(true);
    try {
      const nextState = await action(activePin);
      setState(nextState);
      setEventDraft(nextState.event);
      if (successMsg) showToast("ok", successMsg);
      return true;
    } catch (err) {
      if (err instanceof AdminAuthError) {
        if (typeof window !== "undefined") {
          window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
        }
        setUnlocked(false);
        setActivePin("");
      }
      showToast(
        "err",
        err instanceof Error
          ? err.message
          : "Error de conexión con Cloud Firestore"
      );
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
      const ok = await runAction(
        (pw) =>
          updatePilot(pw, {
            id: editingPilotId,
            number: pilotNumber,
            name: pilotName,
            vehicle: pilotVehicle,
            city: pilotCity,
            categoryId: effectivePilotCategoryId,
            checkedIn: pilotCheckedIn,
          }),
        "Piloto actualizado"
      );
      if (ok) resetPilotForm();
    } else {
      const ok = await runAction(
        (pw) =>
          createPilot(pw, {
            number: pilotNumber,
            name: pilotName,
            vehicle: pilotVehicle,
            city: pilotCity,
            categoryId: effectivePilotCategoryId,
            checkedIn: pilotCheckedIn,
          }),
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
    await runAction((pw) =>
      updatePilot(pw, {
        id: pilot.id,
        checkedIn: !pilot.checkedIn,
      })
    );
  }

  async function handleDeletePilot(pilot: Pilot) {
    if (!window.confirm(`¿Eliminar al piloto #${pilot.number} ${pilot.name}?`)) {
      return;
    }
    const ok = await runAction(
      (pw) => deletePilot(pw, pilot.id),
      "Piloto eliminado"
    );
    if (ok && editingPilotId === pilot.id) {
      resetPilotForm();
    }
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
    await runAction(
      (pw) =>
        runBracketAction(pw, {
          action: "generate",
          categoryId: effectiveBracketCategoryId,
          mode,
          onlyCheckedIn,
        }),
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
  ): Promise<boolean> {
    return runAction(
      (pw) =>
        runBracketAction(pw, {
          action: "recordResult",
          categoryId: effectiveBracketCategoryId,
          matchId,
          ...payload,
        }),
      "Resultado calculado y guardado"
    );
  }

  async function handleClearResult(matchId: string): Promise<boolean> {
    return runAction(
      (pw) =>
        runBracketAction(pw, {
          action: "clearResult",
          categoryId: effectiveBracketCategoryId,
          matchId,
        }),
      "Resultado del cruce reiniciado"
    );
  }

  async function handleToggleLive(match: Match) {
    const isMatchDone = Boolean(
      match.winnerId || (match.breakout1 && match.breakout2)
    );
    const nextStatus =
      match.status === "live"
        ? isMatchDone
          ? "finished"
          : "pending"
        : "live";
    await runAction(
      (pw) =>
        runBracketAction(pw, {
          action: "updateMatch",
          categoryId: effectiveBracketCategoryId,
          matchId: match.id,
          status: nextStatus,
          exclusiveLive: true,
        }),
      nextStatus === "live"
        ? "Cruce marcado EN PISTA en la vista pública"
        : "Cruce quitado de pista"
    );
  }

  async function handleAutoLiveMatch(match: Match) {
    if (match.status === "live" || match.status === "finished") return;
    await runAction((pw) =>
      runBracketAction(pw, {
        action: "updateMatch",
        categoryId: effectiveBracketCategoryId,
        matchId: match.id,
        status: "live",
        exclusiveLive: true,
        onlyIfPending: true,
      })
    );
  }

  async function handleSwapSlots(
    slotA: { matchIndex: number; lane: 1 | 2 },
    slotB: { matchIndex: number; lane: 1 | 2 }
  ) {
    await runAction(
      (pw) =>
        runBracketAction(pw, {
          action: "swapSlots",
          categoryId: effectiveBracketCategoryId,
          slotA,
          slotB,
        }),
      "Pilotos intercambiados en la llave"
    );
  }

  async function handleAddExistingPilotToBracket(pilot: Pilot) {
    if (!effectiveBracketCategoryId) return;
    const fromCat =
      pilot.categoryId !== effectiveBracketCategoryId
        ? categoriesById[pilot.categoryId]?.name
        : null;
    const suffix = fromCat ? ` (desde ${fromCat})` : "";

    if (state?.brackets[effectiveBracketCategoryId]) {
      await runAction(
        (pw) =>
          runBracketAction(pw, {
            action: "addPilot",
            categoryId: effectiveBracketCategoryId,
            pilotId: pilot.id,
          }),
        `Piloto #${pilot.number} ${pilot.name} sumado a la llave${suffix}`
      );
    } else {
      await runAction(
        (pw) =>
          createPilot(pw, {
            number: pilot.number,
            name: pilot.name,
            vehicle: pilot.vehicle,
            city: pilot.city,
            categoryId: effectiveBracketCategoryId,
            checkedIn: true,
          }),
        `Piloto #${pilot.number} ${pilot.name} sumado a la categoría${suffix}`
      );
    }
  }

  async function handleQuickAddPilot(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveBracketCategoryId) return;
    const number = quickPilotNumber.trim();
    const name = quickPilotName.trim();
    if (!number || !name) {
      showToast("err", "Completá número y nombre del piloto");
      return;
    }

    const hasBracket = Boolean(state?.brackets[effectiveBracketCategoryId]);
    const ok = hasBracket
      ? await runAction(
          (pw) =>
            runBracketAction(pw, {
              action: "addPilot",
              categoryId: effectiveBracketCategoryId,
              pilot: {
                number,
                name,
                vehicle: quickPilotVehicle,
                city: quickPilotCity,
              },
            }),
          `Piloto #${number} agregado a la llave`
        )
      : await runAction(
          (pw) =>
            createPilot(pw, {
              number,
              name,
              vehicle: quickPilotVehicle,
              city: quickPilotCity,
              categoryId: effectiveBracketCategoryId,
              checkedIn: true,
            }),
          `Piloto #${number} inscripto en la categoría`
        );

    if (ok) {
      setQuickPilotNumber("");
      setQuickPilotName("");
      setQuickPilotVehicle("");
    }
  }

  async function handleDeleteBracket() {
    if (!effectiveBracketCategoryId) return;
    if (!window.confirm("¿Eliminar esta llave?")) return;
    setSwapMode(false);
    await runAction(
      (pw) =>
        runBracketAction(pw, {
          action: "delete",
          categoryId: effectiveBracketCategoryId,
        }),
      "Llave eliminada"
    );
  }

  async function handleGenerateAndStartLive() {
    if (!effectiveBracketCategoryId) return;
    const cat = categoriesById[effectiveBracketCategoryId];
    setSwapMode(false);
    await runAction(
      (pw) =>
        runBracketAction(pw, {
          action: "generate",
          categoryId: effectiveBracketCategoryId,
          mode: "random",
          onlyCheckedIn,
          startLive: true,
        }),
      cat
        ? `Llave iniciada EN VIVO: ${cat.discipline === "motos" ? "Motos" : "Autos"} · ${cat.name}`
        : "Llave iniciada en vivo"
    );
  }

  async function handleStartLiveBracket(categoryId: string) {
    const cat = categoriesById[categoryId];
    await runAction(
      (pw) =>
        runBracketAction(pw, { action: "setLiveCategory", categoryId }),
      cat
        ? `Llave iniciada EN VIVO: ${cat.discipline === "motos" ? "Motos" : "Autos"} · ${cat.name}`
        : "Llave iniciada en vivo"
    );
  }

  async function handleStopLiveBracket() {
    await runAction(
      (pw) => runBracketAction(pw, { action: "stopLiveCategory" }),
      "Llave en vivo detenida"
    );
  }

  // Free runs (tiradas libres) handlers
  function updateFreeLane(
    lane: 1 | 2,
    patch: Partial<FreeRunLaneDraft>
  ) {
    const setter = lane === 1 ? setFreeLane1 : setFreeLane2;
    setter((prev) => ({ ...prev, ...patch }));
  }

  function handleFreeLaneNumberChange(lane: 1 | 2, value: string) {
    updateFreeLane(lane, { number: value, selectedPilotId: null });
    if (lane === 1 && !freeLane2.number.trim() && state) {
      const matches = findPilotsByNumber(state.pilots, value);
      if (matches.length === 1 && matches[0].discipline !== freeRunDiscipline) {
        setFreeRunDiscipline(matches[0].discipline);
      }
    }
  }

  async function handleDeleteFreeRun(run: FreeRun) {
    await runAction(
      (pw) => deleteFreeRun(pw, run.id),
      "Tirada eliminada"
    );
  }

  async function handleClearFreeRuns() {
    if (!window.confirm("¿Vaciar todo el historial de tiradas libres?")) return;
    await runAction(
      (pw) => deleteFreeRun(pw, "all"),
      "Historial de tiradas libres vaciado"
    );
  }

  // Category handlers
  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const parsedMinTime = parseRaceTime(newCatMinTime);
    const ok = await runAction(
      (pw) =>
        createCategory(pw, {
          name: newCatName.trim(),
          discipline: newCatDiscipline,
          minTime: parsedMinTime,
        }),
      "Categoría agregada"
    );
    if (ok) {
      setNewCatName("");
      setNewCatMinTime("");
    }
  }

  async function handleUpdateCategoryMinTime(cat: Category, rawValue: string) {
    const parsed = parseRaceTime(rawValue);
    const currentVal = cat.minTime ?? null;
    if (parsed === currentVal) {
      setMinTimeDrafts((prev) => {
        const next = { ...prev };
        delete next[cat.id];
        return next;
      });
      return;
    }
    const ok = await runAction(
      (pw) => updateCategory(pw, { id: cat.id, minTime: parsed }),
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
    await runAction((pw) =>
      updateCategory(pw, {
        id: cat.id,
        active: !cat.active,
      })
    );
  }

  async function handleDeleteCategory(cat: Category) {
    if (
      !window.confirm(
        `¿Eliminar la categoría "${cat.name}" y todos sus pilotos/llave?`
      )
    ) {
      return;
    }
    await runAction(
      (pw) => deleteCategory(pw, cat.id),
      "Categoría eliminada"
    );
  }

  // Event & backup handlers
  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!eventDraft) return;
    await runAction(
      (pw) =>
        saveEventInfo(pw, {
          name: eventDraft.name,
          date: eventDraft.date,
          location: eventDraft.location,
          status: eventDraft.status,
          announcement: eventDraft.announcement,
        }),
      "Evento actualizado"
    );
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
      const parsed = JSON.parse(text) as AppState;
      await runAction(
        (pw) => importRaceState(pw, parsed),
        "Respaldo importado con éxito"
      );
    } catch {
      showToast("err", "El archivo JSON no es válido");
    } finally {
      e.target.value = "";
    }
  }

  async function handleReset(mode: "clean" | "demo" | "saved-test") {
    const msg =
      mode === "clean"
        ? "¿Vaciar todos los pilotos, llaves y tiradas libres para empezar una fecha limpia desde cero? (Se conservan las categorías de Motos y Autos)"
        : mode === "saved-test"
          ? "¿Cargar tus datos de prueba guardados (83 pilotos y llave de Motos 110 Libre)? Recordá limpiarlos antes de la fecha real."
          : "¿Restaurar los datos de ejemplo con pilotos de demostración?";
    if (!window.confirm(msg)) return;
    await runAction(
      (pw) => resetRaceState(pw, mode),
      mode === "clean"
        ? "Fecha limpia lista para nuevas inscripciones"
        : mode === "saved-test"
          ? "Datos de prueba cargados (recordá limpiarlos después)"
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
        return comparePilotNumbers(a, b);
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

  // Admin Password Lock Screen
  if (!unlocked) {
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
                Ingresá la contraseña configurada por la organización.
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                const valid = await verifyAdminPassword(pinInput);
                if (!valid) {
                  showToast("err", "Contraseña incorrecta");
                  return;
                }
                if (typeof window !== "undefined") {
                  window.sessionStorage.setItem(
                    ADMIN_SESSION_STORAGE_KEY,
                    pinInput
                  );
                }
                setActivePin(pinInput);
                setPinInput("");
                setUnlocked(true);
              } catch (err) {
                showToast(
                  "err",
                  err instanceof Error
                    ? err.message
                    : "Error de conexión con Firestore"
                );
              } finally {
                setSaving(false);
              }
            }}
            className="space-y-3"
          >
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Ingresar contraseña..."
              autoFocus
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center text-base font-mono text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
            />
            {toast && (
              <p className="text-center text-xs font-semibold text-red-600">
                {toast.text}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
            >
              {saving ? "Verificando..." : "Ingresar"}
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
  const bracketPilotIds = getBracketPilotIds(currentBracket);
  const unassignedCategoryPilots = currentBracket
    ? currentCategoryPilots
        .filter((p) => !bracketPilotIds.has(p.id))
        .sort(comparePilotNumbers)
    : [];
  const otherCategories = state.categories
    .filter((c) => c.id !== effectiveBracketCategoryId)
    .sort((a, b) =>
      a.discipline !== b.discipline
        ? a.discipline === "autos"
          ? -1
          : 1
        : a.order - b.order
    );
  const effectiveQuickSourceCategoryId =
    quickSourceCategoryId === effectiveBracketCategoryId
      ? ""
      : quickSourceCategoryId;
  const activeTargetPilotKeys = new Set(
    (currentBracket
      ? currentCategoryPilots.filter((p) => bracketPilotIds.has(p.id))
      : currentCategoryPilots
    ).map(
      (p) => `${p.number.trim().toLowerCase()}|${p.name.trim().toLowerCase()}`
    )
  );
  const quickSearchNorm = quickExistingSearch
    .trim()
    .toLowerCase()
    .replace(/^#/, "");
  const crossCategoryMatches =
    showQuickAddPilot && (effectiveQuickSourceCategoryId || quickSearchNorm)
      ? state.pilots
          .filter((p) => {
            if (p.categoryId === effectiveBracketCategoryId) return false;
            if (
              effectiveQuickSourceCategoryId &&
              p.categoryId !== effectiveQuickSourceCategoryId
            ) {
              return false;
            }
            if (
              quickSearchNorm &&
              !p.number.toLowerCase().includes(quickSearchNorm) &&
              !p.name.toLowerCase().includes(quickSearchNorm) &&
              !p.vehicle.toLowerCase().includes(quickSearchNorm)
            ) {
              return false;
            }
            return true;
          })
          .sort(comparePilotNumbers)
          .slice(0, 12)
      : [];
  const quickDuplicateNumber =
    Boolean(quickPilotNumber.trim()) &&
    currentCategoryPilots.some(
      (p) =>
        p.number.trim().toLowerCase() === quickPilotNumber.trim().toLowerCase()
    );

  // Quick KPIs
  const totalPilots = state.pilots.length;
  const verifiedPilots = state.pilots.filter((p) => p.checkedIn).length;
  const activeCategoriesCount = state.categories.filter((c) => c.active).length;
  const activeBracketsCount = Object.keys(state.brackets).length;
  const freeRuns = state.freeRuns ?? [];

  // Free-run live number resolution
  const resolveFreeLane = (draft: FreeRunLaneDraft) => {
    const matches = findPilotsByNumber(
      state.pilots,
      draft.number,
      freeRunDiscipline
    );
    const pilot =
      (draft.selectedPilotId
        ? matches.find((p) => p.id === draft.selectedPilotId)
        : null) ??
      matches[0] ??
      null;
    return { matches, pilot };
  };
  const resolvedFree1 = resolveFreeLane(freeLane1);
  const resolvedFree2 = resolveFreeLane(freeLane2);

  const laneHasResult = (lane: FreeRunLaneDraft) =>
    lane.dnf || lane.foul || parseRaceTime(lane.time) !== null;
  const hasFreeLane1 = Boolean(freeLane1.number.trim().replace(/^#/, ""));
  const hasFreeLane2 = Boolean(freeLane2.number.trim().replace(/^#/, ""));
  const canSubmitFreeRun =
    hasFreeLane1 &&
    laneHasResult(freeLane1) &&
    (!hasFreeLane2 || laneHasResult(freeLane2));

  const freeRunPreview =
    hasFreeLane1 && hasFreeLane2
      ? evaluateMatchTimes({
          pilot1Id: "1",
          pilot2Id: "2",
          time1: freeLane1.time,
          time2: freeLane2.time,
          foul1: freeLane1.foul,
          foul2: freeLane2.foul,
          dnf1: freeLane1.dnf,
          dnf2: freeLane2.dnf,
          minTime: null,
        })
      : null;

  async function handleSubmitFreeRun(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmitFreeRun) return;
    const toPayload = (draft: FreeRunLaneDraft, matched: Pilot | null) => ({
      pilotId: matched?.id ?? null,
      number: draft.number,
      name: matched ? matched.name : draft.customName,
      vehicle: matched ? matched.vehicle : draft.customVehicle,
      time: draft.time,
      foul: draft.foul,
      dnf: draft.dnf,
    });

    const ok = await runAction(
      (pw) =>
        createFreeRun(pw, {
          discipline: freeRunDiscipline,
          lane1: toPayload(freeLane1, resolvedFree1.pilot),
          lane2: hasFreeLane2
            ? toPayload(freeLane2, resolvedFree2.pilot)
            : null,
        }),
      "Tirada libre registrada y visible al público"
    );
    if (ok) {
      setFreeLane1(EMPTY_FREE_LANE);
      setFreeLane2(EMPTY_FREE_LANE);
      freeLane1InputRef.current?.focus();
    }
  }

  const freeRunSearchNorm = freeRunSearch.trim().toLowerCase().replace(/^#/, "");
  const filteredFreeRuns = freeRuns.filter((r) => {
    if (freeRunFilter !== "all" && r.discipline !== freeRunFilter) return false;
    if (!freeRunSearchNorm) return true;
    const lanes = r.lane2 ? [r.lane1, r.lane2] : [r.lane1];
    return lanes.some(
      (l) =>
        l.number.toLowerCase().includes(freeRunSearchNorm) ||
        l.name.toLowerCase().includes(freeRunSearchNorm) ||
        l.vehicle.toLowerCase().includes(freeRunSearchNorm)
    );
  });

  const renderMinTimeInput = (cat: Category, borderClass: string) => {
    const savedDisplay = cat.minTime != null ? cat.minTime.toFixed(2) : "";
    return (
      <input
        type="text"
        inputMode="decimal"
        maxLength={6}
        value={minTimeDrafts[cat.id] ?? savedDisplay}
        onChange={(e) =>
          setMinTimeDrafts((prev) => ({
            ...prev,
            [cat.id]: sanitizeRaceTimeInput(
              e.target.value,
              prev[cat.id] ?? savedDisplay
            ),
          }))
        }
        onBlur={(e) => handleUpdateCategoryMinTime(cat, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        placeholder="Libre"
        className={`w-16 rounded border bg-white px-1.5 py-0.5 text-right font-mono text-xs font-bold text-slate-900 focus:outline-none ${borderClass}`}
      />
    );
  };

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
              id: "free_runs" as const,
              label: "Tiradas Libres",
              icon: Timer,
              badge: freeRuns.length,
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
              badge: activeCategoriesCount,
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
                        {renderMinTimeInput(
                          selectedBracketCategory,
                          "border-orange-300 focus:border-orange-500"
                        )}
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

                    <button
                      type="button"
                      onClick={() => setShowQuickAddPilot((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                        showQuickAddPilot
                          ? "border-red-500 bg-red-50 text-red-700"
                          : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Agregar piloto
                      {unassignedCategoryPilots.length > 0 && (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-extrabold text-amber-800">
                          {unassignedCategoryPilots.length}
                        </span>
                      )}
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

                {showQuickAddPilot && (
                  <div className="border-b border-slate-200 bg-red-50/40 px-5 py-4 space-y-3 no-print">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        {currentBracket
                          ? `Sumar piloto de último momento a la llave (${selectedBracketCategory.name})`
                          : `Inscribir piloto rápido en ${selectedBracketCategory.name}`}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowQuickAddPilot(false)}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                        aria-label="Cerrar panel de agregar piloto"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {currentBracket && unassignedCategoryPilots.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-600">
                          Ya inscriptos en esta categoría sin entrar a la llave:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {unassignedCategoryPilots.map((pilot) => (
                            <button
                              key={pilot.id}
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                handleAddExistingPilotToBracket(pilot)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-900 disabled:opacity-50 transition-colors"
                            >
                              <span className="font-mono font-extrabold text-red-600">
                                #{pilot.number}
                              </span>
                              <span>{pilot.name}</span>
                              {!pilot.checkedIn && (
                                <span className="text-[10px] text-amber-700">
                                  (Ausente)
                                </span>
                              )}
                              <Plus className="h-3 w-3 text-emerald-600" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Bring pilot from another category */}
                    <div className="space-y-2 rounded-xl border border-slate-200/80 bg-white/80 p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Traer piloto de otra categoría (conserva su categoría original)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-2">
                        <select
                          value={effectiveQuickSourceCategoryId}
                          onChange={(e) =>
                            setQuickSourceCategoryId(e.target.value)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-red-500 focus:outline-none"
                        >
                          <option value="">Todas las otras categorías</option>
                          {otherCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.discipline === "motos" ? "Motos" : "Autos"} —{" "}
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={quickExistingSearch}
                            onChange={(e) =>
                              setQuickExistingSearch(e.target.value)
                            }
                            placeholder="Buscar piloto de otra categoría por #, nombre o vehículo..."
                            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-none"
                          />
                          {quickExistingSearch && (
                            <button
                              type="button"
                              onClick={() => setQuickExistingSearch("")}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                              aria-label="Limpiar búsqueda"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {(effectiveQuickSourceCategoryId || quickSearchNorm) &&
                        (crossCategoryMatches.length === 0 ? (
                          <p className="text-[11px] text-slate-500">
                            No se encontraron pilotos en otras categorías con ese
                            filtro.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {crossCategoryMatches.map((pilot) => {
                              const sourceCat = categoriesById[pilot.categoryId];
                              const alreadyHere = activeTargetPilotKeys.has(
                                `${pilot.number.trim().toLowerCase()}|${pilot.name.trim().toLowerCase()}`
                              );
                              return (
                                <button
                                  key={pilot.id}
                                  type="button"
                                  disabled={saving || alreadyHere}
                                  onClick={() =>
                                    handleAddExistingPilotToBracket(pilot)
                                  }
                                  title={`${pilot.vehicle} · ${pilot.city}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                  <span className="font-mono font-extrabold text-red-600">
                                    #{pilot.number}
                                  </span>
                                  <span>{pilot.name}</span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                    {sourceCat?.name ?? "Otra"}
                                  </span>
                                  {alreadyHere ? (
                                    <span className="text-[10px] font-bold text-emerald-700">
                                      Ya está
                                    </span>
                                  ) : (
                                    <Plus className="h-3 w-3 text-emerald-600" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ))}
                    </div>

                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      O cargar piloto nuevo
                    </p>

                    <form
                      onSubmit={handleQuickAddPilot}
                      className="grid grid-cols-2 sm:grid-cols-[90px_1fr_1fr_150px_auto] gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={quickPilotNumber}
                        onChange={(e) => setQuickPilotNumber(e.target.value)}
                        placeholder="N° *"
                        required
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-display text-sm font-extrabold italic text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={quickPilotName}
                        onChange={(e) => setQuickPilotName(e.target.value)}
                        placeholder="Nombre y Apellido *"
                        required
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={quickPilotVehicle}
                        onChange={(e) => setQuickPilotVehicle(e.target.value)}
                        placeholder={
                          selectedBracketCategory.discipline === "motos"
                            ? "Moto (opc.)"
                            : "Vehículo (opc.)"
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={quickPilotCity}
                        onChange={(e) => setQuickPilotCity(e.target.value)}
                        placeholder="Localidad"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={saving}
                        className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {currentBracket ? "Sumar a llave" : "Agregar"}
                      </button>
                    </form>

                    {quickDuplicateNumber && (
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                        Ya existe el número #{quickPilotNumber.trim()} en esta
                        categoría.
                      </p>
                    )}
                  </div>
                )}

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
                          key={currentBracket.categoryId}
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

        {/* ===================== TAB 1B: FREE RUNS (TIRADAS LIBRES) ===================== */}
        {tab === "free_runs" && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-extrabold uppercase text-slate-900">
                    Cargar Tirada Libre
                  </h2>
                  <p className="text-xs text-slate-500">
                    Escribí solo el número de piloto para cargar sus datos al
                    instante. Dejá Carril 2 vacío para una tirada individual.
                  </p>
                </div>

                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setFreeRunDiscipline("autos")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                      freeRunDiscipline === "autos"
                        ? "bg-white text-red-600 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Car className="h-3.5 w-3.5" />
                    Autos
                  </button>
                  <button
                    type="button"
                    onClick={() => setFreeRunDiscipline("motos")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                      freeRunDiscipline === "motos"
                        ? "bg-white text-amber-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Bike className="h-3.5 w-3.5" />
                    Motos
                  </button>
                </div>
              </div>

              <form onSubmit={handleSubmitFreeRun} className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {(
                    [
                      {
                        laneNum: 1 as const,
                        draft: freeLane1,
                        resolved: resolvedFree1,
                        required: true,
                      },
                      {
                        laneNum: 2 as const,
                        draft: freeLane2,
                        resolved: resolvedFree2,
                        required: false,
                      },
                    ] as const
                  ).map(({ laneNum, draft, resolved, required }) => {
                    const hasNumber = Boolean(
                      draft.number.trim().replace(/^#/, "")
                    );
                    const matched = resolved.pilot;
                    const matchedCat = matched
                      ? categoriesById[matched.categoryId]
                      : null;

                    return (
                      <div
                        key={laneNum}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-white">
                              C{laneNum}
                            </span>
                            Carril {laneNum}{" "}
                            {!required && (
                              <span className="font-medium normal-case text-slate-400">
                                (opcional)
                              </span>
                            )}
                          </span>
                          {hasNumber && (
                            <button
                              type="button"
                              onClick={() =>
                                updateFreeLane(laneNum, EMPTY_FREE_LANE)
                              }
                              className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
                            >
                              Limpiar
                            </button>
                          )}
                        </div>

                        {/* Number + Time + Penalties Row */}
                        <div className="grid grid-cols-[110px_1fr_auto] gap-2 items-center">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              N° Piloto {required ? "*" : ""}
                            </label>
                            <input
                              ref={laneNum === 1 ? freeLane1InputRef : undefined}
                              type="text"
                              value={draft.number}
                              onChange={(e) =>
                                handleFreeLaneNumberChange(
                                  laneNum,
                                  e.target.value
                                )
                              }
                              placeholder="ej: 07"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-display text-xl font-extrabold italic text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Tiempo (seg)
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              maxLength={6}
                              disabled={draft.dnf}
                              value={draft.dnf ? "" : draft.time}
                              onChange={(e) =>
                                updateFreeLane(laneNum, {
                                  time: sanitizeRaceTimeInput(
                                    e.target.value,
                                    draft.time
                                  ),
                                })
                              }
                              placeholder={draft.dnf ? "DNF" : "00.000"}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-right font-mono text-base font-bold text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/15 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </div>

                          <div className="pt-5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateFreeLane(laneNum, {
                                  foul: !draft.foul,
                                  dnf: false,
                                })
                              }
                              title="Falsa largada (Rojo)"
                              className={`rounded-lg border px-2.5 py-2.5 text-xs font-extrabold uppercase transition-colors ${
                                draft.foul
                                  ? "border-red-600 bg-red-600 text-white"
                                  : "border-slate-300 bg-white text-slate-600 hover:border-red-300 hover:text-red-600"
                              }`}
                            >
                              R
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateFreeLane(laneNum, {
                                  dnf: !draft.dnf,
                                  foul: false,
                                  ...(!draft.dnf ? { time: "" } : {}),
                                })
                              }
                              title="No finalizó (DNF)"
                              className={`rounded-lg border px-2 py-2.5 text-xs font-extrabold uppercase transition-colors ${
                                draft.dnf
                                  ? "border-amber-600 bg-amber-600 text-white"
                                  : "border-slate-300 bg-white text-slate-600 hover:border-amber-400 hover:text-amber-700"
                              }`}
                            >
                              DNF
                            </button>
                          </div>
                        </div>

                        {/* Auto-loaded Pilot Info OR Fallback */}
                        {hasNumber &&
                          (matched ? (
                            <div className="space-y-2">
                              <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                                <PilotNumberBadge
                                  number={matched.number}
                                  discipline={matched.discipline}
                                  size="md"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-bold text-slate-900 truncate">
                                    {matched.name}
                                  </p>
                                  <p className="text-xs text-slate-600 truncate">
                                    {matched.vehicle} · {matched.city}
                                  </p>
                                </div>
                                {matchedCat && (
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                                      matched.discipline === "motos"
                                        ? "bg-amber-100 text-amber-900"
                                        : "bg-red-100 text-red-800"
                                    }`}
                                  >
                                    {matched.discipline === "motos"
                                      ? "Motos"
                                      : "Autos"}{" "}
                                    · {matchedCat.name}
                                  </span>
                                )}
                              </div>

                              {resolved.matches.length > 1 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    Coinciden varios con #{draft.number.trim()}:
                                  </span>
                                  {resolved.matches.map((p) => {
                                    const pCat = categoriesById[p.categoryId];
                                    const selected = p.id === matched.id;
                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => {
                                          updateFreeLane(laneNum, {
                                            selectedPilotId: p.id,
                                          });
                                          if (laneNum === 1) {
                                            setFreeRunDiscipline(p.discipline);
                                          }
                                        }}
                                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                          selected
                                            ? "border-slate-900 bg-slate-900 text-white"
                                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                        }`}
                                      >
                                        {p.name} ({pCat?.name ?? p.discipline})
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 space-y-2">
                              <p className="text-[11px] font-semibold text-amber-900">
                                N° #{draft.number.trim()} no está inscripto —
                                podés cargarlo igual (datos opcionales):
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={draft.customName}
                                  onChange={(e) =>
                                    updateFreeLane(laneNum, {
                                      customName: e.target.value,
                                    })
                                  }
                                  placeholder="Nombre (opcional)"
                                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={draft.customVehicle}
                                  onChange={(e) =>
                                    updateFreeLane(laneNum, {
                                      customVehicle: e.target.value,
                                    })
                                  }
                                  placeholder="Vehículo / Moto (opcional)"
                                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
                                />
                              </div>
                            </div>
                          ))}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs font-semibold text-slate-600">
                    {freeRunPreview && freeRunPreview.winnerId ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        Ganador:{" "}
                        <strong>
                          Carril {freeRunPreview.winnerId} — #
                          {freeRunPreview.winnerId === "1"
                            ? resolvedFree1.pilot?.number ?? freeLane1.number
                            : resolvedFree2.pilot?.number ?? freeLane2.number}{" "}
                          {freeRunPreview.winnerId === "1"
                            ? resolvedFree1.pilot?.name ||
                              freeLane1.customName ||
                              ""
                            : resolvedFree2.pilot?.name ||
                              freeLane2.customName ||
                              ""}
                        </strong>
                        {freeRunPreview.reason === "foul"
                          ? " (rival rojo)"
                          : freeRunPreview.reason === "dnf"
                            ? " (rival DNF)"
                            : " (mejor tiempo)"}
                      </span>
                    ) : freeRunPreview?.reason === "tie" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-800">
                        Empate exacto — se guarda sin ganador
                      </span>
                    ) : hasFreeLane1 && !hasFreeLane2 && laneHasResult(freeLane1) ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700">
                        Tirada individual de #
                        {resolvedFree1.pilot?.number ?? freeLane1.number}
                      </span>
                    ) : null}
                  </div>

                  <button
                    type="submit"
                    disabled={!canSubmitFreeRun || saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    Registrar Tirada Libre
                  </button>
                </div>
              </form>
            </section>

            {/* Free Runs History */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold uppercase text-slate-900">
                    Historial de Tiradas Libres ({filteredFreeRuns.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Visible automáticamente en la vista pública para pilotos y
                    espectadores.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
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
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                          freeRunFilter === opt.id
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {freeRuns.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearFreeRuns}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Vaciar
                    </button>
                  )}
                </div>
              </div>

              {freeRuns.length > 0 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={freeRunSearch}
                    onChange={(e) => setFreeRunSearch(e.target.value)}
                    placeholder="Filtrar tiradas por # de piloto, nombre o vehículo..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {filteredFreeRuns.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-6 text-center text-sm text-slate-500">
                  {freeRuns.length === 0
                    ? "Todavía no hay tiradas libres registradas. Cargá la primera arriba."
                    : "No hay tiradas libres con el filtro actual."}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredFreeRuns.map((run, idx) => (
                    <FreeRunCard
                      key={run.id}
                      run={run}
                      isNewest={
                        idx === 0 &&
                        freeRunFilter === "all" &&
                        !freeRunSearchNorm
                      }
                      onDelete={handleDeleteFreeRun}
                    />
                  ))}
                </div>
              )}
            </section>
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
                                {renderMinTimeInput(
                                  cat,
                                  "border-slate-300 focus:border-red-500"
                                )}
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

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-red-600" />
                    Contraseña de Gestión Interna
                  </p>
                  <p>
                    Protegida en código y en las reglas de Cloud Firestore. Para
                    cambiarla después, modificá{" "}
                    <code className="font-mono font-semibold text-slate-800">
                      ADMIN_PASSWORD
                    </code>{" "}
                    arriba de{" "}
                    <code className="font-mono text-slate-800">
                      src/lib/admin-config.ts
                    </code>{" "}
                    y{" "}
                    <code className="font-mono text-slate-800">
                      firestore.rules
                    </code>
                    , y volvé a desplegar.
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
                  Todos los datos se guardan automáticamente en{" "}
                  <strong>Cloud Firestore</strong> para que la vista pública y
                  las pantallas se actualicen en tiempo real.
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
                      Borra los pilotos, llaves y tiradas libres de prueba,
                      conservando todas las categorías de Motos y Autos.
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

                {/* TODO (RECORDATORIO TEMPORAL): Quitar este bloque cuando termines de probar */}
                <div className="rounded-xl border-2 border-dashed border-sky-300 bg-sky-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 max-w-md">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-sky-950">
                        Cargar tus Datos de Prueba
                      </p>
                      <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                        Temporal · Recordar limpiar
                      </span>
                    </div>
                    <p className="text-xs text-sky-900">
                      Restaura exactamente los datos de prueba que tenías (83
                      pilotos + llave completa de Motos 110 Libre) para probar en
                      Firebase. Cuando termines, tocá{" "}
                      <strong>Limpiar Fecha</strong> arriba.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReset("saved-test")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700 shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Cargar Datos de Prueba
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Cargar Datos de Demostración
                    </p>
                    <p className="text-xs text-slate-500">
                      Carga pilotos de ejemplo sin llaves armadas para probar el
                      sorteo desde cero.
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
