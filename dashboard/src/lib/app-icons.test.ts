/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

const publicFile = (name: string): Buffer =>
  readFileSync(new URL(`../../public/${name}`, import.meta.url));

const pngSize = (png: Buffer): [number, number] => [png.readUInt32BE(16), png.readUInt32BE(20)];

describe("app icons", () => {
  it("ships a favicon.ico with 16, 32, and 48 pixel images", () => {
    const ico = publicFile("favicon.ico");
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    expect(count).toBe(3);
    const sizes = Array.from({ length: count }, (_, index) => {
      const entry = 6 + index * 16;
      const width = ico[entry] || 256;
      const height = ico[entry + 1] || 256;
      expect(width).toBe(height);
      return width;
    }).sort((a, b) => a - b);
    expect(sizes).toEqual([16, 32, 48]);
  });

  it("ships the apple touch icon at 180x180", () => {
    expect(pngSize(publicFile("apple-touch-icon.png"))).toEqual([180, 180]);
  });

  it("lists the manifest icons at their real sizes", () => {
    const manifest: { icons: { src: string; sizes: string; type: string }[] } = JSON.parse(
      publicFile("site.webmanifest").toString("utf8"),
    );
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(["192x192", "512x512"]);
    for (const icon of manifest.icons) {
      expect(icon.type).toBe("image/png");
      const png = publicFile(icon.src.replace(/^\//, ""));
      expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(pngSize(png)).toEqual(icon.sizes.split("x").map(Number));
    }
  });

  it("links the manifest and icons from index.html", () => {
    expect(html).toContain('<link rel="alternate icon" href="/favicon.ico" />');
    expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
    expect(html).toContain('<link rel="manifest" href="/site.webmanifest" />');
  });
});
