// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SitesPage from "./SitesPage";

vi.mock("@/components/layout/PageHeader", () => ({ PageHeader: () => null }));
vi.mock("@/components/dashboard/ShareLinksDialog", () => ({ ShareLinksDialog: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows when sites last received an event and refreshes after installation", async () => {
  const lastEventAt = "2026-12-27T10:00:00.000Z";
  const site = { id: "site-1", name: "New site", domains: [], apiKey: null };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ tenants: [{ ...site, lastEventAt: null }] }))
    .mockResolvedValueOnce(Response.json({ tenants: [{ ...site, lastEventAt }] }));
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SitesPage />
    </QueryClientProvider>,
  );

  await screen.findByText("No events received yet");
  fireEvent.click(screen.getByRole("button", { name: "Refresh tracking status" }));
  const status = await screen.findByText("Last event received");
  expect(within(status).getByRole("time").getAttribute("datetime")).toBe(lastEventAt);
});
