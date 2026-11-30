// Shared types for the crop damage report flow.

export const FIELD_ORDER = [
  "crop",
  "cause",
  "damageDate",
  "damageTime",
  "area",
  "areaUnit",
  "village",
  "surveyNumber",
  "insured",
] as const;

export type FieldKey = (typeof FIELD_ORDER)[number];

// A report cannot be created without these. Other fields may be skipped.
export const REQUIRED_FIELDS: readonly FieldKey[] = [
  "crop",
  "cause",
  "damageDate",
  "area",
  "areaUnit",
];

export const CAUSES = [
  "rain",
  "hail",
  "flood",
  "drought",
  "pest",
  "disease",
  "storm",
  "fire",
  "other",
] as const;
export type Cause = (typeof CAUSES)[number];

export const AREA_UNITS = ["bigha", "acre", "hectare", "guntha"] as const;
export type AreaUnit = (typeof AREA_UNITS)[number];

export type Insured = "yes" | "no" | "unsure";

export interface Fields {
  /** Canonical English key from CROP_TERMS, e.g. "cotton". */
  crop: string | null;
  cause: Cause | null;
  /** Calendar date in IST, YYYY-MM-DD. */
  damageDate: string | null;
  /** "HH:MM", a period such as "morning", or short free text. */
  damageTime: string | null;
  area: number | null;
  /** Stored as the farmer's unit. Never converted. */
  areaUnit: AreaUnit | null;
  village: string | null;
  surveyNumber: string | null;
  insured: Insured | null;
}

export type Command = "yes" | "no" | "repeat" | "back" | "restart" | "change";

export type Issue = "future_date" | "silence" | "unclear" | "required" | "no_back";

export interface Extraction {
  fields: Partial<Fields>;
  command: Command | null;
  /** A field the speaker named, e.g. "area" after "change". */
  target: FieldKey | null;
  issues: Issue[];
}

export function emptyFields(): Fields {
  return {
    crop: null,
    cause: null,
    damageDate: null,
    damageTime: null,
    area: null,
    areaUnit: null,
    village: null,
    surveyNumber: null,
    insured: null,
  };
}
