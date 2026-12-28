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
import { ACCOUNT_DATA, VISITOR_DATA } from "@/lib/legal";
import { createQueryClient } from "@/lib/query-client";
import PrivacyPage from "./PrivacyPage";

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

describe("PrivacyPage", () => {
  it("names the operator, contact, and last updated date", () => {
    renderPage(<PrivacyPage />);
    expect(screen.getByText(/Atharv Dange, Pune, India/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "atharvdange618@gmail.com" })[0].getAttribute("href"))
      .toBe("mailto:atharvdange618@gmail.com");
    expect(screen.getByText("December 28, 2026").getAttribute("datetime")).toBe("2026-12-28");
  });

  it("lists every account and visitor data item", () => {
    renderPage(<PrivacyPage />);
    for (const item of [...ACCOUNT_DATA, ...VISITOR_DATA]) {
      expect(screen.getByText(`${item.label}.`)).toBeTruthy();
    }
  });

  it("names each service provider", () => {
    renderPage(<PrivacyPage />);
    for (const name of ["Vercel", "Hostinger", "GitHub", "jsDelivr", "Discord"]) {
      expect(screen.getByText(name)).toBeTruthy();
    }
  });
});

describe("privacy links", () => {
  it.each([
    ["footer", <Footer />],
    ["hero", <HeroSection />],
    ["final call to action", <FinalCtaSection />],
  ])("links to /privacy from the %s", (_name, node) => {
    renderPage(node);
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
  });

  it("links to /privacy from the mobile menu", () => {
    renderPage(<Navigation />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle menu" }));
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
  });
});
