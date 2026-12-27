import { describe, expect, it } from "vitest";
import config from "../../vercel.json";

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
    const policy = Object.entries(headersFor("/((?!backend/).*)")).find(([key]) =>
      key.startsWith("Content-Security-Policy"),
    )?.[1];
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

  it("caches built assets and never serves the app in their place", () => {
    expect(headersFor("/assets/:path*")).toEqual({
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    expect(config.rewrites.find((rule) => rule.destination === "/index.html")?.source).toBe(
      "/((?!assets/).*)",
    );
  });
});
