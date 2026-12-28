// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { FinalCtaSection } from "@/components/FinalCtaSection";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/HeroSection";
import { Navigation } from "@/components/Navigation";
import { createQueryClient } from "@/lib/query-client";
import TermsPage from "./TermsPage";

vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
});

function renderPage(node: ReactNode) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 401 })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TermsPage", () => {
  it("names the operator and the last updated date", () => {
    renderPage(<TermsPage />);
    expect(screen.getByText(/Atharv Dange, Pune, India/)).toBeTruthy();
    expect(screen.getByText("December 28, 2026").getAttribute("datetime")).toBe("2026-12-28");
  });

  it("covers use rules, the service terms, and governing law", () => {
    renderPage(<TermsPage />);
    for (const name of ["Acceptable use", "Your visitors", "No personal data in events"]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeTruthy();
    }
    expect(screen.getByText(/provided as is/)).toBeTruthy();
    expect(screen.getByText(/laws of India.*Pune, Maharashtra/)).toBeTruthy();
  });

  it("links to the MIT license and the privacy policy", () => {
    renderPage(<TermsPage />);
    expect(screen.getByRole("link", { name: "MIT License" }).getAttribute("href"))
      .toBe("https://github.com/atharvdange618/Telemetry/blob/main/LICENSE");
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
  });
});

describe("terms links", () => {
  it.each([
    ["footer", <Footer />],
    ["hero", <HeroSection />],
    ["final call to action", <FinalCtaSection />],
  ])("links to /terms from the %s", (_name, node) => {
    renderPage(node);
    expect(screen.getByRole("link", { name: "Terms of Service" }).getAttribute("href")).toBe("/terms");
  });

  it("links to /terms from the mobile menu", () => {
    renderPage(<Navigation />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle menu" }));
    expect(screen.getByRole("link", { name: "Terms of Service" }).getAttribute("href")).toBe("/terms");
  });
});
