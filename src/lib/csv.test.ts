import { describe, expect, it } from "vitest";
import { toCsvCell } from "./csv";

describe("toCsvCell", () => {
  it.each(["=", "+", "-", "@", "\t"])("prefixes a string starting with %j", (prefix) => {
    expect(toCsvCell(`${prefix}SUM(A1)`)).toBe(`'${prefix}SUM(A1)`);
  });

  it("prefixes and quotes a string starting with a carriage return", () => {
    expect(toCsvCell("\r=1+1")).toBe(`"'\r=1+1"`);
  });

  it("leaves negative numbers alone", () => {
    expect(toCsvCell(-5)).toBe("-5");
    expect(toCsvCell(-0.25)).toBe("-0.25");
  });

  it("prefixes a negative number stored as a string", () => {
    expect(toCsvCell("-5")).toBe("'-5");
  });

  it("leaves formula characters inside a value alone", () => {
    expect(toCsvCell("/pricing?a=1-2")).toBe("/pricing?a=1-2");
  });

  it.each([
    ["a,b", '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ["a\nb", '"a\nb"'],
    ["a\rb", '"a\rb"'],
    ["=1,2", `"'=1,2"`],
  ])("quotes %j", (value, expected) => {
    expect(toCsvCell(value)).toBe(expected);
  });

  it("writes dates as ISO 8601", () => {
    expect(toCsvCell(new Date("2026-12-20T12:00:00Z"))).toBe("2026-12-20T12:00:00.000Z");
  });

  it.each([null, undefined, ""])("writes %j as an empty cell", (value) => {
    expect(toCsvCell(value)).toBe("");
  });
});
