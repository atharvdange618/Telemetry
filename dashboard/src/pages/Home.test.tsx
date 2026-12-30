// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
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
});
