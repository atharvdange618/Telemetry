export const API_URL = "/backend";

export async function fetchJSON<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error("Network response was not ok");
  return (await res.json()) as T;
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string | null;

  constructor(status: number, detail: string | null) {
    super(detail ?? `Request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

// Keeps the server's reason for validation and conflict errors.
export async function apiError(res: Response): Promise<ApiError> {
  if (res.status !== 400 && res.status !== 409) return new ApiError(res.status, null);
  const body: unknown = await res.json().catch(() => null);
  const issues = field(body, "errors");
  const issue = Array.isArray(issues) ? text(field(issues[0], "message")) : null;
  return new ApiError(res.status, issue ?? text(field(body, "message")));
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.detail ? error.detail : fallback;
}
