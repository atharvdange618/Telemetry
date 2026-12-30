// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Footer } from "./Footer";
import { LocationSection } from "./dashboard/LocationSection";

vi.mock("@/components/LocationMap", () => ({ LocationMap: () => null }));

const ATTRIBUTION =
  "This product includes GeoLite2 data created by MaxMind, available from https://www.maxmind.com.";

afterEach(cleanup);

describe("MaxMind attribution", () => {
  it.each([
    ["footer", <Footer />],
    ["location section", <LocationSection data={undefined} />],
  ])("shows the attribution in the %s", (_name, node) => {
    const { container } = render(<MemoryRouter>{node}</MemoryRouter>);
    const text = container.textContent?.replace(/\s+/g, " ");
    expect(text).toContain(ATTRIBUTION);
    expect(screen.getByRole("link", { name: "https://www.maxmind.com" }).getAttribute("href"))
      .toBe("https://www.maxmind.com");
  });
});
