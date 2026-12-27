import { describe, expect, it } from "vitest";
import { createEventSchema, funnelBodySchema, shareLinkBodySchema, statsQuerySchema, tenantBodySchema } from "./schemas";

const tenantId = "csitea0000000000000000001";
const pageview = { type: "pageview", tenantId, hostname: "site.test", path: "/" };

describe("statsQuerySchema tz", () => {
  it("accepts IANA timezones and leaves tz optional", () => {
    expect(statsQuerySchema.parse({ tenantId, tz: "Asia/Kolkata" }).tz).toBe("Asia/Kolkata");
    expect(statsQuerySchema.parse({ tenantId }).tz).toBeUndefined();
  });

  it("rejects names that aren't timezones", () => {
    expect(statsQuerySchema.safeParse({ tenantId, tz: "Mars/Olympus" }).success).toBe(false);
  });
});

const parseDomains = (domains: string[]) =>
  tenantBodySchema.parse({ name: "My site", domains }).domains;

describe("tenantBodySchema domains", () => {
  it("stores bare origins, whatever form the URL arrives in", () => {
    expect(
      parseDomains([
        "https://site.com/",
        "https://Site.com/pricing?ref=x",
        "https://site.com:443",
        "http://localhost:3000/",
      ]),
    ).toEqual(["https://site.com", "http://localhost:3000"]);
  });

  it("removes duplicates that only differed in form", () => {
    expect(parseDomains(["https://a.com", "https://a.com/"])).toEqual(["https://a.com"]);
  });

  it("rejects anything that isn't an http(s) URL", () => {
    for (const bad of ["javascript:alert(1)", "ftp://a.com", "example.com", "not a url"]) {
      expect(tenantBodySchema.safeParse({ name: "My site", domains: [bad] }).success).toBe(false);
    }
  });

  it("leaves domains undefined when they aren't sent", () => {
    expect(tenantBodySchema.parse({ name: "My site" }).domains).toBeUndefined();
  });

  it("caps the site name and number of domains", () => {
    const site = { name: "a".repeat(100), domains: Array.from({ length: 20 }, (_, index) => `https://site${index}.test`) };
    expect(tenantBodySchema.safeParse(site).success).toBe(true);
    expect(tenantBodySchema.safeParse({ ...site, name: "a".repeat(101) }).success).toBe(false);
    expect(tenantBodySchema.safeParse({ ...site, domains: [...site.domains, "https://extra.test"] }).success).toBe(false);
  });
});

describe("tracking field limits", () => {
  it("clips long paths on a UTF-8 character boundary and truncates campaigns", () => {
    const path = `/${"🙂".repeat(600)}`;
    const result = createEventSchema.parse({ ...pageview, path, utmCampaign: "c".repeat(257) });
    expect(result).toMatchObject({ path: `/${"🙂".repeat(511)}`, utmCampaign: "c".repeat(256) });
  });

  it.each([
    ["hostname", 253],
    ["browser", 64],
    ["browserVersion", 64],
    ["os", 64],
    ["osVersion", 64],
    ["sessionId", 64],
    ["language", 35],
    ["apiKey", 128],
  ])("caps %s at %i characters", (field, max) => {
    expect(createEventSchema.safeParse({ ...pageview, [field]: "a".repeat(max) }).success).toBe(true);
    expect(createEventSchema.safeParse({ ...pageview, [field]: "a".repeat(max + 1) }).success).toBe(false);
  });

  it("accepts flat goal properties and enforces both limits", () => {
    const goal = { type: "goal", tenantId, goalName: "a".repeat(200) };
    expect(createEventSchema.safeParse({ ...goal, properties: { label: "pro", seats: 2, trial: true, coupon: null } }).success).toBe(true);
    expect(createEventSchema.safeParse({ ...goal, goalName: "a".repeat(201) }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...goal, properties: { plan: { name: "pro" } } }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...goal, properties: Object.fromEntries(Array.from({ length: 21 }, (_, index) => [index, true])) }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...goal, properties: { label: "é".repeat(1020) } }).success).toBe(false);
  });

  it("accepts HTTP outbound URLs and clips long ones", () => {
    const outbound = { type: "outbound", tenantId, domain: "site.test" };
    const url = `http://site.test/${"a".repeat(3000)}`;
    expect(createEventSchema.parse({ ...outbound, url })).toMatchObject({ url: url.slice(0, 2048) });
    expect(createEventSchema.safeParse({ ...outbound, url: "ftp://site.test/file" }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...outbound, url, domain: "a".repeat(254) }).success).toBe(false);
  });

  it("bounds screen dimensions and timings", () => {
    expect(createEventSchema.safeParse({ ...pageview, screenWidth: 32_768 }).success).toBe(true);
    expect(createEventSchema.safeParse({ ...pageview, screenHeight: 32_769 }).success).toBe(false);
    const performance = { type: "performance", tenantId };
    expect(createEventSchema.safeParse({ ...performance, inp: null, cls: 0, lcp: 3_600_000 }).success).toBe(true);
    expect(createEventSchema.safeParse({ ...performance, lcp: -1 }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...performance, cls: 101 }).success).toBe(false);
  });
});

it("caps report filters and funnel input before querying", () => {
  expect(statsQuerySchema.safeParse({ tenantId, browser: "a".repeat(65) }).success).toBe(false);
  expect(shareLinkBodySchema.safeParse({ tenantId, config: { segments: { os: "a".repeat(65) } } }).success).toBe(false);
  expect(funnelBodySchema.safeParse({ tenantId, steps: ["/", "/".repeat(2049)] }).success).toBe(false);
});
