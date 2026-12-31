// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { createQueryClient } from "@/lib/query-client";
import { Navigation } from "./Navigation";

// jsdom has no matchMedia, and useDarkMode reads it on import.
vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
});

let signedIn = false;
const fetchMock = vi.fn((input: RequestInfo | URL) => {
  const ok = String(input).endsWith("/me") && signedIn;
  const body = ok ? { user: { id: "u1", email: "a@b.test", name: null, image: null } } : {};
  return Promise.resolve(new Response(JSON.stringify(body), { status: ok ? 200 : 401 }));
});

function renderNav() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <Navigation />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  signedIn = false;
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Navigation sign-in button", () => {
  it("links a signed-in user to the dashboard", async () => {
    signedIn = true;
    renderNav();
    const link = await screen.findByRole("link", { name: "Go to dashboard" });
    expect(link.getAttribute("href")).toBe("/dashboard");
    expect(screen.queryByRole("link", { name: /sign in/i })).toBeNull();
  });

  it("shows sign in to a signed-out visitor", async () => {
    renderNav();
    await vi.waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/backend/me", expect.anything()),
    );
    const link = screen.getByRole("link", { name: /sign in/i });
    expect(link.getAttribute("href")).toBe("/backend/login/github");
    expect(screen.queryByRole("link", { name: "Go to dashboard" })).toBeNull();
  });

  it("closes the mobile menu on Escape and returns focus to its button", () => {
    renderNav();
    const toggle = screen.getByRole("button", { name: "Toggle menu", expanded: false });
    fireEvent.click(toggle);

    const menu = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(toggle.getAttribute("aria-controls")).toBe(menu.id);
    expect(screen.getByRole("button", { name: "Toggle menu", expanded: true })).toBe(toggle);

    const link = within(menu).getByRole("link", { name: "Features" });
    link.focus();
    fireEvent.keyDown(link, { key: "Escape" });

    expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
  });

  it("gives the mobile menu controls 44px tap targets", () => {
    renderNav();
    const toggle = screen.getByRole("button", { name: "Toggle menu" });
    expect(toggle.className).toContain("size-11");
    fireEvent.click(toggle);

    const menu = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(within(menu).getByRole("button", { name: /Switch to (dark|light) mode/ }).className).toContain("h-11");
    expect(within(menu).getByRole("link", { name: /sign in/i }).className).toContain("h-11");
  });
});
