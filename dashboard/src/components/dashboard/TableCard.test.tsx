// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FileText } from "lucide-react";
import { TableCard } from "./TableCard";

afterEach(cleanup);

describe("TableCard", () => {
  it("gives the View all link a 44px mobile tap target", () => {
    render(
      <MemoryRouter>
        <TableCard
          title="Top Pages"
          icon={FileText}
          data={[{ path: "/home", views: 12 }]}
          labelKey="path"
          valueKey="views"
          valueLabel="Views"
          moreHref="/dashboard/site-1/content"
        />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: "View all" });
    expect(link.getAttribute("href")).toBe("/dashboard/site-1/content");
    expect(link.className).toContain("min-h-11");
    expect(link.className).toContain("md:min-h-0");
  });
});
