// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { PageHeader } from "./PageHeader";

vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
});

afterEach(cleanup);

describe("PageHeader", () => {
  it("keeps the larger mobile sidebar trigger aligned with the header padding", () => {
    render(
      <SidebarProvider>
        <PageHeader title="Overview" />
      </SidebarProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Toggle Sidebar" });
    expect(trigger.className).toContain("size-11");
    expect(trigger.className).toContain("md:size-7");
    expect(trigger.className).toContain("-ml-3");
    expect(trigger.className).toContain("md:-ml-1");
  });
});
