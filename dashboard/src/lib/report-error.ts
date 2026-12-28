import { isRouteErrorResponse, matchRoutes, type ClientOnErrorFunction } from "react-router-dom";
import { API_URL } from "./api";

// Keep in sync with clientErrorRoutes in the API's src/lib/schemas.ts.
export const ROUTE_TEMPLATES = [
  "/",
  "/privacy",
  "/terms",
  "/shared/:token",
  "/dashboard",
  "/dashboard/:siteId",
  "/dashboard/:siteId/overview",
  "/dashboard/:siteId/content",
  "/dashboard/:siteId/sources",
  "/dashboard/:siteId/audience",
  "/dashboard/:siteId/conversions",
  "/dashboard/:siteId/performance",
  "/dashboard/:siteId/*",
  "/sites",
  "/settings",
  "/*",
] as const;

type RouteTemplate = (typeof ROUTE_TEMPLATES)[number];

interface ClientErrorReport {
  name: string;
  route: RouteTemplate;
  frames: string[];
}

const templateRoutes = ROUTE_TEMPLATES.map((path) => ({ path }));
const ERROR_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const ASSET_PATH = /^\/assets\/[A-Za-z0-9_-]{1,100}\.js$/;
// Chrome writes "at fn (url:line:col)"; Firefox and Safari write "fn@url:line:col".
const STACK_FRAME = /(https?:\/\/[^\s()]+?):(\d{1,8}):(\d{1,8})\)?$/;
const MAX_FRAMES = 10;
const MAX_REPORTS_PER_PAGE = 5;

const sent = new Set<string>();

export function routeTemplate(pathname: string): RouteTemplate {
  const path = pathname.split(/[?#]/)[0];
  const match = matchRoutes(templateRoutes, { pathname: path })?.[0]?.route.path;
  return ROUTE_TEMPLATES.find((template) => template === match) ?? "/*";
}

function read(error: unknown, key: string): unknown {
  if (typeof error !== "object" || error === null) return undefined;
  return (error as Record<string, unknown>)[key];
}

function errorName(error: unknown): string {
  const name = read(error, "name");
  return typeof name === "string" && ERROR_NAME.test(name) ? name : "Error";
}

// Only this build's own script files. Inline scripts report the page URL,
// which can hold a share token.
function stackFrames(error: unknown): string[] {
  const stack = read(error, "stack");
  if (typeof stack !== "string") return [];
  const message = read(error, "message");
  let body = stack;
  if (typeof message === "string" && message) {
    const header = /^[^\n]*?: /.exec(stack);
    if (header && stack.startsWith(message, header[0].length)) {
      body = stack.slice(header[0].length + message.length);
    }
  }

  const frames: string[] = [];
  for (const line of body.split("\n")) {
    const match = STACK_FRAME.exec(line.trim());
    if (!match) continue;
    let url: URL;
    try {
      url = new URL(match[1]);
    } catch {
      continue;
    }
    if (url.origin !== window.location.origin || !ASSET_PATH.test(url.pathname)) continue;
    frames.push(`${url.pathname}:${match[2]}:${match[3]}`);
    if (frames.length === MAX_FRAMES) break;
  }
  return frames;
}

export function reportError(error: unknown, pathname: string = window.location.pathname): void {
  if (!import.meta.env.PROD || sent.size >= MAX_REPORTS_PER_PAGE) return;
  try {
    const report: ClientErrorReport = {
      name: errorName(error),
      route: routeTemplate(pathname),
      frames: stackFrames(error),
    };
    const body = JSON.stringify(report);
    if (sent.has(body)) return;
    sent.add(body);

    void fetch(`${API_URL}/api/client-errors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
    }).then(
      (res) => {
        if (!res.ok) console.warn(`Error report was rejected with ${res.status}`);
      },
      () => console.warn("Error report could not be sent"),
    );
  } catch {
    console.warn("Error report could not be built");
  }
}

// RouterProvider calls this for every error a route boundary catches, with
// the default error screen or a custom errorElement.
export const reportRouteError: ClientOnErrorFunction = (error, { location }) => {
  console.error("React Router caught the following error during render", error);
  if (isRouteErrorResponse(error) && error.status < 500) return;
  reportError(error, location.pathname);
};

export function installErrorReporting(): () => void {
  if (!import.meta.env.PROD) return () => {};
  const onError = (event: ErrorEvent): void => {
    // Cross-origin scripts and browser warnings arrive without an error object.
    if (event.error == null) return;
    reportError(event.error);
  };
  const onRejection = (event: PromiseRejectionEvent): void => reportError(event.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
