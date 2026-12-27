import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { Tenant } from "../../generated/prisma";
import { prisma } from "../lib/prisma";
import { buildApp } from "../app";
import { isOriginAllowedForTenant } from "./track";
import { serverLogger } from "../lib/logging";
import { Writable } from "node:stream";

vi.mock("../lib/prisma", () => ({
  prisma: {
    $queryRaw: vi.fn(),
    tenant: { findUnique: vi.fn() },
    event: { create: vi.fn() },
    shareLink: { findUnique: vi.fn().mockResolvedValue(null) },
  },
}));

const DASHBOARD = "https://dashboard.test";
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";

// Stored with a trailing slash, the way older entries were saved.
const siteA: Tenant = {
  id: "csitea0000000000000000001",
  name: "Site A",
  apiKey: null,
  domains: ["https://site-a.test/"],
  createdAt: new Date(),
};

const pageview = {
  type: "pageview",
  tenantId: siteA.id,
  hostname: "site-a.test",
  path: "/",
};

describe("isOriginAllowedForTenant", () => {
  it("matches an exact origin", () => {
    expect(isOriginAllowedForTenant("https://a.test", ["https://a.test"])).toBe(true);
  });

  it("matches stored entries with a trailing slash or a page path", () => {
    expect(isOriginAllowedForTenant("https://a.test", ["https://a.test/"])).toBe(true);
    expect(isOriginAllowedForTenant("https://a.test", ["https://a.test/pricing?x=1"])).toBe(true);
  });

  it("rejects a different scheme, port, or subdomain", () => {
    const domains = ["https://a.test"];
    expect(isOriginAllowedForTenant("http://a.test", domains)).toBe(false);
    expect(isOriginAllowedForTenant("https://a.test:8443", domains)).toBe(false);
    expect(isOriginAllowedForTenant("https://www.a.test", domains)).toBe(false);
  });

  it("skips stored entries that aren't URLs instead of throwing", () => {
    expect(isOriginAllowedForTenant("https://a.test", ["not a url", "https://a.test"])).toBe(true);
    expect(isOriginAllowedForTenant("https://a.test", ["not a url"])).toBe(false);
  });

  it("allows nothing when the tenant has no domains", () => {
    expect(isOriginAllowedForTenant("https://a.test", [])).toBe(false);
  });
});

it("rejects a malformed dashboard origin at startup without echoing the value", () => {
  vi.stubEnv("FRONTEND_URL", "https://dashboard.test/private-path");
  try {
    expect(() => buildApp()).toThrow(/^FRONTEND_URL must be an HTTP or HTTPS origin$/);
  } finally {
    vi.unstubAllEnvs();
  }
});

describe("/api/track", () => {
  let app: FastifyInstance;
  let logs: string;

  beforeAll(async () => {
    process.env.FRONTEND_URL = DASHBOARD;
    process.env.COOKIE_SECRET = "test-cookie-secret";
    process.env.VISITOR_SALT = "test-visitor-salt";
    process.env.GITHUB_CLIENT_ID = "test-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
    process.env.BASE_URL = `${DASHBOARD}/backend`;
    app = buildApp({
      ...serverLogger,
      stream: new Writable({
        write(chunk: Buffer, _encoding, callback) {
          logs += chunk.toString();
          callback();
        },
      }),
    });
    app.get("/test-client-ip", (request) => ({ ip: request.ip }));
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    logs = "";
    vi.mocked(prisma.tenant.findUnique).mockReset().mockResolvedValue(siteA);
    vi.mocked(prisma.event.create).mockReset();
  });

  const track = (origin?: string) =>
    app.inject({
      method: "POST",
      url: "/api/track",
      headers: { "user-agent": CHROME_UA, ...(origin ? { origin } : {}) },
      payload: pageview,
    });

  it.each(["/analytics.js", "/docs.md"])("serves the public file %s", async (url) => {
    const res = await app.inject({ method: "GET", url });
    expect(res.statusCode).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it("starts OAuth with a secure state cookie and the dashboard callback", async () => {
    const response = await app.inject("/login/github");
    expect(response.statusCode).toBe(302);
    const location = new URL(String(response.headers.location));
    expect(location.searchParams.get("redirect_uri")).toBe(`${DASHBOARD}/backend/login/github/callback`);

    const cookies = [response.headers["set-cookie"]].flat();
    const stateCookie = cookies.find((header) => header?.startsWith("oauth2-redirect-state="));
    expect(stateCookie).toContain("Path=/");
    expect(stateCookie).toContain("HttpOnly");
    expect(stateCookie).toContain("Secure");
    expect(stateCookie).toContain("SameSite=Lax");
  });

  it.each([
    ["127.0.0.1", "198.51.100.20"],
    ["203.0.113.10", "203.0.113.10"],
  ])("resolves the client IP for peer %s", async (remoteAddress, expectedIp) => {
    const res = await app.inject({
      url: "/test-client-ip",
      remoteAddress,
      headers: { "x-forwarded-for": "198.51.100.10, 198.51.100.20" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ip: expectedIp });
  });

  describe("origin check", () => {
    it("stores events sent from one of the tenant's own domains", async () => {
      const res = await track("https://site-a.test");
      expect(res.statusCode).toBe(201);
      expect(prisma.event.create).toHaveBeenCalledOnce();
    });

    it("rejects another site's domain and says how to fix it", async () => {
      // site-b.test may be registered on some other tenant. That must not
      // let it send events into site A.
      const res = await track("https://site-b.test");
      expect(res.statusCode).toBe(403);
      expect(res.json().message).toBe(
        "https://site-b.test isn't an allowed domain for this site. Add it in Telemetry settings.",
      );
      expect(prisma.event.create).not.toHaveBeenCalled();
    });

    it("accepts server-side requests that send no Origin", async () => {
      const res = await track();
      expect(res.statusCode).toBe(201);
    });

    it("applies a newly added domain on the very next request", async () => {
      expect((await track("https://new.test")).statusCode).toBe(403);
      vi.mocked(prisma.tenant.findUnique).mockResolvedValueOnce({
        ...siteA,
        domains: [...siteA.domains, "https://new.test"],
      });
      expect((await track("https://new.test")).statusCode).toBe(201);
    });
  });

  it("stores truncated fields and rejects a tracking body over 16 KiB", async () => {
    const payload = { ...pageview, path: `/${"a".repeat(2200)}`, padding: "" };
    payload.padding = "a".repeat(16 * 1024 - Buffer.byteLength(JSON.stringify(payload)));
    const send = () => app.inject({
      method: "POST",
      url: "/api/track",
      headers: { "user-agent": CHROME_UA },
      payload,
    });

    expect((await send()).statusCode).toBe(201);
    expect(prisma.event.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ path: payload.path.slice(0, 2048) }),
    });
    payload.padding += "a";
    expect((await send()).statusCode).toBe(413);
    expect(prisma.event.create).toHaveBeenCalledOnce();
  });

  it("rejects bodies over the 64 KiB API limit", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/tenants",
      payload: { name: "a".repeat(64 * 1024) },
    });
    expect(response.statusCode).toBe(413);
  });

  it("counts invalid JSON toward the tracking limit before parsing", async () => {
    const send = (payload: string) => app.inject({
      method: "POST",
      url: "/api/track",
      remoteAddress: "192.0.2.10",
      headers: { "user-agent": CHROME_UA, "content-type": "application/json" },
      payload,
    });

    for (let count = 0; count < 30; count++) {
      expect((await send("{")).statusCode).toBe(400);
    }
    expect((await send(JSON.stringify(pageview))).statusCode).toBe(429);
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
    expect(prisma.event.create).not.toHaveBeenCalled();
  });

  it("shares the public view budget across metadata and stats for each IP", async () => {
    const url = "/api/shared/test-token";
    const remoteAddress = "192.0.2.11";
    for (let count = 0; count < 300; count++) {
      expect((await app.inject({ url, remoteAddress })).statusCode).toBe(404);
    }
    expect((await app.inject({ url: `${url}/stats/summary`, remoteAddress })).statusCode).toBe(429);
    expect((await app.inject({ url, remoteAddress: "192.0.2.12" })).statusCode).toBe(404);
  });

  describe("CORS", () => {
    const preflight = (url: string, origin: string) =>
      app.inject({
        method: "OPTIONS",
        url,
        headers: {
          origin,
          "access-control-request-method": "POST",
          "access-control-request-headers": "content-type",
        },
      });

    it("lets any origin preflight /api/track, without credentials", async () => {
      const res = await preflight("/api/track", "https://anywhere.test");
      expect(res.statusCode).toBe(204);
      expect(res.headers["access-control-allow-origin"]).toBe("https://anywhere.test");
      expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
    });

    it("keeps credentialed dashboard routes limited to the dashboard origin", async () => {
      const fromSite = await preflight("/api/tenants", "https://site-a.test");
      expect(fromSite.headers["access-control-allow-origin"]).not.toBe("https://site-a.test");

      const fromDashboard = await preflight("/api/tenants", DASHBOARD);
      expect(fromDashboard.headers["access-control-allow-origin"]).toBe(DASHBOARD);
      expect(fromDashboard.headers["access-control-allow-credentials"]).toBe("true");
    });
  });

  it("distinguishes tracking outcomes without recording request data", async () => {
    await track("https://site-a.test");
    await track("https://private-origin.test");
    vi.mocked(prisma.tenant.findUnique).mockResolvedValueOnce({
      ...siteA,
      apiKey: "stored-secret",
    });
    await track();
    const bot = await app.inject({
      method: "POST",
      url: "/api/track?sample=private-query",
      remoteAddress: "203.0.113.8",
      headers: { "user-agent": "example-bot" },
      payload: { ...pageview, apiKey: "submitted-secret" },
    });
    expect(bot.statusCode).toBe(403);
    vi.mocked(prisma.event.create).mockRejectedValueOnce(
      Object.assign(new Error("private-db-error"), { code: "P1001" }),
    );
    expect((await track()).statusCode).toBe(500);
    for (const outcome of ["accepted", "origin_not_allowed", "invalid_api_key", "bot_filtered", "ingestion_failed"]) {
      expect(logs).toContain(`"outcome":"${outcome}"`);
    }
    expect(logs).toContain('"code":"P1001"');
    expect(logs).not.toMatch(/private-origin|stored-secret|submitted-secret|private-db-error|private-query|203\.0\.113\.8/);
  });

  it("records route templates for shared links and misses", async () => {
    await app.inject("/login/github/callback?code=private-oauth-code&state=private-state");
    await app.inject("/api/shared/private-share-token");
    await app.inject("/private-unknown-path");

    expect(logs).toContain('"route":"/login/github/callback"');
    expect(logs).toContain('"route":"/api/shared/:token"');
    expect(logs).toContain('"route":"unmatched"');
    expect(logs).not.toContain("private-");
  });

  it("reports database availability separately from process liveness", async () => {
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([{ "?column?": 1 }])
      .mockRejectedValueOnce(new Error("private-db-error"));
    expect((await app.inject("/ready")).statusCode).toBe(200);
    expect((await app.inject("/ready")).statusCode).toBe(503);
    expect((await app.inject("/health")).statusCode).toBe(200);
    expect(logs).not.toContain("private-db-error");
  });
});
