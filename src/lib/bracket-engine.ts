import type { Bracket, BracketRound, Match, Pilot } from "@/types/racing";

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

  // Double breakout: standard drag racing rule -> closest to the cutoff (higher time) wins
  if (breakout1 && breakout2) {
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

function comparePilotNumbers(a: Pilot, b: Pilot): number {
  const numA = parseInt(a.number.replace(/\D/g, ""), 10);
  const numB = parseInt(b.number.replace(/\D/g, ""), 10);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.number.localeCompare(b.number, "es");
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
  const usablePilots = pilots.slice(0, 32);
  const ordered =
    mode === "random"
      ? shuffleArray(usablePilots)
      : [...usablePilots].sort(comparePilotNumbers);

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
export function resolveRoundOneByes(bracket: Bracket): Bracket {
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

  const previousWinner = match.winnerId;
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
      nextMatch.time1 = "";
      nextMatch.time2 = "";
      nextMatch.breakout1 = false;
      nextMatch.breakout2 = false;
      nextMatch.foul1 = false;
      nextMatch.foul2 = false;
      nextMatch.dns1 = false;
      nextMatch.dns2 = false;
      nextMatch.dnf1 = false;
      nextMatch.dnf2 = false;
      nextMatch.finishedAt = undefined;

      if (prevSlotPilot === currentPilotToPlace) {
        break;
      }

      currentRound = nextRoundIndex;
      currentMatchIndex = nextMatchIndex;
      continue;
    }

    // If the slot changed and that match already had a recorded winner, reset downstream
    if (
      prevSlotPilot !== currentPilotToPlace &&
      (nextMatch.winnerId === prevSlotPilot ||
        (previousWinner && nextMatch.winnerId === previousWinner) ||
        nextMatch.winnerId !== null)
    ) {
      nextMatch.winnerId = null;
      nextMatch.status = "pending";
      nextMatch.time1 = "";
      nextMatch.time2 = "";
      nextMatch.breakout1 = false;
      nextMatch.breakout2 = false;
      nextMatch.foul1 = false;
      nextMatch.foul2 = false;
      nextMatch.dns1 = false;
      nextMatch.dns2 = false;
      nextMatch.dnf1 = false;
      nextMatch.dnf2 = false;
      nextMatch.finishedAt = undefined;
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

  for (const round of working.rounds) {
    for (const m of round.matches) {
      if (m.id === matchId) {
        targetMatch = m;
        break;
      }
    }
    if (targetMatch) break;
  }

  if (!targetMatch) return working;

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
  });

  targetMatch.breakout1 = evaluation.breakout1;
  targetMatch.breakout2 = evaluation.breakout2;
  targetMatch.finishedAt = evaluation.winnerId
    ? new Date().toISOString()
    : undefined;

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
        m.time1 = "";
        m.time2 = "";
        m.breakout1 = false;
        m.breakout2 = false;
        m.foul1 = false;
        m.foul2 = false;
        m.dns1 = false;
        m.dns2 = false;
        m.dnf1 = false;
        m.dnf2 = false;
        m.finishedAt = undefined;
      }
    }
  }
  return setMatchWinner(working, matchId, null);
}

/**
 * Updates match times or live status.
 */
export function updateMatchDetails(
  bracket: Bracket,
  matchId: string,
  updates: { time1?: string; time2?: string; status?: Match["status"] }
): Bracket {
  const cloned = structuredClone(bracket);

  for (const round of cloned.rounds) {
    for (const match of round.matches) {
      if (match.id === matchId) {
        if (updates.time1 !== undefined) match.time1 = updates.time1;
        if (updates.time2 !== undefined) match.time2 = updates.time2;
        if (updates.status !== undefined) {
          match.status = updates.status;
          if (updates.status !== "finished" && !match.isBye) {
            // Keep existing winner only if finished; if set back to live/pending we leave winner untouched unless cleared explicitly
          }
        }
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
      m.time1 = "";
      m.time2 = "";
      m.breakout1 = false;
      m.breakout2 = false;
      m.foul1 = false;
      m.foul2 = false;
      m.dns1 = false;
      m.dns2 = false;
      m.dnf1 = false;
      m.dnf2 = false;
      m.finishedAt = undefined;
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
 * Gets the champion and runner-up IDs if the final match has been decided.
 */
export function getBracketPodium(bracket: Bracket | undefined): {
  championId: string | null;
  runnerUpId: string | null;
} {
  if (!bracket || bracket.rounds.length === 0) {
    return { championId: null, runnerUpId: null };
  }
  const finalRound = bracket.rounds[bracket.rounds.length - 1];
  const finalMatch = finalRound?.matches[0];
  if (!finalMatch || !finalMatch.winnerId) {
    return { championId: null, runnerUpId: null };
  }

  const championId = finalMatch.winnerId;
  const runnerUpId =
    finalMatch.pilot1Id === championId
      ? finalMatch.pilot2Id
      : finalMatch.pilot1Id;

  return { championId, runnerUpId };
}
