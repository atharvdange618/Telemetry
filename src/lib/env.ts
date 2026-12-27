import { z } from "zod";

const httpUrl = z.url({ protocol: /^https?$/ });
const secret = z.string().trim().min(32);
const envSchema = z.object({
  DATABASE_URL: z.url(),
  BASE_URL: httpUrl,
  FRONTEND_URL: httpUrl,
  GITHUB_URL: httpUrl,
  GITHUB_CLIENT_ID: z.string().trim().min(1),
  GITHUB_CLIENT_SECRET: z.string().trim().min(1),
  COOKIE_SECRET: secret,
  VISITOR_SALT: secret,
});

export function validateEnv(env: NodeJS.ProcessEnv): void {
  const result = envSchema.safeParse(env);
  if (result.success) return;

  const fields = result.error.issues.map((issue) => issue.path.join("."));
  throw new Error(`Invalid or missing environment variables: ${fields.join(", ")}`);
}
