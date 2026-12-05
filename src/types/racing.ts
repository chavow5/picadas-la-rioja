export type Discipline = "motos" | "autos";

export interface EventInfo {
  name: string;
  date: string;
  location: string;
  status: "inscripciones" | "en_vivo" | "finalizado";
  announcement: string;
  adminPin: string; // Empty string = no PIN required
  liveCategoryId?: string | null; // Categoría cuya llave está activa EN VIVO en pista
}

export interface Category {
  id: string;
  name: string;
  discipline: Discipline;
  order: number;
  active: boolean;
  minTime?: number | null; // Tiempo límite / tope en segundos (menor = se pasa). null = Libre (sin límite)
  description?: string;
}

export interface Pilot {
  id: string;
  number: string; // Racing number, e.g. "07", "42", "115"
  name: string;
  vehicle: string;
  city: string;
  categoryId: string;
  discipline: Discipline;
  checkedIn: boolean;
  notes?: string;
  createdAt: string;
}

export type MatchStatus = "pending" | "live" | "finished";

export interface Match {
  id: string;
  roundIndex: number; // 0 = first round, rounds.length - 1 = final
  matchIndex: number;
  pilot1Id: string | null; // Carril 1 (Izq)
  pilot2Id: string | null; // Carril 2 (Der)
  winnerId: string | null;
  time1?: string;
  time2?: string;
  breakout1?: boolean; // true si Carril 1 se pasó del tope de la categoría
  breakout2?: boolean; // true si Carril 2 se pasó del tope de la categoría
  foul1?: boolean; // true si Carril 1 hizo falsa largada (rojo)
  foul2?: boolean; // true si Carril 2 hizo falsa largada (rojo)
  dns1?: boolean; // true si Carril 1 no largó (DNS)
  dns2?: boolean; // true si Carril 2 no largó (DNS)
  dnf1?: boolean; // true si Carril 1 no finalizó (DNF)
  dnf2?: boolean; // true si Carril 2 no finalizó (DNF)
  isBye: boolean;
  status: MatchStatus;
  finishedAt?: string; // ISO timestamp cuando se definió el pique
}

export interface BracketRound {
  index: number;
  name: string;
  matches: Match[];
}

export interface Bracket {
  categoryId: string;
  size: number; // 2, 4, 8, 16, 32
  mode: "random" | "seeded" | "manual";
  rounds: BracketRound[];
  updatedAt: string;
}

export interface FreeRunLane {
  pilotId?: string | null;
  number: string;
  name: string;
  vehicle: string;
  categoryName?: string;
  time?: string;
  foul?: boolean;
  dnf?: boolean;
}

export interface FreeRun {
  id: string;
  discipline: Discipline;
  lane1: FreeRunLane;
  lane2?: FreeRunLane | null;
  winnerLane?: 1 | 2 | null;
  createdAt: string;
}

export interface AppState {
  event: EventInfo;
  categories: Category[];
  pilots: Pilot[];
  brackets: Record<string, Bracket>;
  freeRuns?: FreeRun[];
  updatedAt: string;
  hasAdminPin?: boolean;
}
