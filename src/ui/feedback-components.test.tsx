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
  Element: dom.window.Element,
  Node: dom.window.Node,
  Event: dom.window.Event,
  CustomEvent: dom.window.CustomEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  MouseEvent: dom.window.MouseEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { AckStrip, ConfirmSheet, ScriptCard, SecretCard } = await import("./feedback-components");
const { Button } = await import("./primitives");

afterEach(cleanup);

it("confirms with Enter and renders the danger variant with its complete context", async () => {
  let confirmations = 0;
  render(
    <ConfirmSheet
      consequence="A partida será removida."
      onConfirm={() => confirmations++}
      summary="Esta ação não pode ser desfeita."
      title="Excluir partida?"
      trigger={<Button>Excluir</Button>}
      variant="danger"
    />,
  );

  const trigger = screen.getByRole("button", { name: "Excluir" });
  fireEvent.click(trigger);

  const dialog = await screen.findByRole("dialog", { name: "Excluir partida?" });
  assert.notEqual(dialog.tagName, "DIALOG");
  assert.ok(screen.getByText("Esta ação não pode ser desfeita."));
  assert.ok(screen.getByText("A partida será removida."));
  assert.ok(screen.getByRole("button", { name: "Alterar" }));
  assert.equal((screen.getByRole("button", { name: "Confirmar" }) as HTMLButtonElement).className.includes("ui-button--danger"), true);
  await waitFor(() => assert.equal(document.activeElement, screen.getByRole("button", { name: "Confirmar" })));
  fireEvent.keyDown(dialog, { key: "Enter" });

  assert.equal(confirmations, 1);
  await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));
  await waitFor(() => assert.equal(document.activeElement, trigger));
});

it("cancels with Escape and keeps focus inside the modal", async () => {
  const openChanges: boolean[] = [];
  render(
    <>
      <button type="button">Fora do diálogo</button>
      <ConfirmSheet
        consequence="O progresso será perdido."
        onConfirm={() => assert.fail("Não deveria confirmar ao cancelar.")}
        onOpenChange={(open) => openChanges.push(open)}
        summary="Confirme antes de continuar."
        title="Reiniciar?"
        trigger={<Button>Reiniciar</Button>}
      />
    </>,
  );

  const trigger = screen.getByRole("button", { name: "Reiniciar" });
  const outsideButton = screen.getByRole("button", { name: "Fora do diálogo" });
  fireEvent.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "Reiniciar?" });
  await waitFor(() => assert.equal(document.activeElement, screen.getByRole("button", { name: "Confirmar" })));

  outsideButton.focus();
  await waitFor(() => assert.equal(dialog.contains(document.activeElement), true));

  fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
  await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));
  await waitFor(() => assert.equal(document.activeElement, trigger));
  assert.deepEqual(openChanges, [true, false]);
});

it("renders acknowledgment, script, and secret cards with accessible names", () => {
  render(
    <>
      <AckStrip tone="success">Ação concluída.</AckStrip>
      <ScriptCard eyebrow="Narração" title="A noite começa">
        <p>Fechem os olhos.</p>
      </ScriptCard>
      <SecretCard title="Seu papel é Vidente">
        <p>Escolha uma pessoa durante a noite.</p>
      </SecretCard>
    </>,
  );

  assert.equal(screen.getByRole("status").getAttribute("aria-live"), "polite");
  assert.ok(screen.getByRole("article", { name: "A noite começa" }));
  assert.ok(screen.getByRole("article", { name: "Seu papel é Vidente" }));
});
