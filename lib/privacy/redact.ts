// Redacts long ID-like digit runs (Aadhaar, bank account and similar).
// Used on free text before storage or any LLM call. Survey numbers are not
// passed through this, because the spec keeps them.

export const REDACTED = "[redacted]";

// Eight or more digits, optionally separated by single spaces.
// Hyphens are not included, so ISO dates such as 2026-11-29 are kept.
const LONG_DIGIT_RUN = /\d(?: ?\d){7,}/g;

export function redactLongDigits(text: string): string {
  return text.replace(LONG_DIGIT_RUN, REDACTED);
}
