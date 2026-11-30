import { describe, expect, it } from "vitest";
import { extractRules } from "../lib/extract/rules";

// 30 Nov 2026, 11:30 IST
const NOW = new Date("2026-11-30T06:00:00Z");

describe("rule-based extractor: demo sentence", () => {
  it("fills crop, cause, date, area and unit from the demo sentence", () => {
    const result = extractRules("Kal baarish se do bigha kapas kharab ho gaya.", { now: NOW });
    expect(result.fields).toEqual({
      crop: "cotton",
      cause: "rain",
      damageDate: "2026-11-29",
      area: 2,
      areaUnit: "bigha",
    });
    expect(result.command).toBeNull();
    expect(result.issues).toEqual([]);
  });

  it("reads the same facts from a Gujarati sentence", () => {
    const result = extractRules("ગઇકાલે વરસાદથી બે વીઘા કપાસ બગડી ગયો", { now: NOW });
    expect(result.fields).toMatchObject({
      crop: "cotton",
      cause: "rain",
      damageDate: "2026-11-29",
      area: 2,
      areaUnit: "bigha",
    });
  });
});

describe("rule-based extractor: dates", () => {
  it("maps parso to two days ago", () => {
    expect(extractRules("parso", { now: NOW }).fields.damageDate).toBe("2026-11-28");
  });

  it("maps N din pehle to N days ago", () => {
    expect(extractRules("3 din pehle", { now: NOW }).fields.damageDate).toBe("2026-11-27");
  });

  it("reads an ISO calendar date", () => {
    expect(extractRules("2026-11-25", { now: NOW, expect: "damageDate" }).fields.damageDate).toBe("2026-11-25");
  });

  it("reads dd/mm/yyyy", () => {
    expect(extractRules("5/11/2026", { now: NOW, expect: "damageDate" }).fields.damageDate).toBe("2026-11-05");
  });

  it("rejects a future date with an issue and no value", () => {
    const result = extractRules("2030-01-01", { now: NOW, expect: "damageDate" });
    expect(result.fields.damageDate).toBeUndefined();
    expect(result.issues).toEqual(["future_date"]);
  });
});

describe("rule-based extractor: area and unit", () => {
  it("reads number words such as dedh", () => {
    expect(extractRules("dedh bigha", { now: NOW }).fields).toMatchObject({ area: 1.5, areaUnit: "bigha" });
  });

  it("reads a bare number when area is the asked field", () => {
    expect(extractRules("teen", { now: NOW, expect: "area" }).fields).toEqual({ area: 3 });
  });

  it("does not guess a unit it does not know", () => {
    const result = extractRules("2 katha", { now: NOW, expect: "area" });
    expect(result.fields.areaUnit).toBeUndefined();
    expect(result.fields.area).toBe(2);
  });

  it("reads a unit alone when the unit is the asked field", () => {
    expect(extractRules("bigha", { now: NOW, expect: "areaUnit" }).fields).toEqual({ areaUnit: "bigha" });
  });
});

describe("rule-based extractor: commands", () => {
  it("reads yes and no at the start of a readback", () => {
    expect(extractRules("haan", { now: NOW }).command).toBe("yes");
    expect(extractRules("Nahi, teen bigha", { now: NOW })).toMatchObject({
      command: "no",
      fields: { area: 3, areaUnit: "bigha" },
    });
  });

  it("reads repeat, back, restart and change", () => {
    expect(extractRules("dobara bolo", { now: NOW }).command).toBe("repeat");
    expect(extractRules("pichhe jao", { now: NOW }).command).toBe("back");
    expect(extractRules("shuru se", { now: NOW }).command).toBe("restart");
    expect(extractRules("badlo", { now: NOW }).command).toBe("change");
  });

  it("does not read yes or no as the insured answer unless insured is asked", () => {
    expect(extractRules("nahi", { now: NOW, expect: "insured" })).toMatchObject({
      command: null,
      fields: { insured: "no" },
    });
    expect(extractRules("pata nahi", { now: NOW, expect: "insured" }).fields.insured).toBe("unsure");
    expect(extractRules("haan", { now: NOW, expect: "insured" }).fields.insured).toBe("yes");
  });

  it("names a target field after change", () => {
    expect(extractRules("gaon", { now: NOW }).target).toBe("village");
  });
});

describe("rule-based extractor: other fields", () => {
  it("reads a village answer and drops filler words", () => {
    expect(extractRules("mera gaon Rampur hai", { now: NOW, expect: "village" }).fields.village).toBe("Rampur");
  });

  it("does not turn a yes or no answer into a village", () => {
    expect(extractRules("nahi", { now: NOW, expect: "village" }).fields.village).toBeUndefined();
  });

  it("reads a survey number with a slash", () => {
    expect(extractRules("khasra 123/4", { now: NOW }).fields.surveyNumber).toBe("123/4");
  });

  it("keeps a long digit survey number unredacted", () => {
    expect(extractRules("98765432109", { now: NOW, expect: "surveyNumber" }).fields.surveyNumber).toBe("98765432109");
  });

  it("reads a time period and HH:MM", () => {
    expect(extractRules("subah", { now: NOW, expect: "damageTime" }).fields.damageTime).toBe("morning");
    expect(extractRules("8:30", { now: NOW, expect: "damageTime" }).fields.damageTime).toBe("08:30");
  });

  it("redacts long digit runs from a village answer", () => {
    expect(extractRules("Rampur 1234 5678 9012", { now: NOW, expect: "village" }).fields.village).toBe(
      "Rampur [redacted]",
    );
  });
});

describe("rule-based extractor: Gujarati written in Latin letters", () => {
  it("reads a Gujlish sentence into crop, cause, date, area and unit", () => {
    const result = extractRules("kaal varsad thi be vigha kapas bagdi gayo", { now: NOW });
    expect(result.fields).toMatchObject({
      crop: "cotton",
      cause: "rain",
      damageDate: "2026-11-29",
      area: 2,
      areaUnit: "bigha",
    });
  });

  it("reads a Gujlish village answer", () => {
    expect(extractRules("gaam Rampur chhe", { now: NOW }).fields.village).toBe("Rampur");
  });

  it("reads a Gujlish readback correction", () => {
    const result = extractRules("na, traan vigha", { now: NOW });
    expect(result).toMatchObject({ command: "no", fields: { area: 3, areaUnit: "bigha" } });
  });
});

describe("rule-based extractor: Gujarati village answers", () => {
  it("drops the Gujarati possessive before the village name", () => {
    expect(extractRules("મારું ગામ રામપુર છે", { now: NOW, expect: "village" }).fields.village).toBe("રામપુર");
  });

  it("reads a Latin-script Gujarati village answer after the possessive", () => {
    expect(extractRules("marun gaam Rampur chhe", { now: NOW, expect: "village" }).fields.village).toBe("Rampur");
  });
});

describe("rule-based extractor: spoken survey numbers", () => {
  it("joins spoken number words and 'by' into a survey number", () => {
    expect(extractRules("ખસરા નંબર પિસ્તાલીસ બાય બે", { now: NOW, expect: "surveyNumber" }).fields.surveyNumber).toBe("45/2");
  });

  it("joins a digit-by-digit spoken survey number", () => {
    expect(extractRules("ખસરા ચાર પાંચ બે", { now: NOW }).fields.surveyNumber).toBe("452");
  });
});
