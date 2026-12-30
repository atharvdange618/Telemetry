// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { FAQSection } from "./FAQSection";

afterEach(cleanup);

describe("FAQSection", () => {
  it("sends Contact us to the operator's email", () => {
    render(<FAQSection />);
    expect(screen.getByRole("link", { name: "Contact us" }).getAttribute("href"))
      .toBe("mailto:atharvdange618@gmail.com");
  });

  it("links the install answer to the integration guide", () => {
    render(<FAQSection />);
    expect(
      screen.getByRole("link", { name: "integration guide" }).getAttribute("href"),
    ).toBe(`${import.meta.env.VITE_API_URL}/docs.md`);
    expect(screen.queryByText(/installation guides for popular platforms/)).toBeNull();
  });

  it("underlines inline links so they can be identified without color", () => {
    render(<FAQSection />);
    expect(screen.getByRole("link", { name: "Contact us" }).classList.contains("underline")).toBe(true);
    expect(screen.getByRole("link", { name: "integration guide" }).classList.contains("underline")).toBe(true);
  });
});
