import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { JSDOM } from "jsdom";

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

const { cleanup, render, screen } = await import("@testing-library/react");
const { SlideTransition } = await import("./slide-transition");

afterEach(cleanup);

it("renders the active slide without animation when disabled for tests", () => {
  const { container, rerender } = render(
    <SlideTransition direction="forward" disableAnimation slideKey="first">
      <p>Primeiro slide</p>
    </SlideTransition>,
  );

  assert.equal(container.firstElementChild?.getAttribute("data-motion-enabled"), "false");
  assert.ok(screen.getByText("Primeiro slide"));

  rerender(
    <SlideTransition direction="backward" disableAnimation slideKey="second">
      <p>Segundo slide</p>
    </SlideTransition>,
  );
  assert.ok(screen.getByText("Segundo slide"));
});
