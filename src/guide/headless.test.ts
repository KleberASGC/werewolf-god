import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MatchState } from "../domain/match";
import { isVotingDecided } from "../domain/match-engine";
import { getMatch, isMatch, saveMatch } from "../infrastructure/game-repository";
import { buildDeck, getLiveSlide } from "./deck";
import {
  assertDeckInvariants,
  createDecisions,
  createFuzzMatch,
  createRng,
  playMatch,
  stepBySlides,
} from "./headless-player";

const FUZZ_GAMES = 220;
const RESUME_GAMES = 24;
const CONTINUE_GAMES = 3;

const ids = (match: MatchState) => buildDeck(match).map((slide) => slide.id);

describe("jogador headless", () => {
  it("é determinístico para a mesma semente", async () => {
    const first = await playMatch(createFuzzMatch(7), "determinismo");
    const second = await playMatch(createFuzzMatch(7), "determinismo");
    assert.deepEqual(first, second);
    assert.equal(createRng("a")(), createRng("a")());
    assert.notEqual(createRng("a")(), createRng("b")());
  });

  it("rejeita uma divergência entre slides e motor", async () => {
    await assert.rejects(
      playMatch(createFuzzMatch(3), "divergencia", {
        onState: (match, step) => {
          if (step === 2) match.round += 1;
        },
      }),
    );
  });
});

describe("paridade e fuzz", () => {
  it(`joga ${FUZZ_GAMES} partidas aleatórias iguais pelos slides e pelo motor`, async () => {
    const phases = new Set<string>();
    const discussionStatuses = new Set<string>();
    const winners = new Set<string>();
    let awakenings = 0;
    let earlyDecisions = 0;
    let silentCalls = 0;

    for (let seed = 1; seed <= FUZZ_GAMES; seed += 1) {
      const start = createFuzzMatch(seed);
      const final = await playMatch(start, `fuzz-${seed}`, {
        onState: (match) => {
          assert.ok(isMatch(structuredClone(match)), `estado inválido (jogo ${seed}, ${match.phase})`);
          assertDeckInvariants(match);
          phases.add(match.phase);
          if (match.discussion) discussionStatuses.add(match.discussion.status);
          if (match.night?.awakeningRequired && match.phase === "night") awakenings += 1;
          if (match.phase === "voting" && isVotingDecided(match) && match.voting!.votes.length < match.voting!.order.length) {
            earlyDecisions += 1;
          }
          if (buildDeck(match).some((slide) => slide.id.endsWith(":silent") && slide.commit)) silentCalls += 1;
        },
      });

      assert.equal(final.phase, "finished", `jogo ${seed} não terminou`);
      assert.ok(final.winner);
      winners.add(final.winner);
    }

    assert.deepEqual(
      [...phases].sort(),
      ["dawn", "discussion", "finished", "mentalist-result", "night", "night-resolution", "prepared", "ready-for-night", "seer-result", "voting"],
    );
    assert.deepEqual([...discussionStatuses].sort(), ["ended", "expired", "paused", "running"]);
    assert.deepEqual([...winners].sort(), ["villagers", "werewolves"]);
    assert.ok(awakenings > 0, "nenhum despertar do Amaldiçoado");
    assert.ok(earlyDecisions > 0, "nenhuma votação decidida antes do fim");
    assert.ok(silentCalls > 0, "nenhuma chamada silenciosa");
  });

  it("não altera o estado recebido ao montar o deck nem ao avançar", async () => {
    const decisions = createDecisions("pureza");
    let match = createFuzzMatch(11);
    for (let step = 0; step < 400 && match.phase !== "finished"; step += 1) {
      const snapshot = structuredClone(match);
      buildDeck(match);
      const next = stepBySlides(match, decisions);
      assert.deepEqual(match, snapshot, `estado alterado no passo ${step}`);
      match = next;
    }
    assert.equal(match.phase, "finished");
  });
});

describe("matriz de retomada", () => {
  it("devolve o mesmo slide vivo depois de salvar e carregar, em cada passo", async () => {
    const phases = new Set<string>();
    for (let seed = 1; seed <= RESUME_GAMES; seed += 1) {
      await playMatch(createFuzzMatch(seed), `resume-${seed}`, {
        slidesOnly: true,
        onState: async (match, step) => {
          await saveMatch(match);
          const restored = await getMatch(match.id);
          assert.deepEqual(restored, match, `jogo ${seed}, passo ${step}`);
          assert.deepEqual(ids(restored!), ids(match), `jogo ${seed}, passo ${step}`);
          assert.equal(getLiveSlide(restored!, 99)?.id, getLiveSlide(match, 99)?.id);
          phases.add(match.phase === "discussion" ? `discussion:${match.discussion!.status}` : match.phase);
        },
      });
    }
    for (const covered of [
      "prepared", "night", "seer-result", "night-resolution", "dawn", "discussion:running",
      "discussion:paused", "discussion:ended", "voting", "ready-for-night", "finished",
    ]) {
      assert.ok(phases.has(covered), `retomada sem cobertura em ${covered}`);
    }
  });

  it("termina a partida igual ao retomar em qualquer passo", async () => {
    for (let seed = 1; seed <= CONTINUE_GAMES; seed += 1) {
      const start = createFuzzMatch(seed, 8);
      const states: MatchState[] = [];
      const final = await playMatch(start, `continue-${seed}`, {
        slidesOnly: true,
        onState: (match) => void states.push(match),
      });

      for (const [step, state] of states.entries()) {
        await saveMatch(state);
        const restored = await getMatch(state.id);
        const resumed = await playMatch(restored!, `continue-${seed}`, { slidesOnly: true });
        assert.deepEqual(resumed, final, `jogo ${seed} retomado no passo ${step}`);
      }
    }
  });
});
