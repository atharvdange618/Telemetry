// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";

const origin = window.location.origin;
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
let reporter: typeof import("./report-error");

function errorWith(stack: string[], message = "private-message"): TypeError {
  const error = new TypeError(message);
  error.stack = [`TypeError: ${message}`, ...stack].join("\n");
  return error;
}

function sentReports(): unknown[] {
  return fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as unknown);
}

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("PROD", true);
  fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  window.history.replaceState(null, "", "/");
  reporter = await import("./report-error");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("reportError", () => {
  it("sends the error name, route template and asset frames only", () => {
    window.history.replaceState(null, "", "/shared/private-token?period=private-query#private-hash");
    reporter.reportError(errorWith([
      `    at render (${origin}/assets/index-Ab_1-x.js?v=private-query:12:345)`,
      `    at ${origin}/shared/private-token:1:2`,
      "    at chrome-extension://abc/assets/content.js:1:2",
      "    at https://evil.test/assets/index.js:1:2",
    ]));

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/backend/api/client-errors");
    expect(init).toMatchObject({ method: "POST", credentials: "omit", referrerPolicy: "no-referrer" });
    expect(sentReports()).toEqual([
      { name: "TypeError", route: "/shared/:token", frames: ["/assets/index-Ab_1-x.js:12:345"] },
    ]);
    expect(String(init?.body)).not.toContain("private");
  });

  it("reads Firefox and Safari frames", () => {
    const error = new Error("x");
    error.stack = `render@${origin}/assets/index-abc.js:3:4\n@${origin}/assets/index-abc.js:5:6`;
    reporter.reportError(error);
    expect(sentReports()).toEqual([
      { name: "Error", route: "/", frames: ["/assets/index-abc.js:3:4", "/assets/index-abc.js:5:6"] },
    ]);
  });

  it("ignores frames written inside the message", () => {
    reporter.reportError(errorWith([], `x\n    at ${origin}/assets/private.js:1:2`));
    expect(sentReports()).toEqual([{ name: "TypeError", route: "/", frames: [] }]);
  });

  it("reports a thrown value that is not an Error", () => {
    reporter.reportError("private-string");
    expect(sentReports()).toEqual([{ name: "Error", route: "/", frames: [] }]);
  });

  it("sends nothing outside production builds", () => {
    vi.stubEnv("PROD", false);
    reporter.reportError(new Error("x"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips repeats and caps reports per page load", () => {
    reporter.reportError(new Error("x"));
    reporter.reportError(new Error("y"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    for (let i = 1; i <= 10; i++) reporter.reportError(errorWith([`    at ${origin}/assets/a.js:${i}:1`]));
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("only warns when the report cannot be sent", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    reporter.reportError(new Error("x"));
    await waitFor(() => expect(console.warn).toHaveBeenCalledWith("Error report could not be sent"));
  });
});

describe("routeTemplate", () => {
  it.each([
    ["/", "/"],
    ["/shared/abc", "/shared/:token"],
    ["/dashboard/site1/overview/", "/dashboard/:siteId/overview"],
    ["/dashboard/site1/unknown", "/dashboard/:siteId/*"],
    ["/sites?x=1", "/sites"],
    ["/nope", "/*"],
  ])("maps %s to %s", (path, template) => {
    expect(reporter.routeTemplate(path)).toBe(template);
  });
});

describe("installErrorReporting", () => {
  it("reports uncaught errors and unhandled rejections", () => {
    const uninstall = reporter.installErrorReporting();
    window.dispatchEvent(new ErrorEvent("error", { error: new RangeError("x") }));
    window.dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new SyntaxError("y") }));
    uninstall();
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new EvalError("z") }));

    expect(sentReports()).toEqual([
      { name: "RangeError", route: "/", frames: [] },
      { name: "SyntaxError", route: "/", frames: [] },
    ]);
  });
});

describe("reportRouteError", () => {
  function Crash(): never {
    throw new TypeError("private-message");
  }

  it.each([
    ["the default error screen", undefined, "Unexpected Application Error!"],
    ["a custom errorElement", <p>custom error</p>, "custom error"],
  ])("reports a render crash shown by %s", async (_label, errorElement, shown) => {
    const router = createMemoryRouter(
      [{ errorElement, children: [{ path: "/shared/:token", element: <Crash /> }] }],
      { initialEntries: ["/shared/private-token?x=private-query"] },
    );
    render(<RouterProvider router={router} onError={reporter.reportRouteError} />);

    expect(await screen.findByText(shown)).toBeTruthy();
    await waitFor(() => expect(sentReports()).toEqual([
      { name: "TypeError", route: "/shared/:token", frames: [] },
    ]));
  });

  it("ignores a 404 route response", async () => {
    const router = createMemoryRouter(
      [{
        path: "/",
        loader: () => {
          throw new Response(null, { status: 404 });
        },
        element: <p>home</p>,
        errorElement: <p>missing</p>,
      }],
    );
    render(<RouterProvider router={router} onError={reporter.reportRouteError} />);
    expect(await screen.findByText("missing")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
