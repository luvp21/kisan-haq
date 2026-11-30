import type { Fields } from "../types";
import type { Strings } from "../i18n/types";
import { formatIstDateTime, reportRows } from "../format";

export interface Report {
  id: string;
  /** ISO timestamp of when the farmer confirmed the report. */
  createdAt: string;
  fields: Fields;
}

export function buildReport(fields: Fields, createdAt: Date, id: string): Report {
  return { id, createdAt: createdAt.toISOString(), fields };
}

/** Plain text for sharing. Contains only the report fields, no app internals. */
export function reportText(report: Report, s: Strings): string {
  const lines = [
    s.reportHeader,
    `${s.createdAt}: ${formatIstDateTime(report.createdAt, s.dateLocale)}`,
    ...reportRows(report.fields, s).map((row) => `${row.label}: ${row.value}`),
  ];
  return lines.join("\n");
}
