import { describe, expect, it } from "vitest";
import config from "../../vercel.json";
import viteConfig from "../../vite.config";

const headersFor = (source: string): Record<string, string> =>
  Object.fromEntries(
    (config.headers.find((rule) => rule.source === source)?.headers ?? []).map(
      ({ key, value }) => [key, value],
    ),
  );

describe("Vercel headers", () => {
  it("sends the security headers on every page", () => {
    expect(headersFor("/(.*)")).toEqual({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });

  it("limits what dashboard pages can load", () => {
    const policy = headersFor("/((?!backend/).*)")["Content-Security-Policy"];
    expect(policy?.split("; ")).toEqual([
      "default-src 'self'",
      "img-src 'self' data: https://avatars.githubusercontent.com",
      "style-src 'self' 'unsafe-inline'",
      "connect-src 'self' https://usetelemetry.hogyoku.cloud",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ]);
  });

  it("hides the referrer on shared pages", () => {
    const sources = config.headers.map((rule) => rule.source);
    expect(sources.indexOf("/shared/:path*")).toBeGreaterThan(sources.indexOf("/(.*)"));
    expect(headersFor("/shared/:path*")).toEqual({ "Referrer-Policy": "no-referrer" });
  });

  it("proxies client error reports to the API", () => {
    const source = config.rewrites[0].source;
    const pattern = new RegExp(`^/backend/(?:${source.slice("/backend/:path(".length, -1)})$`);
    expect(pattern.test("/backend/api/client-errors")).toBe(true);
    expect(pattern.test("/backend/api/client-errors/extra")).toBe(false);
    expect(pattern.test("/backend/api/track")).toBe(false);

    const local = new RegExp(Object.keys(viteConfig.server?.proxy ?? {})[0]);
    expect(local.test("/backend/api/client-errors")).toBe(true);
    expect(local.test("/backend/api/client-errors/extra")).toBe(false);
  });

  it("caches built assets and never serves the app in their place", () => {
    expect(headersFor("/assets/:path*")).toEqual({
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    expect(config.rewrites.some((rule) => rule.source.startsWith("/assets"))).toBe(false);
  });

  it("serves the app only on known routes", () => {
    const pages = config.rewrites.filter((rule) => rule.destination === "/index.html");
    expect(pages.map((rule) => rule.source)).toEqual([
      "/privacy",
      "/terms",
      "/dashboard/:path*",
      "/shared/:token",
      "/sites",
      "/settings",
    ]);
    expect(config.trailingSlash).toBe(false);
  });
});
