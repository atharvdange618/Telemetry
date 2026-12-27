import type { FastifyBaseLogger, FastifyInstance, FastifyRequest } from "fastify";
import { errorCode, errorName } from "./logging";

const ALERT_INTERVAL_MS = 15 * 60 * 1000;
// This route answers 503 by design while the alert monitor is off or stale.
const SKIPPED_ROUTES = new Set(["/health/ingestion-alerts"]);

export interface ClientErrorReport {
  name: string;
  route: string;
  frames: string[];
}

export interface ErrorAlerts {
  serverError(route: string, error: unknown): Promise<void>;
  clientError(report: ClientErrorReport): Promise<void>;
}

declare module "fastify" {
  interface FastifyInstance {
    errorAlerts?: ErrorAlerts;
  }
  interface FastifyRequest {
    loggedError?: unknown;
  }
}

// Logs a handled failure and keeps it for the 5xx alert.
export function logRequestError(request: FastifyRequest, error: unknown, message: string): void {
  request.loggedError = error;
  request.log.error({ err: error }, message);
}

export function createErrorAlerts(webhookUrl: string, log: FastifyBaseLogger): ErrorAlerts {
  // ponytail: in memory, so a restart can repeat an alert. Keys are route
  // templates, so the map stays small.
  const lastAlerted = new Map<string, number>();

  async function send(key: string, content: string): Promise<void> {
    const now = Date.now();
    const last = lastAlerted.get(key);
    if (last !== undefined && now - last < ALERT_INTERVAL_MS) return;
    // Claim the slot before posting so concurrent failures send one alert.
    lastAlerted.set(key, now);
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      });
      if (!res.ok) throw new Error(`Discord webhook returned ${res.status}`);
    } catch (error) {
      log.error({ err: error }, "Failed to send error alert");
    }
  }

  return {
    serverError(route, error) {
      const code = errorCode(error) ?? "none";
      return send(`api ${route}`, `API error on \`${route}\`: ${errorName(error)} (code: ${code})`);
    },
    clientError({ name, route, frames }) {
      const stack = frames.length > 0 ? `\n\`\`\`\n${frames.join("\n")}\n\`\`\`` : "";
      return send(`dashboard ${route}`, `Dashboard error on \`${route}\`: ${name}${stack}`);
    },
  };
}

export function registerErrorAlerts(app: FastifyInstance): void {
  const webhookUrl = process.env.ALERT_WEBHOOK_URL;
  if (!webhookUrl) return;

  const alerts = createErrorAlerts(webhookUrl, app.log);
  app.decorate("errorAlerts", alerts);

  app.addHook("onResponse", async (request, reply) => {
    if (reply.statusCode < 500) return;
    const route = request.routeOptions.url ?? "unmatched";
    if (SKIPPED_ROUTES.has(route)) return;
    void alerts.serverError(route, request.loggedError);
  });
}
