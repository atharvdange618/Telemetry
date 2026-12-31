// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ShareLinkConfig } from "@/lib/types/dashboard.types";
import SharedDashboardPage from "./SharedDashboardPage";

vi.mock("@/components/AnalyticsChart", () => ({ default: () => null }));
vi.mock("@/components/dashboard/LocationSection", () => ({ LocationSection: () => null }));
vi.mock("@/components/dashboard/TechSection", () => ({ TechSection: () => null }));
vi.mock("@/components/dashboard/PerformanceSection", () => ({ PerformanceSection: () => null }));
vi.mock("@/components/dashboard/CampaignsSection", () => ({ CampaignsSection: () => null }));

function renderShared(config: ShareLinkConfig, search = "", label = "Weekly") {
  const fetchMock = vi.fn(async (url: string) =>
    url.includes("/stats/")
      ? Response.json({})
      : Response.json({ id: "link-1", label, config, createdAt: "2026-12-20T12:00:00.000Z" }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/shared/share-token${search}`]}>
        <Routes>
          <Route path="/shared/:token" element={<SharedDashboardPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SharedDashboardPage", () => {
  it("shows the saved period and ignores the query string", async () => {
    const fetchMock = renderShared(
      { period: "7d", segments: { browser: "Chrome" } },
      "?period=90d&startDate=2020-01-01T00:00:00.000Z&endDate=2026-01-01T00:00:00.000Z&browser=Firefox",
    );

    expect(await screen.findByText("Shared analytics view · Last 7 days")).toBeTruthy();
    await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(1));

    const stats = fetchMock.mock.calls
      .map(([url]) => new URL(url, window.location.origin))
      .filter((url) => url.pathname.includes("/stats/"));
    for (const url of stats) {
      expect([...url.searchParams.keys()]).toEqual(["tz"]);
    }
    const types = stats.map((url) => url.pathname.split("/").pop());
    expect(types).toContain("summary");
    expect(types).not.toContain("compare");
  });

  it("lets a long label truncate instead of widening the page", async () => {
    const label = "Weekly stakeholder review with a very long label that should never widen a phone page";
    renderShared({ period: "7d" }, "", label);

    const heading = await screen.findByRole("heading", { level: 1, name: label });
    expect(heading.className).toContain("truncate");
    expect(heading.parentElement?.className).toContain("min-w-0");
  });

  it("shows a saved custom range", async () => {
    renderShared({
      period: "24h",
      startDate: new Date("2026-12-01T00:00:00").toISOString(),
      endDate: new Date("2026-12-07T23:59:59").toISOString(),
    });

    expect(await screen.findByText(/Shared analytics view · Dec 1\s*–\s*7, 2026/)).toBeTruthy();
  });
});
