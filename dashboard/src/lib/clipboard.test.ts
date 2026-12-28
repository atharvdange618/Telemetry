// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { copyText } from "./clipboard";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const stub = (writeText: (value: string) => Promise<void>) =>
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

afterEach(() => vi.clearAllMocks());

describe("copyText", () => {
  it("copies the value", async () => {
    const writeText = vi.fn(async () => undefined);
    stub(writeText);
    expect(await copyText("abc")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("abc");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts when the browser refuses", async () => {
    stub(async () => { throw new Error("denied"); });
    expect(await copyText("abc")).toBe(false);
    expect(toast.error).toHaveBeenCalledOnce();
  });
});
