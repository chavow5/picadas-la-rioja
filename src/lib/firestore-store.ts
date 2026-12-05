import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  type FirestoreError,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { isMatchingAdminPassword } from "@/lib/admin-config";
import {
  addPilotToBracket,
  clearMatchResult,
  evaluateMatchTimes,
  findPilotsByNumber,
  formatRaceTime,
  generateBracket,
  parseRaceTime,
  recordMatchResult,
  resetMatchResultFields,
  setMatchStatus,
  swapRoundOneSlots,
} from "@/lib/bracket-engine";
import { createCleanState, createDemoState } from "@/lib/default-data";
import { createSavedTestSnapshot } from "@/lib/test-snapshot";
import type {
  AppState,
  Discipline,
  EventInfo,
  FreeRun,
  FreeRunLane,
  MatchStatus,
  Pilot,
} from "@/types/racing";

const LIVE_DOC_REF = doc(db, "picadas", "live");
const ADMIN_AUTH_REF = doc(db, "admin_auth", "session");

export class AdminAuthError extends Error {
  constructor(message = "Contraseña de administrador incorrecta") {
    super(message);
    this.name = "AdminAuthError";
  }
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        clean[key] = stripUndefinedDeep(val);
      }
    }
    return clean as T;
  }
  return value;
}

export function isValidEventStatus(
  value: unknown
): value is EventInfo["status"] {
  return value === "inscripciones" || value === "en_vivo" || value === "finalizado";
}

function serializeForFirestore(state: AppState, writeNonce: string) {
  const safeName =
    String(state.event.name ?? "").trim().slice(0, 120) || "Picadas La Rioja";
  return {
    event: {
      name: safeName,
      date: String(state.event.date ?? "").slice(0, 32),
      location: String(state.event.location ?? "").slice(0, 160),
      status: isValidEventStatus(state.event.status)
        ? state.event.status
        : "inscripciones",
      announcement: String(state.event.announcement ?? "").slice(0, 300),
      liveCategoryId:
        typeof state.event.liveCategoryId === "string" &&
        state.event.liveCategoryId.trim()
          ? state.event.liveCategoryId.trim().slice(0, 80)
          : null,
    },
    categories: stripUndefinedDeep(state.categories),
    pilots: stripUndefinedDeep(state.pilots),
    brackets: stripUndefinedDeep(state.brackets),
    freeRuns: stripUndefinedDeep(state.freeRuns ?? []),
    updatedAt: state.updatedAt,
    writeNonce,
  };
}

function hydrateState(raw: Record<string, unknown> | undefined): AppState {
  if (
    !raw ||
    typeof raw !== "object" ||
    !raw.event ||
    typeof raw.event !== "object" ||
    !Array.isArray(raw.categories) ||
    !Array.isArray(raw.pilots) ||
    !raw.brackets ||
    typeof raw.brackets !== "object" ||
    Array.isArray(raw.brackets)
  ) {
    return { ...createCleanState(), hasAdminPin: true };
  }

  const rawEvent = raw.event as Record<string, unknown>;
  return {
    event: {
      name: typeof rawEvent.name === "string" ? rawEvent.name : "Picadas La Rioja",
      date: typeof rawEvent.date === "string" ? rawEvent.date : "",
      location:
        typeof rawEvent.location === "string"
          ? rawEvent.location
          : "Picódromo La Rioja",
      status: isValidEventStatus(rawEvent.status)
        ? rawEvent.status
        : "inscripciones",
      announcement:
        typeof rawEvent.announcement === "string" ? rawEvent.announcement : "",
      adminPin: "",
      liveCategoryId:
        typeof rawEvent.liveCategoryId === "string" ? rawEvent.liveCategoryId : null,
    },
    categories: raw.categories as AppState["categories"],
    pilots: raw.pilots as AppState["pilots"],
    brackets: raw.brackets as AppState["brackets"],
    freeRuns: Array.isArray(raw.freeRuns)
      ? (raw.freeRuns as AppState["freeRuns"])
      : [],
    updatedAt:
      typeof raw.updatedAt === "string"
        ? raw.updatedAt
        : new Date().toISOString(),
    hasAdminPin: true,
  };
}

function isPermissionDenied(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as FirestoreError).code === "permission-denied"
  );
}

export async function fetchRaceState(): Promise<AppState> {
  const snap = await getDoc(LIVE_DOC_REF);
  return hydrateState(snap.exists() ? snap.data() : undefined);
}

export function subscribeRaceState(
  onData: (state: AppState) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    LIVE_DOC_REF,
    (snap) => {
      onData(hydrateState(snap.exists() ? snap.data() : undefined));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  if (!isMatchingAdminPassword(password)) {
    return false;
  }
  try {
    await setDoc(ADMIN_AUTH_REF, {
      password,
      nonce: `verify-${randomHex(16)}`,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    if (isPermissionDenied(err)) {
      throw new AdminAuthError(
        "La contraseña no coincide con firestore.rules. Revisá src/lib/admin-config.ts y firestore.rules."
      );
    }
    throw err;
  }
}

async function mutateRaceState(
  password: string,
  updater: (current: AppState) => AppState
): Promise<AppState> {
  if (!isMatchingAdminPassword(password)) {
    throw new AdminAuthError();
  }

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(LIVE_DOC_REF);
      const current = hydrateState(snap.exists() ? snap.data() : undefined);
      const updated = updater(structuredClone(current));
      const now = new Date().toISOString();
      const nonce = `write-${randomHex(16)}`;
      const payload = serializeForFirestore(
        { ...updated, updatedAt: now },
        nonce
      );

      tx.set(ADMIN_AUTH_REF, {
        password,
        nonce,
        updatedAt: now,
      });
      tx.set(LIVE_DOC_REF, payload);

      return hydrateState(payload as unknown as Record<string, unknown>);
    });
  } catch (err) {
    if (isPermissionDenied(err)) {
      throw new AdminAuthError(
        "Permiso denegado en Firestore. Verificá la contraseña o los límites de datos."
      );
    }
    throw err;
  }
}

// ============================================================================
// Event & Backup / Reset Actions
// ============================================================================

export async function saveEventInfo(
  password: string,
  patch: Partial<EventInfo>
): Promise<AppState> {
  if (patch.status !== undefined && !isValidEventStatus(patch.status)) {
    throw new Error("Estado del evento inválido");
  }

  return mutateRaceState(password, (state) => {
    if (typeof patch.name === "string") state.event.name = patch.name;
    if (typeof patch.date === "string") state.event.date = patch.date;
    if (typeof patch.location === "string") state.event.location = patch.location;
    if (patch.status !== undefined) state.event.status = patch.status;
    if (typeof patch.announcement === "string") {
      state.event.announcement = patch.announcement;
    }
    if (patch.liveCategoryId === null || typeof patch.liveCategoryId === "string") {
      state.event.liveCategoryId = patch.liveCategoryId;
    }
    return state;
  });
}

export async function importRaceState(
  password: string,
  body: AppState
): Promise<AppState> {
  if (
    !body ||
    typeof body !== "object" ||
    !body.event ||
    typeof body.event !== "object" ||
    !isValidEventStatus(body.event.status) ||
    !Array.isArray(body.categories) ||
    !Array.isArray(body.pilots) ||
    !body.brackets ||
    typeof body.brackets !== "object" ||
    Array.isArray(body.brackets)
  ) {
    throw new Error("Formato de archivo inválido");
  }

  return mutateRaceState(password, () => body);
}

export async function resetRaceState(
  password: string,
  mode: "clean" | "demo" | "saved-test"
): Promise<AppState> {
  return mutateRaceState(password, () => {
    if (mode === "clean") return createCleanState();
    if (mode === "saved-test") return createSavedTestSnapshot();
    return createDemoState();
  });
}

// ============================================================================
// Pilot Actions
// ============================================================================

export async function createPilot(
  password: string,
  body: {
    number: string;
    name: string;
    vehicle?: string;
    city?: string;
    categoryId: string;
    checkedIn?: boolean;
    notes?: string;
  }
): Promise<AppState> {
  const number = body.number?.trim();
  const name = body.name?.trim();
  if (!number || !name || !body.categoryId) {
    throw new Error("Número, nombre y categoría son obligatorios");
  }

  return mutateRaceState(password, (state) => {
    const category = state.categories.find((c) => c.id === body.categoryId);
    if (!category) {
      throw new Error("Categoría inexistente");
    }

    const newPilot: Pilot = {
      id: `p-${randomHex(4)}`,
      number,
      name,
      vehicle: body.vehicle?.trim() || "Sin especificar",
      city: body.city?.trim() || "La Rioja",
      categoryId: category.id,
      discipline: category.discipline,
      checkedIn: body.checkedIn !== undefined ? Boolean(body.checkedIn) : true,
      notes: body.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    state.pilots.push(newPilot);
    return state;
  });
}

export async function updatePilot(
  password: string,
  body: Partial<Pilot> & { id: string }
): Promise<AppState> {
  if (!body.id) {
    throw new Error("ID de piloto requerido");
  }

  return mutateRaceState(password, (state) => {
    const pilot = state.pilots.find((p) => p.id === body.id);
    if (!pilot) {
      throw new Error("Piloto inexistente");
    }

    if (body.number !== undefined) {
      const trimmed = body.number.trim();
      if (!trimmed) throw new Error("El número de piloto no puede estar vacío");
      pilot.number = trimmed;
    }
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) throw new Error("El nombre del piloto no puede estar vacío");
      pilot.name = trimmed;
    }
    if (body.vehicle !== undefined) pilot.vehicle = body.vehicle.trim();
    if (body.city !== undefined) pilot.city = body.city.trim();
    if (body.checkedIn !== undefined) pilot.checkedIn = Boolean(body.checkedIn);
    if (body.notes !== undefined) pilot.notes = body.notes.trim() || undefined;

    if (body.categoryId !== undefined && body.categoryId !== pilot.categoryId) {
      const cat = state.categories.find((c) => c.id === body.categoryId);
      if (cat) {
        pilot.categoryId = cat.id;
        pilot.discipline = cat.discipline;
      }
    }

    return state;
  });
}

export async function deletePilot(
  password: string,
  id: string
): Promise<AppState> {
  if (!id) throw new Error("ID requerido");

  return mutateRaceState(password, (state) => {
    state.pilots = state.pilots.filter((p) => p.id !== id);

    for (const bracket of Object.values(state.brackets)) {
      for (const round of bracket.rounds) {
        for (const match of round.matches) {
          const removedSlot = match.pilot1Id === id || match.pilot2Id === id;
          if (match.pilot1Id === id) match.pilot1Id = null;
          if (match.pilot2Id === id) match.pilot2Id = null;
          if (match.winnerId === id) {
            match.winnerId = null;
            match.status = "pending";
            resetMatchResultFields(match);
          } else if (removedSlot && match.status === "live") {
            match.status = "pending";
          }
        }
      }
    }

    return state;
  });
}

// ============================================================================
// Category Actions
// ============================================================================

function parseMinTime(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

export async function createCategory(
  password: string,
  body: {
    name: string;
    discipline: Discipline;
    minTime?: number | null;
    description?: string;
  }
): Promise<AppState> {
  const trimmed = body.name?.trim();
  if (!trimmed || (body.discipline !== "motos" && body.discipline !== "autos")) {
    throw new Error("Nombre y disciplina son obligatorios");
  }

  return mutateRaceState(password, (state) => {
    const maxOrder = state.categories
      .filter((c) => c.discipline === body.discipline)
      .reduce((max, c) => Math.max(max, c.order), 0);
    const slug = trimmed
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const id = `${body.discipline}-${slug}-${randomHex(2)}`;

    state.categories.push({
      id,
      name: trimmed,
      discipline: body.discipline,
      order: maxOrder + 1,
      active: true,
      minTime: parseMinTime(body.minTime),
      description: body.description?.trim() || undefined,
    });
    return state;
  });
}

export async function updateCategory(
  password: string,
  body: {
    id: string;
    name?: string;
    active?: boolean;
    minTime?: number | null;
    description?: string;
  }
): Promise<AppState> {
  if (!body.id) throw new Error("ID requerido");

  return mutateRaceState(password, (state) => {
    const cat = state.categories.find((c) => c.id === body.id);
    if (!cat) throw new Error("Categoría inexistente");

    if (body.name !== undefined && body.name.trim()) {
      cat.name = body.name.trim();
    }
    if (body.active !== undefined) {
      cat.active = Boolean(body.active);
      if (!cat.active && state.event.liveCategoryId === cat.id) {
        state.event.liveCategoryId = null;
        const bracket = state.brackets[cat.id];
        if (bracket) {
          for (const round of bracket.rounds) {
            for (const m of round.matches) {
              if (m.status === "live") {
                m.status =
                  m.winnerId || (m.breakout1 && m.breakout2)
                    ? "finished"
                    : "pending";
              }
            }
          }
        }
      }
    }
    if (body.minTime !== undefined) {
      cat.minTime = parseMinTime(body.minTime);
    }
    if (body.description !== undefined) {
      cat.description = body.description.trim() || undefined;
    }
    return state;
  });
}

export async function deleteCategory(
  password: string,
  id: string
): Promise<AppState> {
  if (!id) throw new Error("ID requerido");

  return mutateRaceState(password, (state) => {
    state.categories = state.categories.filter((c) => c.id !== id);
    state.pilots = state.pilots.filter((p) => p.categoryId !== id);
    delete state.brackets[id];
    if (state.event.liveCategoryId === id) {
      state.event.liveCategoryId = null;
    }
    return state;
  });
}

// ============================================================================
// Bracket Actions
// ============================================================================

export type BracketAction =
  | {
      action: "generate";
      categoryId: string;
      mode: "random" | "seeded";
      onlyCheckedIn?: boolean;
      startLive?: boolean;
    }
  | {
      action: "recordResult";
      categoryId: string;
      matchId: string;
      time1?: string;
      time2?: string;
      foul1?: boolean;
      foul2?: boolean;
      dns1?: boolean;
      dns2?: boolean;
      dnf1?: boolean;
      dnf2?: boolean;
    }
  | {
      action: "clearResult";
      categoryId: string;
      matchId: string;
    }
  | {
      action: "updateMatch";
      categoryId: string;
      matchId: string;
      status: MatchStatus;
      exclusiveLive?: boolean;
      onlyIfPending?: boolean;
    }
  | {
      action: "swapSlots";
      categoryId: string;
      slotA: { matchIndex: number; lane: 1 | 2 };
      slotB: { matchIndex: number; lane: 1 | 2 };
    }
  | {
      action: "addPilot";
      categoryId: string;
      pilotId?: string;
      pilot?: {
        number: string;
        name: string;
        vehicle?: string;
        city?: string;
      };
    }
  | {
      action: "setLiveCategory";
      categoryId: string;
    }
  | {
      action: "stopLiveCategory";
      categoryId?: string;
    }
  | {
      action: "delete";
      categoryId: string;
    };

function clearLiveMatches(
  state: AppState,
  opts?: { skipCategoryId?: string; skipMatchId?: string }
): void {
  for (const [catId, bracket] of Object.entries(state.brackets)) {
    if (opts?.skipCategoryId && catId === opts.skipCategoryId) continue;
    for (const round of bracket.rounds) {
      for (const m of round.matches) {
        if (m.status === "live" && m.id !== opts?.skipMatchId) {
          m.status =
            m.winnerId || (m.breakout1 && m.breakout2) ? "finished" : "pending";
        }
      }
    }
  }
}

export async function runBracketAction(
  password: string,
  body: BracketAction
): Promise<AppState> {
  if (body.action !== "stopLiveCategory" && !body.categoryId) {
    throw new Error("Categoría requerida");
  }

  return mutateRaceState(password, (state) => {
    if (body.action === "generate") {
      let eligible = state.pilots.filter((p) => p.categoryId === body.categoryId);
      if (body.onlyCheckedIn) {
        eligible = eligible.filter((p) => p.checkedIn);
      }
      if (eligible.length < 2) {
        throw new Error(
          "Se necesitan al menos 2 pilotos en la categoría para armar la llave"
        );
      }

      state.brackets[body.categoryId] = generateBracket(
        body.categoryId,
        eligible,
        body.mode
      );

      if (body.startLive) {
        clearLiveMatches(state, { skipCategoryId: body.categoryId });
        state.event.liveCategoryId = body.categoryId;
        state.event.status = "en_vivo";
      }
    } else if (body.action === "recordResult") {
      const bracket = state.brackets[body.categoryId];
      if (!bracket) throw new Error("Llave no encontrada");
      const category = state.categories.find((c) => c.id === body.categoryId);
      state.brackets[body.categoryId] = recordMatchResult(bracket, body.matchId, {
        time1: body.time1,
        time2: body.time2,
        foul1: body.foul1,
        foul2: body.foul2,
        dns1: body.dns1,
        dns2: body.dns2,
        dnf1: body.dnf1,
        dnf2: body.dnf2,
        minTime: category?.minTime ?? null,
      });
    } else if (body.action === "clearResult") {
      const bracket = state.brackets[body.categoryId];
      if (!bracket) throw new Error("Llave no encontrada");
      state.brackets[body.categoryId] = clearMatchResult(bracket, body.matchId);
    } else if (body.action === "updateMatch") {
      const bracket = state.brackets[body.categoryId];
      if (!bracket) throw new Error("Llave no encontrada");
      if (
        body.status !== "pending" &&
        body.status !== "live" &&
        body.status !== "finished"
      ) {
        throw new Error("Estado de cruce inválido");
      }

      const targetMatch = bracket.rounds
        .flatMap((r) => r.matches)
        .find((m) => m.id === body.matchId);
      if (
        body.onlyIfPending &&
        (!targetMatch || targetMatch.winnerId || targetMatch.status !== "pending")
      ) {
        return state;
      }

      if (body.status === "live" && body.exclusiveLive) {
        clearLiveMatches(state, { skipMatchId: body.matchId });
      }

      state.brackets[body.categoryId] = setMatchStatus(
        bracket,
        body.matchId,
        body.status,
        body.onlyIfPending
      );
    } else if (body.action === "swapSlots") {
      const bracket = state.brackets[body.categoryId];
      if (!bracket) throw new Error("Llave no encontrada");
      state.brackets[body.categoryId] = swapRoundOneSlots(
        bracket,
        body.slotA,
        body.slotB
      );
    } else if (body.action === "addPilot") {
      const bracket = state.brackets[body.categoryId];
      if (!bracket) throw new Error("Llave no encontrada");
      const category = state.categories.find((c) => c.id === body.categoryId);
      if (!category) throw new Error("Categoría inexistente");

      if (body.pilotId) {
        const existing = state.pilots.find((p) => p.id === body.pilotId);
        if (!existing) throw new Error("Piloto inexistente");

        const normNum = existing.number.trim().toLowerCase();
        const normName = existing.name.trim().toLowerCase();
        const inTargetCat =
          existing.categoryId === body.categoryId
            ? existing
            : state.pilots.find(
                (p) =>
                  p.categoryId === body.categoryId &&
                  p.number.trim().toLowerCase() === normNum &&
                  p.name.trim().toLowerCase() === normName
              );

        if (inTargetCat) {
          state.brackets[body.categoryId] = addPilotToBracket(
            bracket,
            inTargetCat.id
          );
          inTargetCat.checkedIn = true;
        } else {
          const clonedPilot: Pilot = {
            id: `p-${randomHex(4)}`,
            number: existing.number,
            name: existing.name,
            vehicle: existing.vehicle,
            city: existing.city,
            categoryId: category.id,
            discipline: category.discipline,
            checkedIn: true,
            notes: existing.notes,
            createdAt: new Date().toISOString(),
          };
          state.brackets[body.categoryId] = addPilotToBracket(
            bracket,
            clonedPilot.id
          );
          state.pilots.push(clonedPilot);
        }
      } else if (body.pilot) {
        const number = body.pilot.number?.trim();
        const name = body.pilot.name?.trim();
        if (!number || !name) {
          throw new Error("Número y nombre son obligatorios");
        }
        const newPilot: Pilot = {
          id: `p-${randomHex(4)}`,
          number,
          name,
          vehicle: body.pilot.vehicle?.trim() || "Sin especificar",
          city: body.pilot.city?.trim() || "La Rioja",
          categoryId: category.id,
          discipline: category.discipline,
          checkedIn: true,
          createdAt: new Date().toISOString(),
        };
        state.brackets[body.categoryId] = addPilotToBracket(bracket, newPilot.id);
        state.pilots.push(newPilot);
      } else {
        throw new Error("Indicá un piloto existente o los datos del nuevo piloto");
      }
    } else if (body.action === "setLiveCategory") {
      if (!state.brackets[body.categoryId]) {
        throw new Error("Primero tenés que armar la llave de esta categoría");
      }
      clearLiveMatches(state, { skipCategoryId: body.categoryId });
      state.event.liveCategoryId = body.categoryId;
      state.event.status = "en_vivo";
    } else if (body.action === "stopLiveCategory") {
      clearLiveMatches(state);
      state.event.liveCategoryId = null;
    } else if (body.action === "delete") {
      delete state.brackets[body.categoryId];
      if (state.event.liveCategoryId === body.categoryId) {
        state.event.liveCategoryId = null;
      }
    } else {
      throw new Error("Acción de llave inválida");
    }

    return state;
  });
}

// ============================================================================
// Free Runs (Tiradas Libres) Actions
// ============================================================================

export interface RawFreeRunLaneInput {
  pilotId?: string | null;
  number: string;
  name?: string;
  vehicle?: string;
  time?: string;
  foul?: boolean;
  dnf?: boolean;
}

function buildFreeRunLane(
  raw: RawFreeRunLaneInput,
  state: AppState,
  discipline: Discipline
): FreeRunLane {
  const number = raw.number?.trim().replace(/^#/, "");
  if (!number) {
    throw new Error("El número de piloto es obligatorio");
  }

  const matchedPilot = raw.pilotId
    ? state.pilots.find((p) => p.id === raw.pilotId) ?? null
    : findPilotsByNumber(state.pilots, number, discipline)[0] ?? null;

  const categoryName = matchedPilot
    ? state.categories.find((c) => c.id === matchedPilot.categoryId)?.name
    : undefined;

  const dnf = Boolean(raw.dnf);
  const foul = !dnf && Boolean(raw.foul);
  const parsedTime = dnf ? null : parseRaceTime(raw.time);

  if (parsedTime === null && !foul && !dnf) {
    throw new Error(`Cargá un tiempo válido o marcá Rojo/DNF para #${number}`);
  }

  return {
    pilotId: matchedPilot?.id ?? null,
    number: matchedPilot?.number ?? number,
    name: raw.name?.trim() || matchedPilot?.name || `Piloto #${number}`,
    vehicle: raw.vehicle?.trim() || matchedPilot?.vehicle || "Tirada libre",
    categoryName,
    time: parsedTime !== null ? formatRaceTime(parsedTime) : "",
    foul,
    dnf,
  };
}

export async function createFreeRun(
  password: string,
  body: {
    discipline: Discipline;
    lane1: RawFreeRunLaneInput;
    lane2?: RawFreeRunLaneInput | null;
  }
): Promise<AppState> {
  if (body.discipline !== "motos" && body.discipline !== "autos") {
    throw new Error("Disciplina inválida");
  }
  if (!body.lane1 || typeof body.lane1 !== "object") {
    throw new Error("Carril 1 es obligatorio");
  }

  return mutateRaceState(password, (state) => {
    const lane1 = buildFreeRunLane(body.lane1, state, body.discipline);
    const hasLane2 = Boolean(body.lane2?.number?.trim().replace(/^#/, ""));
    const lane2 =
      hasLane2 && body.lane2
        ? buildFreeRunLane(body.lane2, state, body.discipline)
        : null;

    let winnerLane: 1 | 2 | null = null;
    if (lane2) {
      const evalRes = evaluateMatchTimes({
        pilot1Id: "1",
        pilot2Id: "2",
        time1: lane1.time,
        time2: lane2.time,
        foul1: lane1.foul,
        foul2: lane2.foul,
        dnf1: lane1.dnf,
        dnf2: lane2.dnf,
        minTime: null,
      });
      winnerLane =
        evalRes.winnerId === "1" ? 1 : evalRes.winnerId === "2" ? 2 : null;
    }

    const entry: FreeRun = {
      id: `fr-${randomHex(4)}`,
      discipline: body.discipline,
      lane1,
      lane2,
      winnerLane,
      createdAt: new Date().toISOString(),
    };

    state.freeRuns = [entry, ...(state.freeRuns ?? [])];
    return state;
  });
}

export async function deleteFreeRun(
  password: string,
  id: string
): Promise<AppState> {
  if (!id) throw new Error("ID requerido");

  return mutateRaceState(password, (state) => {
    state.freeRuns =
      id === "all" ? [] : (state.freeRuns ?? []).filter((r) => r.id !== id);
    return state;
  });
}
