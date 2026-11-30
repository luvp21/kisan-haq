// Rule-based extractor. Works with no API key. Turns one utterance into an
// Extraction: field values it could read, a command if one was said, and any
// field the speaker named.

import { TARGET_TERMS } from "../vocab";
import type { Command, Extraction, FieldKey, Fields } from "../types";
import { firstMatch, hasAny, splitWords, termIndex, type Words } from "./match";
import {
  COMMAND_SETS,
  NO_SET,
  YES_SET,
  areaPatch,
  causePatch,
  cropPatch,
  datePatch,
  insuredPatch,
  surveyPatch,
  timePatch,
  villagePatch,
} from "./parse";

export interface ExtractContext {
  now: Date;
  /** The field the app is currently asking for, if any. */
  expect?: FieldKey | null;
}

const TARGET_INDEX = termIndex(TARGET_TERMS);

function detectCommand(words: Words, insuredAsked: boolean): Command | null {
  const named = COMMAND_SETS.find(([, set]) => hasAny(words, set));
  if (named) {
    return named[0];
  }
  if (insuredAsked) {
    return null;
  }
  const decision = words.find((word) => YES_SET.has(word.toLowerCase()) || NO_SET.has(word.toLowerCase()));
  if (decision === undefined) {
    return null;
  }
  return YES_SET.has(decision.toLowerCase()) ? "yes" : "no";
}

function compactFields(patch: Partial<Fields>): Partial<Fields> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined && value !== null),
  ) as Partial<Fields>;
}

export function extractRules(text: string, ctx: ExtractContext): Extraction {
  const words = splitWords(text);
  const expect = ctx.expect ?? null;
  const command = detectCommand(words, expect === "insured");
  const hasCommand = command !== null;
  const date = datePatch(words, text, ctx.now, expect === "damageDate");

  const patch: Partial<Fields> = {
    ...cropPatch(words),
    ...causePatch(words),
    ...(date.patch ?? {}),
    ...timePatch(words, text, expect === "damageTime", hasCommand),
    ...areaPatch(words, expect === "area"),
    ...villagePatch(words, expect === "village", hasCommand),
    ...surveyPatch(words, expect === "surveyNumber", hasCommand),
    ...insuredPatch(words, expect === "insured"),
  };

  const target = firstMatch(words, TARGET_INDEX);
  return {
    fields: compactFields(patch),
    command,
    target,
    issues: date.issue === undefined ? [] : [date.issue],
  };
}
