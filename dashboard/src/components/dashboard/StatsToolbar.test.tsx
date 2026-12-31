// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatsToolbar } from "@/components/layout/StatsToolbar";

afterEach(cleanup);

function renderToolbar(overrides: Partial<Parameters<typeof StatsToolbar>[0]> = {}) {
  const onSetPeriod = vi.fn();
  const onToggleCustomRange = vi.fn();
  const onToggleFilters = vi.fn();
  const onExport = vi.fn();
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <StatsToolbar
        siteId="site-1"
        searchParams={new URLSearchParams()}
        period="7d"
        customRange={false}
        showFilters={false}
        hasActiveFilters={false}
        onSetPeriod={onSetPeriod}
        onToggleCustomRange={onToggleCustomRange}
        onToggleFilters={onToggleFilters}
        onExport={onExport}
        {...overrides}
      />
    </QueryClientProvider>,
  );
  return { onSetPeriod, onToggleCustomRange, onToggleFilters, onExport };
}

describe("StatsToolbar", () => {
  it("gives mobile controls a 44px tap target", () => {
    renderToolbar();

    for (const period of ["24h", "7d", "30d", "90d"]) {
      const button = screen.getByRole("button", { name: period });
      expect(button.className, period).toContain("h-11");
      expect(button.className, period).toContain("md:h-7");
    }
    for (const name of ["Custom", "Filters", "Share", "Export data"]) {
      expect(screen.getByRole("button", { name }).className, name).toContain("h-11");
    }
  });

  it("routes the period and toggle buttons to their handlers", () => {
    const { onSetPeriod, onToggleCustomRange, onToggleFilters } = renderToolbar();

    fireEvent.click(screen.getByRole("button", { name: "30d" }));
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));

    expect(onSetPeriod).toHaveBeenCalledWith("30d");
    expect(onToggleCustomRange).toHaveBeenCalledOnce();
    expect(onToggleFilters).toHaveBeenCalledOnce();
  });
});
