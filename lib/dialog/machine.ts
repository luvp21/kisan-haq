// Dialog state machine. Pure: state + event -> new state. The LLM and the
// rule-based extractor only produce Extraction values; they never decide the
// next step. A report is created only from the "done" phase, which needs an
// explicit yes.

import { FIELD_ORDER, REQUIRED_FIELDS, emptyFields } from "../types";
import type { Command, Extraction, FieldKey, Fields, Issue } from "../types";

export type Phase = "idle" | "ask" | "review" | "done";

export interface DialogState {
  phase: Phase;
  fields: Fields;
  /** Optional fields the farmer chose to skip. They are not asked again. */
  skipped: readonly FieldKey[];
  /** The question being asked during "ask". */
  field: FieldKey | null;
  /** Questions answered so far, used by "go back". */
  history: readonly FieldKey[];
  /** After a change request, return to review once that field is filled. */
  returnToReview: boolean;
  /** In review after "no": the next answer names the part to change. */
  awaitingWhich: boolean;
  /** Failed attempts on the current question. Two or more means offer typing. */
  failures: number;
  issue: Issue | null;
  /** Field most recently filled, for the readback. */
  notice: FieldKey | null;
  /** Changes on every repeat, so the UI speaks the prompt again. */
  nonce: number;
}

export type DialogEvent =
  | { type: "start" }
  | { type: "heard"; extraction: Extraction }
  | { type: "silence" }
  | { type: "skip" }
  | { type: "command"; command: Command };

export function initialState(): DialogState {
  return {
    phase: "idle",
    fields: emptyFields(),
    skipped: [],
    field: null,
    history: [],
    returnToReview: false,
    awaitingWhich: false,
    failures: 0,
    issue: null,
    notice: null,
    nonce: 0,
  };
}

export function nextField(fields: Fields, skipped: readonly FieldKey[]): FieldKey | null {
  return FIELD_ORDER.find((key) => fields[key] === null && !skipped.includes(key)) ?? null;
}

export function isComplete(fields: Fields): boolean {
  return REQUIRED_FIELDS.every((key) => fields[key] !== null);
}

export function reduce(state: DialogState, event: DialogEvent): DialogState {
  switch (event.type) {
    case "start":
      return state.phase === "idle" ? advance(state) : state;
    case "silence":
      return isListening(state) ? fail(state, "silence") : state;
    case "skip":
      return skipCurrent(state);
    case "command":
      return onCommand(state, event.command, null);
    case "heard":
      return onHeard(state, event.extraction);
  }
}

function isListening(state: DialogState): boolean {
  return state.phase === "ask" || state.phase === "review";
}

function definedOnly(patch: Partial<Fields>): Partial<Fields> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined && value !== null),
  ) as Partial<Fields>;
}

function lastKey(patch: Partial<Fields>): FieldKey | null {
  return FIELD_ORDER.filter((key) => key in patch).at(-1) ?? null;
}

function mergeHeard(state: DialogState, extraction: Extraction): DialogState {
  const patch = definedOnly(extraction.fields);
  return {
    ...state,
    fields: { ...state.fields, ...patch },
    notice: lastKey(patch),
  };
}

function onHeard(state: DialogState, extraction: Extraction): DialogState {
  if (!isListening(state)) {
    return state;
  }
  const hasFields = Object.keys(definedOnly(extraction.fields)).length > 0;
  if (extraction.command !== null && !hasFields) {
    return onCommand(state, extraction.command, extraction.target);
  }
  const merged = mergeHeard(state, extraction);
  if (state.phase === "ask") {
    return onAnswer(state, merged, extraction, hasFields);
  }
  return onReviewFields(state, merged, extraction, hasFields);
}

function onAnswer(
  state: DialogState,
  merged: DialogState,
  extraction: Extraction,
  hasFields: boolean,
): DialogState {
  if (extraction.issues.includes("future_date")) {
    return fail(merged, "future_date");
  }
  if (state.field !== null && merged.fields[state.field] !== null) {
    return progress(merged);
  }
  if (hasFields) {
    // The farmer gave extra facts. Keep asking the same question.
    return { ...merged, nonce: merged.nonce + 1 };
  }
  return fail(merged, "unclear");
}

function onReviewFields(
  state: DialogState,
  merged: DialogState,
  extraction: Extraction,
  hasFields: boolean,
): DialogState {
  if (extraction.issues.includes("future_date")) {
    return fail(state, "future_date");
  }
  if (hasFields) {
    return { ...merged, awaitingWhich: false, issue: null, nonce: merged.nonce + 1 };
  }
  if (extraction.target !== null) {
    return askField(state, extraction.target);
  }
  return fail(state, "unclear");
}

function onCommand(state: DialogState, command: Command, target: FieldKey | null): DialogState {
  if (command === "restart") {
    return restart();
  }
  if (command === "repeat") {
    return repeat(state);
  }
  if (command === "back") {
    return goBack(state);
  }
  if (state.phase === "review") {
    return onReviewCommand(state, command, target);
  }
  return state.phase === "ask" ? fail(state, "unclear") : state;
}

function onReviewCommand(state: DialogState, command: Command, target: FieldKey | null): DialogState {
  if (command === "yes") {
    return complete(state);
  }
  if (target !== null) {
    return askField(state, target);
  }
  if (command === "no" || command === "change") {
    return { ...state, awaitingWhich: true, issue: null };
  }
  return state;
}

function skipCurrent(state: DialogState): DialogState {
  if (state.phase !== "ask" || state.field === null) {
    return state;
  }
  if (REQUIRED_FIELDS.includes(state.field)) {
    return fail(state, "required");
  }
  return advance({ ...state, skipped: [...state.skipped, state.field] });
}

function advance(state: DialogState): DialogState {
  const next = nextField(state.fields, state.skipped);
  const history = state.field !== null && state.field !== next
    ? [...state.history, state.field]
    : [...state.history];
  const cleared: DialogState = {
    ...state,
    history,
    failures: 0,
    issue: null,
    awaitingWhich: false,
    returnToReview: false,
  };
  if (next === null) {
    return { ...cleared, phase: "review", field: null };
  }
  return { ...cleared, phase: "ask", field: next };
}

function progress(state: DialogState): DialogState {
  const answered = state.field !== null && state.fields[state.field] !== null;
  if (state.returnToReview && answered && isComplete(state.fields)) {
    return toReview(state);
  }
  return advance(state);
}

function toReview(state: DialogState): DialogState {
  return {
    ...state,
    phase: "review",
    field: null,
    returnToReview: false,
    awaitingWhich: false,
    failures: 0,
    issue: null,
  };
}

function askField(state: DialogState, field: FieldKey): DialogState {
  return {
    ...state,
    phase: "ask",
    field,
    returnToReview: true,
    awaitingWhich: false,
    failures: 0,
    issue: null,
  };
}

function goBack(state: DialogState): DialogState {
  const previous = state.history.at(-1);
  if (previous === undefined) {
    return { ...state, issue: "no_back" };
  }
  return {
    ...state,
    phase: "ask",
    field: previous,
    history: state.history.slice(0, -1),
    returnToReview: false,
    awaitingWhich: false,
    failures: 0,
    issue: null,
  };
}

function complete(state: DialogState): DialogState {
  if (!isComplete(state.fields)) {
    return state;
  }
  return { ...state, phase: "done", awaitingWhich: false, issue: null };
}

function fail(state: DialogState, issue: Issue): DialogState {
  return { ...state, failures: state.failures + 1, issue };
}

function repeat(state: DialogState): DialogState {
  return { ...state, nonce: state.nonce + 1, issue: null };
}

function restart(): DialogState {
  return reduce(initialState(), { type: "start" });
}
