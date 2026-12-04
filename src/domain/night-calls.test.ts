import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMatch } from "./match-setup";
import { startMatch, submitNightCall } from "./match-engine";
import {
  describeNightCall,
  getNightActionError,
  type NightCallDescription,
} from "./night-calls";
import type { MatchPlayer, MatchState, NightAction } from "./match";
import { NIGHT_ROLE_ORDER, type NightRole, type RoleId } from "./ruleset-v1";

const composition: RoleId[] = [
  "werewolf",
  "werewolf",
  "bodyguard",
  "witch",
  "seer",
  "revealer",
  "spellcaster",
  "cupid",
  "hooker",
  "mentalist",
  "priest",
  "villager",
  "villager",
];

function createFixture(roles: RoleId[]): MatchState {
  const players = roles.map((_, index) => ({ id: `player-${index + 1}`, name: `Player ${index + 1}` }));
  const roleCounts = roles.reduce<Partial<Record<RoleId, number>>>((counts, role) => {
    counts[role] = (counts[role] ?? 0) + 1;
    return counts;
  }, {});
  const match = createMatch(
    { id: "match-1", name: "Night calls", players, roleCounts, dayDurationMinutes: 1 },
    () => 0.5,
  );
  return {
    ...match,
    players: players.map<MatchPlayer>((player, index) => ({
      ...player,
      role: roles[index],
      status: "alive",
    })),
  };
}

function withNightCall(match: MatchState, role: NightRole): MatchState {
  const night = startMatch(match).night!;
  return { ...startMatch(match), night: { ...night, schedule: [role], nextCallIndex: 0, actions: [] } };
}

function buildAction(role: NightRole, draft: { target?: string; first?: string; second?: string; protect?: string; eliminate?: string }): NightAction {
  switch (role) {
    case "werewolf":
      return { kind: "werewolf-attack", targetId: draft.target! };
    case "bodyguard":
      return { kind: "bodyguard-protect", targetId: draft.target! };
    case "seer":
      return { kind: "seer-investigate", targetId: draft.target! };
    case "revealer":
      return { kind: "revealer-denounce", targetId: draft.target! };
    case "spellcaster":
      return { kind: "spellcaster-silence", targetId: draft.target! };
    case "hooker":
      return { kind: "hooker-sleep", targetId: draft.target! };
    case "priest":
      return { kind: "priest-protect", targetId: draft.target! };
    case "cupid":
      return { kind: "cupid-link", firstTargetId: draft.first!, secondTargetId: draft.second! };
    case "mentalist":
      return { kind: "mentalist-compare", firstTargetId: draft.first!, secondTargetId: draft.second! };
    case "witch":
      return {
        kind: "witch",
        ...(draft.protect !== undefined ? { protectTargetId: draft.protect } : {}),
        ...(draft.eliminate !== undefined ? { eliminateTargetId: draft.eliminate } : {}),
      };
  }
}

function engineOutcome(match: MatchState, role: NightRole, action: NightAction): string | undefined {
  try {
    submitNightCall(match, role, action);
    return undefined;
  } catch (error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
}

function optionAllowed(description: NightCallDescription, slotId: string, playerId: string): boolean {
  const option = description.slots.find((slot) => slot.id === slotId)?.options.find((candidate) => candidate.playerId === playerId);
  assert.ok(option, `opção ausente: ${slotId}/${playerId}`);
  return option.allowed;
}

const mutations: Array<[string, (match: MatchState) => MatchState]> = [
  ["base", (match) => match],
  ["mortos e exilados", (match) => ({
    ...match,
    players: match.players.map((player, index) =>
      index === 11 ? { ...player, status: "dead" } : index === 12 ? { ...player, status: "exiled" } : player,
    ),
  })],
  ["últimas escolhas e recursos gastos", (match) => ({
    ...match,
    lastBodyguardTargetId: "player-1",
    lastSpellcasterTargetId: "player-2",
    priestProtectionUsed: true,
    witchResources: { ...match.witchResources, protectionUsed: true },
  })],
  ["segunda noite com par já formado", (match) => ({
    ...match,
    round: 2,
    cupidLinkedPlayerIds: ["player-4", "player-5"],
    witchResources: { ...match.witchResources, eliminationUsed: true },
  })],
];

describe("night call parity with the engine", () => {
  const base = createFixture(composition);

  for (const [label, mutate] of mutations) {
    it(`option.allowed corresponde ao motor (${label})`, () => {
      const players = base.players.map((player) => player.id);
      for (const role of NIGHT_ROLE_ORDER) {
        const match = withNightCall(mutate(base), role);

        if (role === "witch") {
          const options: Array<string | undefined> = [undefined, ...players];
          for (const protect of options) {
            for (const eliminate of options) {
              if (protect === undefined && eliminate === undefined) continue;
              const draft = { protect, eliminate };
              const description = describeNightCall(match, role, draft);
              const expected =
                (protect === undefined || optionAllowed(description, "protect", protect)) &&
                (eliminate === undefined || optionAllowed(description, "eliminate", eliminate));
              const action = buildAction(role, draft);
              assert.equal(engineOutcome(match, role, action) === undefined, expected, `${protect}/${eliminate}`);
              assert.equal(engineOutcome(match, role, action), getNightActionError(match, role, action));
            }
          }
          continue;
        }

        if (role === "cupid" || role === "mentalist") {
          for (const first of players) {
            for (const second of players) {
              const description = describeNightCall(match, role, { first, second });
              const expected = optionAllowed(description, "first", first) && optionAllowed(description, "second", second);
              const action = buildAction(role, { first, second });
              assert.equal(engineOutcome(match, role, action) === undefined, expected, `${role} ${first}/${second}`);
              assert.equal(engineOutcome(match, role, action), getNightActionError(match, role, action));
            }
          }
          continue;
        }

        const description = describeNightCall(match, role);
        for (const target of players) {
          const expected = optionAllowed(description, "target", target);
          const action = buildAction(role, { target });
          assert.equal(engineOutcome(match, role, action) === undefined, expected, `${role} ${target}`);
          assert.equal(engineOutcome(match, role, action), getNightActionError(match, role, action));
        }
      }
    });
  }
});

describe("describeNightCall", () => {
  const base = createFixture(composition);

  it("bloqueia o Padre quando a proteção já foi usada, com motivo", () => {
    const match = { ...base, priestProtectionUsed: true };
    const description = describeNightCall(match, "priest");
    const slot = description.slots[0];
    assert.equal(slot.exhausted, true);
    assert.ok(slot.options.every((option) => !option.allowed && option.reason === "Uso de proteção já gasto"));
  });

  it("explica no menu da Bruxa a escolha de alvos distintos para os dois poderes", () => {
    const description = describeNightCall(base, "witch", { protect: "player-5" });
    const eliminate = description.slots.find((slot) => slot.id === "eliminate")!;
    assert.equal(
      eliminate.options.find((option) => option.playerId === "player-5")?.reason,
      "Escolha outro alvo para usar os dois poderes",
    );
    assert.equal(
      eliminate.options.find((option) => option.playerId === "player-4")?.reason,
      "Não pode eliminar alguém do próprio grupo",
    );
  });

  it("lista somente os vivos do grupo e marca o Cupido fora da primeira noite", () => {
    const match = {
      ...base,
      round: 2,
      players: base.players.map((player) => (player.id === "player-1" ? { ...player, status: "dead" as const } : player)),
    };
    const werewolves = describeNightCall(match, "werewolf");
    assert.deepEqual(werewolves.livingPlayerIds, ["player-2"]);

    const cupid = describeNightCall(match, "cupid");
    assert.ok(cupid.slots.every((slot) => slot.options.every((option) => !option.allowed)));
    assert.equal(cupid.slots[0].options[0].reason, "Cupido só forma o par na primeira noite");
  });
});
