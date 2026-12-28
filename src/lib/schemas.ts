import { z } from "zod";

function truncateUrl(value: string): string {
  // Several URL fields are indexed in PostgreSQL. Bound the UTF-8 size and
  // keep any multibyte character at the boundary intact.
  if (Buffer.byteLength(value) <= 2048) return value;
  const bytes = Buffer.from(value);
  let end = 2048;
  while ((bytes[end] & 0xc0) === 0x80) end--;
  return bytes.toString("utf8", 0, end);
}

const urlField = z.string().transform(truncateUrl);
const campaignField = z.string()
  .transform((value) => value.length <= 256 ? value : [...value].slice(0, 256).join(""))
  .nullable().optional();
const hostField = z.string().min(1).max(253);
const platformLabel = z.string().max(64).optional();
const language = z.string().max(35).optional();
const screenSize = z.number().int().positive().max(32_768).optional();
const timing = z.number().min(0).max(3_600_000).nullable().optional();
const goalProperties = z
  .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
  .refine((properties) => Object.keys(properties).length <= 20, "Use at most 20 properties")
  .refine((properties) => Buffer.byteLength(JSON.stringify(properties)) <= 2048, "Properties must fit in 2 KiB");

const browserFields = {
  apiKey: z.string().max(128).optional(),
  browser: platformLabel,
  browserVersion: platformLabel,
  os: platformLabel,
  osVersion: platformLabel,
  language,
  sessionId: z.string().max(64).optional(),
};

export const createEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("pageview"),
    tenantId: z.string().cuid(),
    hostname: hostField,
    path: z.string().min(1).transform(truncateUrl),
    referrer: urlField.optional(),
    screenWidth: screenSize,
    screenHeight: screenSize,
    utmSource: campaignField,
    utmMedium: campaignField,
    utmCampaign: campaignField,
    utmTerm: campaignField,
    utmContent: campaignField,
    scrollDepth: z.number().int().min(0).max(100).optional(),
    ...browserFields,
  }),

  z.object({
    type: z.literal("goal"),
    tenantId: z.string().cuid(),
    goalName: z.string().min(1).max(200),
    properties: goalProperties.optional(),
    ...browserFields,
  }),

  z.object({
    type: z.literal("outbound"),
    tenantId: z.string().cuid(),
    url: z.url({ protocol: /^https?$/ }).transform(truncateUrl),
    domain: hostField,
    path: urlField.optional(),
    ...browserFields,
  }),

  z.object({
    type: z.literal("performance"),
    tenantId: z.string().cuid(),
    path: urlField.optional(),
    lcp: timing,
    inp: timing,
    fid: timing,
    cls: z.number().min(0).max(100).nullable().optional(),
    ttfb: timing,
    fcp: timing,
    ...browserFields,
  }),

  z.object({
    type: z.literal("scroll"),
    tenantId: z.string().cuid(),
    path: urlField.optional(),
    scrollDepth: z.number().int().min(0).max(100),
    ...browserFields,
  }),
]);

export type CreateEventInput = z.infer<typeof createEventSchema>;

export const githubUserSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullable(),
  avatar_url: z.string().url(),
});

export const githubEmailSchema = z.object({
  email: z.string().email(),
  primary: z.boolean(),
  verified: z.boolean(),
});

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

const segmentFilters = {
  browser: platformLabel,
  os: platformLabel,
  country: z.string().max(64).optional(),
  language,
  device: z.enum(["mobile", "tablet", "desktop"]).optional(),
};

export const statsQuerySchema = z.object({
  tenantId: z.string().cuid(),
  // The viewer's IANA timezone, so chart days start at their midnight.
  tz: z.string().refine(isValidTimeZone, "Unknown timezone").optional(),
  period: z.enum(["24h", "7d", "30d", "90d"]).default("24h"),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  ...segmentFilters,
  referrer: z.string().max(2048).optional(),
  utmSource: z.string().max(256).optional(),
});

export const tenantBodySchema = z.object({
  name: z.string().min(3, { message: "Name must be at least 3 characters." }).max(100),
  // Stored as bare, deduplicated origins: the exact form browsers send in
  // the Origin header that /api/track compares against.
  domains: z
    .array(z.url({ protocol: /^https?$/ }))
    .max(20)
    .transform((domains) => [...new Set(domains.map((d) => new URL(d).origin))])
    .optional(),
});

export const tenantParamsSchema = z.object({
  id: z.string().cuid(),
});

export const funnelBodySchema = z.object({
  tenantId: z.string().cuid(),
  steps: z.array(z.string().min(1).max(2048)).min(2).max(10),
  period: z.enum(["24h", "7d", "30d", "90d"]).default("30d"),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

// Accepts the same range and segment params as the stats endpoints, so an
// export matches what the dashboard shows.
export const exportQuerySchema = statsQuerySchema.extend({
  format: z.enum(["csv", "json"]).default("json"),
  limit: z.coerce.number().int().min(1).max(100000).default(10000),
});

export const shareLinkBodySchema = z.object({
  tenantId: z.string().cuid(),
  label: z.string().max(100).optional(),
  config: z.object({
    period: z.enum(["24h", "7d", "30d", "90d"]).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    segments: z.object(segmentFilters).optional(),
  }),
});

export const shareLinkParamsSchema = z.object({
  id: z.string().cuid(),
});

// Keep in sync with ROUTE_TEMPLATES in dashboard/src/lib/report-error.ts.
export const clientErrorRoutes = [
  "/",
  "/privacy",
  "/terms",
  "/shared/:token",
  "/dashboard",
  "/dashboard/:siteId",
  "/dashboard/:siteId/overview",
  "/dashboard/:siteId/content",
  "/dashboard/:siteId/sources",
  "/dashboard/:siteId/audience",
  "/dashboard/:siteId/conversions",
  "/dashboard/:siteId/performance",
  "/dashboard/:siteId/*",
  "/sites",
  "/settings",
  "/*",
] as const;

export const clientErrorSchema = z.strictObject({
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/),
  route: z.enum(clientErrorRoutes),
  frames: z.array(z.string().regex(/^\/assets\/[A-Za-z0-9_-]{1,100}\.js:\d{1,8}:\d{1,8}$/)).max(10),
});
