import { FastifyInstance } from "fastify";
import { prisma } from "../lib/prisma";
import { createEventSchema, CreateEventInput } from "../lib/schemas";
import { createHash, timingSafeEqual } from "crypto";
import { getRotatingSalt } from "../lib/visitor-salt";
import { getGeoLocation } from "../lib/geo";
import type { Prisma } from "../../generated/prisma";

declare module "fastify" {
  interface FastifyReply {
    trackOutcome?: "rate_limited" | "bot_filtered" | "tenant_not_found"
      | "invalid_api_key" | "origin_not_allowed" | "accepted" | "ingestion_failed";
  }
}

// Hashing both sides to a fixed-length digest before comparing sidesteps
// timingSafeEqual's requirement that both buffers be the same length,
// so a mismatched key length can't be inferred from an early throw either.
function safeCompare(a: string, b: string): boolean {
  const bufA = createHash("sha256").update(a).digest();
  const bufB = createHash("sha256").update(b).digest();
  return timingSafeEqual(bufA, bufB);
}

const BOT_PATTERN = /bot|crawler|spider|scrape|curl|wget|python-requests|python-urllib|go-http-client|java\/|php|ruby|perl| headless|phantom|selenium|puppeteer|playwright|ighthouse|pagespeed|webpagetest|monitor|uptime|healthcheck|check|test|feedfetcher|mediapartners|adsbot|googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|ia_archiver|semrushbot|ahrefbot|mj12bot|dotbot|petalbot|bytespider|gptbot|chatgpt-user|ccbot|claudebot|amazonbot|anthropic-ai|cohere-ai/i;

function isBot(ua: string): boolean {
  if (!ua || ua.length < 10) return true;
  return BOT_PATTERN.test(ua);
}

const TRACK_RATE_LIMIT = 30;
const TRACK_RATE_WINDOW = 60_000;
const trackHits = new Map<string, number[]>();

setInterval(() => {
  const now = Date.now();
  for (const [ip, timestamps] of trackHits) {
    const fresh = timestamps.filter((t) => now - t < TRACK_RATE_WINDOW);
    if (fresh.length === 0) trackHits.delete(ip);
    else trackHits.set(ip, fresh);
  }
}, TRACK_RATE_WINDOW);

function isTrackRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = trackHits.get(ip) || [];
  const fresh = timestamps.filter((t) => now - t < TRACK_RATE_WINDOW);
  if (fresh.length >= TRACK_RATE_LIMIT) return true;
  fresh.push(now);
  trackHits.set(ip, fresh);
  return false;
}

// Domains are stored as the user entered them, so compare origins: a stored
// "https://site.com/" or full page URL still matches the browser's Origin.
export function isOriginAllowedForTenant(
  origin: string,
  domains: string[],
): boolean {
  return domains.some((domain) => {
    try {
      return new URL(domain).origin === origin;
    } catch {
      return false;
    }
  });
}

// Any origin passes CORS here: the route reads no cookies and returns nothing
// private, so letting a page read the response leaks nothing. Which domains
// may send events for a tenant is checked per tenant in the handler, where
// the reason can be reported back. Credentials stay off.
const trackCorsConfig = {
  cors: {
    origin: true,
    methods: ["POST", "OPTIONS"],
    credentials: false,
  },
};

export async function trackRoutes(app: FastifyInstance) {
  app.decorateReply("trackOutcome");

  // The CORS plugin's own preflight route is a global wildcard ('OPTIONS *')
  // registered with the app-wide defaults, so it never sees this route's
  // override. Registering an explicit OPTIONS handler for this exact path
  // takes priority over that wildcard and carries the override instead.
  app.options(
    "/api/track",
    { config: trackCorsConfig },
    async (request, reply) => {
      if (!request.corsPreflightEnabled) {
        return reply.callNotFound();
      }
      return reply.send();
    },
  );

  app.post<{ Body: CreateEventInput }>(
    "/api/track",
    {
      schema: {
        body: createEventSchema,
      },
      config: trackCorsConfig,
      async preHandler(request, reply) {
        if (isTrackRateLimited(request.ip)) {
          reply.trackOutcome = "rate_limited";
          return reply.code(429).send({ message: "Rate limit exceeded" });
        }
        if (isBot(request.headers["user-agent"] || "")) {
          reply.trackOutcome = "bot_filtered";
          return reply.code(403).send({ message: "Forbidden" });
        }
      },
    },
    async (request, reply) => {
      const { tenantId, apiKey: providedApiKey, ...eventData } = request.body as CreateEventInput & { apiKey?: string };

      try {
        const tenant = await prisma.tenant.findUnique({
          where: { id: tenantId },
        });

        if (!tenant) {
          reply.trackOutcome = "tenant_not_found";
          return reply.code(404).send({ message: "Tenant not found" });
        }

        if (tenant.apiKey && !safeCompare(tenant.apiKey, providedApiKey || "")) {
          reply.trackOutcome = "invalid_api_key";
          return reply.code(403).send({ message: "Invalid API key" });
        }

        // Browsers always send Origin on these cross-origin POSTs. Requests
        // without one come from servers, which the API key authenticates.
        const origin = request.headers.origin;
        if (origin && !isOriginAllowedForTenant(origin, tenant.domains)) {
          reply.trackOutcome = "origin_not_allowed";
          return reply.code(403).send({
            message: `${origin} isn't an allowed domain for this site. Add it in Telemetry settings.`,
          });
        }

        const ip = request.ip;
        const { country, city } = getGeoLocation(ip);

        const userAgent = request.headers["user-agent"] || "";
        const salt = getRotatingSalt(process.env.VISITOR_SALT!);
        const hashSource = `${ip}-${userAgent}-${tenant.id}-${salt}`;
        const visitorId = createHash("sha256").update(hashSource).digest("hex");

        const shared = {
          tenantId: tenant.id,
          visitorId,
          city,
          country,
          sessionId: eventData.sessionId || null,
          browser: eventData.browser || null,
          browserVersion: eventData.browserVersion || null,
          os: eventData.os || null,
          osVersion: eventData.osVersion || null,
          language: eventData.language || null,
        };

        const type = eventData.type;

        if (type === "pageview") {
          await prisma.event.create({
            data: {
              ...shared,
              type: "pageview",
              hostname: eventData.hostname,
              path: eventData.path,
              referrer: eventData.referrer || null,
              screenWidth: eventData.screenWidth || null,
              screenHeight: eventData.screenHeight || null,
              utmSource: eventData.utmSource || null,
              utmMedium: eventData.utmMedium || null,
              utmCampaign: eventData.utmCampaign || null,
              utmTerm: eventData.utmTerm || null,
              utmContent: eventData.utmContent || null,
              scrollDepth: eventData.scrollDepth || null,
            },
          });
        } else if (type === "goal") {
          await prisma.event.create({
            data: {
              ...shared,
              type: "goal",
              goalName: eventData.goalName,
              properties: eventData.properties as Prisma.InputJsonObject | undefined,
            },
          });
        } else if (type === "outbound") {
          await prisma.event.create({
            data: {
              ...shared,
              type: "outbound",
              outboundUrl: eventData.url,
              outboundDomain: eventData.domain,
              path: eventData.path || null,
            },
          });
        } else if (type === "performance") {
          await prisma.event.create({
            data: {
              ...shared,
              type: "performance",
              path: eventData.path || null,
              lcp: eventData.lcp ?? null,
              inp: eventData.inp ?? null,
              fid: eventData.fid ?? null,
              cls: eventData.cls ?? null,
              ttfb: eventData.ttfb ?? null,
              fcp: eventData.fcp ?? null,
            },
          });
        } else if (type === "scroll") {
          await prisma.event.create({
            data: {
              ...shared,
              type: "scroll",
              path: eventData.path || null,
              scrollDepth: eventData.scrollDepth,
            },
          });
        }

        reply.trackOutcome = "accepted";
        return reply.code(201).send({ message: "Event Received" });
      } catch (error) {
        reply.trackOutcome = "ingestion_failed";
        request.log.error({ err: error }, "Failed to process event");
        return reply.code(500).send({ message: "Internal server error" });
      }
    }
  );
}
