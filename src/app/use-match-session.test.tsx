import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createGame } from "../domain/game";
import type { MatchState } from "../domain/match";
import { createMatch } from "../domain/match-setup";
import { saveMatch } from "../infrastructure/game-repository";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
});
Object.defineProperties(globalThis, {
  window: { configurable: true, value: dom.window },
  document: { configurable: true, value: dom.window.document },
  navigator: { configurable: true, value: dom.window.navigator },
});
Object.assign(globalThis, {
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Event: dom.window.Event,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { useMatchSession } = await import("./use-match-session");
const originalTransaction = IDBDatabase.prototype.transaction;

afterEach(() => {
  cleanup();
  Object.defineProperty(IDBDatabase.prototype, "transaction", {
    configurable: true,
    value: originalTransaction,
  });
});

function createInitialMatch(): MatchState {
  const game = createGame({
    id: "session-hook-test",
    name: "Teste da sessão",
    players: Array.from({ length: 5 }, (_, index) => ({
      id: `player-${index + 1}`,
      name: `Jogador ${index + 1}`,
    })),
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  return createMatch({
    id: game.id,
    name: game.name,
    players: game.players,
    roleCounts: { werewolf: 1, bodyguard: 1, witch: 1, seer: 1, villager: 1 },
    dayDurationMinutes: 5,
  });
}

it("accepts only the first transition while its save is in progress", async () => {
  const { result } = renderHook(() => useMatchSession(createInitialMatch()));

  act(() => {
    assert.equal(
      result.current.transition((match) => ({ ...match, name: "Primeira mudança" })),
      true,
    );
    assert.equal(
      result.current.transition((match) => ({ ...match, name: "Segunda mudança" })),
      false,
    );
  });

  assert.equal(result.current.match.name, "Primeira mudança");
  await waitFor(() => assert.equal(result.current.storageStatus, "saved"));
});

it("keeps the in-memory match and blocks transitions after an IndexedDB save error", async () => {
  const initialMatch = createInitialMatch();
  await saveMatch(initialMatch);
  Object.defineProperty(IDBDatabase.prototype, "transaction", {
    configurable: true,
    value() {
      throw new Error("Falha simulada do IndexedDB");
    },
  });
  const { result } = renderHook(() => useMatchSession(initialMatch));

  act(() => {
    assert.equal(
      result.current.transition((match) => ({ ...match, name: "Alteração não salva" })),
      true,
    );
  });
  await waitFor(() => assert.equal(result.current.storageStatus, "error"));

  assert.equal(result.current.match.name, "Alteração não salva");
  assert.match(result.current.storageError, /Falha simulada do IndexedDB/);
  act(() => {
    assert.equal(
      result.current.transition((match) => ({ ...match, name: "Mudança bloqueada" })),
      false,
    );
  });
  assert.equal(result.current.match.name, "Alteração não salva");
});
