import { describe, expect, it } from "vitest";
import { promptKey, spokenPrompt } from "../lib/speech/prompt";
import { EN } from "../lib/i18n/en";
import { HI } from "../lib/i18n/hi";
import { extractRules } from "../lib/extract/rules";
import { initialState, reduce, type DialogState } from "../lib/dialog/machine";

const NOW = new Date("2026-11-30T06:00:00Z");

function heard(state: DialogState, text: string): DialogState {
  return reduce(state, { type: "heard", extraction: extractRules(text, { now: NOW, expect: state.field }) });
}

describe("spoken prompts", () => {
  it("speaks the question for the field being asked", () => {
    const state = reduce(initialState(), { type: "start" });
    expect(spokenPrompt(state, EN)).toBe(EN.questions.crop);
  });

  it("speaks the issue before the question", () => {
    let state = reduce(initialState(), { type: "start" });
    state = heard(state, "kapas");
    state = heard(state, "baarish");
    state = heard(state, "2030-01-01");
    expect(spokenPrompt(state, EN)).toBe(`${EN.issues.future_date} ${EN.questions.damageDate}`);
  });

  it("reads the readback with the exact calendar date", () => {
    let state = reduce(initialState(), { type: "start" });
    state = heard(state, "Kal baarish se do bigha kapas kharab ho gaya.");
    state = heard(state, "subah");
    state = heard(state, "mera gaon Rampur hai");
    state = heard(state, "khasra 45/2");
    state = heard(state, "haan");
    expect(state.phase).toBe("review");
    expect(spokenPrompt(state, EN)).toContain(`${EN.fieldLabels.damageDate}: 29 Nov 2026`);
  });

  it("speaks Hindi prompts from the Hindi table", () => {
    const state = reduce(initialState(), { type: "start" });
    expect(spokenPrompt(state, HI)).toBe(HI.questions.crop);
  });
});

describe("prompt key", () => {
  it("changes on a repeat, so the same question is spoken again", () => {
    const state = reduce(initialState(), { type: "start" });
    const repeated = reduce(state, { type: "command", command: "repeat" });
    expect(promptKey(repeated)).not.toBe(promptKey(state));
  });

  it("stays the same when nothing the farmer hears has changed", () => {
    const state = reduce(initialState(), { type: "start" });
    expect(promptKey(state)).toBe(promptKey({ ...state }));
  });
});
