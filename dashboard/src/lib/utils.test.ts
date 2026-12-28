import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeOrigin } from "./utils";

afterEach(() => vi.unstubAllGlobals());

describe("normalizeOrigin", () => {
  it.each([
    ["example.com", "https://example.com"],
    ["https://example.com/pricing", "https://example.com"],
    ["http://localhost:5173", "http://localhost:5173"],
    ["http://[::1]:3000", "http://[::1]:3000"],
    ["bücher.de", "https://xn--bcher-kva.de"],
  ])("turns %s into %s", (input, expected) => {
    expect(normalizeOrigin(input)).toBe(expected);
  });

  it.each(["", "not a domain", "ftp://example.com", "example..com"])("rejects %j", (input) => {
    expect(normalizeOrigin(input)).toBeNull();
  });

  it("rejects a host the browser percent-encoded", () => {
    vi.stubGlobal("URL", class {
      origin = "https://not%20a%20domain";
      protocol = "https:";
      hostname = "not%20a%20domain";
    });
    expect(normalizeOrigin("not a domain")).toBeNull();
  });
});
