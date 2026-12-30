// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router-dom";
import { ROUTE_TEMPLATES } from "./lib/report-error";
import { createQueryClient } from "./lib/query-client";
import { useAuthStore } from "./lib/state/auth";
import { routes } from "./routes";
import vercel from "../vercel.json";

// jsdom has no matchMedia, and useDarkMode reads it on import.
vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
});

// Redirects are what's under test, so pages render their name and nothing else.
vi.mock("./pages/dashboard/OverviewPage", () => ({ default: () => <p>overview page</p> }));
vi.mock("./pages/dashboard/ContentPage", () => ({ default: () => <p>content page</p> }));
vi.mock("./pages/dashboard/SourcesPage", () => ({ default: () => null }));
vi.mock("./pages/dashboard/AudiencePage", () => ({ default: () => null }));
vi.mock("./pages/dashboard/ConversionsPage", () => ({ default: () => null }));
vi.mock("./pages/dashboard/PerformancePage", () => ({ default: () => null }));
vi.mock("./pages/SharedDashboardPage", () => ({ default: () => <p>shared dashboard</p> }));
vi.mock("./pages/SitesPage", () => ({
  default: () => {
    if (crashSites) throw new Error("private crash");
    return <p>sites page</p>;
  },
}));
vi.mock("./pages/Home", () => ({ default: () => <p>home page</p> }));

const SITES = [
  { id: "s1", name: "Site One", domains: ["https://one.test"] },
  { id: "s2", name: "Site Two", domains: ["https://two.test"] },
];

let tenants = SITES;
let signedIn = true;
let crashSites = false;
const fetchMock = vi.fn((input: RequestInfo | URL) => {
  const url = String(input);
  const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  if (url.endsWith("/me")) return signedIn ? json({ user: { id: "u1" } }) : json({}, 401);
  if (url.endsWith("/api/tenants")) return json({ tenants });
  return json({});
});

function renderAt(url: string) {
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const at = (router: ReturnType<typeof renderAt>) =>
  router.state.location.pathname + router.state.location.search;

beforeEach(() => {
  tenants = SITES;
  signedIn = true;
  crashSites = false;
  useAuthStore.setState({ user: null });
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("dashboard redirects", () => {
  it("sends /dashboard to the first site's overview", async () => {
    const router = renderAt("/dashboard");
    expect(await screen.findByText("overview page", {}, { timeout: 4000 })).toBeTruthy();
    expect(at(router)).toBe("/dashboard/s1/overview");
  });

  it("moves old ?tenant= links onto the path and keeps the rest", async () => {
    const router = renderAt("/dashboard?tenant=s2&period=7d");
    await waitFor(() => expect(at(router)).toBe("/dashboard/s2/overview?period=7d"));
  });

  it("opens overview for a bare site path", async () => {
    const router = renderAt("/dashboard/s1?period=90d");
    await waitFor(() => expect(at(router)).toBe("/dashboard/s1/overview?period=90d"));
  });

  it("sends unknown page slugs to overview without looping", async () => {
    const router = renderAt("/dashboard/s1/foo?period=30d");
    await waitFor(() => expect(at(router)).toBe("/dashboard/s1/overview?period=30d"));
    expect(await screen.findByText("overview page")).toBeTruthy();
  });

  it("sends deeper unknown paths to overview too", async () => {
    const router = renderAt("/dashboard/s1/foo/bar?period=30d");
    await waitFor(() => expect(at(router)).toBe("/dashboard/s1/overview?period=30d"));
  });

  it("sends an unknown site to the first site, keeping the query, without fetching stats", async () => {
    const router = renderAt("/dashboard/gone/content?period=30d");
    await waitFor(() => expect(at(router)).toBe("/dashboard/s1/overview?period=30d"));
    const statsCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/stats/"));
    expect(statsCalls).toEqual([]);
  });

  it("keeps the page title with a trailing slash", async () => {
    renderAt("/dashboard/s1/content/?period=30d");
    expect(await screen.findByRole("heading", { name: "Content" })).toBeTruthy();
    // The page body waits for the site list, so it lands after the header.
    expect(await screen.findByText("content page")).toBeTruthy();
  });

  it("sends an account with no sites to /sites", async () => {
    tenants = [];
    const router = renderAt("/dashboard");
    await waitFor(() => expect(at(router)).toBe("/sites"));
  });
});

describe("error reporting", () => {
  it("has a route template for every dashboard route", () => {
    const collect = (list: RouteObject[], parent = ""): string[] =>
      list.flatMap((route) => {
        const own = route.path === undefined ? parent
          : route.path.startsWith("/") ? route.path : `${parent}/${route.path}`;
        return [...(route.path === undefined ? [] : [own]), ...collect(route.children ?? [], own)];
      });
    expect([...ROUTE_TEMPLATES].sort()).toEqual(collect(routes).sort());
  });
});

describe("not found and error pages", () => {
  const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute("content");

  it("shows the not found page on an unknown URL", async () => {
    const router = renderAt("/does-not-exist");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(at(router)).toBe("/does-not-exist");
    expect(robots()).toBe("noindex, nofollow");

    fireEvent.click(screen.getByRole("link", { name: "Go to homepage" }));
    expect(await screen.findByText("home page")).toBeTruthy();
  });

  it("shows the error page when a route crashes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    crashSites = true;
    renderAt("/sites");

    expect(await screen.findByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
    expect(screen.queryByText(/private crash/)).toBeNull();
    expect(robots()).toBe("noindex, nofollow");

    fireEvent.click(screen.getByRole("link", { name: "Go to homepage" }));
    expect(await screen.findByText("home page")).toBeTruthy();
  });

  it("shows the not found page for a 404 route response", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const router = createMemoryRouter([
      {
        errorElement: routes[0].errorElement,
        children: [{
          path: "/",
          loader: () => {
            throw new Response(null, { status: 404 });
          },
          element: <p>unreachable</p>,
        }],
      },
    ]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeTruthy();
  });

  it("has a Vercel rewrite for every known route", () => {
    const sources = vercel.rewrites.filter((rule) => rule.destination === "/index.html").map((rule) => rule.source);
    for (const template of ROUTE_TEMPLATES) {
      if (template === "/" || template === "/*") continue;
      const covered = sources.some((source) => source === template
        || (source.endsWith("/:path*") && `${template}/`.startsWith(source.slice(0, -":path*".length))));
      expect(covered, template).toBe(true);
    }
  });

  it("keeps a loading state while the session is checked after the route loads", async () => {
    fetchMock.mockImplementationOnce(() => new Promise<Response>(() => {}));
    renderAt("/sites");
    expect(await screen.findByText("Loading your dashboard")).toBeTruthy();
  });
});

describe("other routes", () => {
  it("shows the initial loading state on a direct visit to a lazy route", async () => {
    renderAt("/shared/example-token");
    expect(screen.getByRole("status").textContent).toBe("Loading page");
    expect(await screen.findByText("shared dashboard")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("opens /privacy for a signed-out visitor", async () => {
    signedIn = false;
    const router = renderAt("/privacy");
    expect(await screen.findByRole("heading", { level: 1, name: "Privacy Policy" })).toBeTruthy();
    expect(at(router)).toBe("/privacy");
  });

  it("opens /terms for a signed-out visitor", async () => {
    signedIn = false;
    const router = renderAt("/terms");
    expect(await screen.findByRole("heading", { level: 1, name: "Terms of Service" })).toBeTruthy();
    expect(at(router)).toBe("/terms");
  });

  it("redirects /settings to /sites", async () => {
    const router = renderAt("/settings");
    await waitFor(() => expect(at(router)).toBe("/sites"));
    expect(await screen.findByText("sites page")).toBeTruthy();
  });

  it("sends a signed-out visitor home", async () => {
    signedIn = false;
    const router = renderAt("/dashboard/s1/overview");
    await waitFor(() => expect(at(router)).toBe("/"));
  });
});
