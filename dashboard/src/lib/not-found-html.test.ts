/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { notFoundHtml } from "./not-found-html";

describe("notFoundHtml", () => {
  const index = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

  it("marks the app shell as a noindex not found page", () => {
    const html = notFoundHtml(index);
    expect(html).toContain("<title>Page not found | Telemetry</title>");
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).not.toContain('content="index, follow"');
  });

  it("keeps the app entry so the router can render", () => {
    const html = notFoundHtml(index);
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('src="/src/main.tsx"');
  });
});
