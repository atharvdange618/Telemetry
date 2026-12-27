// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { formatSharePeriod, getShareUrl } from "./share-links";

const local = (date: string) => new Date(date).toISOString();

describe("getShareUrl", () => {
  it("builds a URL with only the token", () => {
    expect(getShareUrl("abc")).toBe(`${window.location.origin}/shared/abc`);
  });
});

describe("formatSharePeriod", () => {
  it.each([
    ["24h", "Last 24 hours"],
    ["7d", "Last 7 days"],
    ["30d", "Last 30 days"],
    ["90d", "Last 90 days"],
  ])("labels %s", (period, label) => {
    expect(formatSharePeriod({ period })).toBe(label);
  });

  it("defaults a missing period to 24 hours", () => {
    expect(formatSharePeriod({})).toBe("Last 24 hours");
  });

  it("prefers a custom range over the period", () => {
    const label = formatSharePeriod({
      period: "7d",
      startDate: local("2026-12-01T00:00:00"),
      endDate: local("2026-12-07T23:59:59"),
    });
    expect(label).toMatch(/^Dec 1\s*–\s*7, 2026$/);
  });

  it("ignores a half-set custom range", () => {
    expect(formatSharePeriod({ period: "7d", startDate: local("2026-12-01T00:00:00") })).toBe("Last 7 days");
  });

  it("still labels a reversed custom range", () => {
    expect(
      formatSharePeriod({
        startDate: local("2026-12-07T00:00:00"),
        endDate: local("2026-12-01T00:00:00"),
      }),
    ).toBe("Dec 7, 2026 - Dec 1, 2026");
  });
});
