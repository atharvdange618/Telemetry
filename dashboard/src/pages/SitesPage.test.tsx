// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import SitesPage from "./SitesPage";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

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

describe("site forms", () => {
  const site = { id: "site-1", name: "Blog", domains: ["https://blog.test"], apiKey: null, lastEventAt: null };
  let respond: () => Promise<Response>;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method);
  const lastBody = (): unknown => JSON.parse(String(writes().at(-1)?.[1]?.body));
  const nameInput = () => screen.getByLabelText("Site name", { selector: "#new-site-name" });
  const domainsInput = () => screen.getByLabelText("Allowed domains");
  const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
  const create = () => fireEvent.click(screen.getByRole("button", { name: "Create" }));

  async function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <SitesPage />
      </QueryClientProvider>,
    );
    await screen.findByText("Blog");
  }

  beforeEach(() => {
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    respond = async () => Response.json({ tenant: site });
    fetchMock = vi.fn<typeof fetch>(async (_url, init) =>
      init?.method ? respond() : Response.json({ tenants: [site] }),
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  it.each([
    ["", "Enter a site name."],
    ["ab", "Use at least 3 characters."],
    ["a".repeat(101), "Use 100 characters or fewer."],
  ])("rejects the site name %#", async (value, message) => {
    await renderPage();
    type(nameInput(), value);
    create();

    const error = screen.getByRole("alert");
    expect(error.textContent).toBe(message);
    expect(nameInput().getAttribute("aria-invalid")).toBe("true");
    expect(nameInput().getAttribute("aria-describedby")).toBe(error.id);
    expect(document.activeElement).toBe(nameInput());
    expect(writes()).toHaveLength(0);

    type(nameInput(), "Valid name");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an invalid domain next to its field", async () => {
    await renderPage();
    type(nameInput(), "Shop");
    type(domainsInput(), "not a domain");
    create();

    const error = screen.getByRole("alert");
    expect(error.textContent).toBe("Not a valid domain: not a domain");
    expect(domainsInput().getAttribute("aria-describedby")).toBe(error.id);
    expect(writes()).toHaveLength(0);
  });

  it("creates a site and shows progress and success", async () => {
    let finish: (res: Response) => void = () => {};
    respond = () => new Promise((resolve) => { finish = resolve; });
    await renderPage();
    type(nameInput(), " Shop ");
    type(domainsInput(), "shop.test");
    create();

    const pending = await screen.findByRole("button", { name: "Creating..." });
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    expect(lastBody()).toEqual({ name: "Shop", domains: ["https://shop.test"] });

    finish(Response.json({ tenant: site }, { status: 201 }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Site created"));
    expect((nameInput() as HTMLInputElement).value).toBe("");
  });

  it("shows the server's validation message and keeps the input", async () => {
    respond = async () => Response.json(
      { message: "Invalid request body", errors: [{ message: "Name must be at least 3 characters." }] },
      { status: 400 },
    );
    await renderPage();
    type(nameInput(), "Shop");
    create();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Name must be at least 3 characters."));
    expect((nameInput() as HTMLInputElement).value).toBe("Shop");
  });

  it("falls back to a generic message on a server failure", async () => {
    respond = async () => Response.json({ message: "Internal server error" }, { status: 500 });
    await renderPage();
    type(nameInput(), "Shop");
    create();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't create the site. Try again."));
  });

  it("validates and saves a rename", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Rename Blog" }));
    const input = screen.getByDisplayValue("Blog");
    type(input, "x");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("alert").textContent).toBe("Use at least 3 characters.");
    expect(writes()).toHaveLength(0);

    type(input, "Journal");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Site renamed"));
    expect(lastBody()).toEqual({ name: "Journal", domains: site.domains });
  });

  describe.each([
    {
      action: "domain removal",
      trigger: "Remove https://blog.test",
      title: "Remove https://blog.test?",
      description: "Events sent from https://blog.test will be rejected for Blog.",
      confirm: "Remove domain",
      method: "PUT",
      success: "Domains updated",
      failure: "Couldn't update domains. Try again.",
    },
    {
      action: "site deletion",
      trigger: "Delete Site",
      title: "Delete Blog?",
      description: "This permanently deletes Blog",
      confirm: "Delete",
      method: "DELETE",
      success: "Site deleted",
      failure: "Couldn't delete the site. Try again.",
    },
  ])("$action", (c) => {
    async function open() {
      await renderPage();
      fireEvent.click(screen.getByRole("button", { name: c.trigger }));
      return within(await screen.findByRole("alertdialog", { name: c.title }));
    }

    it("explains the action and does nothing on cancel", async () => {
      const dialog = await open();
      expect(dialog.getByText(c.description, { exact: false })).toBeTruthy();
      expect(writes()).toHaveLength(0);
      fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(writes()).toHaveLength(0);
    });

    it("sends the request on confirm", async () => {
      if (c.method === "DELETE") respond = async () => new Response(null, { status: 204 });
      const dialog = await open();
      fireEvent.click(dialog.getByRole("button", { name: c.confirm }));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(c.success));
      expect(writes()).toHaveLength(1);
      expect(writes()[0][0]).toBe("/backend/api/tenants/site-1");
      expect(writes()[0][1]?.method).toBe(c.method);
      if (c.method === "PUT") expect(lastBody()).toEqual({ name: "Blog", domains: [] });
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    });

    it("shows an error toast when the request fails", async () => {
      respond = async () => Response.json({}, { status: 500 });
      const dialog = await open();
      fireEvent.click(dialog.getByRole("button", { name: c.confirm }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(c.failure));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    });
  });

  it("gives each domain remove button a 44px mobile target", async () => {
    await renderPage();
    const remove = screen.getByRole("button", { name: "Remove https://blog.test" });
    expect(remove.className).toContain("size-11");
    expect(remove.className).toContain("md:size-6");
    expect(remove.closest("[data-slot='badge']")?.className).toContain("max-w-full");
  });

  describe("add domain", () => {
    const domainInput = () => screen.getByLabelText("Add a domain") as HTMLInputElement;
    const add = () => fireEvent.click(screen.getByRole("button", { name: "Add" }));

    it.each([
      ["", "Enter a domain."],
      ["not a domain", "Not a valid domain: not a domain"],
      ["blog.test", "https://blog.test is already added."],
    ])("rejects %j next to its field", async (value, message) => {
      await renderPage();
      type(domainInput(), value);
      add();

      const error = screen.getByRole("alert");
      expect(error.textContent).toBe(message);
      expect(domainInput().getAttribute("aria-invalid")).toBe("true");
      expect(domainInput().getAttribute("aria-describedby")).toBe(error.id);
      expect(document.activeElement).toBe(domainInput());
      expect(toast.error).not.toHaveBeenCalled();
      expect(writes()).toHaveLength(0);

      type(domainInput(), "shop.test");
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("stops at 20 domains", async () => {
      const domains = Array.from({ length: 20 }, (_, i) => `https://s${i}.test`);
      fetchMock.mockImplementation(async () => Response.json({ tenants: [{ ...site, domains }] }));
      await renderPage();
      type(domainInput(), "shop.test");
      add();
      expect(screen.getByRole("alert").textContent).toBe("A site can have up to 20 domains.");
      expect(writes()).toHaveLength(0);
    });

    it("does not add another card's draft", async () => {
      const other = { ...site, id: "site-2", name: "Shop", domains: [] };
      fetchMock.mockImplementation(async () => Response.json({ tenants: [site, other] }));
      await renderPage();
      const [first, second] = screen.getAllByLabelText("Add a domain") as HTMLInputElement[];
      type(first, "draft.test");
      fireEvent.click(screen.getAllByRole("button", { name: "Add" })[1]);

      expect(second.getAttribute("aria-invalid")).toBe("true");
      expect(first.getAttribute("aria-invalid")).toBe("false");
      expect(second.value).toBe("");
      expect(writes()).toHaveLength(0);
    });

    it("adds a domain and shows progress and success", async () => {
      let finish: (res: Response) => void = () => {};
      respond = () => new Promise((resolve) => { finish = resolve; });
      await renderPage();
      type(domainInput(), "shop.test");
      add();

      const pending = await screen.findByRole("button", { name: "Saving..." });
      expect((pending as HTMLButtonElement).disabled).toBe(true);
      expect(lastBody()).toEqual({ name: "Blog", domains: ["https://blog.test", "https://shop.test"] });

      finish(Response.json({ tenant: site }));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Domains updated"));
      expect(domainInput().value).toBe("");
    });

    it("keeps the draft when saving fails", async () => {
      respond = async () => Response.json({}, { status: 500 });
      await renderPage();
      type(domainInput(), "shop.test");
      add();
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't update domains. Try again."));
      expect(domainInput().value).toBe("shop.test");
    });
  });

  it("reports a failed copy", async () => {
    const writeText = vi.fn(async () => { throw new Error("denied"); });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await renderPage();
    fireEvent.click(screen.getByTitle("Copy to clipboard"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Couldn't copy")));
  });
});
