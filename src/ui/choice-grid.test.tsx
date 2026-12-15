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

const { cleanup, fireEvent, render, screen, within } = await import("@testing-library/react");
const { ChoiceGrid } = await import("./choice-grid");
const { PlayerTile } = await import("./player-tile");

afterEach(cleanup);

it("renders an accessible radio group and selects with arrow keys and typeahead", () => {
  const changes: string[] = [];
  render(
    <ChoiceGrid
      label="Escolha um jogador"
      onValueChange={(value) => changes.push(value)}
      options={[
        { value: "ana", label: "Ana" },
        { value: "bia", label: "Bia" },
        { value: "caio", label: "Caio" },
      ]}
    />,
  );

  const group = screen.getByRole("radiogroup", { name: "Escolha um jogador" });
  const ana = within(group).getByRole("radio", { name: "Ana" });
  assert.equal((ana as HTMLInputElement).tabIndex, 0);
  assert.equal((within(group).getByRole("radio", { name: "Bia" }) as HTMLInputElement).tabIndex, -1);
  fireEvent.focus(ana);
  fireEvent.keyDown(ana, { key: "ArrowDown" });
  const bia = within(group).getByRole("radio", { name: "Bia" }) as HTMLInputElement;
  assert.equal(bia.checked, true);
  assert.equal(bia.tabIndex, 0);

  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "c" });
  assert.equal((within(group).getByRole("radio", { name: "Caio" }) as HTMLInputElement).checked, true);
  assert.deepEqual(changes, ["bia", "caio"]);
});

it("filters by diacritic-insensitive search and shows unavailable choices last with reasons", () => {
  render(
    <ChoiceGrid
      label="Alvo"
      options={[
        { value: "joao", label: "João" },
        { value: "maria", label: "Maria", disabledReason: "Não pode ser alvo." },
      ]}
    />,
  );

  fireEvent.change(screen.getByRole("searchbox", { name: "Alvo" }), { target: { value: "joao" } });
  assert.ok(screen.getByRole("radio", { name: "João" }));
  assert.equal(screen.queryByRole("radio", { name: /Maria/ }), null);

  fireEvent.change(screen.getByRole("searchbox", { name: "Alvo" }), { target: { value: "maria" } });
  const unavailable = screen.getByRole("radio", { name: /Maria/ });
  assert.equal((unavailable as HTMLInputElement).disabled, true);
  assert.ok(screen.getByText("Não pode ser alvo."));
  assert.equal(screen.queryByRole("button", { name: /opção indisponível/ }), null);
  assert.equal(
    document.getElementById(unavailable.getAttribute("aria-describedby") ?? "")?.textContent,
    "Não pode ser alvo.",
  );

  fireEvent.change(screen.getByRole("searchbox", { name: "Alvo" }), { target: { value: "" } });
  const choices = screen.getAllByRole("radio");
  assert.deepEqual(choices.map((choice) => (choice as HTMLInputElement).value), ["joao", "maria"]);
});

it("enforces the multiple-selection limit and renders 75 choices", () => {
  render(
    <ChoiceGrid
      defaultValue={["p0"]}
      label="Participantes"
      maxSelections={2}
      mode="multiple"
      options={Array.from({ length: 75 }, (_, index) => ({
        value: `p${index}`,
        label: `Jogador ${index + 1}`,
      }))}
    />,
  );

  const group = screen.getByRole("group", { name: "Participantes" });
  assert.equal(within(group).getAllByRole("checkbox").length, 75);
  const selected = within(group).getByRole("checkbox", { name: "Jogador 1" }) as HTMLInputElement;
  assert.equal(selected.checked, true);
  const second = within(group).getByRole("checkbox", { name: "Jogador 2" }) as HTMLInputElement;
  fireEvent.click(second);
  assert.equal(second.checked, true);
  assert.equal((within(group).getByRole("checkbox", { name: "Jogador 3" }) as HTMLInputElement).disabled, true);
});

it("shows player initials, status, and an optional role label", () => {
  render(<PlayerTile name="Marina Costa" roleLabel="Vidente" status="Viva" />);

  assert.ok(screen.getByText("MC"));
  assert.ok(screen.getByText("Marina Costa"));
  assert.ok(screen.getByText("Viva"));
  assert.ok(screen.getByText("Vidente"));
});
