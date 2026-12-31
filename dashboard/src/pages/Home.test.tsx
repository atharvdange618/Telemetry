// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import Home from "./Home";
import { createQueryClient } from "@/lib/query-client";

vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
});

const fetchMock = vi.fn(() => Promise.resolve(new Response("{}", { status: 401 })));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Home", () => {
  it("does not claim the product stores no personal data", async () => {
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={["/"]}>
          <Home />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByRole("heading", { level: 1 });
    const description = document
      .querySelector('meta[name="description"]')
      ?.getAttribute("content");
    expect(description).toContain("without cookies or cross-site tracking");
    expect(description).not.toMatch(/personal data/i);
  });

  it("exposes a main landmark, a skip link, and a readable comparison table", () => {
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const main = screen.getByRole("main");
    expect(screen.getByRole("link", { name: "Skip to content" }).getAttribute("href")).toBe(`#${main.id}`);
    expect(main.tabIndex).toBe(-1);
    expect(main.contains(screen.getByRole("navigation", { name: "Primary navigation" }))).toBe(false);
    expect(main.contains(screen.getByRole("contentinfo"))).toBe(false);
    expect(screen.getByRole("region", { name: "Tracking code example" }).tabIndex).toBe(0);

    const table = within(screen.getByRole("table", { name: "Telemetry vs. Google Analytics" }));
    expect(table.getByRole("columnheader", { name: "Google Analytics" })).toBeTruthy();
    const row = within(table.getByRole("row", { name: "No cookies Yes No" }));
    expect(row.getByRole("cell", { name: "Yes" })).toBeTruthy();
    expect(row.getByRole("cell", { name: "No" })).toBeTruthy();
  });

  it("wraps the tracking snippet and tightens the comparison table on mobile", () => {
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const code = screen.getByRole("region", { name: "Tracking code example" }).querySelector("code");
    expect(code?.className).toContain("break-all");

    const table = screen.getByRole("table", { name: "Telemetry vs. Google Analytics" });
    const cells = [...table.querySelectorAll("th, td")];
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) {
      expect(cell.className).toContain("px-3");
      expect(cell.className).toContain("sm:px-6");
    }
  });
});
