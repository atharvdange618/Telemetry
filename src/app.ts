import Fastify, { FastifyServerOptions, LogController } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  ZodTypeProvider,
} from "fastify-type-provider-zod";
import fastifyStatic from "@fastify/static";
import cors from "@fastify/cors";
import fastifyCookie from "@fastify/cookie";
import path from "path";

import { trackRoutes } from "./routes/track";
import { authRoutes } from "./routes/auth";
import { statsRoutes } from "./routes/stats";
import { tenantRoutes } from "./routes/tenants";
import { shareLinksRoutes } from "./routes/share-links";
import { clientErrorRoutes } from "./routes/client-errors";
import { prisma } from "./lib/prisma";
import { logRequestError } from "./lib/error-alert";

// Builds the app without listening, so tests can drive the real plugin and
// CORS wiring through app.inject().
export function buildApp(logger: FastifyServerOptions["logger"] = false) {
  const frontendUrl = process.env.FRONTEND_URL;
  const frontend = frontendUrl && URL.canParse(frontendUrl) ? new URL(frontendUrl) : null;
  if (!frontend || !["http:", "https:"].includes(frontend.protocol)
    || frontend.href !== `${frontend.origin}/`) {
    throw new Error("FRONTEND_URL must be an HTTP or HTTPS origin");
  }

  const app = Fastify({
    bodyLimit: 64 * 1024,
    // nginx connects over loopback. Trust only that immediate peer so the
    // tracking rate limiter and location lookup use the correct client IP.
    trustProxy: (address, hop) =>
      hop === 0 && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address),
    logger,
    logController: new LogController({ disableRequestLogging: true }),
  });

  app.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      message: `Route ${request.method}:${request.url} not found`,
      error: "Not Found",
      statusCode: 404,
    });
  });

  app.addHook("onSend", async (_request, reply, payload) => {
    reply.headers({
      "Strict-Transport-Security": "max-age=31536000",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    });
    return payload;
  });

  // Request logging is off, so Fastify would not log uncaught errors itself.
  app.addHook("onError", async (request, reply, error) => {
    const status = reply.statusCode >= 400 ? reply.statusCode : error.statusCode ?? 500;
    if (status >= 500) logRequestError(request, error, "Unhandled request error");
  });

  app.addHook("onResponse", async (request, reply) => {
    const route = request.routeOptions.url;
    const statusCode = reply.statusCode;
    const outcome = route === "/api/track"
      ? reply.trackOutcome ?? (statusCode === 400 ? "invalid_request" : undefined)
      : undefined;
    request.log.info({
      method: request.method,
      route: route ?? "unmatched",
      statusCode,
      durationMs: reply.elapsedTime,
      outcome,
    }, "Request completed");
  });

  app.register(fastifyCookie, {
    secret: process.env.COOKIE_SECRET,
  });

  // Default CORS policy: only the dashboard's own origin may send
  // credentialed requests. Tenant-registered domains have no business
  // reading a logged-in user's session. /api/track overrides this
  // per-route, since it's called from arbitrary customer sites
  // and carries no cookies.
  app.register(cors, {
    origin: frontend.origin,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    credentials: true,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(fastifyStatic, {
    root: path.join(process.cwd(), "public"),
    prefix: "/",
  });

  app.register(authRoutes);
  app.register(tenantRoutes);
  app.register(statsRoutes);
  app.register(shareLinksRoutes);
  app.register(clientErrorRoutes);

  app.withTypeProvider<ZodTypeProvider>().register(trackRoutes);

  app.get("/health", async () => {
    return { status: "ok" };
  });

  app.get("/ready", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: "ok" };
    } catch (error) {
      logRequestError(request, error, "Readiness check failed");
      return reply.code(503).send({ status: "unavailable" });
    }
  });

  return app;
}
