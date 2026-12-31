// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Footer } from "./Footer";
import { routeTemplate } from "@/lib/report-error";

afterEach(cleanup);

describe("Footer links", () => {
  it("only renders links that resolve", () => {
    const { container } = render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );
    const links = [...container.querySelectorAll("a")];
    expect(links.length).toBeGreaterThan(0);

    for (const link of links) {
      const href = link.getAttribute("href");
      expect(href, link.textContent ?? "link").toBeTruthy();
      const value = href as string;
      if (value.startsWith("/")) {
        expect(routeTemplate(value), value).not.toBe("/*");
      } else {
        expect(() => new URL(value), value).not.toThrow();
      }
    }
  });

  it("points Documentation at the integration guide", () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Documentation" }).getAttribute("href")).toBe(
      `${import.meta.env.VITE_API_URL}/docs.md`,
    );
  });

  it("gives footer links a 44px mobile tap target", () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );
    for (const name of ["Telemetry", "GitHub", "Documentation", "Privacy Policy", "Terms of Service"]) {
      expect(screen.getByRole("link", { name }).className, name).toContain("min-h-11");
    }
  });
});
