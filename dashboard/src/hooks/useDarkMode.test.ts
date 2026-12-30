// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

function mockMatchMedia(matches: boolean) {
  window.matchMedia = ((query: string) =>
    ({ matches, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList) as typeof window.matchMedia;
}

describe("useDarkMode", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    mockMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("applies the system theme on load without writing to storage", async () => {
    mockMatchMedia(true);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    await import("./useDarkMode");

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("writes the theme only when the visitor toggles it", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const { useDarkMode } = await import("./useDarkMode");
    const { result } = renderHook(() => useDarkMode());

    expect(setItem).not.toHaveBeenCalled();

    act(() => result.current.toggleDarkMode());
    expect(result.current.isDark).toBe(true);
    expect(setItem).toHaveBeenCalledWith("darkMode", "true");
    expect(localStorage.getItem("darkMode")).toBe("true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    act(() => result.current.toggleDarkMode());
    expect(result.current.isDark).toBe(false);
    expect(localStorage.getItem("darkMode")).toBe("false");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("reads a stored theme on load without rewriting it", async () => {
    localStorage.setItem("darkMode", "true");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const { useDarkMode } = await import("./useDarkMode");
    const { result } = renderHook(() => useDarkMode());

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(result.current.isDark).toBe(true);
    expect(setItem).not.toHaveBeenCalled();
  });
});
