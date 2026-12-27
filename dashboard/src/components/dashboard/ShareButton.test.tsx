// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { ShareLink } from "@/lib/types/dashboard.types";
import { ShareButton } from "./ShareButton";
import { ShareLinksDialog } from "./ShareLinksDialog";

const link: ShareLink = {
  id: "link-1",
  token: "share-token",
  tenantId: "site-1",
  label: "Weekly",
  config: { period: "7d", segments: { browser: "Chrome" } },
  createdBy: "user-1",
  createdAt: "2026-12-20T12:00:00.000Z",
};
const shareUrl = `${window.location.origin}/shared/share-token`;

function renderWithClient(node: ReactNode) {
  render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);
}

function openShare(search: string) {
  renderWithClient(<ShareButton tenantId="site-1" searchParams={new URLSearchParams(search)} currentPeriod="7d" />);
  fireEvent.click(screen.getByRole("button", { name: "Share" }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ShareButton", () => {
  it("tells the owner which period and filters viewers see", () => {
    openShare("browser=Chrome");

    expect(screen.getByText("Viewers see only this period (last 7 days) and these filters (browser: Chrome).")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "30d" }));
    expect(screen.getByText(/Viewers see only this period \(last 30 days\)/)).toBeTruthy();
  });

  it("says when no filters apply", () => {
    openShare("");

    expect(screen.getByText("Viewers see only this period (last 7 days), with no filters.")).toBeTruthy();
  });

  it("saves the scope and returns a token-only URL", async () => {
    const fetchMock = vi.fn(async () => Response.json({ shareLink: link }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    openShare("browser=Chrome");

    fireEvent.click(screen.getByRole("button", { name: "Create Link" }));

    expect(await screen.findByDisplayValue(shareUrl)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "/backend/api/share-links",
      expect.objectContaining({ body: JSON.stringify({ tenantId: "site-1", config: link.config }) }),
    );
  });
});

describe("ShareLinksDialog", () => {
  it("copies a token-only URL", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ shareLinks: [link] })));
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderWithClient(<ShareLinksDialog tenantId="site-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Manage Links" }));
    fireEvent.click(await screen.findByRole("button", { name: "Copy link" }));

    expect(writeText).toHaveBeenCalledWith(shareUrl);
  });
});
