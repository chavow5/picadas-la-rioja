import type { Bracket, BracketRound, Match, Pilot } from "@/types/racing";

/**
 * Parses a race time input like "9.45", "9,45", "11.02s" into a positive number (seconds).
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
  if (!Number.isFinite(num) || num <= 0) return null;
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
    | "tie"
    | "incomplete";
}

/**
 * Evaluates a drag race match from the two lane times, optional fouls (falsa largada),
 * and the category's minimum cutoff time (`minTime`, where running faster = "se pasó").
 */
export function evaluateMatchTimes(params: {
  pilot1Id: string | null;
  pilot2Id: string | null;
  time1?: string;
  time2?: string;
  foul1?: boolean;
  foul2?: boolean;
  minTime?: number | null;
}): MatchEvaluation {
  const { pilot1Id, pilot2Id, time1, time2, foul1, foul2, minTime } = params;
  const t1 = parseRaceTime(time1);
  const t2 = parseRaceTime(time2);

  const hasLimit = typeof minTime === "number" && Number.isFinite(minTime) && minTime > 0;
  const breakout1 = Boolean(hasLimit && t1 !== null && t1 < (minTime as number));
  const breakout2 = Boolean(hasLimit && t2 !== null && t2 < (minTime as number));

  if (!pilot1Id || !pilot2Id) {
    return { winnerId: null, breakout1, breakout2, reason: "incomplete" };
  }

  // False start (Rojo) takes precedence
  if (foul1 && !foul2) {
    return { winnerId: pilot2Id, breakout1, breakout2, reason: "foul" };
  }
  if (foul2 && !foul1) {
    return { winnerId: pilot1Id, breakout1, breakout2, reason: "foul" };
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

/**
 * Generates standard tournament seeding positions for power-of-2 bracket sizes
 * so BYEs are evenly spaced and two BYEs never meet in Round 1.
 */
function getSeedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const nextOrder: number[] = [];
    for (const seed of order) {
      nextOrder.push(seed);
      nextOrder.push(nextSize + 1 - seed);
    }
    order = nextOrder;
  }
  return order;
}

function nextPowerOfTwo(n: number): number {
  let p = 2;
  while (p < n && p < 32) {
    p *= 2;
  }
  return p;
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

  const size = nextPowerOfTwo(Math.max(2, ordered.length));
  const totalRounds = Math.log2(size);
  const seedPositions = getSeedOrder(size);

  // Map seed positions (1..size) to pilot IDs or null (BYE)
  const slotPilotIds: (string | null)[] = seedPositions.map((seed) => {
    const pilot = ordered[seed - 1];
    return pilot ? pilot.id : null;
  });

  const rounds: BracketRound[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const matchCount = size / Math.pow(2, r + 1);
    const matches: Match[] = [];

    for (let m = 0; m < matchCount; m++) {
      let pilot1Id: string | null = null;
      let pilot2Id: string | null = null;

      if (r === 0) {
        pilot1Id = slotPilotIds[m * 2] ?? null;
        pilot2Id = slotPilotIds[m * 2 + 1] ?? null;
      }

      matches.push({
        id: `${categoryId}-r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        pilot1Id,
        pilot2Id,
        winnerId: null,
        time1: "",
        time2: "",
        isBye: false,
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
    size,
    mode,
    rounds,
    updatedAt: new Date().toISOString(),
  };

  return resolveRoundOneByes(bracket);
}

/**
 * Evaluates Round 1 BYEs and advances lone pilots automatically to Round 2.
 */
export function resolveRoundOneByes(bracket: Bracket): Bracket {
  const cloned = structuredClone(bracket);
  const round0 = cloned.rounds[0];
  if (!round0) return cloned;

  for (const match of round0.matches) {
    const has1 = Boolean(match.pilot1Id);
    const has2 = Boolean(match.pilot2Id);

    if (has1 !== has2) {
      const autoWinner = match.pilot1Id ?? match.pilot2Id;
      match.isBye = true;
      match.winnerId = autoWinner;
      match.status = "finished";

      // Advance into Round 1 (if exists)
      if (cloned.rounds[1]) {
        const nextMatchIndex = Math.floor(match.matchIndex / 2);
        const nextMatch = cloned.rounds[1].matches[nextMatchIndex];
        if (nextMatch) {
          if (match.matchIndex % 2 === 0) {
            nextMatch.pilot1Id = autoWinner;
          } else {
            nextMatch.pilot2Id = autoWinner;
          }
        }
      }
    } else if (!has1 && !has2) {
      match.isBye = true;
      match.winnerId = null;
      match.status = "finished";
    } else {
      match.isBye = false;
    }
  }

  cloned.updatedAt = new Date().toISOString();
  return cloned;
}

/**
 * Sets or clears the winner of a match and propagates downstream cleanly.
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

  // Propagate to downstream rounds
  let currentRound = targetRound;
  let currentMatchIndex = targetMatchIdx;
  let currentPilotToPlace = winnerId;

  while (currentRound + 1 < cloned.rounds.length) {
    const nextRound = currentRound + 1;
    const nextMatchIndex = Math.floor(currentMatchIndex / 2);
    const isSlot1 = currentMatchIndex % 2 === 0;
    const nextMatch = cloned.rounds[nextRound].matches[nextMatchIndex];
    if (!nextMatch) break;

    const prevSlotPilot = isSlot1 ? nextMatch.pilot1Id : nextMatch.pilot2Id;

    if (isSlot1) {
      nextMatch.pilot1Id = currentPilotToPlace;
    } else {
      nextMatch.pilot2Id = currentPilotToPlace;
    }

    // If the slot changed and that pilot was already marked winner downstream, reset downstream winner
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
      nextMatch.finishedAt = undefined;
      currentPilotToPlace = null;
    } else {
      break;
    }

    currentRound = nextRound;
    currentMatchIndex = nextMatchIndex;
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

  const parsed1 = parseRaceTime(payload.time1);
  const parsed2 = parseRaceTime(payload.time2);

  targetMatch.time1 = parsed1 !== null ? formatRaceTime(parsed1) : (payload.time1?.trim() ?? "");
  targetMatch.time2 = parsed2 !== null ? formatRaceTime(parsed2) : (payload.time2?.trim() ?? "");
  targetMatch.foul1 = Boolean(payload.foul1);
  targetMatch.foul2 = Boolean(payload.foul2);

  const evaluation = evaluateMatchTimes({
    pilot1Id: targetMatch.pilot1Id,
    pilot2Id: targetMatch.pilot2Id,
    time1: targetMatch.time1,
    time2: targetMatch.time2,
    foul1: targetMatch.foul1,
    foul2: targetMatch.foul2,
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
