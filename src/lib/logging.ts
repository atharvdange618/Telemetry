import type { FastifyServerOptions } from "fastify";
import path from "path";

const ERROR_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const ERROR_CODE = /^(P\d{4}|FST_ERR_[A-Z_]+|E[A-Z0-9_]+)$/;
// V8 frames end in "file:line:column", with or without parentheses.
const STACK_FRAME = /^\s+at (?:.*?\()?((?:node:|[A-Za-z]:[\\/]|\/|file:\/\/)[^\s()?#]+):(\d+):(\d+)\)?$/;
const MAX_FRAMES = 10;

export type ErrorDetails = {
  type: string;
  message: "";
  stack: string;
  code?: string;
};

function read(error: unknown, key: string): unknown {
  if (typeof error !== "object" || error === null) return undefined;
  return (error as Record<string, unknown>)[key];
}

export function errorName(error: unknown): string {
  const name = read(error, "name");
  return typeof name === "string" && ERROR_NAME.test(name) ? name : "Error";
}

export function errorCode(error: unknown): string | undefined {
  for (const key of ["code", "errorCode"]) {
    const code = read(error, key);
    if (typeof code === "string" && ERROR_CODE.test(code)) return code;
  }
  return undefined;
}

function displayPath(file: string): string {
  if (file.startsWith("node:")) return file;
  const local = file.replace(/^file:\/\/(?:\/(?=[A-Za-z]:))?/, "");
  const relative = path.relative(process.cwd(), local);
  const shown = relative.startsWith("..") || path.isAbsolute(relative) ? local : relative;
  return shown.replace(/\\/g, "/");
}

// Keeps only file, line and column. The message and function names are dropped.
export function stackFrames(error: unknown): string[] {
  const stack = read(error, "stack");
  if (typeof stack !== "string") return [];
  const message = read(error, "message");
  if (typeof message !== "string") return [];
  // A multiline message can imitate frames, so start reading after it.
  // If the message no longer matches the stack header, keep nothing.
  let start = stack.indexOf("\n");
  if (message) {
    const header = /^[^\n]*?: /.exec(stack);
    const messageAt = header ? header[0].length : 0;
    if (!stack.startsWith(message, messageAt)) return [];
    start = messageAt + message.length;
  }
  if (start < 0) return [];

  const frames: string[] = [];
  for (const line of stack.slice(start).split("\n")) {
    const match = STACK_FRAME.exec(line);
    if (!match) continue;
    frames.push(`${displayPath(match[1])}:${match[2]}:${match[3]}`);
    if (frames.length === MAX_FRAMES) break;
  }
  return frames;
}

export const serverLogger = {
  serializers: {
    req: () => ({}),
    res: () => ({}),
    // Error messages can include URLs, tokens, and database values.
    err(error: unknown): ErrorDetails {
      const details: ErrorDetails = {
        type: errorName(error),
        message: "",
        stack: stackFrames(error).join("\n"),
      };
      const code = errorCode(error);
      return code ? { ...details, code } : details;
    },
  },
} satisfies FastifyServerOptions["logger"];
