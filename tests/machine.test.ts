import { describe, expect, it } from "vitest";
import { extractRules } from "../lib/extract/rules";
import { initialState, isComplete, reduce, type DialogState } from "../lib/dialog/machine";

const NOW = new Date("2026-11-30T06:00:00Z");

function heard(state: DialogState, text: string): DialogState {
  const extraction = extractRules(text, { now: NOW, expect: state.field });
  return reduce(state, { type: "heard", extraction });
}

function started(): DialogState {
  return reduce(initialState(), { type: "start" });
}

function answeredUpToReview(): DialogState {
  let state = heard(started(), "Kal baarish se do bigha kapas kharab ho gaya.");
  state = heard(state, "subah");
  state = heard(state, "mera gaon Rampur hai");
  state = heard(state, "khasra 45/2");
  return heard(state, "haan");
}

describe("dialog state machine: flow", () => {
  it("starts by asking crop", () => {
    const state = started();
    expect(state.phase).toBe("ask");
    expect(state.field).toBe("crop");
  });

  it("never asks again for a field the demo sentence filled", () => {
    const state = heard(started(), "Kal baarish se do bigha kapas kharab ho gaya.");
    expect(state.field).toBe("damageTime");
    expect(state.fields).toMatchObject({ crop: "cotton", cause: "rain", area: 2, areaUnit: "bigha" });
  });

  it("reaches review after every field is answered", () => {
    const state = answeredUpToReview();
    expect(state.phase).toBe("review");
    expect(state.fields.insured).toBe("yes");
    expect(isComplete(state.fields)).toBe(true);
  });

  it("creates no report without an explicit yes", () => {
    let state = answeredUpToReview();
    state = reduce(state, { type: "silence" });
    state = heard(state, "theek hai shukriya");
    expect(state.phase).not.toBe("done");
  });

  it("completes on yes in review", () => {
    const state = heard(answeredUpToReview(), "haan");
    expect(state.phase).toBe("done");
  });
});

describe("dialog state machine: corrections", () => {
  it("changes only the area on 'Nahi, teen bigha'", () => {
    const before = answeredUpToReview();
    const after = heard(before, "Nahi, teen bigha");
    expect(after.phase).toBe("review");
    expect(after.fields.area).toBe(3);
    expect(after.fields.areaUnit).toBe("bigha");
    expect(after.fields.crop).toBe(before.fields.crop);
    expect(after.fields.cause).toBe(before.fields.cause);
    expect(after.fields.damageDate).toBe(before.fields.damageDate);
    expect(after.fields.village).toBe(before.fields.village);
  });

  it("asks which part is wrong after a bare no, then changes only that field", () => {
    let state = heard(answeredUpToReview(), "nahi");
    expect(state.awaitingWhich).toBe(true);
    state = heard(state, "gaon");
    expect(state.phase).toBe("ask");
    expect(state.field).toBe("village");
    expect(state.returnToReview).toBe(true);
    state = heard(state, "Sanand");
    expect(state.phase).toBe("review");
    expect(state.fields.village).toBe("Sanand");
  });
});

describe("dialog state machine: failures and skips", () => {
  it("counts silence and offers typing after two failures", () => {
    let state = reduce(started(), { type: "silence" });
    state = reduce(state, { type: "silence" });
    expect(state.failures).toBe(2);
    expect(state.field).toBe("crop");
  });

  it("does not allow skipping a required field", () => {
    const state = reduce(started(), { type: "skip" });
    expect(state.field).toBe("crop");
    expect(state.issue).toBe("required");
  });

  it("skips an optional field and does not ask for it again", () => {
    let state = heard(started(), "Kal baarish se do bigha kapas kharab ho gaya.");
    state = reduce(state, { type: "skip" });
    expect(state.field).toBe("village");
    expect(state.skipped).toEqual(["damageTime"]);
  });

  it("asks for a new date after a future date", () => {
    let state = heard(started(), "kapas baarish");
    state = heard(state, "2030-01-01");
    expect(state.field).toBe("damageDate");
    expect(state.issue).toBe("future_date");
    expect(state.fields.damageDate).toBeNull();
  });
});

describe("dialog state machine: back and restart", () => {
  it("goes back to the previous question", () => {
    let state = heard(started(), "kapas");
    expect(state.field).toBe("cause");
    state = heard(state, "pichhe jao");
    expect(state.field).toBe("crop");
  });

  it("restarts from the first question", () => {
    let state = heard(started(), "Kal baarish se do bigha kapas kharab ho gaya.");
    state = heard(state, "shuru se");
    expect(state.field).toBe("crop");
    expect(state.fields.crop).toBeNull();
  });
});
