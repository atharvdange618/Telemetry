import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app";
import { prisma } from "../lib/prisma";

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn().mockResolvedValue({ id: "user-1" }) },
    account: { findUnique: vi.fn().mockResolvedValue({ id: "account-1" }) },
    tenantUser: { count: vi.fn(), findUnique: vi.fn().mockResolvedValue({ role: "ADMIN" }) },
    tenant: { create: vi.fn() },
    shareLink: { count: vi.fn(), create: vi.fn() },
    $transaction: vi.fn().mockResolvedValue({ id: "site-1" }),
  },
}));
vi.mock("@fastify/oauth2", async () => {
  const { default: plugin } = await import("fastify-plugin");
  const oauth = plugin(async (app) => {
    app.decorate("githubOAuth", {
      getAccessTokenFromAuthorizationCodeFlow: async () => ({
        token: {
          access_token: "test-token",
          token_type: "Bearer" as const,
          expires_in: 3600,
          expires_at: new Date("2027-01-01T00:00:00Z"),
        },
        expired: () => false,
        refresh: vi.fn(),
        revoke: vi.fn(),
        revokeAll: vi.fn(),
      }),
      getNewAccessTokenUsingRefreshToken: vi.fn(),
      generateAuthorizationUri: vi.fn(),
      revokeToken: vi.fn(),
      revokeAllToken: vi.fn(),
      userinfo: vi.fn(),
    });
  });
  return { default: oauth };
});

describe.each([
  { frontend: "https://dashboard.test", secure: true },
  { frontend: "http://localhost:5173", secure: false },
])("Authentication routes at $frontend", ({ frontend, secure }) => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.FRONTEND_URL = frontend;
    process.env.COOKIE_SECRET = "test-cookie-secret";
    process.env.VISITOR_SALT = "test-visitor-salt";
    process.env.GITHUB_CLIENT_ID = "test-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
    process.env.BASE_URL = `${frontend}/backend`;
    process.env.GITHUB_URL = "https://github-api.test";
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("sets and clears a host-only session cookie with a matching policy", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string) =>
      input.endsWith("/emails")
        ? Response.json([{ email: "tester@example.test", primary: true, verified: true }])
        : Response.json({ id: 1, login: "tester", name: null, avatar_url: "https://github-api.test/avatar" }),
    ));

    const login = await app.inject("/login/github/callback");
    expect(login.statusCode).toBe(302);
    expect(login.headers.location).toBe(`${frontend}/dashboard`);
    const session = String(login.headers["set-cookie"]);
    expect(session).toMatch(/^userId=[^;]+;/);
    const cookieHeader = session.split(";")[0];
    expect((await app.inject({ url: "/me", headers: { cookie: cookieHeader } })).statusCode).toBe(200);

    const logout = await app.inject({
      method: "POST",
      url: "/logout",
      headers: { cookie: cookieHeader, origin: frontend },
    });
    expect(logout.statusCode).toBe(200);
    const cleared = String(logout.headers["set-cookie"]);
    expect(cleared).toMatch(/^userId=;/);

    for (const header of [session, cleared]) {
      expect(header).toMatch(/Path=\//);
      expect(header).toMatch(/SameSite=Lax/);
      expect(header).toMatch(/HttpOnly/);
      expect(header).not.toMatch(/Domain=/);
      expect(header.includes("; Secure")).toBe(secure);
    }
  });

  it.each([undefined, "https://other.test", "null"])(
    "rejects session actions with Origin %s before changing state",
    async (origin) => {
      const cookie = `userId=${app.signCookie("user-1")}`;
      const headers = origin === undefined ? { cookie } : { cookie, origin };
      const mutation = await app.inject({
        method: "POST",
        url: "/api/tenants",
        headers,
        payload: { name: "Test site" },
      });
      expect(mutation.statusCode).toBe(403);
      expect(prisma.$transaction).not.toHaveBeenCalled();

      const logout = await app.inject({ method: "POST", url: "/logout", headers });
      expect(logout.statusCode).toBe(403);
      expect(logout.headers["set-cookie"]).toBeUndefined();
    },
  );

  it("accepts an authenticated mutation from the dashboard origin", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/tenants",
      headers: { cookie: `userId=${app.signCookie("user-1")}`, origin: frontend },
      payload: { name: "Test site" },
    });

    expect(response.statusCode).toBe(201);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it("checks site and share-link quotas in the same transaction as each write", async () => {
    const headers = { cookie: `userId=${app.signCookie("user-1")}`, origin: frontend };
    const transaction = vi.mocked(prisma.$transaction);
    transaction.mockImplementationOnce((operation) => operation(prisma));
    vi.mocked(prisma.tenantUser.count).mockResolvedValueOnce(25);
    const site = await app.inject({
      method: "POST",
      url: "/api/tenants",
      headers,
      payload: { name: "Test site" },
    });
    expect(site.statusCode).toBe(409);
    expect(prisma.tenantUser.count).toHaveBeenCalledWith({ where: { userId: "user-1", role: "ADMIN" } });
    expect(prisma.tenant.create).not.toHaveBeenCalled();

    transaction.mockImplementationOnce((operation) => operation(prisma));
    vi.mocked(prisma.shareLink.count).mockResolvedValueOnce(100);
    const share = await app.inject({
      method: "POST",
      url: "/api/share-links",
      headers,
      payload: { tenantId: "csitea0000000000000000001", config: {} },
    });
    expect(share.statusCode).toBe(409);
    expect(prisma.shareLink.count).toHaveBeenCalledWith({ where: { createdBy: "user-1" } });
    expect(prisma.shareLink.create).not.toHaveBeenCalled();
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(transaction).toHaveBeenNthCalledWith(1, expect.any(Function), { isolationLevel: "Serializable" });
    expect(transaction).toHaveBeenNthCalledWith(2, expect.any(Function), { isolationLevel: "Serializable" });
  });

  it("does not clear the session on GET /logout", async () => {
    const response = await app.inject({
      url: "/logout",
      headers: { cookie: `userId=${app.signCookie("user-1")}` },
    });
    expect(response.statusCode).toBe(404);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it.each(["/user", "/user/emails"])("handles upstream errors from %s before parsing the response", async (path) => {
    const fetchMock = vi.fn(async (input: string) => {
      if (input.endsWith(path)) return new Response("upstream failure", { status: 503 });
      return Response.json({ id: 1, login: "tester", name: null, avatar_url: "https://github-api.test/avatar" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await app.inject("/login/github/callback");

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(`${frontend}/`);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(fetchMock).toHaveBeenLastCalledWith(`https://github-api.test${path}`, expect.any(Object));
  });
});
