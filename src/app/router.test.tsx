import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";

const dom = new JSDOM("<!doctype html><html><head><meta name=\"theme-color\"></head><body></body></html>", {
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
  MouseEvent: dom.window.MouseEvent,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { AppShell } = await import("./AppShell");
const { parseHashRoute } = await import("./router");

function setHash(hash: string): void {
  window.history.replaceState(null, "", `/${hash}`);
  window.dispatchEvent(new dom.window.HashChangeEvent("hashchange"));
}

afterEach(() => {
  cleanup();
  setHash("#/");
});

it("parses supported routes and decodes route identifiers", () => {
  assert.deepEqual(parseHashRoute("#/"), { kind: "home" });
  assert.deepEqual(parseHashRoute("#/nova"), { kind: "new-match" });
  assert.deepEqual(parseHashRoute("#/biblioteca"), { kind: "library" });
  assert.deepEqual(parseHashRoute("#/distribuicao/game%201"), { kind: "distribution", id: "game 1" });
  assert.deepEqual(parseHashRoute("#/partida/game%201"), { kind: "match", id: "game 1" });
  assert.deepEqual(parseHashRoute("#/guia/game-1"), { kind: "guide", id: "game-1" });
  assert.deepEqual(parseHashRoute("#/personagens"), { kind: "characters" });
  assert.deepEqual(parseHashRoute("#/backup"), { kind: "backup" });
  assert.deepEqual(parseHashRoute("#/legacy"), { kind: "legacy" });
  assert.deepEqual(parseHashRoute("#/legacy/game%201"), { kind: "legacy", gameId: "game 1" });
});

it("limits the design route to development and falls back home for unknown routes", () => {
  assert.deepEqual(parseHashRoute("#/design", true), { kind: "design" });
  assert.deepEqual(parseHashRoute("#/design"), { kind: "home" });
  assert.deepEqual(parseHashRoute("#/missing/route"), { kind: "home" });
  assert.deepEqual(parseHashRoute("#/guia/%E0%A4%A"), { kind: "home" });
});

it("reads the hash on mount and responds to subsequent route changes", async () => {
  setHash("#/guia/resume-me");
  const { unmount } = render(<AppShell development />);
  assert.ok(screen.getByRole("heading", { name: "Guia da partida" }));
  assert.match(screen.getByText(/Identificador:/).textContent ?? "", /resume-me/);

  unmount();
  render(<AppShell development />);
  assert.ok(screen.getByRole("heading", { name: "Guia da partida" }));

  await act(async () => setHash("#/biblioteca"));
  assert.ok(screen.getByRole("heading", { name: "Biblioteca" }));
  assert.equal(document.querySelector('meta[name="theme-color"]')?.getAttribute("content"), "#17151C");

  fireEvent.change(screen.getByRole("combobox", { name: "Tema" }), {
    target: { value: "day" },
  });
  assert.equal(document.querySelector('meta[name="theme-color"]')?.getAttribute("content"), "#F6EEDC");
});

it("renders the design gallery in development and exposes the legacy app by route", async () => {
  setHash("#/design");
  const { unmount } = render(<AppShell development />);
  assert.ok(screen.getByRole("heading", { name: "Galeria de componentes" }));

  unmount();
  setHash("#/legacy");
  await act(async () => {
    render(<AppShell development />);
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  });
  const legacyHeading = screen.getByRole("heading", { name: /Sua mesa/ });
  assert.equal(legacyHeading.closest("[data-theme]"), null);
});
