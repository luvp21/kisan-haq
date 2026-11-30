import { FIELD_ORDER } from "./types";
import type { FieldKey, Fields } from "./types";
import type { Strings } from "./i18n/types";

/** "2026-11-29" becomes "29 Nov 2026". */
export function formatIsoDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** "2026-11-30T14:15:00.000Z" becomes "30 Nov 2026, 7:45 pm" in IST. */
export function formatIstDateTime(isoTimestamp: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(isoTimestamp));
}

/** Display text for one field. Unknown or missing values show "not said". */
export function formatField(field: FieldKey, fields: Fields, s: Strings): string {
  const value = fields[field];
  if (value === null || value === undefined) {
    return s.notSaid;
  }
  switch (field) {
    case "crop":
      return s.crops[String(value)] ?? String(value);
    case "cause":
      return s.causes[value as Fields["cause"] & string];
    case "damageDate":
      return formatIsoDate(String(value));
    case "damageTime":
      return s.periods[String(value)] ?? String(value);
    case "areaUnit":
      return s.units[value as Fields["areaUnit"] & string];
    case "insured":
      return s.insured[value as Fields["insured"] & string];
    default:
      return String(value);
  }
}

export interface ReportRow {
  field: FieldKey;
  label: string;
  value: string;
}

export function reportRows(fields: Fields, s: Strings): ReportRow[] {
  return FIELD_ORDER.map((field) => ({
    field,
    label: s.fieldLabels[field],
    value: formatField(field, fields, s),
  }));
}
