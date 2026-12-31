// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SimpleTable } from "./SimpleTable";

afterEach(cleanup);

describe("SimpleTable", () => {
  it("truncates long labels and keeps the full value in the title", () => {
    const path = "/blog/a-very-long-post-slug/that-keeps-going-and-going?with=query";
    render(
      <SimpleTable
        title="Top Pages"
        data={[{ path, views: 1234 }]}
        labelKey="path"
        valueKey="views"
        valueLabel="Views"
      />,
    );

    expect(screen.getByRole("table").className).toContain("table-fixed");
    const label = screen.getByText(path);
    expect(label.className).toContain("truncate");
    expect(label.getAttribute("title")).toBe(path);
    expect(screen.getByRole("columnheader", { name: "Views" }).className).toContain("w-28");
    expect(screen.getByRole("cell", { name: (1234).toLocaleString() })).toBeTruthy();
  });

  it("leaves a missing label untitled", () => {
    render(
      <SimpleTable
        title="Top Pages"
        data={[{ path: null, views: 3 }]}
        labelKey="path"
        valueKey="views"
        valueLabel="Views"
      />,
    );

    const valueCell = screen.getByRole("cell", { name: "3" });
    expect(valueCell.previousElementSibling?.querySelector("span")?.getAttribute("title")).toBeNull();
  });
});
