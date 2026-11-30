// Validates a model response before it can change the dialog. Anything that
// does not match the rules is dropped and stays null. The model never sets the
// next step; it only proposes field values.

import { makeIso, todayIst } from "../date";
import { redactLongDigits } from "../privacy/redact";
import { CROP_TERMS, PERIOD_TERMS } from "../vocab";
import { AREA_UNITS, CAUSES } from "../types";
import type { AreaUnit, Cause, Fields, Insured } from "../types";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const SURVEY_NUMBER = /^\d[\dA-Za-z/-]{0,19}$/;
const INSURED_VALUES: readonly Insured[] = ["yes", "no", "unsure"];
const MAX_AREA = 10000;
const MAX_VILLAGE_CHARS = 60;

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function cropValue(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const key = value.trim().toLowerCase();
  return Object.keys(CROP_TERMS).includes(key) ? key : null;
}

function dateValue(value: unknown, today: string): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const match = ISO_DATE.exec(value);
  if (!match) {
    return null;
  }
  const iso = makeIso(Number(match[1]), Number(match[2]), Number(match[3]));
  if (iso === null || iso > today) {
    return null;
  }
  return iso;
}

function timeValue(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim().toLowerCase();
  if (CLOCK.test(trimmed) || Object.keys(PERIOD_TERMS).includes(trimmed)) {
    return trimmed;
  }
  return null;
}

function areaValue(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > MAX_AREA) {
    return null;
  }
  return value;
}

function villageValue(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim().slice(0, MAX_VILLAGE_CHARS);
  return trimmed.length === 0 ? null : redactLongDigits(trimmed);
}

function surveyValue(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return SURVEY_NUMBER.test(trimmed) ? trimmed : null;
}

function present(fields: Partial<Record<keyof Fields, unknown>>): Partial<Fields> {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== null && value !== undefined),
  ) as Partial<Fields>;
}

/** Keeps only the fields the model gave in a valid form. Unknown keys are ignored. */
export function validateLlmFields(raw: unknown, now: Date): Partial<Fields> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {};
  }
  const input = raw as Record<string, unknown>;
  const today = todayIst(now);
  const cause: Cause | null = isOneOf(input.cause, CAUSES) ? input.cause : null;
  const areaUnit: AreaUnit | null = isOneOf(input.areaUnit, AREA_UNITS) ? input.areaUnit : null;
  const insured: Insured | null = isOneOf(input.insured, INSURED_VALUES) ? input.insured : null;
  return present({
    crop: cropValue(input.crop),
    cause,
    damageDate: dateValue(input.damageDate, today),
    damageTime: timeValue(input.damageTime),
    area: areaValue(input.area),
    areaUnit,
    village: villageValue(input.village),
    surveyNumber: surveyValue(input.surveyNumber),
    insured,
  });
}
