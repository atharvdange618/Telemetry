import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { Writable } from "node:stream";
import { buildApp } from "../app";
import { prisma } from "./prisma";
import { serverLogger } from "./logging";
import { createErrorAlerts, registerErrorAlerts } from "./error-alert";

vi.mock("./prisma", () => ({
  prisma: {
    $queryRaw: vi.fn(),
    shareLink: { findUnique: vi.fn() },
  },
}));

const WEBHOOK = "https://discord.test/hook";
const MINUTE = 60_000;

let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

function sentContents(): string[] {
  return fetchMock.mock.calls.map(([, init]) => (JSON.parse(String(init?.body)) as { content: string }).content);
}

beforeEach(() => {
  fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-28T00:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("createErrorAlerts", () => {
  const alerts = () => createErrorAlerts(WEBHOOK, Fastify().log);

  it("posts the route, error name and code without the message", async () => {
    const error = Object.assign(new TypeError("private-message"), { code: "P1001" });
    await alerts().serverError("/api/tenants", error);

    expect(fetchMock.mock.calls[0][0]).toBe(WEBHOOK);
    expect(sentContents()).toEqual(["API error on `/api/tenants`: TypeError (code: P1001)"]);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ allowed_mentions: { parse: [] } });
  });

  it("sends one alert per route every 15 minutes", async () => {
    const { serverError } = alerts();
    await Promise.all([serverError("/a", new Error()), serverError("/a", new Error())]);
    await serverError("/b", new Error());
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(15 * MINUTE - 1);
    await serverError("/a", new Error());
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(1);
    await serverError("/a", new Error());
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("posts dashboard errors with their frames and throttles them separately", async () => {
    const { serverError, clientError } = alerts();
    const report = { name: "RangeError", route: "/sites", frames: ["/assets/index-abc.js:1:2"] };
    await serverError("/sites", new Error());
    await clientError(report);
    await clientError(report);

    expect(sentContents()).toHaveLength(2);
    expect(sentContents()[1]).toBe("Dashboard error on `/sites`: RangeError\n```\n/assets/index-abc.js:1:2\n```");
  });

  it("logs a failed delivery without throwing", async () => {
    const log = Fastify().log;
    const errorLog = vi.spyOn(log, "error");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

    await expect(createErrorAlerts(WEBHOOK, log).serverError("/a", new Error())).resolves.toBeUndefined();
    expect(errorLog).toHaveBeenCalledWith({ err: expect.any(Error) }, "Failed to send error alert");
  });
});

describe("registerErrorAlerts", () => {
  let app: FastifyInstance;
  let logs: string;

  async function start(webhook: string): Promise<void> {
    vi.stubEnv("FRONTEND_URL", "https://dashboard.test");
    vi.stubEnv("COOKIE_SECRET", "test-cookie-secret");
    vi.stubEnv("VISITOR_SALT", "test-visitor-salt");
    vi.stubEnv("GITHUB_CLIENT_ID", "test-client-id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "test-client-secret");
    vi.stubEnv("BASE_URL", "https://dashboard.test/backend");
    vi.stubEnv("ALERT_WEBHOOK_URL", webhook);
    logs = "";
    app = buildApp({
      ...serverLogger,
      stream: new Writable({
        write(chunk: Buffer, _encoding, callback) {
          logs += chunk.toString();
          callback();
        },
      }),
    });
    app.get("/boom", async () => {
      throw new RangeError("private-boom");
    });
    app.get("/health/ingestion-alerts", async (_request, reply) => reply.code(503).send({}));
    registerErrorAlerts(app);
    await app.ready();
  }

  afterEach(async () => {
    await app.close();
  });

  it("alerts on a handled 500 with the route template and no request data", async () => {
    await start(WEBHOOK);
    vi.mocked(prisma.shareLink.findUnique).mockRejectedValueOnce(
      Object.assign(new Error("private-db"), { code: "P1001" }),
    );
    const res = await app.inject({
      url: "/api/shared/private-token?period=private-query",
      headers: { cookie: "private=cookie" },
    });

    expect(res.statusCode).toBe(500);
    expect(sentContents()).toEqual(["API error on `/api/shared/:token`: Error (code: P1001)"]);
  });

  it("logs and alerts on an uncaught error", async () => {
    await start(WEBHOOK);
    expect((await app.inject("/boom")).statusCode).toBe(500);

    expect(sentContents()).toEqual(["API error on `/boom`: RangeError (code: none)"]);
    expect(logs).toContain("Unhandled request error");
    expect(logs).toContain('"type":"RangeError"');
    expect(logs).not.toContain("private-boom");
  });

  it("alerts when the readiness check fails", async () => {
    await start(WEBHOOK);
    vi.mocked(prisma.$queryRaw).mockRejectedValueOnce(Object.assign(new Error("down"), { code: "P1001" }));
    expect((await app.inject("/ready")).statusCode).toBe(503);
    expect(sentContents()).toEqual(["API error on `/ready`: Error (code: P1001)"]);
  });

  it("ignores 4xx responses and the ingestion monitor's 503", async () => {
    await start(WEBHOOK);
    await app.inject("/missing");
    await app.inject({ method: "POST", url: "/api/track", payload: {} });
    await app.inject("/health/ingestion-alerts");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(logs).not.toContain("Unhandled request error");
  });

  it("stays off without a webhook", async () => {
    await start("");
    expect((await app.inject("/boom")).statusCode).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
