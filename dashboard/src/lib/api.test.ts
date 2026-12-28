import { describe, expect, it } from "vitest";
import { apiError, errorMessage } from "./api";

const messageFor = async (res: Response) => errorMessage(await apiError(res), "fallback");

describe("apiError", () => {
  it("uses the first validation issue", async () => {
    const res = Response.json({ message: "Invalid request", errors: [{ message: "Too long" }] }, { status: 400 });
    expect(await messageFor(res)).toBe("Too long");
  });

  it("uses the message when there are no issues", async () => {
    expect(await messageFor(Response.json({ message: "Limit reached" }, { status: 409 }))).toBe("Limit reached");
  });

  it("falls back for other statuses and unreadable bodies", async () => {
    expect(await messageFor(Response.json({ message: "Internal" }, { status: 500 }))).toBe("fallback");
    expect(await messageFor(new Response("oops", { status: 400 }))).toBe("fallback");
    expect(errorMessage(new TypeError("offline"), "fallback")).toBe("fallback");
  });
});
