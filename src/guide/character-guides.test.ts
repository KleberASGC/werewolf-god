import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { startMatch, submitNightCall } from "../domain/match-engine";
import { createMatch } from "../domain/match-setup";
import { ROLE_IDS, NIGHT_ROLE_ORDER, type RoleId } from "../domain/ruleset-v1";
import { CHARACTER_GUIDES } from "./character-guides";
import { GUIDE_SCRIPTS } from "./scripts";
import type { CharacterGuide } from "./character-guides";

const sentenceCount = (text: string) => text.match(/[.!?](?=\s|$)/g)?.length ?? 0;

function sentencesOf(guide: CharacterGuide): string[] {
  return [
    ...guide.wake.script,
    ...(guide.wake.notes ?? []),
    ...(guide.revealScript ?? []),
    ...(guide.input?.helper ? [guide.input.helper] : []),
  ];
}

describe("character guides", () => {
  it("has concise Portuguese presentation copy for every ruleset role", () => {
    assert.deepEqual(Object.keys(CHARACTER_GUIDES).sort(), [...ROLE_IDS].sort());
    for (const role of ROLE_IDS) {
      const guide = CHARACTER_GUIDES[role];
      assert.ok(guide.wake.title, role);
      assert.ok(guide.wake.script.length > 0, role);
      for (const text of sentencesOf(guide)) {
        assert.ok(sentenceCount(text) <= 2, `${role}: ${text}`);
      }
    }

    const scripts = Object.values(GUIDE_SCRIPTS).flatMap((phase) =>
      Object.values(phase).flatMap((copy) => [...copy]),
    );
    for (const text of scripts) assert.ok(sentenceCount(text) <= 2, text);
  });

  it("defines slot labels and prompts for every role with a night action", () => {
    const expectedSlots: Record<RoleId, string[]> = {
      werewolf: ["target"],
      bodyguard: ["target"],
      priest: ["target"],
      witch: ["protect", "eliminate"],
      seer: ["target"],
      revealer: ["target"],
      lycan: [],
      cursed: [],
      spellcaster: ["target"],
      cupid: ["first", "second"],
      hooker: ["target"],
      mentalist: ["first", "second"],
      villager: [],
    };

    for (const role of NIGHT_ROLE_ORDER) {
      const input = CHARACTER_GUIDES[role].input;
      assert.ok(input?.prompt, role);
      assert.deepEqual(Object.keys(input.labels).sort(), expectedSlots[role].sort(), role);
      assert.ok(Object.values(input.labels).every(Boolean), role);
    }
    for (const role of ["lycan", "cursed", "villager"] as const) {
      assert.equal(CHARACTER_GUIDES[role].input, undefined);
    }
  });

  it("keeps the approved private-information gestures and role-specific reminders", () => {
    assert.match(CHARACTER_GUIDES.seer.revealScript?.join(" ") ?? "", /“L”.*Lobisomem ou Lycan.*indicador.*não é Lobisomem/);
    assert.match(CHARACTER_GUIDES.mentalist.revealScript?.join(" ") ?? "", /apenas.*mesmo time/);
    assert.match(CHARACTER_GUIDES.cursed.wake.script.join(" "), /discretamente.*antes de chamar os Lobisomens/);
    assert.match(CHARACTER_GUIDES.cupid.wake.notes?.join(" ") ?? "", /não são informados/);
    assert.match(CHARACTER_GUIDES.spellcaster.input?.helper ?? "", /não repita o alvo em dias consecutivos/);
  });

  it("returns the Conjurador's touch reminder only after a target was recorded", () => {
    const players = Array.from({ length: 5 }, (_, index) => ({
      id: `player-${index + 1}`,
      name: `Player ${index + 1}`,
    }));
    const roles: RoleId[] = ["werewolf", "spellcaster", "villager", "villager", "villager"];
    const roleCounts = roles.reduce<Partial<Record<RoleId, number>>>((counts, role) => {
      counts[role] = (counts[role] ?? 0) + 1;
      return counts;
    }, {});
    const created = createMatch(
      { id: "guide-test", name: "Guide", players, roleCounts, dayDurationMinutes: 1 },
      () => 0.5,
    );
    const assigned = {
      ...created,
      players: created.players.map((player, index) => ({
        ...player,
        role: roles[index],
        status: "alive" as const,
      })),
    };
    const started = startMatch(assigned);
    const afterWerewolves = submitNightCall(started, "werewolf", {
      kind: "werewolf-attack",
      targetId: "player-3",
    });
    const afterConjurador = submitNightCall(afterWerewolves, "spellcaster", {
      kind: "spellcaster-silence",
      targetId: "player-4",
    });
    const reminder = CHARACTER_GUIDES.spellcaster.afterCommit?.(afterConjurador);

    assert.deepEqual(reminder, [{ kind: "spellcaster-touch", playerId: "player-4" }]);
    assert.deepEqual(CHARACTER_GUIDES.spellcaster.afterCommit?.(created), []);
  });
});
