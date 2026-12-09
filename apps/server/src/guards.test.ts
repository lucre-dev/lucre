import { describe, expect, it } from "vitest";
import { isJsonContentType, normalizeOrigin, originAllowed } from "./guards.js";

describe("server request guards", () => {
  it("normalizes trailing slashes and casing", () => {
    expect(normalizeOrigin("HTTPS://LUCRE.DEV///")).toBe("https://lucre.dev");
  });

  it("checks allowed origins strictly", () => {
    expect(originAllowed("https://lucre.dev", ["https://lucre.dev"])).toBe(true);
    expect(originAllowed("https://evil.example", ["https://lucre.dev"])).toBe(false);
    expect(originAllowed("null", ["https://lucre.dev"])).toBe(false);
    expect(originAllowed(undefined, ["https://lucre.dev"])).toBe(true);
  });

  it("accepts JSON content types only", () => {
    expect(isJsonContentType("application/json")).toBe(true);
    expect(isJsonContentType("application/json; charset=utf-8")).toBe(true);
    expect(isJsonContentType("text/plain")).toBe(false);
    expect(isJsonContentType(undefined)).toBe(false);
  });
});
