import { describe, expect, it } from "vitest";
import { addDays, makeIso, todayIst } from "../lib/date";

describe("date helpers", () => {
  it("uses the IST calendar day, not UTC", () => {
    // 20:00 UTC on 30 Nov is already 1 Dec in India.
    expect(todayIst(new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
    expect(todayIst(new Date("2026-11-30T06:00:00Z"))).toBe("2026-11-30");
  });

  it("rejects impossible calendar dates", () => {
    expect(makeIso(2026, 2, 30)).toBeNull();
    expect(makeIso(2026, 11, 29)).toBe("2026-11-29");
  });

  it("adds days across month boundaries", () => {
    expect(addDays("2026-11-30", 2)).toBe("2026-12-02");
    expect(addDays("2026-11-30", -2)).toBe("2026-11-28");
  });
});
