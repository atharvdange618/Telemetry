// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FunnelSection } from "./FunnelSection";

vi.mock("@/components/charts/funnel-chart", () => ({ FunnelChart: () => null }));
vi.mock("./InfoTooltip", () => ({ InfoTooltip: () => null }));

function renderFunnel(tenantId = "site-1") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FunnelSection tenantId={tenantId} range={{ period: "7d" }} />
    </QueryClientProvider>,
  );
}

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const inputs = () => screen.getAllByRole("textbox", { name: /^Step \d+ path$/ });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("FunnelSection", () => {
  it("stops adding steps at 10", () => {
    renderFunnel();
    for (let i = 0; i < 8; i++) fireEvent.click(button("Add Step"));
    expect(inputs()).toHaveLength(10);
    expect(button("Add Step").disabled).toBe(true);
    expect(screen.getByText("A funnel can have up to 10 steps.")).toBeTruthy();
  });

  it("names the controls for each step as steps are added or removed", () => {
    renderFunnel();
    fireEvent.click(button("Add Step"));
    expect(screen.getByRole("textbox", { name: "Step 3 path" })).toBeTruthy();
    fireEvent.click(button("Remove step 3"));
    expect(screen.queryByRole("textbox", { name: "Step 3 path" })).toBeNull();
    expect(button("Remove step 2").disabled).toBe(true);
  });

  it("explains why Analyze is disabled", () => {
    renderFunnel();
    expect(button("Analyze Funnel").disabled).toBe(false);
    fireEvent.change(inputs()[1], { target: { value: "" } });
    expect(button("Analyze Funnel").disabled).toBe(true);
    expect(screen.getByText("Enter at least 2 page paths to analyze a funnel.")).toBeTruthy();
  });

  it("asks for a site when none is selected", () => {
    renderFunnel("");
    expect(screen.getByText("Pick a site to analyze a funnel.")).toBeTruthy();
  });

  it("shows the server's validation message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(
      { message: "Invalid body", errors: [{ message: "Path is too long" }] },
      { status: 400 },
    )));
    renderFunnel();
    fireEvent.click(button("Analyze Funnel"));
    expect(await screen.findByText("Path is too long")).toBeTruthy();
  });
});
