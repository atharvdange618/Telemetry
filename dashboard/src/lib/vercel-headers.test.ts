/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../../vercel.json";
import viteConfig from "../../vite.config";

const HOST = "https://usetelemetry.vercel.app";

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
      "script-src 'self' https://usetelemetry.hogyoku.cloud https://cdn.jsdelivr.net",
      "img-src 'self' data: https://avatars.githubusercontent.com",
      "style-src 'self' 'unsafe-inline'",
      "connect-src 'self' https://usetelemetry.hogyoku.cloud",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ]);
  });

  it("hides the referrer and indexes nothing on shared pages", () => {
    const sources = config.headers.map((rule) => rule.source);
    expect(sources.indexOf("/shared/:path*")).toBeGreaterThan(sources.indexOf("/(.*)"));
    expect(headersFor("/shared/:path*")).toEqual({
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    });
  });

  it("sends noindex on private app pages", () => {
    expect(headersFor("/dashboard/:path*")).toEqual({ "X-Robots-Tag": "noindex" });
    expect(headersFor("/sites")).toEqual({ "X-Robots-Tag": "noindex" });
  });

  it("keeps private app pages crawlable so crawlers see the noindex tag", () => {
    const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");
    expect(robots).toContain("User-agent: *\nAllow: /\nDisallow: /backend/\n");
    expect(robots).toContain(`Sitemap: ${HOST}/sitemap.xml`);
    expect(robots).not.toMatch(/Disallow: \/(?:dashboard|sites|shared)/);
  });

  it("lists only live production pages in the sitemap", () => {
    const sitemap = readFileSync(new URL("../../public/sitemap.xml", import.meta.url), "utf8");
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(urls).toEqual([`${HOST}/`, `${HOST}/privacy`, `${HOST}/terms`]);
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
