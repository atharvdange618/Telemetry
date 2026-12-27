import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { Prisma, ShareLink } from "../../generated/prisma";
import { buildApp } from "../app";
import { prisma } from "../lib/prisma";

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn().mockResolvedValue({ id: "user-1" }) },
    tenantUser: { findUnique: vi.fn().mockResolvedValue({ role: "ADMIN" }) },
    tenant: { findUnique: vi.fn().mockResolvedValue({ name: "Site A" }) },
    shareLink: { findUnique: vi.fn(), count: vi.fn(), create: vi.fn() },
    event: { count: vi.fn(), groupBy: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

const DASHBOARD = "https://dashboard.test";
const TENANT_ID = "csitea0000000000000000001";
const NOW = new Date("2026-12-20T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function saveLink(config: Prisma.JsonValue): ShareLink {
  const link: ShareLink = {
    id: "clink00000000000000000001",
    token: "share-token",
    tenantId: TENANT_ID,
    label: "Shared",
    config,
    createdBy: "user-1",
    createdAt: NOW,
  };
  vi.mocked(prisma.shareLink.findUnique).mockResolvedValue(link);
  return link;
}

function queriedRange() {
  return vi.mocked(prisma.event.count).mock.calls[0][0]?.where?.createdAt;
}

describe("share links", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.FRONTEND_URL = DASHBOARD;
    process.env.COOKIE_SECRET = "test-cookie-secret";
    process.env.VISITOR_SALT = "test-visitor-salt";
    process.env.GITHUB_CLIENT_ID = "test-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
    process.env.BASE_URL = `${DASHBOARD}/backend`;
    app = buildApp();
    await app.ready();
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    vi.mocked(prisma.event.count).mockResolvedValue(0);
    vi.mocked(prisma.event.groupBy).mockResolvedValue([]);
    vi.mocked(prisma.event.findMany).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe("shared stats", () => {
    const override = new URLSearchParams({
      period: "90d",
      startDate: "2020-01-01T00:00:00.000Z",
      endDate: "2026-12-20T00:00:00.000Z",
    });

    it("ignores query overrides of the saved period", async () => {
      saveLink({ period: "7d" });

      const response = await app.inject(`/api/shared/share-token/stats/summary?${override}`);

      expect(response.statusCode).toBe(200);
      expect(queriedRange()).toEqual({ gte: new Date(NOW.getTime() - 7 * DAY_MS), lte: NOW });
    });

    it("ignores query overrides of a saved custom range", async () => {
      const startDate = "2026-12-01T00:00:00.000Z";
      const endDate = "2026-12-07T23:59:59.000Z";
      saveLink({ startDate, endDate });

      const response = await app.inject(`/api/shared/share-token/stats/summary?${override}`);

      expect(response.statusCode).toBe(200);
      expect(queriedRange()).toEqual({ gte: new Date(startDate), lte: new Date(endDate) });
    });

    it("defaults a missing period to 24h", async () => {
      saveLink({});

      await app.inject("/api/shared/share-token/stats/summary?period=30d");

      expect(queriedRange()).toEqual({ gte: new Date(NOW.getTime() - DAY_MS), lte: NOW });
    });

    it("applies the saved segments and ignores query segments", async () => {
      saveLink({ period: "24h", segments: { browser: "Chrome", device: "mobile" } });

      await app.inject("/api/shared/share-token/stats/summary?browser=Firefox&country=IN");

      expect(vi.mocked(prisma.event.count).mock.calls[0][0]?.where).toEqual({
        tenantId: TENANT_ID,
        createdAt: { gte: new Date(NOW.getTime() - DAY_MS), lte: NOW },
        type: "pageview",
        browser: "Chrome",
        screenWidth: { lte: 767 },
      });
    });

    it("uses the viewer's timezone for chart buckets", async () => {
      saveLink({ period: "24h" });
      vi.mocked(prisma.event.findMany).mockResolvedValueOnce(
        [{ createdAt: new Date("2026-12-20T00:00:00.000Z") }] as Awaited<ReturnType<typeof prisma.event.findMany>>,
      );

      const response = await app.inject("/api/shared/share-token/stats/views-over-time?tz=Asia%2FKolkata");

      expect(response.json()).toEqual({ views: [{ date: "2026-12-20T05:00", views: 1 }] });
    });

    it("falls back to UTC for a repeated timezone", async () => {
      saveLink({ period: "24h" });
      vi.mocked(prisma.event.findMany).mockResolvedValueOnce(
        [{ createdAt: new Date("2026-12-20T00:00:00.000Z") }] as Awaited<ReturnType<typeof prisma.event.findMany>>,
      );

      const response = await app.inject("/api/shared/share-token/stats/views-over-time?tz=Asia%2FKolkata&tz=Asia%2FTokyo");

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ views: [{ date: "2026-12-20T00:00", views: 1 }] });
    });

    it.each(["compare", "insights"])("rejects %s, which reads the previous period", async (type) => {
      saveLink({ period: "7d" });

      const response = await app.inject(`/api/shared/share-token/stats/${type}`);

      expect(response.statusCode).toBe(400);
      expect(prisma.event.count).not.toHaveBeenCalled();
    });

    it("keeps engagement inside the saved period", async () => {
      saveLink({ period: "7d" });

      const response = await app.inject("/api/shared/share-token/stats/engagement");

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ avgPagesPerSession: 0, totalVisitors: 0 });
      expect(prisma.event.findMany).toHaveBeenCalledOnce();
      expect(vi.mocked(prisma.event.findMany).mock.calls[0][0]?.where?.createdAt).toEqual({
        gte: new Date(NOW.getTime() - 7 * DAY_MS),
        lte: NOW,
      });
    });

    it.each<[string, Prisma.JsonValue]>([
      ["an unknown period", { period: "1y" }],
      ["a non-ISO date", { startDate: "yesterday", endDate: "today" }],
      ["a non-object config", "7d"],
      ["an unknown device", { segments: { device: "watch" } }],
    ])("returns 404 for %s", async (_name, config) => {
      saveLink(config);

      const stats = await app.inject("/api/shared/share-token/stats/summary");
      const view = await app.inject("/api/shared/share-token");

      expect(stats.statusCode).toBe(404);
      expect(view.statusCode).toBe(404);
      expect(prisma.event.count).not.toHaveBeenCalled();
    });
  });

  describe("shared view", () => {
    it("returns the saved config with the default period filled in", async () => {
      saveLink({ segments: { os: "Linux" } });

      const response = await app.inject("/api/shared/share-token");

      expect(response.statusCode).toBe(200);
      expect(response.json().config).toEqual({ period: "24h", segments: { os: "Linux" } });
    });

    it("returns 404 when the site no longer exists", async () => {
      saveLink({ period: "7d" });
      vi.mocked(prisma.tenant.findUnique).mockResolvedValueOnce(null);

      const response = await app.inject("/api/shared/share-token");

      expect(response.statusCode).toBe(404);
    });

    it("falls back to the site name for an unlabeled link", async () => {
      const link = saveLink({ period: "7d" });
      vi.mocked(prisma.shareLink.findUnique).mockResolvedValueOnce({ ...link, label: null });

      const response = await app.inject("/api/shared/share-token");

      expect(response.json().label).toBe("Site A");
    });
  });

  describe("creation", () => {
    const create = (config: Record<string, string>) =>
      app.inject({
        method: "POST",
        url: "/api/share-links",
        headers: { cookie: `userId=${app.signCookie("user-1")}`, origin: DASHBOARD },
        payload: { tenantId: TENANT_ID, config },
      });

    it.each(["startDate", "endDate"])("rejects a non-ISO %s", async (field) => {
      const response = await create({ [field]: "2026-12-01" });

      expect(response.statusCode).toBe(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("accepts ISO datetimes", async () => {
      const config = { startDate: "2026-12-01T00:00:00.000Z", endDate: "2026-12-07T23:59:59.000Z" };
      vi.mocked(prisma.$transaction).mockImplementationOnce((operation) => operation(prisma));
      vi.mocked(prisma.shareLink.count).mockResolvedValueOnce(0);
      vi.mocked(prisma.shareLink.create).mockResolvedValueOnce(saveLink(config));

      const response = await create(config);

      expect(response.statusCode).toBe(201);
      expect(prisma.shareLink.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ config }),
      });
    });
  });
});
