import { FastifyRequest, FastifyReply } from "fastify";

export function rejectForeignMutation(request: FastifyRequest, reply: FastifyReply) {
  const { method } = request;
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;

  const origin = request.headers.origin;
  const dashboardOrigin = URL.parse(process.env.FRONTEND_URL ?? "")?.origin;
  if (!origin || origin !== dashboardOrigin) {
    return reply.code(403).send({ message: "Forbidden origin" });
  }
}

export async function authHook(request: FastifyRequest, reply: FastifyReply) {
  const rejected = rejectForeignMutation(request, reply);
  if (rejected) return rejected;

  try {
    const userId = request.unsignCookie(request.cookies.userId || "");
    if (!userId.valid || !userId.value) {
      reply.status(401).send({ error: "Unauthorized" });
      return;
    }
    request.userId = userId.value;
  } catch (error) {
    return reply.code(401).send({ message: "Unauthorized" });
  }
}
