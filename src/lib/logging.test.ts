import { describe, expect, it } from "vitest";
import path from "path";
import { serverLogger } from "./logging";

const serialize = serverLogger.serializers.err;
const file = path.join(process.cwd(), "dist", "routes", "stats.js");

function errorWith(message: string, frames: string[]): Error {
  const error = new TypeError(message);
  error.stack = [`TypeError: ${message}`, ...frames].join("\n");
  return error;
}

describe("error log serializer", () => {
  it("keeps the error name, code and frame locations without the message", () => {
    const error = Object.assign(errorWith("private-message", [
      `    at handler (${file}:42:7)`,
      `    at ${file}:10:3`,
      "    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)",
    ]), { code: "P1001" });

    expect(serialize(error)).toEqual({
      type: "TypeError",
      message: "",
      stack: [
        "dist/routes/stats.js:42:7",
        "dist/routes/stats.js:10:3",
        "node:internal/process/task_queues:105:5",
      ].join("\n"),
      code: "P1001",
    });
  });

  it("reads frames from a real error", () => {
    const { stack } = serialize(new Error("boom"));
    expect(stack.split("\n")[0]).toMatch(/^src\/lib\/logging\.test\.ts:\d+:\d+$/);
  });

  it("ignores frames written inside a multiline message", () => {
    const error = errorWith(`failed\n    at x (/private-token.js:1:1)`, [`    at handler (${file}:1:2)`]);
    expect(serialize(error).stack).toBe("dist/routes/stats.js:1:2");
  });

  it("drops the stack when the message changed after it was created", () => {
    const error = errorWith("first\n    at x (/private-token.js:1:1)", []);
    error.message = "second";
    expect(serialize(error).stack).toBe("");
  });

  it("skips frames that are not file locations", () => {
    const error = errorWith("x", [
      "    at new Promise (<anonymous>)",
      "    at eval (eval at handler (https://site.test/private?token=1:1:1))",
      `    at handler (${file}:5:6)`,
    ]);
    expect(serialize(error).stack).toBe("dist/routes/stats.js:5:6");
  });

  it("caps the number of frames", () => {
    const error = errorWith("x", Array.from({ length: 30 }, (_, i) => `    at f (${file}:${i + 1}:1)`));
    expect(serialize(error).stack.split("\n")).toHaveLength(10);
  });

  it("falls back to Error for an unsafe name and drops unknown codes", () => {
    const error = Object.assign(new Error("x"), { name: "private value", code: "private-code" });
    const details = serialize(error);
    expect(details.type).toBe("Error");
    expect(details.code).toBeUndefined();
  });

  it.each([null, undefined, "private", 42])("handles a thrown %s", (value) => {
    expect(serialize(value)).toEqual({ type: "Error", message: "", stack: "" });
  });
});
