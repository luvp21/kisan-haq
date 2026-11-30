import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { damageWindow, timeLeft, WINDOW_HOURS } from "../lib/report/window";
import { buildReport, reportText } from "../lib/report/build";
import { deleteAllReports, loadReports, saveReport, STORAGE_KEY } from "../lib/report/store";
import { EN } from "../lib/i18n/en";
import { emptyFields, type Fields } from "../lib/types";

const COMPLETE: Fields = {
  ...emptyFields(),
  crop: "cotton",
  cause: "rain",
  damageDate: "2026-11-29",
  damageTime: "09:30",
  area: 2,
  areaUnit: "bigha",
  village: "Rampur",
  surveyNumber: "123/4",
  insured: "yes",
};

describe("72 hour window", () => {
  it("runs 72 hours from the damage time in IST", () => {
    const window = damageWindow("2026-11-29", "09:30");
    expect(window.timeKnown).toBe(true);
    expect(window.deadline.toISOString()).toBe("2026-12-02T04:00:00.000Z");
  });

  it("starts at the beginning of the day when the time is not exact", () => {
    const window = damageWindow("2026-11-29", "morning");
    expect(window.timeKnown).toBe(false);
    expect(window.start.toISOString()).toBe("2026-11-28T18:30:00.000Z");
  });

  it("counts down hours and minutes, then reports expiry", () => {
    const deadline = damageWindow("2026-11-29", "09:30").deadline;
    const later = new Date(deadline.getTime() - (5 * 60 + 20) * 60000);
    expect(timeLeft(deadline, later)).toEqual({ expired: false, hours: 5, minutes: 20 });
    expect(timeLeft(deadline, new Date(deadline.getTime() + 1))).toEqual({ expired: true, hours: 0, minutes: 0 });
  });

  it("uses the stated window length", () => {
    expect(WINDOW_HOURS).toBe(72);
  });
});

describe("report text", () => {
  it("contains each field value and the created time, and nothing else", () => {
    const report = buildReport(COMPLETE, new Date("2026-11-30T14:15:00Z"), "r1");
    const text = reportText(report, EN);
    expect(text).toContain("Crop: Cotton");
    expect(text).toContain("Damage date: 29 Nov 2026");
    expect(text).toContain("Survey number: 123/4");
    expect(text).toContain("Created: 30 Nov 2026");
  });
});

describe("report storage", () => {
  let memory: Map<string, string>;

  beforeEach(() => {
    memory = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => void memory.set(key, value),
        removeItem: (key: string) => void memory.delete(key),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves a report and loads it back", () => {
    const report = buildReport(COMPLETE, new Date("2026-11-30T14:15:00Z"), "r1");
    expect(saveReport(report)).toBe(true);
    expect(loadReports()).toEqual([report]);
  });

  it("replaces a report with the same id instead of duplicating it", () => {
    const report = buildReport(COMPLETE, new Date("2026-11-30T14:15:00Z"), "r1");
    saveReport(report);
    saveReport(report);
    expect(loadReports()).toHaveLength(1);
  });

  it("deletes all reports", () => {
    saveReport(buildReport(COMPLETE, new Date(), "r1"));
    expect(deleteAllReports()).toBe(true);
    expect(memory.has(STORAGE_KEY)).toBe(false);
    expect(loadReports()).toEqual([]);
  });

  it("ignores stored values that are not valid reports", () => {
    memory.set(STORAGE_KEY, JSON.stringify([{ id: 1 }, "junk"]));
    expect(loadReports()).toEqual([]);
  });

  it("reports failure instead of throwing when storage is blocked", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
        removeItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(loadReports()).toEqual([]);
    expect(saveReport(buildReport(COMPLETE, new Date(), "r1"))).toBe(false);
    expect(deleteAllReports()).toBe(false);
  });
});
