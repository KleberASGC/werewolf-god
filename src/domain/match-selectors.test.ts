import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  awakenCursed,
  continueAfterSeerResult,
  recordVote,
  resolveNight,
  resolveVoting,
  startMatch,
  startNextNight,
  submitNightCall,
} from "./match-engine";
import {
  getDawnReport,
  getLatestNight,
  getLatestVote,
  getMentalistResult,
  getSeerResult,
  getSilencedPlayerId,
  getVoteCandidateIds,
  getVoteTally,
} from "./match-selectors";
import type { MatchPlayer, MatchState } from "./match";
import type { RoleId } from "./ruleset-v1";

function createFixture(roles: RoleId[]): MatchState {
  const players = roles.map<MatchPlayer>((role, index) => ({
    id: `player-${index + 1}`,
    name: `Player ${index + 1}`,
    role,
    status: "alive",
  }));
  return {
    id: "match-1",
    name: "Selectors",
    rulesetId: "werewolf-god-v1",
    players,
    dayDurationMinutes: 1,
    phase: "prepared",
    round: 0,
    witchResources: { protectionUsed: false, eliminationUsed: false },
    history: [],
  };
}

describe("match selectors", () => {
  describe("getSeerResult", () => {
    const withSeerAction = (match: MatchState, targetId: string): MatchState => {
      const started = startMatch(match);
      return {
        ...started,
        night: {
          ...started.night!,
          actions: [{ role: "seer", action: { kind: "seer-investigate", targetId } }],
        },
      };
    };

    it("trata Lycan como Lobisomem e Aldeão como não Lobisomem", () => {
      const fixture = createFixture(["werewolf", "seer", "lycan", "villager", "bodyguard"]);
      assert.deepEqual(getSeerResult(withSeerAction(fixture, "player-3")), {
        targetId: "player-3",
        isWerewolf: true,
      });
      assert.deepEqual(getSeerResult(withSeerAction(fixture, "player-4")), {
        targetId: "player-4",
        isWerewolf: false,
      });
    });

    it("distingue Amaldiçoado pendente de despertado", () => {
      const pending = createFixture(["werewolf", "cursed", "seer", "villager", "bodyguard"]);
      assert.equal(getSeerResult(withSeerAction(pending, "player-2"))?.isWerewolf, false);

      const night = awakenCursed({
        ...startNextNight({
          ...pending,
          phase: "ready-for-night",
          round: 1,
          players: pending.players.map((player) =>
            player.id === "player-2" ? { ...player, pendingCursedConversion: true } : player,
          ),
        }),
      });
      const awakened = {
        ...night,
        night: {
          ...night.night!,
          actions: [{ role: "seer" as const, action: { kind: "seer-investigate" as const, targetId: "player-2" } }],
        },
      };
      assert.equal(awakened.players[1].role, "werewolf");
      assert.equal(getSeerResult(awakened)?.isWerewolf, true);
    });

    it("retorna undefined sem noite ou sem investigação", () => {
      const match = createFixture(["werewolf", "seer", "villager", "villager", "bodyguard"]);
      assert.equal(getSeerResult(match), undefined);
      assert.equal(getSeerResult(startMatch(match)), undefined);
    });
  });

  describe("getMentalistResult", () => {
    const roles: RoleId[] = ["werewolf", "mentalist", "lycan", "cursed", "villager"];
    const compare = (firstTargetId: string, secondTargetId: string) => {
      const match = startMatch(createFixture(roles));
      return getMentalistResult({
        ...match,
        night: {
          ...match.night!,
          actions: [{ role: "mentalist", action: { kind: "mentalist-compare", firstTargetId, secondTargetId } }],
        },
      });
    };

    it("considera Lycan e Amaldiçoado como o time dos aldeões", () => {
      assert.deepEqual(compare("player-3", "player-4"), {
        firstTargetId: "player-3",
        secondTargetId: "player-4",
        sameTeam: true,
      });
      assert.equal(compare("player-1", "player-3")?.sameTeam, false);
      assert.equal(compare("player-1", "player-4")?.sameTeam, false);
    });

    it("retorna undefined sem noite ou com alvo inexistente", () => {
      assert.equal(getMentalistResult(createFixture(roles)), undefined);
      assert.equal(compare("player-3", "ghost"), undefined);
    });
  });

  describe("histórico da noite", () => {
    it("retorna undefined quando não há noite resolvida", () => {
      const match = createFixture(["werewolf", "villager", "villager", "villager", "villager"]);
      assert.equal(getLatestNight(match), undefined);
      assert.equal(getSilencedPlayerId(match), undefined);
      assert.equal(getDawnReport(match), undefined);
    });

    it("monta o relatório do amanhecer com silenciamento e ataques bloqueados", () => {
      let match = startMatch(createFixture(["werewolf", "bodyguard", "spellcaster", "seer", "villager"]));
      match = submitNightCall(match, "werewolf", { kind: "werewolf-attack", targetId: "player-5" });
      match = submitNightCall(match, "bodyguard", { kind: "bodyguard-protect", targetId: "player-5" });
      match = submitNightCall(match, "seer", { kind: "seer-investigate", targetId: "player-1" });
      match = continueAfterSeerResult(match);
      match = submitNightCall(match, "spellcaster", { kind: "spellcaster-silence", targetId: "player-4" });
      const resolved = resolveNight(match).match;

      assert.equal(getLatestNight(resolved)?.round, 1);
      assert.equal(getSilencedPlayerId(resolved), "player-4");
      assert.deepEqual(getDawnReport(resolved), {
        round: 1,
        public: { eliminatedPlayerIds: [], announcement: "no-deaths" },
        privateNotes: {
          investigations: [{ targetId: "player-1", isWerewolf: true }],
          mentalistComparisons: [],
          protectedPlayerIds: ["player-5"],
          convertedPlayerIds: [],
          pendingCursedConversionPlayerIds: [],
          silencedPlayerId: "player-4",
        },
        blockedAttackTargetIds: ["player-5"],
      });
    });
  });

  describe("getVoteTally", () => {
    it("conta votos por jogador e anulações", () => {
      assert.deepEqual(getVoteTally([]), { counts: {}, annulVotes: 0 });
      assert.deepEqual(
        getVoteTally([
          { voterId: "a", choice: { kind: "player", playerId: "c" } },
          { voterId: "b", choice: { kind: "annul" } },
          { voterId: "d", choice: { kind: "player", playerId: "c" } },
        ]),
        { counts: { c: 2 }, annulVotes: 1 },
      );
    });
  });

  describe("votação", () => {
    const voting = (): MatchState => {
      const fixture = createFixture(["werewolf", "villager", "villager", "villager", "villager"]);
      return {
        ...fixture,
        phase: "voting",
        round: 1,
        players: fixture.players.map((player) =>
          player.id === "player-5" ? { ...player, status: "dead" as const } : player,
        ),
        voting: { order: ["player-1", "player-2", "player-3", "player-4"], nextVoterIndex: 0, votes: [] },
      };
    };

    it("lista como candidatos exatamente os alvos que o motor aceita", () => {
      const match = voting();
      const candidates = getVoteCandidateIds(match, "player-1");
      assert.deepEqual(candidates, ["player-2", "player-3", "player-4"]);
      for (const player of match.players) {
        const accepted = (() => {
          try {
            recordVote(match, "player-1", { kind: "player", playerId: player.id });
            return true;
          } catch {
            return false;
          }
        })();
        assert.equal(candidates.includes(player.id), accepted, player.id);
      }
    });

    it("devolve a última votação apurada", () => {
      const match = voting();
      assert.equal(getLatestVote(match), undefined);
      let state = match;
      for (const voterId of match.voting!.order) {
        state = recordVote(state, voterId, voterId === "player-2" ? { kind: "annul" } : { kind: "player", playerId: "player-2" });
      }
      const resolved = resolveVoting(state).match;
      assert.equal(getLatestVote(resolved)?.exiledPlayerId, "player-2");
      assert.equal(getLatestVote(resolved)?.round, 1);
    });
  });
});
