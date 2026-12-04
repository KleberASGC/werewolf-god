import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createMatch,
  validateMatchSetup,
  type CreateMatchInput,
  type PlayerInput,
} from "./match-setup";

function players(count: number): PlayerInput[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `player-${index + 1}`,
    name: `Player ${index + 1}`,
  }));
}

describe("createMatch", () => {
  it("returns all setup issues without throwing and preserves createMatch's first error", () => {
    const invalidSetup: CreateMatchInput = {
      id: "",
      name: " ",
      players: players(4),
      roleCounts: { werewolf: 0, villager: 3 },
      dayDurationMinutes: 11,
    };

    const issues = validateMatchSetup(invalidSetup);

    assert.deepEqual(issues.map((issue) => issue.message), [
      "A partida precisa de um identificador.",
      "Dê um nome para a partida.",
      "A partida deve ter entre 5 e 75 jogadores.",
      "A quantidade total de cartas deve ser igual à quantidade de jogadores.",
      "A partida precisa ter ao menos um Lobisomem.",
      "A duração do dia deve ser um número inteiro entre 1 e 10 minutos.",
    ]);
    assert.throws(() => createMatch(invalidSetup), new Error(issues[0].message));
  });

  it("creates a 5-player match with one role per player", () => {
    const match = createMatch(
      {
        id: "match-1",
        name: "  First game  ",
        players: players(5),
        roleCounts: {
          werewolf: 1,
          bodyguard: 1,
          witch: 1,
          seer: 1,
          villager: 1,
        },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.equal(match.name, "First game");
    assert.equal(match.players.length, 5);
    assert.equal(new Set(match.players.map((player) => player.role)).size, 5);
    assert.equal(match.phase, "prepared");
  });

  it("accepts the configured player-count boundaries", () => {
    const make = (count: number) =>
      createMatch(
        {
          id: `match-${count}`,
          name: "Boundary game",
          players: players(count),
          roleCounts: { werewolf: 1, villager: count - 1 },
          dayDurationMinutes: 1,
        },
        () => 0.5,
      );

    assert.equal(make(5).players.length, 5);
    assert.equal(make(75).players.length, 75);
  });

  it("includes Lycan in the role draw without counting it as a Werewolf", () => {
    const match = createMatch(
      {
        id: "match-lycan",
        name: "Lycan game",
        players: players(5),
        roleCounts: { werewolf: 1, seer: 1, lycan: 1, villager: 2 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.deepEqual(
      match.players.map((player) => player.role).sort(),
      ["lycan", "seer", "villager", "villager", "werewolf"],
    );
    assert.equal(match.rulesetId, "werewolf-god-v1");
  });

  it("allows one Cursed and rejects a composition with multiple Cursed cards", () => {
    const match = createMatch(
      {
        id: "match-cursed",
        name: "Cursed game",
        players: players(5),
        roleCounts: { werewolf: 1, cursed: 1, villager: 3 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.equal(match.players.filter((player) => player.role === "cursed").length, 1);
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-multiple-cursed",
            name: "Multiple Cursed",
            players: players(5),
            roleCounts: { werewolf: 1, cursed: 2, villager: 2 },
            dayDurationMinutes: 5,
          },
          () => 0,
        ),
      /no máximo um Amaldiçoado/,
    );
  });

  it("includes Conjurador in the role draw without counting it as a Werewolf", () => {
    const match = createMatch(
      {
        id: "match-spellcaster",
        name: "Spellcaster game",
        players: players(5),
        roleCounts: { werewolf: 1, seer: 1, spellcaster: 1, villager: 2 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.deepEqual(
      match.players.map((player) => player.role).sort(),
      ["seer", "spellcaster", "villager", "villager", "werewolf"],
    );
    assert.equal(match.rulesetId, "werewolf-god-v1");
  });

  it("allows one Denunciador in a role draw and rejects multiple cards", () => {
    const match = createMatch(
      {
        id: "match-revealer",
        name: "Denunciador game",
        players: players(5),
        roleCounts: { werewolf: 1, revealer: 1, villager: 3 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.deepEqual(
      match.players.map((player) => player.role).sort(),
      ["revealer", "villager", "villager", "villager", "werewolf"],
    );
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-multiple-revealers",
            name: "Multiple Revealers",
            players: players(5),
            roleCounts: { werewolf: 1, revealer: 2, villager: 2 },
            dayDurationMinutes: 5,
          },
          () => 0,
        ),
      /no máximo um Denunciador/,
    );
  });

  it("allows one Quenga in a role draw and rejects multiple cards", () => {
    const match = createMatch(
      {
        id: "match-hooker",
        name: "Quenga game",
        players: players(5),
        roleCounts: { werewolf: 1, hooker: 1, villager: 3 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.equal(match.players.filter((player) => player.role === "hooker").length, 1);
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-multiple-hookers",
            name: "Multiple Quengas",
            players: players(5),
            roleCounts: { werewolf: 1, hooker: 2, villager: 2 },
            dayDurationMinutes: 5,
          },
          () => 0,
        ),
      /no máximo uma Quenga/,
    );
  });

  it("allows one Mentalista in a role draw and rejects multiple cards", () => {
    const match = createMatch(
      {
        id: "match-mentalist",
        name: "Mentalist game",
        players: players(5),
        roleCounts: { werewolf: 1, mentalist: 1, villager: 3 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.equal(match.players.filter((player) => player.role === "mentalist").length, 1);
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-multiple-mentalists",
            name: "Multiple Mentalists",
            players: players(5),
            roleCounts: { werewolf: 1, mentalist: 2, villager: 2 },
            dayDurationMinutes: 5,
          },
          () => 0,
        ),
      /no máximo um Mentalista/,
    );
  });

  it("allows one Padre in a role draw and rejects multiple cards", () => {
    const match = createMatch(
      {
        id: "match-priest",
        name: "Priest game",
        players: players(5),
        roleCounts: { werewolf: 1, priest: 1, villager: 3 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.equal(match.players.filter((player) => player.role === "priest").length, 1);
    assert.equal(match.priestProtectionUsed, false);
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-multiple-priests",
            name: "Multiple Priests",
            players: players(5),
            roleCounts: { werewolf: 1, priest: 2, villager: 2 },
            dayDurationMinutes: 5,
          },
          () => 0,
        ),
      /no máximo um Padre/,
    );
  });

  it("allows one Cupido in a role draw and rejects multiple cards", () => {
    const match = createMatch(
      {
        id: "match-cupid",
        name: "Cupid game",
        players: players(5),
        roleCounts: { werewolf: 1, cupid: 1, villager: 3 },
        dayDurationMinutes: 5,
      },
      () => 0,
    );

    assert.deepEqual(
      match.players.map((player) => player.role).sort(),
      ["cupid", "villager", "villager", "villager", "werewolf"],
    );
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-multiple-cupids",
            name: "Multiple Cupids",
            players: players(5),
            roleCounts: { werewolf: 1, cupid: 2, villager: 2 },
            dayDurationMinutes: 5,
          },
          () => 0,
        ),
      /no máximo um Cupido/,
    );
  });

  it("rejects invalid player counts and role compositions", () => {
    const base = {
      id: "match-1",
      name: "Invalid game",
      roleCounts: { werewolf: 1, villager: 4 },
      dayDurationMinutes: 5,
    };

    assert.throws(() => createMatch({ ...base, players: players(4) }, () => 0), /entre 5 e 75/);
    assert.throws(() => createMatch({ ...base, players: players(76) }, () => 0), /entre 5 e 75/);
    assert.throws(
      () =>
        createMatch(
          {
            ...base,
            players: players(5),
            roleCounts: { werewolf: 0, villager: 5 },
          },
          () => 0,
        ),
      /ao menos um Lobisomem/,
    );
    assert.throws(
      () =>
        createMatch(
          {
            ...base,
            players: players(5),
            roleCounts: { werewolf: 3, villager: 2 },
          },
          () => 0,
        ),
      /mais jogadores não Lobisomens/,
    );
    assert.throws(
      () =>
        createMatch(
          {
            ...base,
            players: players(5),
            roleCounts: { werewolf: 1, villager: 3 },
          },
          () => 0,
        ),
      /igual à quantidade de jogadores/,
    );
  });

  it("rejects invalid discussion durations and duplicate player ids", () => {
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-1",
            name: "Invalid duration",
            players: players(5),
            roleCounts: { werewolf: 1, villager: 4 },
            dayDurationMinutes: 11,
          },
          () => 0,
        ),
      /entre 1 e 10/,
    );

    const duplicateIds = players(5);
    duplicateIds[1].id = duplicateIds[0].id;
    assert.throws(
      () =>
        createMatch(
          {
            id: "match-1",
            name: "Duplicate ids",
            players: duplicateIds,
            roleCounts: { werewolf: 1, villager: 4 },
            dayDurationMinutes: 5,
          },
          () => 0,
        ),
      /identificador único/,
    );
  });
});
