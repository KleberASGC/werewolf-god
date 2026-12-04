import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("harness de testes", () => {
  it("executa testes TypeScript registrados no script test", () => {
    assert.equal(typeof describe, "function");
  });
});
