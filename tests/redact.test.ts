import { describe, expect, it } from "vitest";
import { redactLongDigits } from "../lib/privacy/redact";

describe("redactLongDigits", () => {
  it("redacts a 12-digit Aadhaar-like run, with or without spaces", () => {
    expect(redactLongDigits("aadhaar 1234 5678 9012")).toBe("aadhaar [redacted]");
    expect(redactLongDigits("aadhaar 123456789012")).toBe("aadhaar [redacted]");
  });

  it("keeps short numbers and ISO dates", () => {
    expect(redactLongDigits("2 bigha, khasra 123/4, 2026-11-29")).toBe("2 bigha, khasra 123/4, 2026-11-29");
  });
});
