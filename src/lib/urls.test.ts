import { describe, expect, it } from "vitest";
import { displayHost, validateTargetUrl } from "./urls";

describe("validateTargetUrl", () => {
  it("accepts https links", () => {
    const result = validateTargetUrl("https://kind365.app/download");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.url).toBe("https://kind365.app/download");
  });

  it("accepts http links", () => {
    expect(validateTargetUrl("http://example.com").ok).toBe(true);
  });

  it("rejects javascript: links", () => {
    const result = validateTargetUrl("javascript:alert(1)");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/http/i);
  });

  it("rejects data: links", () => {
    expect(validateTargetUrl("data:text/html,<script>x</script>").ok).toBe(false);
  });

  it("rejects an empty value", () => {
    expect(validateTargetUrl("   ").ok).toBe(false);
  });

  it("rejects a non-URL", () => {
    expect(validateTargetUrl("not a url").ok).toBe(false);
  });

  it("trims surrounding whitespace", () => {
    const result = validateTargetUrl("  https://kind365.app  ");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.url).toBe("https://kind365.app/");
  });
});

describe("displayHost", () => {
  it("shows the hostname without www", () => {
    expect(displayHost("https://www.kind365.app/download")).toBe("kind365.app");
  });

  it("keeps subdomains", () => {
    expect(displayHost("https://shop.kind365.app/x")).toBe("shop.kind365.app");
  });

  it("never returns the full path", () => {
    expect(displayHost("https://kind365.app/download?campaign=1")).toBe("kind365.app");
  });

  it("falls back to the raw string when it cannot be parsed", () => {
    expect(displayHost("example.com/x")).toBe("example.com/x");
  });

  it("returns an empty string for an empty value", () => {
    expect(displayHost("")).toBe("");
  });
});