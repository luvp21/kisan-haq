// Per-field parsers. Each returns a partial patch of Fields, or nothing.

import {
  AGO_TERMS,
  BACK_TERMS,
  CAUSE_TERMS,
  CHANGE_TERMS,
  CROP_TERMS,
  DAY_BEFORE_TERMS,
  DAY_NOUN_TERMS,
  NO_TERMS,
  PERIOD_TERMS,
  REPEAT_TERMS,
  RESTART_TERMS,
  SLASH_TERMS,
  SURVEY_KEYWORDS,
  TODAY_TERMS,
  UNIT_TERMS,
  UNSURE_TERMS,
  VILLAGE_FILLER,
  VILLAGE_KEYWORDS,
  VILLAGE_STOP,
  YESTERDAY_TERMS,
  YES_TERMS,
} from "../vocab";
import { addDays, makeIso, todayIst } from "../date";
import { redactLongDigits } from "../privacy/redact";
import type { AreaUnit, Cause, Command, Fields, Insured, Issue } from "../types";
import {
  firstMatch,
  hasAny,
  matchTerm,
  parseNumber,
  termIndex,
  wordSet,
  type Words,
} from "./match";

export const CROP_INDEX = termIndex(CROP_TERMS);
export const CAUSE_INDEX = termIndex(CAUSE_TERMS);
export const UNIT_INDEX = termIndex(UNIT_TERMS);
export const PERIOD_INDEX = termIndex(PERIOD_TERMS);

export const YES_SET = wordSet(YES_TERMS);
export const NO_SET = wordSet(NO_TERMS);
export const UNSURE_SET = wordSet(UNSURE_TERMS);
export const COMMAND_SETS: ReadonlyArray<readonly [Command, ReadonlySet<string>]> = [
  ["restart", wordSet(RESTART_TERMS)],
  ["back", wordSet(BACK_TERMS)],
  ["repeat", wordSet(REPEAT_TERMS)],
  ["change", wordSet(CHANGE_TERMS)],
];

const VILLAGE_KEYWORD_SET = wordSet(VILLAGE_KEYWORDS);
const VILLAGE_FILLER_SET = wordSet(VILLAGE_FILLER);
const VILLAGE_STOP_SET = wordSet(VILLAGE_STOP);
const SURVEY_KEYWORD_SET = wordSet(SURVEY_KEYWORDS);
const SLASH_SET = wordSet(SLASH_TERMS);
const TODAY_SET = wordSet(TODAY_TERMS);
const YESTERDAY_SET = wordSet(YESTERDAY_TERMS);
const DAY_BEFORE_SET = wordSet(DAY_BEFORE_TERMS);
const AGO_SET = wordSet(AGO_TERMS);
const DAY_NOUN_SET = wordSet(DAY_NOUN_TERMS);

const CLOCK_PATTERN = /\b([01]?\d|2[0-3]):([0-5]\d)\b/;
const ISO_DATE_PATTERN = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/;
const NUMERIC_DATE_PATTERN = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?\b/;
const SURVEY_VALUE_PATTERN = /^\d[\dA-Za-z/-]{0,19}$/;
const MAX_NAME_WORDS = 4;
const MAX_TIME_WORDS = 4;
const MAX_TIME_CHARS = 40;
const MAX_RELATIVE_DAYS = 60;

export interface DatePatch {
  patch?: Partial<Fields>;
  issue?: Issue;
}

export function cropPatch(words: Words): Partial<Fields> {
  const crop = firstMatch(words, CROP_INDEX);
  return crop === null ? {} : { crop };
}

export function causePatch(words: Words): Partial<Fields> {
  const cause: Cause | null = firstMatch(words, CAUSE_INDEX);
  return cause === null ? {} : { cause };
}

export function areaPatch(words: Words, expectArea: boolean): Partial<Fields> {
  const unitAt = words.findIndex((word) => matchTerm(word, UNIT_INDEX) !== null);
  if (unitAt >= 0) {
    const areaUnit = matchTerm(words[unitAt], UNIT_INDEX) as AreaUnit;
    const area = unitAt > 0 ? parseNumber(words[unitAt - 1]) : null;
    return area !== null && area > 0 ? { area, areaUnit } : { areaUnit };
  }
  if (!expectArea) {
    return {};
  }
  const bare = words.map((word) => parseNumber(word)).find((value) => value !== null && value > 0);
  return bare === undefined ? {} : { area: bare };
}

function explicitDate(raw: string, expectDate: boolean, today: string): string | null {
  const iso = raw.match(ISO_DATE_PATTERN);
  if (iso) {
    return makeIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  const numeric = raw.match(NUMERIC_DATE_PATTERN);
  if (!numeric || (!expectDate && numeric[3] === undefined)) {
    return null;
  }
  const year = numeric[3] === undefined
    ? Number(today.slice(0, 4))
    : Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]);
  return makeIso(year, Number(numeric[2]), Number(numeric[1]));
}

function relativeOffset(words: Words): number | null {
  if (words.some((word) => TODAY_SET.has(word.toLowerCase()))) {
    return 0;
  }
  if (words.some((word) => YESTERDAY_SET.has(word.toLowerCase()))) {
    return 1;
  }
  if (words.some((word) => DAY_BEFORE_SET.has(word.toLowerCase()))) {
    return 2;
  }
  return agoOffset(words);
}

function agoOffset(words: Words): number | null {
  const agoAt = words.findIndex((word) => AGO_SET.has(word.toLowerCase()));
  if (agoAt < 2 || !DAY_NOUN_SET.has(words[agoAt - 1].toLowerCase())) {
    return null;
  }
  const count = parseNumber(words[agoAt - 2]);
  const isValid = count !== null && Number.isInteger(count) && count > 0 && count <= MAX_RELATIVE_DAYS;
  return isValid ? count : null;
}

/** Date from a phrase, or null. Future dates produce an issue, not a value. */
export function datePatch(words: Words, raw: string, now: Date, expectDate: boolean): DatePatch {
  const today = todayIst(now);
  const offset = relativeOffset(words);
  const iso = explicitDate(raw, expectDate, today) ?? (offset === null ? null : addDays(today, -offset));
  if (iso === null) {
    return {};
  }
  return iso > today ? { issue: "future_date" } : { patch: { damageDate: iso } };
}

export function timePatch(words: Words, raw: string, expectTime: boolean, hasCommand: boolean): Partial<Fields> {
  const clock = raw.match(CLOCK_PATTERN);
  if (clock) {
    return { damageTime: `${clock[1].padStart(2, "0")}:${clock[2]}` };
  }
  const period = firstMatch(words, PERIOD_INDEX);
  if (period !== null) {
    return { damageTime: period };
  }
  const isShortAnswer = expectTime && !hasCommand && words.length > 0 && words.length <= MAX_TIME_WORDS;
  return isShortAnswer ? { damageTime: redactLongDigits(raw.trim()).slice(0, MAX_TIME_CHARS) } : {};
}

function takeName(words: Words): string | null {
  const name: string[] = [];
  for (const word of words) {
    if (VILLAGE_STOP_SET.has(word.toLowerCase()) || name.length === MAX_NAME_WORDS) {
      break;
    }
    name.push(word);
  }
  const text = redactLongDigits(name.join(" ")).trim();
  return text.length > 0 ? text : null;
}

function skipFillers(words: Words): number {
  let index = 0;
  while (index < words.length && VILLAGE_FILLER_SET.has(words[index].toLowerCase())) {
    index += 1;
  }
  return index;
}

export function villagePatch(words: Words, expectVillage: boolean, hasCommand: boolean): Partial<Fields> {
  if (hasCommand) {
    return {};
  }
  if (expectVillage) {
    const village = takeName(words.slice(skipFillers(words)));
    return village === null ? {} : { village };
  }
  const keywordAt = words.findIndex((word) => VILLAGE_KEYWORD_SET.has(word.toLowerCase()));
  if (keywordAt < 0) {
    return {};
  }
  const village = takeName(words.slice(keywordAt + 1));
  return village === null ? {} : { village };
}

/** Joins spoken numbers and "by"/"slash" into a survey number, e.g. "પિસ્તાલીસ બાય બે" becomes "45/2". */
function spokenSurvey(words: Words): string | undefined {
  const parts: string[] = [];
  let count = 0;
  for (const word of words) {
    if (SLASH_SET.has(word.toLowerCase())) {
      if (parts.length > 0 && parts[parts.length - 1] !== "/") {
        parts.push("/");
      }
      continue;
    }
    const value = parseNumber(word);
    if (value !== null && Number.isInteger(value)) {
      parts.push(String(value));
      count += 1;
      continue;
    }
    if (parts.length > 0) {
      break;
    }
    // Words before the first number, such as "નંબર" (number), are skipped.
  }
  const joined = parts.join("").replace(/\/$/, "");
  return count > 0 && SURVEY_VALUE_PATTERN.test(joined) ? joined : undefined;
}

export function surveyPatch(words: Words, expectSurvey: boolean, hasCommand: boolean): Partial<Fields> {
  const keywordAt = words.findIndex((word) => SURVEY_KEYWORD_SET.has(word.toLowerCase()));
  let start = -1;
  if (keywordAt >= 0) {
    start = keywordAt + 1;
  } else if (expectSurvey && !hasCommand) {
    start = 0;
  }
  if (start < 0) {
    return {};
  }
  const tail = words.slice(start);
  const value = tail.find((word) => SURVEY_VALUE_PATTERN.test(word)) ?? spokenSurvey(tail);
  return value === undefined ? {} : { surveyNumber: value };
}

export function parseInsured(words: Words): Insured | null {
  if (hasAny(words, UNSURE_SET)) {
    return "unsure";
  }
  if (hasAny(words, YES_SET)) {
    return "yes";
  }
  if (hasAny(words, NO_SET)) {
    return "no";
  }
  return null;
}

export function insuredPatch(words: Words, expectInsured: boolean): Partial<Fields> {
  if (!expectInsured) {
    return {};
  }
  const insured = parseInsured(words);
  return insured === null ? {} : { insured };
}
