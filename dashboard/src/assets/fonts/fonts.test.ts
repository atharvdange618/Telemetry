/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import html from "../../../index.html?raw";
import license from "./OFL.txt?raw";

// Vitest replaces CSS imports with empty strings.
const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");

const fonts = import.meta.glob<string>("./*.woff2", { query: "?inline", import: "default", eager: true });

function byteSize(dataUrl: string): number {
  return atob(dataUrl.slice(dataUrl.indexOf(",") + 1)).length;
}

describe("fonts", () => {
  it("loads no stylesheets from other origins", () => {
    const externalLinks = (html.match(/<link[^>]+>/g) ?? []).filter(
      (tag) => /href="https?:/.test(tag) && !/rel="canonical"/.test(tag),
    );
    expect(externalLinks).toEqual([]);
  });

  it("preloads the sans font", () => {
    expect(html).toMatch(/<link rel="preload" href="\/src\/assets\/fonts\/geist-latin\.woff2" as="font" type="font\/woff2" crossorigin/);
  });

  it.each([
    ["Geist Sans", "geist-latin.woff2"],
    ["Geist Mono", "geist-mono-latin.woff2"],
  ])("declares %s with swap", (family, file) => {
    const face = css.match(/@font-face\s*{[^}]*}/g)?.find((block) => block.includes(`"${family}"`));
    expect(face).toContain("font-display: swap");
    expect(face).toContain(`./assets/fonts/${file}`);
    expect(fonts[`./${file}`]).toBeDefined();
  });

  it("uses Geist Mono for the font-mono utility", () => {
    expect(css).toMatch(/@theme inline\s*{[^}]*--font-mono: "Geist Mono"/);
  });

  it("keeps the fonts under 100 KB", () => {
    const total = Object.values(fonts).reduce((sum, font) => sum + byteSize(font), 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThan(100 * 1024);
  });

  it("ships the font license", () => {
    expect(license).toContain("SIL Open Font License");
  });
});
