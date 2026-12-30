// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { InfoTooltip } from "./InfoTooltip";

afterEach(cleanup);

it("opens named help on activation and closes it on Escape", async () => {
  render(
    <TooltipProvider>
      <InfoTooltip label="Page Views" content="The number of page views." />
    </TooltipProvider>,
  );

  const trigger = screen.getByRole("button", { name: "About Page Views" });
  fireEvent.click(trigger);
  const tooltip = await screen.findByRole("tooltip");
  expect(tooltip.textContent).toBe("The number of page views.");
  expect(trigger.getAttribute("aria-describedby")).toBe(tooltip.id);

  fireEvent.keyDown(trigger, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
});
