import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(path.join(__dirname, "../..", file), "utf8");

function schemaFields(): Set<string> {
  const fields = new Set<string>();
  for (const [, model, body] of read("prisma/schema.prisma").matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    for (const [, field] of body.matchAll(/^\s+(\w+)\s+\w/gm)) fields.add(`${model}.${field}`);
  }
  return fields;
}

const listed = [...read("dashboard/src/lib/legal.ts").matchAll(/"([A-Z]\w+\.\w+)"/g)].map(([, field]) => field);

describe("privacy policy data", () => {
  it("lists only fields that exist in the schema", () => {
    const fields = schemaFields();
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((field) => !fields.has(field))).toEqual([]);
  });

  it("covers every visitor field on the Event model", () => {
    const internal = new Set(["Event.id", "Event.tenantId", "Event.tenant"]);
    const event = [...schemaFields()].filter((field) => field.startsWith("Event.") && !internal.has(field));
    expect(event.filter((field) => !listed.includes(field))).toEqual([]);
  });
});
