// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SEO } from "./SEO";

describe("SEO canonical link", () => {
  beforeEach(() => {
    document.head.innerHTML = '<link rel="canonical" href="https://usetelemetry.vercel.app/" />';
  });

  afterEach(() => {
    cleanup();
    document.head.innerHTML = "";
  });

  it("reuses the static canonical link for the current page", () => {
    const staticLink = document.querySelector('link[rel="canonical"]');
    render(<SEO title="Privacy Policy" description="Privacy policy" canonicalPath="/privacy" />);

    const links = document.querySelectorAll('link[rel="canonical"]');
    expect(links).toHaveLength(1);
    expect(links[0]).toBe(staticLink);
    expect(links[0]?.getAttribute("href")).toBe(`${window.location.origin}/privacy`);
  });

  it("creates a canonical link when the page has none", () => {
    document.head.innerHTML = "";
    render(<SEO title="Terms of Service" description="Terms of service" canonicalPath="/terms" />);

    const links = document.querySelectorAll('link[rel="canonical"]');
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("href")).toBe(`${window.location.origin}/terms`);
  });
});
