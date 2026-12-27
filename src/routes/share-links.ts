import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError, type z } from "zod";
import { randomBytes } from "crypto";
import { authHook } from "../hooks/auth";
import { prisma } from "../lib/prisma";
import { logRequestError } from "../lib/error-alert";
import {
  isValidTimeZone,
  shareLinkBodySchema,
  shareLinkParamsSchema,
} from "../lib/schemas";
import * as metrics from "../lib/metrics";
import { MetricsParams } from "../lib/metrics";
import { createRateLimiter } from "../lib/rate-limit";
import { Prisma } from "../../generated/prisma";

const MAX_SHARE_LINKS_PER_USER = 100;
const isSharedViewRateLimited = createRateLimiter(300, 60_000);

async function limitSharedViews(request: FastifyRequest, reply: FastifyReply) {
  if (isSharedViewRateLimited(request.ip)) {
    return reply.header("Retry-After", "60").code(429).send({ message: "Rate limit exceeded" });
  }
}

function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

type ShareLinkConfig = z.infer<typeof shareLinkBodySchema.shape.config>;
type SavedConfig = ShareLinkConfig & { period: NonNullable<ShareLinkConfig["period"]> };

function readConfig(config: Prisma.JsonValue): SavedConfig | null {
  const parsed = shareLinkBodySchema.shape.config.safeParse(config);
  if (!parsed.success) return null;
  return { ...parsed.data, period: parsed.data.period ?? "24h" };
}

function resolveDateRange(config: SavedConfig) {
  const now = new Date();
  if (config.startDate && config.endDate) {
    return {
      startDate: new Date(config.startDate),
      endDate: new Date(config.endDate),
    };
  }
  const periodMap: Record<SavedConfig["period"], number> = {
    "24h": 1,
    "7d": 7,
    "30d": 30,
    "90d": 90,
  };
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - periodMap[config.period]);
  return { startDate, endDate: now };
}

function segmentFilters(config: NonNullable<ShareLinkConfig["segments"]>) {
  const filters: MetricsParams["segments"] = {};
  if (config.browser) filters.browser = config.browser;
  if (config.os) filters.os = config.os;
  if (config.country) filters.country = config.country;
  if (config.language) filters.language = config.language;
  if (config.device) Object.assign(filters, metrics.deviceSegmentFilter(config.device));
  return filters;
}

export async function shareLinksRoutes(app: FastifyInstance) {
  app.register(async (privateApp) => {
    privateApp.addHook("preHandler", authHook);

    privateApp.post("/api/share-links", async (request, reply) => {
      try {
        const userId = request.userId!;
        const body = shareLinkBodySchema.parse(request.body);

        const access = await prisma.tenantUser.findUnique({
          where: { userId_tenantId: { userId, tenantId: body.tenantId } },
        });
        if (!access) {
          return reply.code(403).send({ message: "Forbidden" });
        }

        const shareLink = await prisma.$transaction(async (tx) => {
          const linkCount = await tx.shareLink.count({ where: { createdBy: userId } });
          if (linkCount >= MAX_SHARE_LINKS_PER_USER) return null;

          return tx.shareLink.create({
            data: {
              token: generateToken(),
              tenantId: body.tenantId,
              label: body.label || null,
              config: body.config,
              createdBy: userId,
            },
          });
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

        if (!shareLink) {
          return reply.code(409).send({ message: `You can create up to ${MAX_SHARE_LINKS_PER_USER} share links.` });
        }
        return reply.code(201).send({ shareLink });
      } catch (error) {
        if (error instanceof ZodError) {
          return reply
            .code(400)
            .send({ message: "Invalid request body", errors: error.issues });
        }
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
          return reply.code(409).send({ message: "Another update is in progress. Try again." });
        }
        logRequestError(request, error, "Failed to create share link");
        return reply.code(500).send({ message: "Internal server error" });
      }
    });

    privateApp.get("/api/share-links", async (request, reply) => {
      try {
        const userId = request.userId!;
        const { tenantId } = request.query as { tenantId?: string };

        if (!tenantId) {
          return reply.code(400).send({ message: "tenantId is required" });
        }

        const access = await prisma.tenantUser.findUnique({
          where: { userId_tenantId: { userId, tenantId } },
        });
        if (!access) {
          return reply.code(403).send({ message: "Forbidden" });
        }

        const shareLinks = await prisma.shareLink.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        });

        return { shareLinks };
      } catch (error) {
        logRequestError(request, error, "Failed to list share links");
        return reply.code(500).send({ message: "Internal server error" });
      }
    });

    privateApp.delete("/api/share-links/:id", async (request, reply) => {
      try {
        const userId = request.userId!;
        const { id } = shareLinkParamsSchema.parse(request.params);

        const shareLink = await prisma.shareLink.findUnique({ where: { id } });
        if (!shareLink) {
          return reply.code(404).send({ message: "Share link not found" });
        }

        if (shareLink.createdBy !== userId) {
          return reply.code(403).send({ message: "Forbidden" });
        }

        await prisma.shareLink.delete({ where: { id } });
        return reply.code(204).send();
      } catch (error) {
        if (error instanceof ZodError) {
          return reply
            .code(400)
            .send({ message: "Invalid request params", errors: error.issues });
        }
        logRequestError(request, error, "Failed to delete share link");
        return reply.code(500).send({ message: "Internal server error" });
      }
    });
  });

  app.get("/api/shared/:token", { onRequest: limitSharedViews }, async (request, reply) => {
    try {
      const { token } = request.params as { token: string };
      const shareLink = await prisma.shareLink.findUnique({
        where: { token },
        include: { user: { select: { name: true } } },
      });

      const config = shareLink && readConfig(shareLink.config);
      if (!shareLink || !config) {
        return reply.code(404).send({ message: "Share link not found" });
      }

      const tenant = await prisma.tenant.findUnique({
        where: { id: shareLink.tenantId },
        select: { name: true },
      });
      if (!tenant) {
        return reply.code(404).send({ message: "Share link not found" });
      }

      return {
        id: shareLink.id,
        label: shareLink.label || tenant.name || "Dashboard",
        config,
        createdAt: shareLink.createdAt,
      };
    } catch (error) {
      logRequestError(request, error, "Failed to fetch share link");
      return reply.code(500).send({ message: "Internal server error" });
    }
  });

  const sharedStatsHandlers = new Map<
    string,
    (params: MetricsParams) => Promise<unknown>
  >([
    ["summary", metrics.getSummary],
    ["pages", metrics.getTopPages],
    ["referrers", metrics.getReferrers],
    ["views-over-time", metrics.getViewsOverTime],
    ["sources", metrics.getSources],
    ["goals", metrics.getGoals],
    ["locations", metrics.getLocations],
    ["cities", metrics.getCities],
    ["devices", metrics.getDevices],
    ["engagement", metrics.getInRangeEngagement],
    ["campaigns", metrics.getCampaigns],
    ["browsers", metrics.getBrowsers],
    ["os", metrics.getOperatingSystems],
    ["languages", metrics.getLanguages],
    ["sessions", metrics.getSessions],
    ["scroll-depth", metrics.getScrollDepth],
    ["performance", metrics.getPerformance],
    ["outbound", metrics.getOutbound],
  ]);

  app.get("/api/shared/:token/stats/:type", { onRequest: limitSharedViews }, async (request, reply) => {
    try {
      const { token, type } = request.params as { token: string; type: string };
      const shareLink = await prisma.shareLink.findUnique({ where: { token } });

      const config = shareLink && readConfig(shareLink.config);
      if (!shareLink || !config) {
        return reply.code(404).send({ message: "Share link not found" });
      }

      const handler = sharedStatsHandlers.get(type);
      if (!handler) {
        return reply.code(400).send({ message: `Unknown stats type: ${type}` });
      }

      // Viewers see only the owner's saved range and filters. The timezone
      // only moves chart bucket boundaries.
      const { tz } = request.query as { tz?: unknown };
      const { startDate, endDate } = resolveDateRange(config);

      const data = await handler({
        tenantId: shareLink.tenantId,
        startDate,
        endDate,
        segments: segmentFilters(config.segments ?? {}),
        timeZone: typeof tz === "string" && isValidTimeZone(tz) ? tz : undefined,
      });
      return data;
    } catch (error) {
      logRequestError(request, error, "Failed to fetch shared stats");
      return reply.code(500).send({ message: "Internal server error" });
    }
  });
}
