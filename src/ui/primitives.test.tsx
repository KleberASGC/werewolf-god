import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Event: dom.window.Event,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { cleanup, render, screen } = await import("@testing-library/react");
const { Button, Card, Chip, IconButton, Screen } = await import("./primitives");

afterEach(cleanup);

it("renders all four button levels and exposes loading as a disabled busy state", () => {
  render(
    <>
      <Button variant="primary">Primário</Button>
      <Button variant="secondary">Secundário</Button>
      <Button variant="tertiary">Terciário</Button>
      <Button variant="danger">Perigo</Button>
      <Button loading>Salvar</Button>
    </>,
  );

  for (const label of ["Primário", "Secundário", "Terciário", "Perigo"]) {
    assert.equal((screen.getByRole("button", { name: label }) as HTMLButtonElement).disabled, false);
  }
  const loadingButton = screen.getByRole("button", { name: "Salvando…" }) as HTMLButtonElement;
  assert.equal(loadingButton.disabled, true);
  assert.equal(loadingButton.getAttribute("aria-busy"), "true");
});

it("associates a visible reason with a disabled button", () => {
  render(
    <Button disabled disabledReason="Conclua a etapa atual primeiro.">
      Avançar
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Avançar" }) as HTMLButtonElement;
  const reason = screen.getByText("Conclua a etapa atual primeiro.");
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute("aria-describedby"), reason.id);
  assert.ok(reason.id);
});

it("provides an accessible icon button, themed screen, card, and chip", () => {
  render(
    <Screen theme="night" title="Noite">
      <IconButton aria-label="Abrir menu">
        <span aria-hidden="true">+</span>
      </IconButton>
      <Card>Conteúdo do card</Card>
      <Chip tone="info">Fase noturna</Chip>
    </Screen>,
  );

  assert.ok(screen.getByRole("region", { name: "Noite" }));
  assert.ok(screen.getByRole("button", { name: "Abrir menu" }));
  assert.ok(screen.getByRole("article").textContent?.includes("Conteúdo do card"));
  assert.equal(screen.getByText("Fase noturna").className, "ui-chip ui-chip--info");
  assert.equal(document.querySelector("[data-theme='night']") !== null, true);
});
