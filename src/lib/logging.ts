import type { FastifyServerOptions } from "fastify";

export const serverLogger = {
  serializers: {
    req: () => ({}),
    res: () => ({}),
    // Error messages and stacks can include URLs, tokens, and database values.
    err(error: unknown) {
      const details = { type: "Error", message: "", stack: "" };
      if (typeof error !== "object" || error === null) return details;
      for (const key of ["code", "errorCode"] as const) {
        const code = (error as Record<string, unknown>)[key];
        if (typeof code === "string" && /^(P\d{4}|FST_ERR_[A-Z_]+|E[A-Z0-9_]+)$/.test(code)) {
          return { ...details, code };
        }
      }
      return details;
    },
  },
} satisfies FastifyServerOptions["logger"];
