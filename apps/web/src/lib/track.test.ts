import { describe, expect, it } from "vitest";
import { extensionOf, reasonOf } from "./track";

describe("onboarding events", () => {
  it("folds failure reasons into what the server accepts", () => {
    expect(reasonOf("quota_exceeded")).toBe("quota_exceeded");
    expect(reasonOf("HTTP 413")).toBe("http_413");
    expect(reasonOf("Too Many Requests")).toBe("too_many_requests");
    expect(reasonOf("!!!")).toBe("other");
    expect(reasonOf("x".repeat(60))).toHaveLength(40);
  });

  it("keeps only a plain extension", () => {
    expect(extensionOf("Book.EPUB")).toBe(".epub");
    expect(extensionOf("no-extension")).toBe("");
    expect(extensionOf("weird.ex e")).toBe("");
  });
});
