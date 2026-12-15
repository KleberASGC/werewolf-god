import type { MatchState } from "../domain/match";
import { getMentalistResult, getSeerResult } from "../domain/match-selectors";
import { describeNightCall, type NightCallDescription } from "../domain/night-calls";
import { ROLE_LABELS } from "../domain/ruleset-v1";
import {
  createAwakenCursedCommit,
  createMentalistResultCommit,
  createNightCallCommit,
  createResolveNightCommit,
  createSeerResultCommit,
  createSilentCallCommit,
} from "./commits";
import { assignStatuses, type DeckEntry } from "./deck-entries";
import { CHARACTER_GUIDES } from "./character-guides";
import { GUIDE_SCRIPTS } from "./scripts";
import type { Slide, SlideInteraction, SlideNote } from "./slide";

const NIGHT_PHASES = ["night", "seer-result", "mentalist-result", "night-resolution"];

function chooseInteraction(description: NightCallDescription): SlideInteraction {
  if (description.slots.length === 2) {
    return description.slots.some((slot) => slot.id === "protect") ? "dual-power" : "choose-two";
  }
  return description.optional ? "optional" : "choose-one";
}

function isSilentCall(description: NightCallDescription): boolean {
  return description.livingPlayerIds.length === 0 || description.slots.every((slot) => slot.exhausted);
}

function getAwakenedCursedIds(match: MatchState): string[] {
  const awakened = match.night?.awakenedCursedPlayerIds;
  if (awakened?.length) return awakened;
  return match.players
    .filter((player) => player.status === "alive" && player.pendingCursedConversion)
    .map((player) => player.id);
}

function getSpellcasterNotes(match: MatchState): SlideNote[] {
  const afterCommit = CHARACTER_GUIDES.spellcaster.afterCommit;
  if (!afterCommit) {
    throw new Error("O guia do Conjurador não define o lembrete pós-ação.");
  }
  return afterCommit(match);
}

function buildEntries(match: MatchState): DeckEntry[] {
  const night = match.night!;
  const prefix = `n${match.round}`;
  const entries: DeckEntry[] = [
    {
      slide: {
        id: `${prefix}:sleep`,
        kind: "narration",
        phase: "night",
        tier: "info",
        title: "A vila vai dormir",
        script: [...GUIDE_SCRIPTS.night.sleep],
        interaction: "none",
      },
    },
  ];

  if (night.awakeningRequired === true || night.awakenedCursedPlayerIds?.length) {
    entries.push({
      slide: {
        id: `${prefix}:cursed:awaken`,
        kind: "reveal",
        phase: "night",
        role: "cursed",
        tier: "ack",
        title: "Acordar o Amaldiçoado",
        script: [...CHARACTER_GUIDES.cursed.wake.script],
        interaction: "none",
        reveal: { kind: "cursed", playerIds: getAwakenedCursedIds(match) },
      },
      commit: createAwakenCursedCommit(match.round),
    });
  }

  night.schedule.forEach((role, index) => {
    const guide = CHARACTER_GUIDES[role];
    if (!guide.input) {
      throw new Error(`O guia do papel ${ROLE_LABELS[role]} não define entradas.`);
    }
    const description = describeNightCall(match, role);
    const sleepingRole = index > 0 ? night.schedule[index - 1] : undefined;
    const base = { phase: "night", role } as const;

    if (isSilentCall(description)) {
      entries.push({
        slide: {
          id: `${prefix}:${role}:silent`,
          kind: "wake",
          ...base,
          tier: "ack",
          title: `Chamada silenciosa: ${ROLE_LABELS[role]}`,
          script: description.livingPlayerIds.length === 0
            ? GUIDE_SCRIPTS.night.silentCall(guide.wake.title, guide.input.prompt)
            : [...GUIDE_SCRIPTS.night.exhaustedCall],
          interaction: "timer",
          ...(sleepingRole ? { sleepingRole } : {}),
        },
        commit: createSilentCallCommit(match.round, role, index),
      });
      return;
    }

    const recorded = night.actions.find((record) => record.role === role);
    entries.push({
      slide: {
        id: `${prefix}:${role}:choose`,
        kind: "choose",
        ...base,
        tier: "decision",
        title: guide.input.prompt,
        script: [...guide.wake.script],
        interaction: chooseInteraction(description),
        members: description.livingPlayerIds,
        ...(sleepingRole ? { sleepingRole } : {}),
        ...(recorded ? { recordedAction: recorded.action } : {}),
      },
      commit: createNightCallCommit(match.round, role, index),
    });

    const revealKind = guide.reveal;
    if (revealKind === "seer") {
      const result = getSeerResult(match);
      entries.push({
        slide: {
          id: `${prefix}:${role}:reveal`,
          kind: "reveal",
          ...base,
          tier: "ack",
          title: "Resultado da investigação",
          ...(result
            ? {
                script: [
                  result.isWerewolf
                    ? "Faça um “L” com a mão para indicar à Vidente que a pessoa investigada é Lobisomem ou Lycan."
                    : "Balance o indicador em sinal de “não” para indicar à Vidente que a pessoa investigada não é Lobisomem nem Lycan.",
                ],
              }
            : {}),
          interaction: "none",
          reveal: { kind: "seer", result },
        },
        commit: createSeerResultCommit(match.round, index + 1),
      });
    } else if (revealKind === "mentalist") {
      entries.push({
        slide: {
          id: `${prefix}:${role}:reveal`,
          kind: "reveal",
          ...base,
          tier: "ack",
          title: "Resultado da comparação",
          ...(guide.revealScript ? { script: [...guide.revealScript] } : {}),
          interaction: "none",
          reveal: { kind: "mentalist", result: getMentalistResult(match) },
        },
        commit: createMentalistResultCommit(match.round, index + 1),
      });
    }

    if (role === "spellcaster") {
      entries.push({
        slide: {
          id: `${prefix}:${role}:touch`,
          kind: "narration",
          ...base,
          tier: "info",
          title: "Silenciar no dia seguinte",
          script: [
            "Aproxime-se sem fazer barulho e toque no ombro da pessoa indicada.",
          ],
          interaction: "none",
          privateNotes: getSpellcasterNotes(match),
        },
      });
    }
  });

  entries.push({
    slide: {
      id: `${prefix}:recap`,
      kind: "recap",
      phase: "night",
      tier: "irreversible",
      title: "Fim da noite",
      script: [...GUIDE_SCRIPTS.night.recap],
      interaction: "none",
      recap: night.actions,
      privateNotes: getSpellcasterNotes(match),
    },
    commit: createResolveNightCommit(match.round, night.schedule.length),
  });

  return entries;
}

/**
 * Deck completo da noite em andamento. Só o slide com o commit atual o mantém;
 * os slides vivos são os que o mestre pode percorrer sem avançar o motor.
 */
export function buildNightDeck(match: MatchState): Slide[] {
  if (!match.night || !NIGHT_PHASES.includes(match.phase)) return [];
  return assignStatuses(match, buildEntries(match));
}
