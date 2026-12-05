import type {
  Bracket,
  BracketRound,
  Discipline,
  Match,
  Pilot,
} from "@/types/racing";

/**
 * Sanitizes live race time input:
 * - Allows at most 2 integer digits (seconds: 0..99) and up to 3 decimal digits (milésimas).
 * - Automatically inserts "." after typing 2 digits (when typing forward) so it jumps straight to milésimas.
 * - Accepts "." or "," as decimal separator (e.g. "8.452" or "8,452").
 * - Blocks invalid values like "1000.01".
 */
export function sanitizeRaceTimeInput(nextRaw: string, prevValue = ""): string {
  const normalized = nextRaw.replace(/,/g, ".").replace(/[^\d.]/g, "");
  if (!normalized) return "";

  const clean = normalized.startsWith(".") ? `0${normalized}` : normalized;
  const firstDot = clean.indexOf(".");

  if (firstDot !== -1) {
    const intPart = clean.slice(0, firstDot).replace(/\D/g, "").slice(0, 2);
    const decPart = clean.slice(firstDot + 1).replace(/\D/g, "").slice(0, 3);
    return `${intPart}.${decPart}`;
  }

  const digits = clean.replace(/\D/g, "");
  if (digits.length <= 1) {
    return digits;
  }

  if (digits.length === 2) {
    const isDeleting = nextRaw.length < prevValue.length;
    return isDeleting ? digits : `${digits}.`;
  }

  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}`;
}

/**
 * Parses a race time input like "9.45", "9,45", "11.023s" into a positive number (seconds < 100).
 */
export function parseRaceTime(raw?: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/seg\.?|s$/i, "")
    .replace(",", ".")
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num >= 100) return null;
  return num;
}

/**
 * Formats a numeric race time consistently (e.g. 9.4 -> "9.40s", 9.452 -> "9.452s").
 */
export function formatRaceTime(val: number): string {
  const fixed3 = val.toFixed(3);
  const display = fixed3.endsWith("0") ? val.toFixed(2) : fixed3;
  return `${display}s`;
}

export interface MatchEvaluation {
  winnerId: string | null;
  breakout1: boolean;
  breakout2: boolean;
  reason:
    | "faster"
    | "breakout"
    | "double_breakout"
    | "foul"
    | "dns"
    | "dnf"
    | "tie"
    | "incomplete";
}

/**
 * Evaluates a drag race match from the two lane times, optional penalties
 * (falsa largada / no largó / DNF), and the category's minimum cutoff time
 * (`minTime`, where running faster = "se pasó").
 */
export function evaluateMatchTimes(params: {
  pilot1Id: string | null;
  pilot2Id: string | null;
  time1?: string;
  time2?: string;
  foul1?: boolean;
  foul2?: boolean;
  dns1?: boolean;
  dns2?: boolean;
  dnf1?: boolean;
  dnf2?: boolean;
  minTime?: number | null;
  isFinal?: boolean;
}): MatchEvaluation {
  const {
    pilot1Id,
    pilot2Id,
    time1,
    time2,
    foul1,
    foul2,
    dns1,
    dns2,
    dnf1,
    dnf2,
    minTime,
    isFinal = false,
  } = params;
  const t1 = dns1 || dnf1 ? null : parseRaceTime(time1);
  const t2 = dns2 || dnf2 ? null : parseRaceTime(time2);

  const hasLimit = typeof minTime === "number" && Number.isFinite(minTime) && minTime > 0;
  const breakout1 = Boolean(hasLimit && t1 !== null && t1 < (minTime as number));
  const breakout2 = Boolean(hasLimit && t2 !== null && t2 < (minTime as number));

  if (!pilot1Id || !pilot2Id) {
    return { winnerId: null, breakout1, breakout2, reason: "incomplete" };
  }

  // Penalty severity rank: clean (0) < DNF (1) < Rojo/foul (2) < No largó/DNS (3)
  const rank1 = dns1 ? 3 : foul1 ? 2 : dnf1 ? 1 : 0;
  const rank2 = dns2 ? 3 : foul2 ? 2 : dnf2 ? 1 : 0;

  if (rank1 > 0 || rank2 > 0) {
    if (rank1 === rank2) {
      return { winnerId: null, breakout1, breakout2, reason: "incomplete" };
    }
    const loserRank = Math.max(rank1, rank2);
    const reason: "dns" | "foul" | "dnf" =
      loserRank === 3 ? "dns" : loserRank === 2 ? "foul" : "dnf";
    return {
      winnerId: rank1 < rank2 ? pilot1Id : pilot2Id,
      breakout1,
      breakout2,
      reason,
    };
  }

  if (t1 === null || t2 === null) {
    return { winnerId: null, breakout1, breakout2, reason: "incomplete" };
  }

  // Single breakout: the pilot who did NOT break out wins
  if (breakout1 && !breakout2) {
    return { winnerId: pilot2Id, breakout1, breakout2, reason: "breakout" };
  }
  if (breakout2 && !breakout1) {
    return { winnerId: pilot1Id, breakout1, breakout2, reason: "breakout" };
  }

  // Double breakout:
  // - In the Final: both pilots drop out of the class -> no winner from Final (previous round moves up)
  // - In earlier rounds: closest to cutoff (higher time) advances so the bracket continues
  if (breakout1 && breakout2) {
    if (isFinal) {
      return { winnerId: null, breakout1, breakout2, reason: "double_breakout" };
    }
    if (t1 > t2) {
      return { winnerId: pilot1Id, breakout1, breakout2, reason: "double_breakout" };
    }
    if (t2 > t1) {
      return { winnerId: pilot2Id, breakout1, breakout2, reason: "double_breakout" };
    }
    return { winnerId: null, breakout1, breakout2, reason: "tie" };
  }

  // Normal clean run (or Libre without time limit): lower time wins
  if (t1 < t2) {
    return { winnerId: pilot1Id, breakout1, breakout2, reason: "faster" };
  }
  if (t2 < t1) {
    return { winnerId: pilot2Id, breakout1, breakout2, reason: "faster" };
  }

  return { winnerId: null, breakout1, breakout2, reason: "tie" };
}

export function getRoundName(roundIndex: number, totalRounds: number): string {
  const remaining = totalRounds - roundIndex;
  switch (remaining) {
    case 1:
      return "Final";
    case 2:
      return "Semifinales";
    case 3:
      return "Cuartos de Final";
    case 4:
      return "Octavos de Final";
    case 5:
      return "16vos de Final";
    default:
      return `Ronda ${roundIndex + 1}`;
  }
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function comparePilotNumbers(a: Pilot, b: Pilot): number {
  const numA = parseInt(a.number.replace(/\D/g, ""), 10);
  const numB = parseInt(b.number.replace(/\D/g, ""), 10);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.number.localeCompare(b.number, "es");
}

/**
 * Finds registered pilots matching a typed racing number (e.g. "7" matches "07").
 * Prioritizes exact matches and the preferred discipline when numbers collide.
 */
export function findPilotsByNumber(
  pilots: Pilot[],
  rawNumber: string,
  preferredDiscipline?: Discipline
): Pilot[] {
  const q = rawNumber.trim().replace(/^#/, "");
  if (!q) return [];
  const qLower = q.toLowerCase();
  const qNumeric = /^\d+$/.test(q) ? parseInt(q, 10) : Number.NaN;

  const matches = pilots.filter((p) => {
    const pClean = p.number.trim();
    if (pClean.toLowerCase() === qLower) return true;
    if (!Number.isNaN(qNumeric) && /^\d+$/.test(pClean)) {
      return parseInt(pClean, 10) === qNumeric;
    }
    return false;
  });

  return matches.sort((a, b) => {
    if (preferredDiscipline && a.discipline !== b.discipline) {
      return a.discipline === preferredDiscipline ? -1 : 1;
    }
    const aExact = a.number.trim().toLowerCase() === qLower ? 0 : 1;
    const bExact = b.number.trim().toLowerCase() === qLower ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    return a.name.localeCompare(b.name, "es");
  });
}

export function resetMatchResultFields(match: Match): void {
  match.time1 = "";
  match.time2 = "";
  match.breakout1 = false;
  match.breakout2 = false;
  match.foul1 = false;
  match.foul2 = false;
  match.dns1 = false;
  match.dns2 = false;
  match.dnf1 = false;
  match.dnf2 = false;
  match.finishedAt = undefined;
}

/**
 * Computes which slot in roundIndex + 1 receives the winner of (roundIndex, matchIndex).
 * When both the current round and the next round have a single odd-count BYE at the end,
 * swaps slot 0 with the last slot so the pilot who just received a BYE ALWAYS races next
 * instead of receiving two BYEs in a row.
 */
function getNextMatchTarget(
  bracket: Bracket,
  roundIndex: number,
  matchIndex: number
): { nextRoundIndex: number; nextMatchIndex: number; nextLane: 1 | 2 } | null {
  if (roundIndex < 0 || roundIndex + 1 >= bracket.rounds.length) return null;

  const currentRound = bracket.rounds[roundIndex];
  const nextRound = bracket.rounds[roundIndex + 1];
  const currentCount = currentRound.matches.length;
  const nextCount = nextRound.matches.length;

  const lastCurrentIsBye = currentRound.matches[currentCount - 1]?.isBye === true;
  const lastNextIsBye = nextRound.matches[nextCount - 1]?.isBye === true;

  let destSlot = matchIndex;
  if (lastCurrentIsBye && lastNextIsBye && currentCount >= 3) {
    if (matchIndex === currentCount - 1) destSlot = 0;
    else if (matchIndex === 0) destSlot = currentCount - 1;
  }

  return {
    nextRoundIndex: roundIndex + 1,
    nextMatchIndex: Math.floor(destSlot / 2),
    nextLane: (destSlot % 2 === 0 ? 1 : 2) as 1 | 2,
  };
}

/**
 * Generates a drag-racing bracket by pairing entrants 2-by-2 in every round.
 * If any round has an odd number of entrants, ONLY that 1 lone pilot gets a BYE
 * (pase libre) and advances automatically to the next round.
 */
export function generateBracket(
  categoryId: string,
  pilots: Pilot[],
  mode: "random" | "seeded" = "random"
): Bracket {
  const ordered =
    mode === "random"
      ? shuffleArray(pilots)
      : [...pilots].sort(comparePilotNumbers);

  const entrantCounts: number[] = [];
  let remaining = Math.max(2, ordered.length);
  while (remaining > 1) {
    entrantCounts.push(remaining);
    remaining = Math.ceil(remaining / 2);
  }

  const totalRounds = entrantCounts.length;
  const rounds: BracketRound[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const entrantsInRound = entrantCounts[r];
    const matchCount = Math.ceil(entrantsInRound / 2);
    const hasOddBye = entrantsInRound % 2 === 1;
    const matches: Match[] = [];

    for (let m = 0; m < matchCount; m++) {
      let pilot1Id: string | null = null;
      let pilot2Id: string | null = null;

      if (r === 0) {
        pilot1Id = ordered[m * 2]?.id ?? null;
        pilot2Id = ordered[m * 2 + 1]?.id ?? null;
      }

      const isStructuralBye = hasOddBye && m === matchCount - 1;

      matches.push({
        id: `${categoryId}-r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        pilot1Id,
        pilot2Id,
        winnerId: null,
        time1: "",
        time2: "",
        isBye: isStructuralBye,
        status: "pending",
      });
    }

    rounds.push({
      index: r,
      name: getRoundName(r, totalRounds),
      matches,
    });
  }

  const bracket: Bracket = {
    categoryId,
    size: ordered.length,
    mode,
    rounds,
    updatedAt: new Date().toISOString(),
  };

  return resolveRoundOneByes(bracket);
}

/**
 * Evaluates Round 1 BYEs, restores structural BYE flags for odd later rounds,
 * and advances any lone Round 1 pilot automatically into Round 2.
 */
function resolveRoundOneByes(bracket: Bracket): Bracket {
  const cloned = structuredClone(bracket);
  const round0 = cloned.rounds[0];
  if (!round0) return cloned;

  // Pass 1: Mark Round 1 BYEs and structural odd-round BYEs in subsequent rounds
  for (const match of round0.matches) {
    const has1 = Boolean(match.pilot1Id);
    const has2 = Boolean(match.pilot2Id);

    if (has1 !== has2) {
      match.isBye = true;
      match.winnerId = match.pilot1Id ?? match.pilot2Id;
      match.status = "finished";
    } else if (!has1 && !has2) {
      match.isBye = true;
      match.winnerId = null;
      match.status = "finished";
    } else {
      match.isBye = false;
    }
  }

  for (let r = 1; r < cloned.rounds.length; r++) {
    const prevCount = cloned.rounds[r - 1].matches.length;
    const round = cloned.rounds[r];
    const hasOddBye = prevCount % 2 === 1;
    round.matches.forEach((m, idx) => {
      m.isBye = hasOddBye && idx === round.matches.length - 1;
    });
  }

  // Pass 2: Advance Round 1 BYE winners using getNextMatchTarget
  for (const match of round0.matches) {
    if (!match.isBye || !match.winnerId) continue;

    let currentRound = 0;
    let currentMatchIndex = match.matchIndex;
    const pilotId: string | null = match.winnerId;

    while (currentRound + 1 < cloned.rounds.length && pilotId) {
      const target = getNextMatchTarget(cloned, currentRound, currentMatchIndex);
      if (!target) break;
      const nextMatch =
        cloned.rounds[target.nextRoundIndex].matches[target.nextMatchIndex];
      if (!nextMatch) break;

      if (target.nextLane === 1) {
        nextMatch.pilot1Id = pilotId;
      } else {
        nextMatch.pilot2Id = pilotId;
      }

      if (nextMatch.isBye) {
        nextMatch.winnerId = pilotId;
        nextMatch.status = "finished";
        currentRound = target.nextRoundIndex;
        currentMatchIndex = target.nextMatchIndex;
      } else {
        break;
      }
    }
  }

  cloned.updatedAt = new Date().toISOString();
  return cloned;
}

/**
 * Sets or clears the winner of a match and propagates downstream cleanly,
 * auto-advancing through any structural odd-round BYE match along the path.
 */
export function setMatchWinner(
  bracket: Bracket,
  matchId: string,
  winnerId: string | null
): Bracket {
  const cloned = structuredClone(bracket);

  let targetRound = -1;
  let targetMatchIdx = -1;

  for (let r = 0; r < cloned.rounds.length; r++) {
    const idx = cloned.rounds[r].matches.findIndex((m) => m.id === matchId);
    if (idx !== -1) {
      targetRound = r;
      targetMatchIdx = idx;
      break;
    }
  }

  if (targetRound === -1) return cloned;

  const match = cloned.rounds[targetRound].matches[targetMatchIdx];
  if (
    winnerId !== null &&
    winnerId !== match.pilot1Id &&
    winnerId !== match.pilot2Id
  ) {
    return cloned;
  }

  match.winnerId = winnerId;
  match.status = winnerId ? "finished" : "pending";
  if (winnerId && !match.isBye) {
    match.finishedAt = match.finishedAt ?? new Date().toISOString();
  } else if (!winnerId) {
    match.finishedAt = undefined;
  }

  // Propagate to downstream rounds (including structural BYE auto-advancement)
  let currentRound = targetRound;
  let currentMatchIndex = targetMatchIdx;
  let currentPilotToPlace = winnerId;

  while (currentRound + 1 < cloned.rounds.length) {
    const target = getNextMatchTarget(cloned, currentRound, currentMatchIndex);
    if (!target) break;

    const { nextRoundIndex, nextMatchIndex, nextLane } = target;
    const nextMatch = cloned.rounds[nextRoundIndex].matches[nextMatchIndex];
    if (!nextMatch) break;

    const isSlot1 = nextLane === 1;
    const prevSlotPilot = isSlot1 ? nextMatch.pilot1Id : nextMatch.pilot2Id;

    if (isSlot1) {
      nextMatch.pilot1Id = currentPilotToPlace;
    } else {
      nextMatch.pilot2Id = currentPilotToPlace;
    }

    if (nextMatch.isBye) {
      nextMatch.winnerId = currentPilotToPlace;
      nextMatch.status = currentPilotToPlace ? "finished" : "pending";
      resetMatchResultFields(nextMatch);

      if (prevSlotPilot === currentPilotToPlace) {
        break;
      }

      currentRound = nextRoundIndex;
      currentMatchIndex = nextMatchIndex;
      continue;
    }

    // If the slot changed and that match had a winner or was live, reset it
    if (
      prevSlotPilot !== currentPilotToPlace &&
      (nextMatch.winnerId !== null || nextMatch.status === "live")
    ) {
      const hadWinner = nextMatch.winnerId !== null;
      nextMatch.winnerId = null;
      nextMatch.status = "pending";
      resetMatchResultFields(nextMatch);
      if (!hadWinner) break;
      currentPilotToPlace = null;
      currentRound = nextRoundIndex;
      currentMatchIndex = nextMatchIndex;
    } else {
      break;
    }
  }

  cloned.updatedAt = new Date().toISOString();
  return cloned;
}

/**
 * Records lane times and optional fouls, automatically evaluates breakout ("se pasó")
 * against the category's `minTime`, sets the winner, and advances them to the next round.
 */
export function recordMatchResult(
  bracket: Bracket,
  matchId: string,
  payload: {
    time1?: string;
    time2?: string;
    foul1?: boolean;
    foul2?: boolean;
    dns1?: boolean;
    dns2?: boolean;
    dnf1?: boolean;
    dnf2?: boolean;
    minTime?: number | null;
  }
): Bracket {
  let working = structuredClone(bracket);
  let targetMatch: Match | null = null;
  let targetRoundIdx = -1;

  for (let r = 0; r < working.rounds.length; r++) {
    for (const m of working.rounds[r].matches) {
      if (m.id === matchId) {
        targetMatch = m;
        targetRoundIdx = r;
        break;
      }
    }
    if (targetMatch) break;
  }

  if (!targetMatch) return working;
  const isFinal = targetRoundIdx === working.rounds.length - 1;

  const dns1 = Boolean(payload.dns1);
  const dns2 = Boolean(payload.dns2);
  const dnf1 = !dns1 && Boolean(payload.dnf1);
  const dnf2 = !dns2 && Boolean(payload.dnf2);
  const foul1 = !dns1 && !dnf1 && Boolean(payload.foul1);
  const foul2 = !dns2 && !dnf2 && Boolean(payload.foul2);

  const parsed1 = dns1 || dnf1 ? null : parseRaceTime(payload.time1);
  const parsed2 = dns2 || dnf2 ? null : parseRaceTime(payload.time2);

  targetMatch.time1 =
    dns1 || dnf1
      ? ""
      : parsed1 !== null
        ? formatRaceTime(parsed1)
        : (payload.time1?.trim() ?? "");
  targetMatch.time2 =
    dns2 || dnf2
      ? ""
      : parsed2 !== null
        ? formatRaceTime(parsed2)
        : (payload.time2?.trim() ?? "");
  targetMatch.foul1 = foul1;
  targetMatch.foul2 = foul2;
  targetMatch.dns1 = dns1;
  targetMatch.dns2 = dns2;
  targetMatch.dnf1 = dnf1;
  targetMatch.dnf2 = dnf2;

  const evaluation = evaluateMatchTimes({
    pilot1Id: targetMatch.pilot1Id,
    pilot2Id: targetMatch.pilot2Id,
    time1: targetMatch.time1,
    time2: targetMatch.time2,
    foul1: targetMatch.foul1,
    foul2: targetMatch.foul2,
    dns1: targetMatch.dns1,
    dns2: targetMatch.dns2,
    dnf1: targetMatch.dnf1,
    dnf2: targetMatch.dnf2,
    minTime: payload.minTime,
    isFinal,
  });

  const isFinalDoubleBreakout =
    isFinal && evaluation.reason === "double_breakout";

  targetMatch.breakout1 = evaluation.breakout1;
  targetMatch.breakout2 = evaluation.breakout2;
  targetMatch.finishedAt =
    evaluation.winnerId || isFinalDoubleBreakout
      ? new Date().toISOString()
      : undefined;

  if (isFinalDoubleBreakout) {
    targetMatch.winnerId = null;
    targetMatch.status = "finished";
    working.updatedAt = new Date().toISOString();
    return working;
  }

  // Propagate winner (or clear winner if incomplete/tie)
  working = setMatchWinner(working, matchId, evaluation.winnerId);
  return working;
}

/**
 * Clears times, fouls, breakouts, and winner of a match and propagates downstream.
 */
export function clearMatchResult(bracket: Bracket, matchId: string): Bracket {
  const working = structuredClone(bracket);
  for (const round of working.rounds) {
    for (const m of round.matches) {
      if (m.id === matchId) {
        resetMatchResultFields(m);
      }
    }
  }
  return setMatchWinner(working, matchId, null);
}

/**
 * Updates a match's live/pending/finished status.
 */
export function setMatchStatus(
  bracket: Bracket,
  matchId: string,
  status: Match["status"],
  onlyIfPending = false
): Bracket {
  const cloned = structuredClone(bracket);

  for (const round of cloned.rounds) {
    for (const match of round.matches) {
      if (match.id === matchId) {
        if (onlyIfPending && (match.winnerId || match.status !== "pending")) {
          return cloned;
        }
        match.status = status;
      }
    }
  }

  cloned.updatedAt = new Date().toISOString();
  return cloned;
}

/**
 * Swaps two Round 1 slots and resets subsequent rounds so race director can manually pair pilots.
 */
export function swapRoundOneSlots(
  bracket: Bracket,
  slotA: { matchIndex: number; lane: 1 | 2 },
  slotB: { matchIndex: number; lane: 1 | 2 }
): Bracket {
  const cloned = structuredClone(bracket);
  const round0 = cloned.rounds[0];
  if (!round0) return cloned;

  const matchA = round0.matches[slotA.matchIndex];
  const matchB = round0.matches[slotB.matchIndex];
  if (!matchA || !matchB) return cloned;

  const pilotA = slotA.lane === 1 ? matchA.pilot1Id : matchA.pilot2Id;
  const pilotB = slotB.lane === 1 ? matchB.pilot1Id : matchB.pilot2Id;

  if (slotA.lane === 1) matchA.pilot1Id = pilotB;
  else matchA.pilot2Id = pilotB;

  if (slotB.lane === 1) matchB.pilot1Id = pilotA;
  else matchB.pilot2Id = pilotA;

  // Reset all match results so bracket stays 100% consistent after manual re-pairing
  for (let r = 0; r < cloned.rounds.length; r++) {
    for (const m of cloned.rounds[r].matches) {
      m.winnerId = null;
      resetMatchResultFields(m);
      m.status = "pending";
      m.isBye = false;
      if (r > 0) {
        m.pilot1Id = null;
        m.pilot2Id = null;
      }
    }
  }

  cloned.mode = "manual";
  return resolveRoundOneByes(cloned);
}

/**
 * Returns all pilot IDs currently placed anywhere in the bracket.
 */
export function getBracketPilotIds(bracket: Bracket | undefined): Set<string> {
  const ids = new Set<string>();
  if (!bracket) return ids;
  for (const round of bracket.rounds) {
    for (const m of round.matches) {
      if (m.pilot1Id) ids.add(m.pilot1Id);
      if (m.pilot2Id) ids.add(m.pilot2Id);
    }
  }
  return ids;
}

function countRoundZeroPilots(bracket: Bracket): number {
  const round0 = bracket.rounds[0];
  if (!round0) return 0;
  let total = 0;
  for (const m of round0.matches) {
    if (m.pilot1Id) total++;
    if (m.pilot2Id) total++;
  }
  return total;
}

/**
 * Inserts a late-arriving pilot into an existing bracket:
 * - Fills an open Round 1 BYE/empty slot in place when routing does not change.
 * - Otherwise preserves all Round 1 pairings/results and rebuilds Round 2+
 *   (only allowed before any non-BYE Round 2+ match is live or finished).
 */
export function addPilotToBracket(bracket: Bracket, pilotId: string): Bracket {
  const round0Original = bracket.rounds[0];
  if (!round0Original) {
    throw new Error("Llave inválida");
  }
  if (getBracketPilotIds(bracket).has(pilotId)) {
    throw new Error("Este piloto ya está incluido en la llave");
  }

  let cloned = structuredClone(bracket);
  const round0 = cloned.rounds[0];

  const openMatch = round0.matches.find(
    (m) =>
      (!m.pilot1Id || !m.pilot2Id) &&
      (m.isBye || (!m.winnerId && m.status !== "live"))
  );

  const lastRound0Idx = round0.matches.length - 1;
  const round1 = cloned.rounds[1];
  const routingChanges = Boolean(
    openMatch &&
      openMatch.matchIndex === lastRound0Idx &&
      openMatch.isBye &&
      round0.matches.length >= 3 &&
      round1?.matches[round1.matches.length - 1]?.isBye === true
  );

  // Fast path: fill an open Round 1 slot without altering tree structure or routing
  if (openMatch && !routingChanges) {
    // Ensure the downstream non-BYE match fed by this slot has not started/finished
    let r = 0;
    let mIdx = openMatch.matchIndex;
    while (r + 1 < cloned.rounds.length) {
      const target = getNextMatchTarget(cloned, r, mIdx);
      if (!target) break;
      const nextMatch =
        cloned.rounds[target.nextRoundIndex].matches[target.nextMatchIndex];
      if (!nextMatch) break;
      if (!nextMatch.isBye) {
        if (nextMatch.winnerId !== null || nextMatch.status === "live") {
          throw new Error(
            "El piloto con pase libre ya corrió o está en pista en la siguiente ronda"
          );
        }
        break;
      }
      r = target.nextRoundIndex;
      mIdx = target.nextMatchIndex;
    }

    const hadOnePilot = Boolean(openMatch.pilot1Id) !== Boolean(openMatch.pilot2Id);
    if (openMatch.winnerId) {
      cloned = setMatchWinner(cloned, openMatch.id, null);
    }
    const targetMatch = cloned.rounds[0].matches[openMatch.matchIndex];
    if (!targetMatch.pilot1Id) targetMatch.pilot1Id = pilotId;
    else targetMatch.pilot2Id = pilotId;

    if (hadOnePilot) {
      targetMatch.isBye = false;
      targetMatch.winnerId = null;
      targetMatch.status = "pending";
      resetMatchResultFields(targetMatch);
    } else {
      targetMatch.isBye = true;
      cloned = setMatchWinner(cloned, targetMatch.id, pilotId);
    }

    cloned.size = countRoundZeroPilots(cloned);
    cloned.updatedAt = new Date().toISOString();
    return cloned;
  }

  // Structural update (new Round 1 match or BYE-swap routing change): require Round 2+ untouched
  for (let r = 1; r < cloned.rounds.length; r++) {
    for (const m of cloned.rounds[r].matches) {
      if (!m.isBye && (m.winnerId !== null || m.status === "live")) {
        throw new Error(
          "No se puede agregar un piloto porque ya hay cruces corridos o en pista en rondas siguientes"
        );
      }
    }
  }

  if (openMatch) {
    if (!openMatch.pilot1Id) openMatch.pilot1Id = pilotId;
    else openMatch.pilot2Id = pilotId;
    openMatch.isBye = false;
    openMatch.winnerId = null;
    openMatch.status = "pending";
    resetMatchResultFields(openMatch);
  } else {
    const newIndex = round0.matches.length;
    round0.matches.push({
      id: `${cloned.categoryId}-r0-m${newIndex}`,
      roundIndex: 0,
      matchIndex: newIndex,
      pilot1Id: pilotId,
      pilot2Id: null,
      winnerId: null,
      time1: "",
      time2: "",
      isBye: true,
      status: "pending",
    });
  }

  // Rebuild empty rounds 1..N from the new Round 1 match count
  const laterEntrantCounts: number[] = [];
  let remaining = round0.matches.length;
  while (remaining > 1) {
    laterEntrantCounts.push(remaining);
    remaining = Math.ceil(remaining / 2);
  }

  const totalRounds = 1 + laterEntrantCounts.length;
  round0.name = getRoundName(0, totalRounds);
  cloned.rounds = [round0];

  for (let i = 0; i < laterEntrantCounts.length; i++) {
    const r = i + 1;
    const entrants = laterEntrantCounts[i];
    const matchCount = Math.ceil(entrants / 2);
    const hasOddBye = entrants % 2 === 1;
    const matches: Match[] = [];

    for (let m = 0; m < matchCount; m++) {
      matches.push({
        id: `${cloned.categoryId}-r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        pilot1Id: null,
        pilot2Id: null,
        winnerId: null,
        time1: "",
        time2: "",
        isBye: hasOddBye && m === matchCount - 1,
        status: "pending",
      });
    }

    cloned.rounds.push({
      index: r,
      name: getRoundName(r, totalRounds),
      matches,
    });
  }

  cloned.size = countRoundZeroPilots(cloned);
  let rebuilt = resolveRoundOneByes(cloned);

  // Re-propagate winners of Round 1 matches that were already decided
  for (const m of rebuilt.rounds[0].matches) {
    if (!m.isBye && m.winnerId) {
      rebuilt = setMatchWinner(rebuilt, m.id, m.winnerId);
    }
  }

  return rebuilt;
}

export interface StandingEntry {
  position: 1 | 2 | 3 | 4;
  pilotId: string;
  roundName: string;
  time?: string;
  promotedByBreakout: boolean;
}

export interface BreakoutDisqualification {
  pilotId: string;
  roundName: string;
  time?: string;
}

export interface BracketStandings {
  finished: boolean;
  places: StandingEntry[];
  disqualified: BreakoutDisqualification[];
}

/**
 * Computes automatic Top-4 standings (1° to 4°) once the Final is finished:
 * - Ranked by round reached, then clean valid time ascending (clean < foul < DNF < DNS).
 * - Pilots who broke out ("se cayeron de tiempo") in their deciding run lose their podium
 *   spot, promoting valid pilots from earlier rounds (including both finalists on double breakout).
 */
export function getBracketStandings(
  bracket: Bracket | undefined
): BracketStandings {
  if (!bracket || bracket.rounds.length === 0) {
    return { finished: false, places: [], disqualified: [] };
  }
  const finalIdx = bracket.rounds.length - 1;
  const finalMatch = bracket.rounds[finalIdx]?.matches[0];
  if (!finalMatch || finalMatch.status !== "finished") {
    return { finished: false, places: [], disqualified: [] };
  }

  interface PilotRunRecord {
    pilotId: string;
    roundIndex: number;
    roundName: string;
    matchIndex: number;
    won: boolean;
    time?: string;
    parsedTime: number | null;
    breakout: boolean;
    penaltyRank: number; // 0 = clean with time, 1 = foul, 2 = dnf, 3 = dns, 4 = clean without time
  }

  const lastRunByPilot = new Map<string, PilotRunRecord>();

  for (let r = 0; r < bracket.rounds.length; r++) {
    const round = bracket.rounds[r];
    for (const m of round.matches) {
      if (m.isBye || m.status !== "finished") continue;

      const lanes = [
        {
          pilotId: m.pilot1Id,
          time: m.time1,
          breakout: Boolean(m.breakout1),
          foul: Boolean(m.foul1),
          dnf: Boolean(m.dnf1),
          dns: Boolean(m.dns1),
        },
        {
          pilotId: m.pilot2Id,
          time: m.time2,
          breakout: Boolean(m.breakout2),
          foul: Boolean(m.foul2),
          dnf: Boolean(m.dnf2),
          dns: Boolean(m.dns2),
        },
      ];

      for (const lane of lanes) {
        if (!lane.pilotId) continue;
        const parsedTime =
          lane.dns || lane.dnf ? null : parseRaceTime(lane.time);
        const penaltyRank = lane.dns
          ? 3
          : lane.dnf
            ? 2
            : lane.foul
              ? 1
              : parsedTime !== null
                ? 0
                : 4;

        lastRunByPilot.set(lane.pilotId, {
          pilotId: lane.pilotId,
          roundIndex: r,
          roundName: round.name,
          matchIndex: m.matchIndex,
          won: m.winnerId === lane.pilotId,
          time: lane.time || undefined,
          parsedTime,
          breakout: lane.breakout,
          penaltyRank,
        });
      }
    }
  }

  const disqualifiedRecords: PilotRunRecord[] = [];
  const eligibleRecords: PilotRunRecord[] = [];

  for (const rec of lastRunByPilot.values()) {
    if (rec.breakout) disqualifiedRecords.push(rec);
    else eligibleRecords.push(rec);
  }

  disqualifiedRecords.sort((a, b) => {
    if (b.roundIndex !== a.roundIndex) return b.roundIndex - a.roundIndex;
    return (b.parsedTime ?? 0) - (a.parsedTime ?? 0);
  });

  eligibleRecords.sort((a, b) => {
    const tierA = a.roundIndex === finalIdx && a.won ? finalIdx + 1 : a.roundIndex;
    const tierB = b.roundIndex === finalIdx && b.won ? finalIdx + 1 : b.roundIndex;
    if (tierB !== tierA) return tierB - tierA;
    if (a.penaltyRank !== b.penaltyRank) return a.penaltyRank - b.penaltyRank;
    if (a.parsedTime !== null && b.parsedTime !== null && a.parsedTime !== b.parsedTime) {
      return a.parsedTime - b.parsedTime;
    }
    return a.matchIndex - b.matchIndex;
  });

  const places: StandingEntry[] = eligibleRecords.slice(0, 4).map((rec, i) => ({
    position: (i + 1) as 1 | 2 | 3 | 4,
    pilotId: rec.pilotId,
    roundName: rec.roundName,
    time: rec.time,
    promotedByBreakout:
      !(rec.roundIndex === finalIdx && rec.won) &&
      disqualifiedRecords.some((d) => d.roundIndex > rec.roundIndex),
  }));

  const disqualified: BreakoutDisqualification[] = disqualifiedRecords.map((d) => ({
    pilotId: d.pilotId,
    roundName: d.roundName,
    time: d.time,
  }));

  return { finished: true, places, disqualified };
}
