import assert from "node:assert/strict";
import fs from "node:fs/promises";
import module from "node:module";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import type { Pilot } from "@/types/racing";

// Resolve Next.js "@/..." aliases to local .ts files when running directly under Node
const registerHooks = (
  module as unknown as {
    registerHooks?: (hooks: {
      resolve: (
        specifier: string,
        context: { parentURL?: string },
        nextResolve: (s: string, c?: { parentURL?: string }) => { url: string }
      ) => { url: string; shortCircuit?: boolean };
    }) => void;
  }
).registerHooks;

registerHooks?.({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.resolve(process.cwd(), "src", `${specifier.slice(2)}.ts`);
      return { url: pathToFileURL(target).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const engine = await import("@/lib/bracket-engine");
const store = await import("@/lib/store");

function makePilots(count: number, categoryId = "autos-clase-4"): Pilot[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p-${i + 1}`,
    number: String(i + 1).padStart(2, "0"),
    name: `Piloto ${i + 1}`,
    vehicle: `Auto ${i + 1}`,
    city: "La Rioja",
    categoryId,
    discipline: "autos",
    checkedIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  }));
}

describe("bracket-engine", () => {
  it("sanitizes and parses race times", () => {
    assert.equal(engine.sanitizeRaceTimeInput("10", "1"), "10.");
    assert.equal(engine.sanitizeRaceTimeInput("10", "10."), "10");
    assert.equal(engine.sanitizeRaceTimeInput("9,4528"), "9.452");
    assert.equal(engine.parseRaceTime("9,45s"), 9.45);
    assert.equal(engine.parseRaceTime("0"), null);
    assert.equal(engine.parseRaceTime("100.0"), null);
  });

  it("evaluates normal runs, breakouts, ties, and penalty precedence", () => {
    assert.deepEqual(
      engine.evaluateMatchTimes({
        pilot1Id: "p1",
        pilot2Id: "p2",
        time1: "9.50",
        time2: "9.80",
        minTime: null,
      }),
      { winnerId: "p1", breakout1: false, breakout2: false, reason: "faster" }
    );

    // Single breakout loses
    assert.deepEqual(
      engine.evaluateMatchTimes({
        pilot1Id: "p1",
        pilot2Id: "p2",
        time1: "9.95",
        time2: "10.20",
        minTime: 10.0,
      }),
      { winnerId: "p2", breakout1: true, breakout2: false, reason: "breakout" }
    );

    // Double breakout: closer to cutoff (higher time) wins
    assert.deepEqual(
      engine.evaluateMatchTimes({
        pilot1Id: "p1",
        pilot2Id: "p2",
        time1: "9.90",
        time2: "9.80",
        minTime: 10.0,
      }),
      {
        winnerId: "p1",
        breakout1: true,
        breakout2: true,
        reason: "double_breakout",
      }
    );

    // Exact tie yields no winner
    assert.equal(
      engine.evaluateMatchTimes({
        pilot1Id: "p1",
        pilot2Id: "p2",
        time1: "9.50",
        time2: "9.50",
        minTime: null,
      }).reason,
      "tie"
    );

    // Penalty precedence: DNS > foul > DNF > clean
    assert.equal(
      engine.evaluateMatchTimes({
        pilot1Id: "p1",
        pilot2Id: "p2",
        foul1: true,
        dnf2: true,
      }).winnerId,
      "p2"
    );
    assert.equal(
      engine.evaluateMatchTimes({
        pilot1Id: "p1",
        pilot2Id: "p2",
        dns1: true,
        foul2: true,
      }).winnerId,
      "p2"
    );
    assert.equal(
      engine.evaluateMatchTimes({
        pilot1Id: "p1",
        pilot2Id: "p2",
        foul1: true,
        foul2: true,
      }).winnerId,
      null
    );
  });

  it("avoids double BYEs for 5 pilots and keeps >32 pilots without truncation", () => {
    const b5 = engine.generateBracket("cat5", makePilots(5, "cat5"), "seeded");
    assert.equal(b5.rounds.length, 3);
    // Pilot 5 got Round 1 BYE and must enter Round 2 Match 0 (not Round 2's BYE)
    assert.equal(b5.rounds[0].matches[2].isBye, true);
    assert.equal(b5.rounds[0].matches[2].winnerId, "p-5");
    assert.equal(b5.rounds[1].matches[0].pilot1Id, "p-5");
    assert.equal(b5.rounds[1].matches[1].isBye, true);
    assert.equal(b5.rounds[1].matches[1].pilot1Id, null);

    const b34 = engine.generateBracket("cat34", makePilots(34, "cat34"), "seeded");
    assert.equal(b34.size, 34);
  });

  it("resets downstream live match on upstream clear and guards onlyIfPending", () => {
    let b = engine.generateBracket("cat4", makePilots(4, "cat4"), "seeded");
    const m0 = b.rounds[0].matches[0].id;
    const m1 = b.rounds[0].matches[1].id;
    const finalId = b.rounds[1].matches[0].id;

    b = engine.recordMatchResult(b, m0, { time1: "9.50", time2: "9.80" });
    b = engine.recordMatchResult(b, m1, { time1: "9.60", time2: "9.70" });
    // Late auto-live must not overwrite an already-finished match
    b = engine.setMatchStatus(b, m0, "live", true);
    assert.equal(b.rounds[0].matches[0].status, "finished");

    // Mark final live, then clear m0 -> final loses pilot1 and must drop live status
    b = engine.setMatchStatus(b, finalId, "live");
    assert.equal(b.rounds[1].matches[0].status, "live");
    b = engine.clearMatchResult(b, m0);
    assert.equal(b.rounds[1].matches[0].pilot1Id, null);
    assert.equal(b.rounds[1].matches[0].status, "pending");

    // Complete tournament and verify Top-4 standings
    b = engine.recordMatchResult(b, m0, { time1: "9.50", time2: "9.80" });
    b = engine.recordMatchResult(b, finalId, { time1: "9.40", time2: "9.60" });
    const standings = engine.getBracketStandings(b);
    assert.equal(standings.finished, true);
    assert.deepEqual(
      standings.places.map((p) => [p.position, p.pilotId, p.promotedByBreakout]),
      [
        [1, "p-1", false],
        [2, "p-3", false],
        [3, "p-4", false],
        [4, "p-2", false],
      ]
    );
    assert.equal(standings.disqualified.length, 0);
  });

  it("promotes previous rounds in Top-4 standings on single and double Final breakouts", () => {
    // 8-pilot bracket with minTime = 10.0s
    let b = engine.generateBracket("cat8", makePilots(8, "cat8"), "seeded");
    const r0 = b.rounds[0].matches;
    const r1 = b.rounds[1].matches;
    const finalMatch = b.rounds[2].matches[0];

    // Cuartos (clean): winners p-1, p-3, p-5, p-7; losers p-2 (10.50), p-4 (10.20), p-6 (10.30), p-8 (10.60)
    b = engine.recordMatchResult(b, r0[0].id, { time1: "10.10", time2: "10.50", minTime: 10 });
    b = engine.recordMatchResult(b, r0[1].id, { time1: "10.12", time2: "10.20", minTime: 10 });
    b = engine.recordMatchResult(b, r0[2].id, { time1: "10.14", time2: "10.30", minTime: 10 });
    b = engine.recordMatchResult(b, r0[3].id, { time1: "10.16", time2: "10.60", minTime: 10 });

    // Semis (clean): winners p-1, p-5; losers p-3 (10.25), p-7 (10.18)
    b = engine.recordMatchResult(b, r1[0].id, { time1: "10.05", time2: "10.25", minTime: 10 });
    b = engine.recordMatchResult(b, r1[1].id, { time1: "10.08", time2: "10.18", minTime: 10 });

    // Case A: Single breakout in Final (p-5 breaks out with 9.90s, p-1 clean 10.10s)
    const singleBO = engine.recordMatchResult(b, finalMatch.id, {
      time1: "10.10",
      time2: "9.90",
      minTime: 10,
    });
    const sSingle = engine.getBracketStandings(singleBO);
    assert.deepEqual(
      sSingle.places.map((p) => [p.position, p.pilotId, p.promotedByBreakout]),
      [
        [1, "p-1", false], // Final winner
        [2, "p-7", true],  // Faster Semis loser (10.18s)
        [3, "p-3", true],  // Slower Semis loser (10.25s)
        [4, "p-4", true],  // Fastest Cuartos loser (10.20s)
      ]
    );
    assert.deepEqual(
      sSingle.disqualified.map((d) => d.pilotId),
      ["p-5"]
    );

    // Case B: Double breakout in Final (BOTH p-1 and p-5 break out!)
    const doubleBO = engine.recordMatchResult(b, finalMatch.id, {
      time1: "9.95",
      time2: "9.85",
      minTime: 10,
    });
    assert.equal(doubleBO.rounds[2].matches[0].winnerId, null);
    assert.equal(doubleBO.rounds[2].matches[0].status, "finished");
    const sDouble = engine.getBracketStandings(doubleBO);
    assert.deepEqual(
      sDouble.places.map((p) => [p.position, p.pilotId, p.promotedByBreakout]),
      [
        [1, "p-7", true], // Semis fastest becomes Champion!
        [2, "p-3", true], // Semis 2nd becomes Runner-up!
        [3, "p-4", true], // Cuartos fastest (10.20s)
        [4, "p-6", true], // Cuartos 2nd (10.30s)
      ]
    );
    assert.deepEqual(
      sDouble.disqualified.map((d) => d.pilotId),
      ["p-1", "p-5"]
    );

    // Case C: Clean Final, but p-7 broke out in Semis -> p-3 is 3° (not promoted), p-4 from Cuartos is 4° (promoted)
    let bSemiBO = engine.recordMatchResult(b, r1[1].id, {
      time1: "10.08",
      time2: "9.92",
      minTime: 10,
    });
    bSemiBO = engine.recordMatchResult(bSemiBO, finalMatch.id, {
      time1: "10.05",
      time2: "10.15",
      minTime: 10,
    });
    const sSemiBO = engine.getBracketStandings(bSemiBO);
    assert.deepEqual(
      sSemiBO.places.map((p) => [p.position, p.pilotId, p.promotedByBreakout]),
      [
        [1, "p-1", false],
        [2, "p-5", false],
        [3, "p-3", false],
        [4, "p-4", true],
      ]
    );
    assert.deepEqual(
      sSemiBO.disqualified.map((d) => d.pilotId),
      ["p-7"]
    );
  });

  it("adds last-minute pilots cleanly (BYE fill, routing flip, tree growth, and guards)", () => {
    // 3 -> 4: fills R0 BYE in place, keeps R0 m0 result, pulls p-3 back from Final
    let b3 = engine.generateBracket("cat3", makePilots(3, "cat3"), "seeded");
    b3 = engine.recordMatchResult(b3, b3.rounds[0].matches[0].id, {
      time1: "9.40",
      time2: "9.70",
    });
    assert.equal(b3.rounds[1].matches[0].pilot2Id, "p-3");

    const b4 = engine.addPilotToBracket(b3, "p-4");
    assert.equal(b4.size, 4);
    assert.equal(b4.rounds[0].matches[0].winnerId, "p-1");
    assert.equal(b4.rounds[0].matches[0].time1, "9.40s");
    assert.equal(b4.rounds[0].matches[1].isBye, false);
    assert.equal(b4.rounds[0].matches[1].pilot1Id, "p-3");
    assert.equal(b4.rounds[0].matches[1].pilot2Id, "p-4");
    assert.equal(b4.rounds[0].matches[1].status, "pending");
    assert.equal(b4.rounds[1].matches[0].pilot1Id, "p-1");
    assert.equal(b4.rounds[1].matches[0].pilot2Id, null);

    // Reject duplicate pilot
    assert.throws(() => engine.addPilotToBracket(b4, "p-4"), /ya está incluido/);

    // Reject 3 -> 4 if Final with BYE pilot is already live
    const b3LiveFinal = engine.setMatchStatus(b3, b3.rounds[1].matches[0].id, "live");
    assert.throws(() => engine.addPilotToBracket(b3LiveFinal, "p-4"), /pase libre/);

    // 4 -> 5: expands tree from 2 to 3 rounds while keeping R0 m0 finished and R0 m1 live
    let b4Active = engine.generateBracket("cat4b", makePilots(4, "cat4b"), "seeded");
    b4Active = engine.recordMatchResult(b4Active, b4Active.rounds[0].matches[0].id, {
      time1: "9.50",
      time2: "9.90",
    });
    b4Active = engine.setMatchStatus(b4Active, b4Active.rounds[0].matches[1].id, "live");
    const b5 = engine.addPilotToBracket(b4Active, "p-5");
    assert.equal(b5.size, 5);
    assert.equal(b5.rounds.length, 3);
    assert.equal(b5.rounds[0].name, "Cuartos de Final");
    assert.equal(b5.rounds[0].matches[0].winnerId, "p-1");
    assert.equal(b5.rounds[0].matches[1].status, "live");
    assert.equal(b5.rounds[0].matches[2].isBye, true);
    assert.equal(b5.rounds[1].matches[0].pilot1Id, "p-5");
    assert.equal(b5.rounds[2].matches[0].pilot2Id, "p-1");

    // 5 -> 6: fills R0 BYE with routing flip, preserving finished R0 m0 and updating R1 slot
    const b6 = engine.addPilotToBracket(b5, "p-6");
    assert.equal(b6.size, 6);
    assert.equal(b6.rounds[0].matches[0].winnerId, "p-1");
    assert.equal(b6.rounds[0].matches[2].pilot1Id, "p-5");
    assert.equal(b6.rounds[0].matches[2].pilot2Id, "p-6");
    assert.equal(b6.rounds[0].matches[2].isBye, false);
    assert.equal(b6.rounds[1].matches[0].pilot1Id, "p-1");
    assert.equal(b6.rounds[2].matches[0].pilot2Id, null);

    // Reject structural expansion once a Round 2 match has finished
    let b4Semi = engine.generateBracket("cat4c", makePilots(4, "cat4c"), "seeded");
    b4Semi = engine.recordMatchResult(b4Semi, b4Semi.rounds[0].matches[0].id, {
      time1: "9.50",
      time2: "9.80",
    });
    b4Semi = engine.recordMatchResult(b4Semi, b4Semi.rounds[0].matches[1].id, {
      time1: "9.60",
      time2: "9.90",
    });
    b4Semi = engine.recordMatchResult(b4Semi, b4Semi.rounds[1].matches[0].id, {
      time1: "9.40",
      time2: "9.60",
    });
    assert.throws(() => engine.addPilotToBracket(b4Semi, "p-5"), /rondas siguientes/);
  });

  it("finds pilots by number with leading-zero normalization and discipline priority", () => {
    const pilots: Pilot[] = [
      { ...makePilots(1, "motos-110-libre")[0], id: "m-7", number: "07", name: "Lucas", discipline: "motos" },
      { ...makePilots(1, "motos-clase-6")[0], id: "m-21", number: "21", name: "César", discipline: "motos" },
      { ...makePilots(1, "autos-clase-7")[0], id: "a-21", number: "21", name: "Emanuel", discipline: "autos" },
    ];

    assert.equal(engine.findPilotsByNumber(pilots, "7")[0]?.id, "m-7");
    assert.equal(engine.findPilotsByNumber(pilots, "#07")[0]?.id, "m-7");
    assert.equal(engine.findPilotsByNumber(pilots, "21", "autos")[0]?.id, "a-21");
    assert.equal(engine.findPilotsByNumber(pilots, "21", "motos")[0]?.id, "m-21");
    assert.equal(engine.findPilotsByNumber(pilots, "21", "autos").length, 2);
    assert.equal(engine.findPilotsByNumber(pilots, "999").length, 0);
  });
});

describe("store concurrency, safety, and adminPin", () => {
  let tmpDir: string;

  after(async () => {
    delete process.env.PICADAS_STORE_PATH;
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("serializes concurrent mutateState calls and recovers from updater errors", async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "picadas-test-"));
    const storeFile = path.join(tmpDir, "store.json");
    process.env.PICADAS_STORE_PATH = storeFile;

    const initial = await store.readState();
    const baseCount = initial.pilots.length;

    await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        store.mutateState((s) => {
          s.pilots.push(makePilots(1)[0]);
          s.pilots[s.pilots.length - 1].id = `concurrent-${idx}`;
          return s;
        })
      )
    );

    const afterConcurrent = await store.readState();
    assert.equal(afterConcurrent.pilots.length, baseCount + 10);

    // Queue must recover after a rejected mutation
    await assert.rejects(
      () =>
        store.mutateState(() => {
          throw new Error("boom");
        }),
      /boom/
    );
    const recovered = await store.mutateState((s) => {
      s.event.announcement = "ok-after-error";
      return s;
    });
    assert.equal(recovered.event.announcement, "ok-after-error");

    // Admin PIN redaction & timing-safe verification
    const withPin = await store.mutateState((s) => {
      s.event.adminPin = "2026";
      return s;
    });
    const pub = store.formatStateForClient(withPin, false);
    assert.equal(pub.event.adminPin, "");
    assert.equal(pub.hasAdminPin, true);
    assert.equal(store.formatStateForClient(withPin, true).event.adminPin, "2026");
    assert.equal(store.verifyAdminPin("2026", "2026"), true);
    assert.equal(store.verifyAdminPin("0000", "2026"), false);
    assert.equal(store.verifyAdminPin("", "2026"), false);

    // Legacy store without freeRuns field must default to []
    const legacy = await store.readState();
    delete legacy.freeRuns;
    await fs.writeFile(storeFile, JSON.stringify(legacy), "utf-8");
    const hydrated = await store.readState();
    assert.deepEqual(hydrated.freeRuns, []);

    // Corrupt store file must throw, NOT overwrite with demo data
    await fs.writeFile(storeFile, "{corrupt json", "utf-8");
    await assert.rejects(() => store.readState());
    assert.equal(await fs.readFile(storeFile, "utf-8"), "{corrupt json");
  });
});
