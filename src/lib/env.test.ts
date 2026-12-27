import { expect, it } from "vitest";
import { validateEnv } from "./env";

const validEnv = {
  DATABASE_URL: "postgresql://localhost/telemetry",
  BASE_URL: "http://localhost:5173/backend",
  FRONTEND_URL: "http://localhost:5173",
  GITHUB_URL: "https://api.github.com",
  GITHUB_CLIENT_ID: "test-client-id",
  GITHUB_CLIENT_SECRET: "test-client-secret",
  COOKIE_SECRET: "c".repeat(32),
  VISITOR_SALT: "s".repeat(32),
};

it("accepts a complete local API configuration", () => {
  expect(() => validateEnv(validEnv)).not.toThrow();
});

it("reports missing and short secrets by variable name", () => {
  expect(() => validateEnv({ ...validEnv, COOKIE_SECRET: undefined, VISITOR_SALT: "short" }))
    .toThrow(/^Invalid or missing environment variables: COOKIE_SECRET, VISITOR_SALT$/);
});
