import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { Writable } from "node:stream";
import { buildApp } from "../app";
import { registerErrorAlerts } from "../lib/error-alert";
import { serverLogger } from "../lib/logging";
import { readFileSync } from "node:fs";
import path from "node:path";
import { clientErrorRoutes, clientErrorSchema } from "../lib/schemas";

vi.mock("../lib/prisma", () => ({ prisma: {} }));

const DASHBOARD = "https://dashboard.test";
const report = { name: "TypeError", route: "/shared/:token", frames: ["/assets/index-Ab_1-x.js:12:345"] };

describe("clientErrorSchema", () => {
  it("accepts an error name, a route template and asset frames", () => {
    expect(clientErrorSchema.parse(report)).toEqual(report);
    expect(clientErrorSchema.safeParse({ ...report, frames: [] }).success).toBe(true);
  });

  it("accepts the same route templates the dashboard sends", () => {
    const source = readFileSync(path.join(__dirname, "../../dashboard/src/lib/report-error.ts"), "utf8");
    const list = /ROUTE_TEMPLATES = \[([\s\S]*?)\]/.exec(source)?.[1] ?? "";
    expect([...list.matchAll(/"([^"]+)"/g)].map(([, template]) => template)).toEqual([...clientErrorRoutes]);
  });

  it.each([
    ["a share token", { route: "/shared/private-token" }],
    ["a query string", { route: "/sites?period=7d" }],
    ["a message as the name", { name: "Cannot read private" }],
    ["a long name", { name: "E".repeat(65) }],
    ["a page URL frame", { frames: ["/shared/private-token:1:2"] }],
    ["a frame with a query", { frames: ["/assets/index.js?token=1:1:2"] }],
    ["a foreign frame", { frames: ["https://evil.test/assets/index.js:1:2"] }],
    ["too many frames", { frames: Array.from({ length: 11 }, () => "/assets/index.js:1:2") }],
    ["an extra message field", { message: "private" }],
  ])("rejects %s", (_label, change) => {
    expect(clientErrorSchema.safeParse({ ...report, ...change }).success).toBe(false);
  });
});

describe("POST /api/client-errors", () => {
  let app: FastifyInstance;
  let logs = "";
  let ip = 0;
  const fetchMock = vi.fn<typeof fetch>();

  beforeAll(async () => {
    vi.stubEnv("FRONTEND_URL", DASHBOARD);
    vi.stubEnv("COOKIE_SECRET", "test-cookie-secret");
    vi.stubEnv("VISITOR_SALT", "test-visitor-salt");
    vi.stubEnv("GITHUB_CLIENT_ID", "test-client-id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "test-client-secret");
    vi.stubEnv("BASE_URL", `${DASHBOARD}/backend`);
    vi.stubEnv("ALERT_WEBHOOK_URL", "https://discord.test/hook");
    vi.stubGlobal("fetch", fetchMock);
    app = buildApp({
      ...serverLogger,
      stream: new Writable({
        write(chunk: Buffer, _encoding, callback) {
          logs += chunk.toString();
          callback();
        },
      }),
    });
    registerErrorAlerts(app);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    logs = "";
    ip++;
    fetchMock.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  });

  const send = (payload: object, origin: string | null = DASHBOARD) =>
    app.inject({
      method: "POST",
      url: "/api/client-errors",
      remoteAddress: `203.0.113.${ip}`,
      headers: origin ? { origin } : {},
      payload,
    });

  it("logs and forwards a report from the dashboard", async () => {
    expect((await send(report)).statusCode).toBe(204);
    expect(logs).toContain("Dashboard error reported");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][1]?.body)).toContain("/shared/:token");
  });

  it.each([null, "https://evil.test"])("rejects origin %s", async (origin) => {
    expect((await send(report, origin)).statusCode).toBe(403);
    expect(logs).not.toContain("Dashboard error reported");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid report", async () => {
    expect((await send({ ...report, route: "/shared/private-token" })).statusCode).toBe(400);
    expect(logs).not.toContain("private-token");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a body over 4 KB", async () => {
    expect((await send({ ...report, name: "E".repeat(4 * 1024) })).statusCode).toBe(413);
  });

  it("limits each IP to 10 reports a minute, counting invalid ones", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await send({})).statusCode).toBe(400);
    }
    expect((await send(report)).statusCode).toBe(429);
    ip++;
    expect((await send(report)).statusCode).toBe(204);
  });
});
