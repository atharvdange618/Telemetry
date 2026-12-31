/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const HOST = "https://usetelemetry.vercel.app";
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

const metaContent = (attr: string, key: string): string | undefined =>
  html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1];

describe("share metadata", () => {
  it("ships structured data in the initial HTML", () => {
    const markup = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    expect(markup).toBeDefined();
    const schema: unknown = JSON.parse(markup ?? "");
    expect(schema).toEqual({
      "@context": "https://schema.org",
      "@graph": [
        expect.objectContaining({
          "@type": "WebApplication",
          operatingSystem: "Any operating system with a modern web browser",
        }),
        expect.objectContaining({
          "@type": "Organization",
          logo: `${HOST}/icon-512.png`,
        }),
      ],
    });
    expect(markup).not.toMatch(/"(softwareVersion|aggregateRating|review|ratingValue)"/);
  });

  it("uses absolute production URLs for the share image", () => {
    expect(metaContent("property", "og:image")).toBe(`${HOST}/og-image.png`);
    expect(metaContent("name", "twitter:image")).toBe(`${HOST}/og-image.png`);
  });

  it("includes the share card fields and static canonical link", () => {
    expect(metaContent("property", "og:url")).toBe(`${HOST}/`);
    expect(metaContent("property", "og:image:width")).toBe("1200");
    expect(metaContent("property", "og:image:height")).toBe("630");
    expect(metaContent("property", "og:image:alt")).toBeTruthy();
    expect(html).toContain(`<link rel="canonical" href="${HOST}/" />`);
  });

  it("ships a 1200x630 share image", () => {
    const png = readFileSync(new URL("../../public/og-image.png", import.meta.url));
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });
});
