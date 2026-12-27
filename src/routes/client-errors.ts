import { FastifyInstance } from "fastify";
import { rejectForeignMutation } from "../hooks/auth";
import { createRateLimiter } from "../lib/rate-limit";
import { clientErrorSchema } from "../lib/schemas";

// Open to signed-out visitors, since the landing and shared pages can fail too.
export async function clientErrorRoutes(app: FastifyInstance) {
  const isRateLimited = createRateLimiter(10, 60_000);

  app.post(
    "/api/client-errors",
    {
      bodyLimit: 4 * 1024,
      async onRequest(request, reply) {
        if (isRateLimited(request.ip)) {
          return reply.header("Retry-After", "60").code(429).send({ message: "Rate limit exceeded" });
        }
        return rejectForeignMutation(request, reply);
      },
    },
    async (request, reply) => {
      const parsed = clientErrorSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: "Invalid request body", errors: parsed.error.issues });
      }
      const report = parsed.data;
      request.log.warn({ clientError: report }, "Dashboard error reported");
      void app.errorAlerts?.clientError(report);
      return reply.code(204).send();
    },
  );
}
