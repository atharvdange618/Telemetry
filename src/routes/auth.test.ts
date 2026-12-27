import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app";

vi.mock("../lib/prisma", () => ({ prisma: {} }));
vi.mock("@fastify/oauth2", async () => {
  const { default: plugin } = await import("fastify-plugin");
  const oauth = plugin(async (app) => {
    app.decorate("githubOAuth", {
      getAccessTokenFromAuthorizationCodeFlow: async () => ({ token: { access_token: "test-token" } }),
    });
  });
  return { default: oauth };
});

describe("Authentication routes", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.FRONTEND_URL = "https://dashboard.test";
    process.env.COOKIE_SECRET = "test-cookie-secret";
    process.env.VISITOR_SALT = "test-visitor-salt";
    process.env.GITHUB_CLIENT_ID = "test-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
    process.env.BASE_URL = "http://localhost:3000";
    process.env.GITHUB_URL = "https://github-api.test";
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });
  afterEach(() => vi.unstubAllGlobals());

  // Browsers only replace a cookie when the new one carries the same
  // attributes. Without SameSite=None the clearing cookie defaults to Lax,
  // and a cross-site dashboard's logout request would leave the session alive.
  it("clears the session cookie with the attributes it was set with", async () => {
    const res = await app.inject({ method: "GET", url: "/logout" });

    expect(res.statusCode).toBe(200);
    const header = String(res.headers["set-cookie"]);
    expect(header).toMatch(/^userId=;/);
    expect(header).toMatch(/Path=\//);
    expect(header).toMatch(/SameSite=None/);
    expect(header).toMatch(/Secure/);
    expect(header).toMatch(/HttpOnly/);
  });

  it.each(["/user", "/user/emails"])("handles upstream errors from %s before parsing the response", async (path) => {
    const fetchMock = vi.fn(async (input: string) => {
      if (input.endsWith(path)) return new Response("upstream failure", { status: 503 });
      return Response.json({ id: 1, login: "tester", name: null, avatar_url: "https://github-api.test/avatar" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await app.inject("/login/github/callback");

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe("https://dashboard.test/");
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(fetchMock).toHaveBeenLastCalledWith(`https://github-api.test${path}`, expect.any(Object));
  });
});
