import { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { authHook } from "../hooks/auth";
import { prisma } from "../lib/prisma";
import { logRequestError } from "../lib/error-alert";
import { tenantBodySchema, tenantParamsSchema } from "../lib/schemas";
import { randomBytes } from "crypto";
import { Prisma, type Tenant } from "../../generated/prisma";

const MAX_SITES_PER_USER = 25;

export function generateApiKey(): string {
  const prefix = "tlv";
  const version = "1";
  const random = randomBytes(32)
    .toString("base64url")
    .replace(/[=]/g, "");
  return `${prefix}_${version}_${random}`;
}

export async function tenantRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authHook);

  app.get("/api/tenants", async (request, reply) => {
    try {
      const userId = request.userId!;

      // The tenant/date index lets PostgreSQL stop at the newest event for each site.
      const tenants = await prisma.$queryRaw<(Tenant & { lastEventAt: Date | null })[]>`
        SELECT t.id, t.name, t."apiKey", t.domains, t."createdAt", (
          SELECT e."createdAt"
          FROM "Event" e
          WHERE e."tenantId" = t.id
          ORDER BY e."createdAt" DESC
          LIMIT 1
        ) AS "lastEventAt"
        FROM "Tenant" t
        WHERE EXISTS (
          SELECT 1 FROM "TenantUser" tu
          WHERE tu."tenantId" = t.id AND tu."userId" = ${userId}
        )
      `;

      return { tenants };
    } catch (error) {
      logRequestError(request, error, "Failed to fetch tenants");
      return reply.code(500).send({ message: "Internal server error" });
    }
  });

  app.post("/api/tenants", async (request, reply) => {
    try {
      const userId = request.userId!;
      const { name, domains } = tenantBodySchema.parse(request.body);

      const tenant = await prisma.$transaction(async (tx) => {
        const siteCount = await tx.tenantUser.count({ where: { userId, role: "ADMIN" } });
        if (siteCount >= MAX_SITES_PER_USER) return null;

        const t = await tx.tenant.create({
          data: { name, apiKey: generateApiKey(), domains: domains ?? [] },
        });
        await tx.tenantUser.create({
          data: { tenantId: t.id, userId, role: "ADMIN" },
        });
        return t;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      if (!tenant) {
        return reply.code(409).send({ message: `You can manage up to ${MAX_SITES_PER_USER} sites.` });
      }
      return reply.code(201).send({ tenant });
    } catch (error) {
      if (error instanceof ZodError) {
        return reply.code(400).send({ message: "Invalid request body", errors: error.issues });
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        return reply.code(409).send({ message: "Another update is in progress. Try again." });
      }
      logRequestError(request, error, "Failed to create tenant");
      return reply.code(500).send({ message: "Internal server error" });
    }
  });

  app.put("/api/tenants/:id", async (request, reply) => {
    try {
      const userId = request.userId!;
      const { id: tenantId } = tenantParamsSchema.parse(request.params);
      const { name, domains } = tenantBodySchema.parse(request.body);

      const tenantUser = await prisma.tenantUser.findUnique({
        where: { userId_tenantId: { userId, tenantId } },
      });

      if (!tenantUser || tenantUser.role !== "ADMIN") {
        return reply.code(403).send({ message: "Forbidden: Not an admin." });
      }

      const updatedTenant = await prisma.tenant.update({
        where: { id: tenantId },
        data: { name, ...(domains !== undefined && { domains }) },
      });

      return { tenant: updatedTenant };
    } catch (error) {
      if (error instanceof ZodError) {
        return reply.code(400).send({ message: "Invalid request", errors: error.issues });
      }
      logRequestError(request, error, "Failed to update tenant");
      return reply.code(500).send({ message: "Internal server error" });
    }
  });

  app.delete("/api/tenants/:id", async (request, reply) => {
    try {
      const userId = request.userId!;
      const { id: tenantId } = tenantParamsSchema.parse(request.params);

      const tenantUser = await prisma.tenantUser.findUnique({
        where: { userId_tenantId: { userId, tenantId } },
      });

      if (!tenantUser || tenantUser.role !== "ADMIN") {
        return reply.code(403).send({ message: "Forbidden: Not an admin." });
      }

      await prisma.tenant.delete({ where: { id: tenantId } });

      return reply.code(204).send();
    } catch (error) {
      if (error instanceof ZodError) {
        return reply.code(400).send({ message: "Invalid request", errors: error.issues });
      }
      logRequestError(request, error, "Failed to delete tenant");
      return reply.code(500).send({ message: "Internal server error" });
    }
  });
}
