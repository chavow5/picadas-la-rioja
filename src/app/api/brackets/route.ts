import { NextResponse } from "next/server";
import { mutateState } from "@/lib/store";
import {
  clearMatchResult,
  generateBracket,
  recordMatchResult,
  setMatchWinner,
  swapRoundOneSlots,
  updateMatchDetails,
} from "@/lib/bracket-engine";
import type { MatchStatus } from "@/types/racing";

type BracketAction =
  | {
      action: "generate";
      categoryId: string;
      mode: "random" | "seeded";
      onlyCheckedIn?: boolean;
      pilotIds?: string[];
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
      action: "setWinner";
      categoryId: string;
      matchId: string;
      winnerId: string | null;
    }
  | {
      action: "updateMatch";
      categoryId: string;
      matchId: string;
      time1?: string;
      time2?: string;
      status?: MatchStatus;
      exclusiveLive?: boolean;
    }
  | {
      action: "swapSlots";
      categoryId: string;
      slotA: { matchIndex: number; lane: 1 | 2 };
      slotB: { matchIndex: number; lane: 1 | 2 };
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

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as BracketAction;

    if (body.action !== "stopLiveCategory" && !body.categoryId) {
      return NextResponse.json(
        { error: "Categoría requerida" },
        { status: 400 }
      );
    }

    const saved = await mutateState((state) => {
      if (body.action === "generate") {
        let eligible = state.pilots.filter(
          (p) => p.categoryId === body.categoryId
        );

        if (body.pilotIds && body.pilotIds.length > 0) {
          const allowed = new Set(body.pilotIds);
          eligible = eligible.filter((p) => allowed.has(p.id));
        } else if (body.onlyCheckedIn) {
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
          for (const [catId, b] of Object.entries(state.brackets)) {
            if (catId === body.categoryId) continue;
            for (const round of b.rounds) {
              for (const m of round.matches) {
                if (m.status === "live") {
                  m.status = m.winnerId ? "finished" : "pending";
                }
              }
            }
          }
          state.event.liveCategoryId = body.categoryId;
          state.event.status = "en_vivo";
        }
      } else if (body.action === "recordResult") {
        const bracket = state.brackets[body.categoryId];
        if (!bracket) throw new Error("Llave no encontrada");
        const category = state.categories.find((c) => c.id === body.categoryId);
        state.brackets[body.categoryId] = recordMatchResult(
          bracket,
          body.matchId,
          {
            time1: body.time1,
            time2: body.time2,
            foul1: body.foul1,
            foul2: body.foul2,
            dns1: body.dns1,
            dns2: body.dns2,
            dnf1: body.dnf1,
            dnf2: body.dnf2,
            minTime: category?.minTime ?? null,
          }
        );
      } else if (body.action === "clearResult") {
        const bracket = state.brackets[body.categoryId];
        if (!bracket) throw new Error("Llave no encontrada");
        state.brackets[body.categoryId] = clearMatchResult(
          bracket,
          body.matchId
        );
      } else if (body.action === "setWinner") {
        const bracket = state.brackets[body.categoryId];
        if (!bracket) throw new Error("Llave no encontrada");
        state.brackets[body.categoryId] = setMatchWinner(
          bracket,
          body.matchId,
          body.winnerId
        );
      } else if (body.action === "updateMatch") {
        const bracket = state.brackets[body.categoryId];
        if (!bracket) throw new Error("Llave no encontrada");

        // Optionally clear other live matches across the event when marking a new one "En Pista"
        if (body.status === "live" && body.exclusiveLive) {
          for (const b of Object.values(state.brackets)) {
            for (const round of b.rounds) {
              for (const m of round.matches) {
                if (m.status === "live" && m.id !== body.matchId) {
                  m.status = m.winnerId ? "finished" : "pending";
                }
              }
            }
          }
        }

        state.brackets[body.categoryId] = updateMatchDetails(
          bracket,
          body.matchId,
          {
            time1: body.time1,
            time2: body.time2,
            status: body.status,
          }
        );
      } else if (body.action === "swapSlots") {
        const bracket = state.brackets[body.categoryId];
        if (!bracket) throw new Error("Llave no encontrada");
        state.brackets[body.categoryId] = swapRoundOneSlots(
          bracket,
          body.slotA,
          body.slotB
        );
      } else if (body.action === "setLiveCategory") {
        if (!state.brackets[body.categoryId]) {
          throw new Error("Primero tenés que armar la llave de esta categoría");
        }
        // Clear live match status from any OTHER category so only the active live category is running
        for (const [catId, b] of Object.entries(state.brackets)) {
          if (catId === body.categoryId) continue;
          for (const round of b.rounds) {
            for (const m of round.matches) {
              if (m.status === "live") {
                m.status = m.winnerId ? "finished" : "pending";
              }
            }
          }
        }
        state.event.liveCategoryId = body.categoryId;
        state.event.status = "en_vivo";
      } else if (body.action === "stopLiveCategory") {
        // Clear live match statuses across brackets and clear liveCategoryId
        for (const b of Object.values(state.brackets)) {
          for (const round of b.rounds) {
            for (const m of round.matches) {
              if (m.status === "live") {
                m.status = m.winnerId ? "finished" : "pending";
              }
            }
          }
        }
        state.event.liveCategoryId = null;
      } else if (body.action === "delete") {
        delete state.brackets[body.categoryId];
        if (state.event.liveCategoryId === body.categoryId) {
          state.event.liveCategoryId = null;
        }
      }

      return state;
    });

    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error en operación de llave" },
      { status: 400 }
    );
  }
}
