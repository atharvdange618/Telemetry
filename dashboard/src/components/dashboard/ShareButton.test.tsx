// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { ShareLink } from "@/lib/types/dashboard.types";
import { ShareButton } from "./ShareButton";
import { ShareLinksDialog } from "./ShareLinksDialog";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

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
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

function openShare(search: string) {
  renderWithClient(<ShareButton tenantId="site-1" searchParams={new URLSearchParams(search)} currentPeriod="7d" />);
  fireEvent.click(screen.getByRole("button", { name: "Share" }));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("ShareButton", () => {
  it("tells the owner which period and filters viewers see", () => {
    openShare("browser=Chrome");

    expect(screen.getByText("Viewers see only this period (last 7 days) and these filters (browser: Chrome).")).toBeTruthy();
    expect(screen.getByRole("button", { name: "7d", pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "30d", pressed: false }));
    expect(screen.getByRole("button", { name: "30d", pressed: true })).toBeTruthy();
    expect(screen.getByText(/Viewers see only this period \(last 30 days\)/)).toBeTruthy();
  });

  it("says when no filters apply", () => {
    openShare("");

    expect(screen.getByText("Viewers see only this period (last 7 days), with no filters.")).toBeTruthy();
  });

  it("gives the share trigger a 44px mobile tap target", () => {
    renderWithClient(
      <ShareButton tenantId="site-1" searchParams={new URLSearchParams("")} currentPeriod="7d" />,
    );

    const trigger = screen.getByRole("button", { name: "Share" });
    expect(trigger.className).toContain("h-11");
    expect(trigger.className).toContain("md:h-8");
  });

  it("saves the scope and returns a token-only URL", async () => {
    const fetchMock = vi.fn(async () => Response.json({ shareLink: link }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    openShare("browser=Chrome");

    fireEvent.click(screen.getByRole("button", { name: "Create Link" }));

    const url = await screen.findByRole<HTMLInputElement>("textbox", { name: "Share URL" });
    expect(url.value).toBe(shareUrl);
    expect(url.readOnly).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/backend/api/share-links",
      expect.objectContaining({ body: JSON.stringify({ tenantId: "site-1", config: link.config }) }),
    );
  });

  it("caps the label and ignores Enter while a link is being created", async () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetchMock);
    openShare("");
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Link label (optional)" });
    expect(input.maxLength).toBe(100);

    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByRole("button", { name: "Creating..." });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("shows the server's validation message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(
      { message: "Invalid request body", errors: [{ message: "Label is too long" }] },
      { status: 400 },
    )));
    openShare("");
    fireEvent.click(screen.getByRole("button", { name: "Create Link" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Label is too long"));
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

  it("shows an error with a retry when the list fails to load", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({}, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ shareLinks: [link] }));
    vi.stubGlobal("fetch", fetchMock);
    renderWithClient(<ShareLinksDialog tenantId="site-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Manage Links" }));

    expect(await screen.findByText("Couldn't load share links.")).toBeTruthy();
    expect(screen.queryByText(/No share links yet/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Weekly")).toBeTruthy();
  });

  it("stacks each link row on mobile while keeping one set of actions", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ shareLinks: [link] })));
    renderWithClient(<ShareLinksDialog tenantId="site-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Manage Links" }));
    expect(await screen.findByText("Weekly")).toBeTruthy();

    const table = screen.getByRole("table");
    expect(table.className).toContain("block");
    expect(table.className).toContain("sm:table");
    const header = table.querySelector("thead");
    expect(header?.className).toContain("hidden");
    expect(header?.className).toContain("sm:table-header-group");
    const row = table.querySelector("tbody tr");
    expect(row?.className).toContain("flex-col");
    expect(row?.className).toContain("sm:table-row");
    expect(screen.getAllByRole("button", { name: "Copy link" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Delete link" })).toHaveLength(1);
  });

  it("reports a failed copy", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ shareLinks: [link] })));
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    renderWithClient(<ShareLinksDialog tenantId="site-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Manage Links" }));
    fireEvent.click(await screen.findByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Couldn't copy")));
  });

  describe("deleting a link", () => {
    async function open(status = 204, shareLink: ShareLink = link) {
      const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
        if (init?.method !== "DELETE") return Response.json({ shareLinks: [shareLink] });
        return status === 204 ? new Response(null, { status }) : Response.json({}, { status });
      });
      vi.stubGlobal("fetch", fetchMock);
      renderWithClient(<ShareLinksDialog tenantId="site-1" />);
      fireEvent.click(screen.getByRole("button", { name: "Manage Links" }));
      fireEvent.click(await screen.findByRole("button", { name: "Delete link" }));
      const dialog = within(await screen.findByRole("alertdialog"));
      const deletes = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE");
      return { dialog, deletes };
    }

    it("names the link and does nothing on cancel", async () => {
      const { dialog, deletes } = await open();
      expect(dialog.getByRole("heading", { name: "Delete Weekly?" })).toBeTruthy();
      expect(dialog.getByText(/Weekly share link.*Anyone using it will lose access/)).toBeTruthy();
      fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(deletes()).toHaveLength(0);
      expect(screen.getByText("Weekly")).toBeTruthy();
    });

    it("describes an unlabeled link by its view", async () => {
      const { dialog } = await open(204, { ...link, label: null });
      expect(dialog.getByText(/Untitled share link \(7d, browser: Chrome/)).toBeTruthy();
    });

    it("deletes the link on confirm", async () => {
      const { dialog, deletes } = await open();
      fireEvent.click(dialog.getByRole("button", { name: "Delete link" }));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Share link deleted"));
      expect(deletes().map(([url]) => url)).toEqual(["/backend/api/share-links/link-1"]);
    });

    it("shows an error toast when deleting fails", async () => {
      const { dialog } = await open(500);
      fireEvent.click(dialog.getByRole("button", { name: "Delete link" }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed to delete share link"));
    });
  });
});
