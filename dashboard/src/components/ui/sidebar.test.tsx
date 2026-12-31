// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SidebarMenuButton, SidebarProvider, SidebarTrigger, useSidebar } from "./sidebar";

vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
});

function SidebarProbe() {
  const { open, toggleSidebar } = useSidebar();
  return (
    <button type="button" onClick={toggleSidebar}>
      {open ? "open" : "closed"}
    </button>
  );
}

function renderSidebar() {
  render(
    <SidebarProvider>
      <SidebarProbe />
    </SidebarProvider>,
  );
}

describe("SidebarProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = "sidebar_state=; max-age=0; path=/";
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    document.cookie = "sidebar_state=; max-age=0; path=/";
  });

  it("uses defaultOpen without writing a cookie or storage on mount", () => {
    renderSidebar();

    expect(screen.getByRole("button").textContent).toBe("open");
    expect(localStorage.length).toBe(0);
    expect(document.cookie).not.toContain("sidebar_state");
  });

  it("toggles the sidebar and stores the state in localStorage instead of a cookie", () => {
    renderSidebar();

    fireEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("button").textContent).toBe("closed");
    expect(localStorage.getItem("sidebar_state")).toBe("false");
    expect(document.cookie).not.toContain("sidebar_state");
  });

  it("restores the stored state on mount", () => {
    localStorage.setItem("sidebar_state", "false");
    renderSidebar();

    expect(screen.getByRole("button").textContent).toBe("closed");
  });

  it("falls back to defaultOpen when nothing is stored", () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <SidebarProbe />
      </SidebarProvider>,
    );

    expect(screen.getByRole("button").textContent).toBe("closed");
  });

  it("gives the mobile trigger and menu buttons 44px tap targets", () => {
    render(
      <SidebarProvider>
        <SidebarTrigger />
        <SidebarMenuButton>Overview</SidebarMenuButton>
      </SidebarProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Toggle Sidebar" });
    expect(trigger.className).toContain("size-11");
    expect(trigger.className).toContain("md:size-7");
    const link = screen.getByRole("button", { name: "Overview" });
    expect(link.className).toContain("h-11");
    expect(link.className).toContain("md:h-8");
  });
});
