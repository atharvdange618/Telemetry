/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { unwrapEval } from "./unwrap-eval";

describe("unwrapEval", () => {
  it("inlines webpack eval modules", () => {
    const source = 'module.exports = "map";\n//# sourceURL=webpack://map?';
    const wrapped = `(function (module) {\neval(${JSON.stringify(source)});\n})`;
    expect(unwrapEval(wrapped)).toBe('(function (module) {\nmodule.exports = "map";\n\n})');
  });

  it("removes every eval from the map library", () => {
    const require = createRequire(import.meta.url);
    const code = readFileSync(require.resolve("@react-jvectormap/core"), "utf8");
    expect(code).toMatch(/^eval\(/m);
    expect(unwrapEval(code)).not.toMatch(/^eval\(/m);
  });
});
