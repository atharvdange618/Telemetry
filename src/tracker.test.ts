import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

// The tracker is plain browser JS with no exports, so run it in a vm context
// with just enough of window and document stubbed for it to start up.
const source = readFileSync(join(__dirname, "../public/analytics.js"), "utf8");

type Listener = () => void;
type ClickListener = (event: { target: { closest: () => { href: string } } }) => void;
type SentEvent = Record<string, unknown>;
type TelemetryApi = {
  pageview: () => void;
  goal: (name: string) => void;
  start: () => void;
};

function loadTracker(options: { manualStart?: boolean; paths?: string; path?: string; search?: string } = {}) {
  const sent: SentEvent[] = [];
  const listeners: Record<string, Listener[]> = {};
  const scripts: { onload?: Listener }[] = [];
  const sessionStore = new Map<string, string>();
  const sessionWrites: [string, string][] = [];
  let outboundClick: ClickListener | undefined;
  const location = { hostname: "site.test", pathname: options.path ?? "/post", search: options.search ?? "" };

  const ctx: Record<string, unknown> = {
    URL,
    URLSearchParams,
    navigator: { userAgent: "Mozilla/5.0 Chrome/129.0", language: "en-US" },
    sessionStorage: {
      getItem: (key: string) => sessionStore.get(key) ?? null,
      setItem: (key: string, value: string) => {
        sessionStore.set(key, value);
        sessionWrites.push([key, value]);
      },
    },
    location,
    screen: { width: 1920, height: 1080 },
    pageYOffset: 0,
    performance: { getEntriesByType: () => [], getEntriesByName: () => [] },
    // Run the scroll throttle callback at once.
    setTimeout: (fn: Listener) => {
      fn();
      return null;
    },
    fetch: (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body) as SentEvent);
      return Promise.resolve({ status: 201 });
    },
    addEventListener: (type: string, fn: Listener) => {
      (listeners[type] ??= []).push(fn);
    },
    document: {
      currentScript: {
        src: "https://telemetry.test/analytics.js",
        getAttribute: (name: string) => {
          if (name === "data-tenant-id") return "ctenant00000000000000001";
          if (name === "data-manual-start") return options.manualStart ? "" : null;
          if (name === "data-paths") return options.paths ?? null;
          return null;
        },
      },
      referrer: "",
      visibilityState: "visible",
      documentElement: { scrollHeight: 2000, clientHeight: 1000, scrollTop: 0 },
      addEventListener: (type: string, listener: ClickListener) => {
        if (type === "click") outboundClick = listener;
      },
      createElement: () => {
        const script: { onload?: Listener } = {};
        scripts.push(script);
        return script;
      },
      head: { appendChild: () => {} },
    },
  };
  ctx.window = ctx;

  runInNewContext(source, ctx);

  const fire = (type: string) => listeners[type]?.forEach((fn) => fn());
  const ofType = (type: string) => sent.filter((e) => e.type === type);
  const clickLink = (href: string) => outboundClick?.({ target: { closest: () => ({ href }) } });
  const telemetry = ctx.telemetry as TelemetryApi;
  return { ctx, fire, sent, ofType, scripts, clickLink, sessionWrites, telemetry, location };
}

describe("tracker path allowlist", () => {
  it("does not initialize on excluded paths", () => {
    const { sent, scripts, sessionWrites } = loadTracker({ paths: "/", path: "/dashboard" });
    expect(sent).toHaveLength(0);
    expect(scripts).toHaveLength(0);
    expect(sessionWrites).toHaveLength(0);
  });

  it("captures landing campaign tags and blocks every event after navigation", () => {
    const { ctx, fire, sent, scripts, clickLink, telemetry, location } = loadTracker({
      paths: "/, /about",
      path: "/",
      search: "?utm_source=test",
    });
    expect(sent).toEqual([expect.objectContaining({ type: "pageview", path: "/", utmSource: "test" })]);
    ctx.pageYOffset = 500;
    fire("scroll");
    ctx.webVitals = {
      onLCP: (capture: (metric: { name: string; value: number }) => void) =>
        capture({ name: "LCP", value: 300 }),
      onCLS: () => {},
      onINP: () => {},
    };
    scripts[0].onload?.();
    location.pathname = "/dashboard";
    telemetry.pageview();
    telemetry.goal("signup");
    clickLink("https://other.test/news");
    fire("pagehide");
    expect(sent).toHaveLength(1);
  });
});

describe("tracker manual start", () => {
  it("stores and sends nothing until start() is called", () => {
    const { fire, sent, ofType, scripts, clickLink, sessionWrites, telemetry } = loadTracker({
      manualStart: true,
    });

    expect(sent).toEqual([]);
    expect(sessionWrites).toEqual([]);
    expect(scripts).toEqual([]);

    telemetry.pageview();
    telemetry.goal("signup");
    clickLink("https://other.test/news");
    fire("scroll");
    fire("pagehide");
    expect(sent).toEqual([]);
    expect(sessionWrites).toEqual([]);
    expect(scripts).toEqual([]);

    telemetry.start();

    expect(sessionWrites).toHaveLength(1);
    expect(sessionWrites[0][0]).toBe("_tid");
    expect(scripts).toHaveLength(1);
    expect(ofType("pageview")).toEqual([expect.objectContaining({ sessionId: sessionWrites[0][1] })]);

    telemetry.goal("signup");
    expect(ofType("goal")).toHaveLength(1);
  });

  it("starts only once when start() is called more than once", () => {
    const { ofType, scripts, clickLink, sessionWrites, telemetry } = loadTracker({
      manualStart: true,
    });

    telemetry.start();
    telemetry.start();

    expect(ofType("pageview")).toHaveLength(1);
    expect(scripts).toHaveLength(1);
    expect(sessionWrites).toHaveLength(1);

    clickLink("https://other.test/news");
    expect(ofType("outbound")).toHaveLength(1);
  });

  it("starts automatically without data-manual-start", () => {
    const { ofType, scripts, sessionWrites } = loadTracker();
    expect(ofType("pageview")).toHaveLength(1);
    expect(scripts).toHaveLength(1);
    expect(sessionWrites).toHaveLength(1);
  });
});

it("sends outbound events only for external HTTP or HTTPS links", () => {
  const { ofType, clickLink } = loadTracker();
  clickLink("mailto:hello@example.test");
  clickLink("tel:1234");
  clickLink("https://site.test/internal");
  clickLink("https://other.test/news");
  expect(ofType("outbound")).toEqual([
    expect.objectContaining({ url: "https://other.test/news", domain: "other.test" }),
  ]);
});

describe("tracker scroll depth", () => {
  it("sends the max depth once on pagehide", () => {
    const { ctx, fire, ofType } = loadTracker();
    ctx.pageYOffset = 500;
    fire("scroll");

    fire("pagehide");
    fire("pagehide");

    expect(ofType("scroll")).toEqual([
      expect.objectContaining({ path: "/post", scrollDepth: 50 }),
    ]);
  });

  it("sends nothing when the visitor never scrolled", () => {
    const { fire, ofType } = loadTracker();
    fire("pagehide");
    expect(ofType("scroll")).toEqual([]);
  });
});

describe("tracker performance metrics", () => {
  it("keeps a CLS of 0 and leaves out metrics it never got", () => {
    const { ctx, fire, ofType, scripts } = loadTracker();
    ctx.webVitals = {
      onLCP: (cb: (m: { name: string; value: number }) => void) =>
        cb({ name: "LCP", value: 1200.4 }),
      onCLS: (cb: (m: { name: string; value: number }) => void) =>
        cb({ name: "CLS", value: 0 }),
      onINP: () => {},
    };
    scripts[0].onload?.();

    fire("pagehide");

    const [event] = ofType("performance");
    expect(event).toMatchObject({ lcp: 1200, cls: 0 });
    expect(event).not.toHaveProperty("inp");
  });
});
