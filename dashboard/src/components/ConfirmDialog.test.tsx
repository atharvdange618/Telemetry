// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConfirmDialog } from "./ConfirmDialog";

afterEach(cleanup);

function open(onConfirm: () => Promise<unknown>) {
  render(
    <ConfirmDialog
      trigger={<button type="button">Open</button>}
      title="Delete item?"
      description="This can't be undone."
      confirmLabel="Delete"
      pendingLabel="Deleting..."
      onConfirm={onConfirm}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
}

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("ConfirmDialog", () => {
  it("focuses Cancel when opened", () => {
    open(async () => undefined);
    expect(document.activeElement).toBe(button("Cancel"));
  });

  it("stays open and blocks repeat clicks while pending", async () => {
    let finish: () => void = () => {};
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    open(onConfirm);
    fireEvent.click(button("Delete"));

    expect(button("Deleting...").disabled).toBe(true);
    expect(button("Cancel").disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(onConfirm).toHaveBeenCalledOnce();

    finish();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("closes when the action fails", async () => {
    open(async () => { throw new Error("failed"); });
    fireEvent.click(button("Delete"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});
