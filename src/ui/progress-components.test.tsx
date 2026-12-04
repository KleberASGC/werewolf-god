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

const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { PhaseStepper, ProgressRail, TimerRing } = await import("./progress-components");

afterEach(cleanup);

it("allows revisiting only completed segments in the progress rail", () => {
  const selected: number[] = [];
  render(
    <ProgressRail
      currentIndex={2}
      label="Progresso da noite"
      onSelect={(index) => selected.push(index)}
      steps={["Lobisomens", "Vidente", "Amanhecer", "Discussão"]}
    />,
  );

  const completed = screen.getByRole("button", { name: "Vidente — concluído" });
  fireEvent.click(completed);

  assert.deepEqual(selected, [1]);
  assert.equal(screen.getAllByRole("button").length, 2);
  assert.equal(screen.getByLabelText("Amanhecer — atual").getAttribute("aria-current"), "step");
  assert.equal(screen.getByLabelText("Discussão — bloqueado").getAttribute("aria-disabled"), "true");
});

it("shows the current macro phase without making the stepper interactive", () => {
  render(
    <PhaseStepper
      currentIndex={1}
      steps={["Noite", "Amanhecer", "Discussão", "Votação"]}
    />,
  );

  assert.equal(screen.getByRole("navigation", { name: "Progresso da partida" }).querySelectorAll("button").length, 0);
  assert.equal(screen.getByText("Amanhecer").closest("li")?.getAttribute("aria-current"), "step");
});

it("renders a presentational timer ring with clamped progress and readable time", () => {
  const { rerender } = render(<TimerRing remainingMs={65_000} totalMs={120_000} />);

  const timer = screen.getByRole("timer", { name: "Tempo restante: 1:05" });
  const progress = timer.querySelector(".ui-timer-ring__progress");
  assert.ok(progress);
  assert.ok(Number(progress.getAttribute("stroke-dashoffset")) > 0);
  assert.equal(timer.getAttribute("aria-live"), "off");
  assert.equal(timer.querySelectorAll("button").length, 0);

  rerender(<TimerRing remainingMs={150_000} totalMs={120_000} />);
  assert.equal(screen.getByRole("timer", { name: "Tempo restante: 2:30" })
    .querySelector(".ui-timer-ring__progress")?.getAttribute("stroke-dashoffset"), "0");

  rerender(<TimerRing remainingMs={0} totalMs={120_000} />);
  assert.ok(screen.getByRole("timer", { name: "Tempo restante: 0:00" }).classList.contains("ui-timer-ring--expired"));
});
