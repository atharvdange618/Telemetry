import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app";

vi.mock("./lib/prisma", () => ({ prisma: {} }));

describe("security headers", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.FRONTEND_URL = "https://dashboard.test";
    process.env.COOKIE_SECRET = "test-cookie-secret";
    process.env.VISITOR_SALT = "test-visitor-salt";
    process.env.GITHUB_CLIENT_ID = "test-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
    process.env.BASE_URL = "https://dashboard.test/backend";
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(["/health", "/me", "/missing", "/analytics.js", "/docs.md"])("are sent with %s", async (url) => {
    const { headers } = await app.inject(url);

    expect(headers["strict-transport-security"]).toBe("max-age=31536000");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["content-security-policy"]).toBe("default-src 'none'; frame-ancestors 'none'");
  });
});
