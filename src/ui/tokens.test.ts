import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { applyThemeColor, THEME_COLORS, type ThemeName } from "./theme-color";

const tokensCss = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "tokens.css"), "utf8");

type Scope = Record<string, string>;

function parseScopes(css: string): Record<string, Scope> {
  const scopes: Record<string, Scope> = {};
  const blockPattern = /\[data-theme="([a-z]+)"\]\s*\{([^}]*)\}/g;
  for (const match of css.matchAll(blockPattern)) {
    const [, theme, body] = match;
    const tokens: Scope = {};
    for (const decl of body.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
      tokens[decl[1]] = decl[2];
    }
    scopes[theme] = tokens;
  }
  return scopes;
}

function channelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  const r = channelToLinear((value >> 16) & 0xff);
  const g = channelToLinear((value >> 8) & 0xff);
  const b = channelToLinear(value & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const scopes = parseScopes(tokensCss);

const TEXT_ON_BACKGROUNDS = [
  ["text", "bg"],
  ["text", "surface"],
  ["text", "surface-raised"],
  ["text-muted", "bg"],
  ["text-muted", "surface"],
  ["text-muted", "surface-raised"],
  ["info", "bg"],
  ["info", "surface"],
  ["success", "bg"],
  ["success", "surface"],
  ["warning", "bg"],
  ["warning", "surface"],
  ["danger", "bg"],
  ["danger", "surface"],
  ["accent-ink", "accent"],
] as const;

describe("tokens.css contrast (WCAG AA, ≥ 4.5:1)", () => {
  it("defines the three themes", () => {
    assert.deepEqual(Object.keys(scopes).sort(), ["day", "dusk", "night"]);
  });

  for (const theme of ["dusk", "night", "day"]) {
    for (const [foreground, background] of TEXT_ON_BACKGROUNDS) {
      it(`${theme}: --${foreground} on --${background} ≥ 4.5:1`, () => {
        const scope = scopes[theme];
        const ratio = contrastRatio(scope[foreground], scope[background]);
        assert.ok(
          ratio >= 4.5,
          `${theme} --${foreground} (${scope[foreground]}) on --${background} (${scope[background]}) = ${ratio.toFixed(2)}:1`,
        );
      });
    }
  }
});

describe("theme-color", () => {
  for (const theme of ["dusk", "night", "day"] as const satisfies readonly ThemeName[]) {
    it(`${theme}: usa a cor de fundo definida nos tokens`, () => {
      assert.equal(THEME_COLORS[theme].toLowerCase(), scopes[theme].bg.toLowerCase());
    });
  }

  it("atualiza a meta tag para o tema ativo", () => {
    const meta = { content: "" };
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { querySelector: () => meta },
    });

    try {
      applyThemeColor("night");
      assert.equal(meta.content, THEME_COLORS.night);
    } finally {
      if (previousDocument) {
        Object.defineProperty(globalThis, "document", previousDocument);
      } else {
        Reflect.deleteProperty(globalThis, "document");
      }
    }
  });
});

describe("component styles", () => {
  const uiDir = dirname(fileURLToPath(import.meta.url));
  const componentCss = ["primitives", "choice-grid", "feedback-components", "progress-components"].map(
    (name) => ({ name, css: readFileSync(join(uiDir, `${name}.css`), "utf8") }),
  );

  for (const { name, css } of componentCss) {
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = rule[1].trim().replace(/\s+/g, " ");
      const foreground = rule[2].match(/(?:^|[\s;])color:\s*var\(--([a-z-]+)\)/)?.[1];
      const background = rule[2].match(/background(?:-color)?:\s*var\(--([a-z-]+)\)/)?.[1];
      if (!foreground || !background) continue;

      for (const theme of ["dusk", "night", "day"]) {
        it(`${name}.css ${theme}: ${selector} (--${foreground} on --${background}) ≥ 4.5:1`, () => {
          const ratio = contrastRatio(scopes[theme][foreground], scopes[theme][background]);
          assert.ok(ratio >= 4.5, `${ratio.toFixed(2)}:1`);
        });
      }
    }
  }

  it("reset.css não ganha de classes de componentes (especificidade zero via :where)", () => {
    const resetCss = readFileSync(join(uiDir, "reset.css"), "utf8");
    const selectors = [...resetCss.matchAll(/([^{}]+)\{/g)].map((match) => match[1].trim());
    const elementResets = selectors.filter((selector) => /\b(button|input|select|textarea|h1)\b/.test(selector));

    assert.ok(elementResets.length > 0);
    for (const selector of elementResets) {
      assert.match(selector, /^:where\(\[data-theme\]\) :where\(/, selector);
    }
  });
});
