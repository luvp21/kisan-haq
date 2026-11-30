// Word-level matching helpers for the rule-based extractor.

import { NUMBER_TERMS } from "../vocab";

export type Words = readonly string[];

const ASCII_ONLY = /^[\x00-\x7f]*$/;
const MIN_PREFIX_LENGTH = 3;
const NUMBER_PATTERN = /^\d+(\.\d+)?$/;
const NUMBER_INDEX = new Map<string, number>(
  Object.entries(NUMBER_TERMS).map(([word, value]) => [word.toLowerCase(), value]),
);

const lower = (word: string): string => word.toLowerCase();

/** Splits a sentence into words. Keeps digits with slashes and hyphens, such as 123/4. */
export function splitWords(text: string): string[] {
  return text
    .normalize("NFC")
    .split(/[\s,.;:!?।॥"'()[\]{}|]+/u)
    .filter((word) => word.length > 0);
}

export function wordSet(terms: readonly string[]): ReadonlySet<string> {
  return new Set(terms.map(lower));
}

export function termIndex<T extends string>(table: Record<T, readonly string[]>): Map<string, T> {
  const index = new Map<string, T>();
  for (const key of Object.keys(table) as T[]) {
    for (const term of table[key]) {
      index.set(lower(term), key);
    }
  }
  return index;
}

/** Looks up one word. Non-Latin terms also match when the word starts with them. */
export function matchTerm<T>(word: string, index: ReadonlyMap<string, T>): T | null {
  const key = lower(word);
  const exact = index.get(key);
  if (exact !== undefined) {
    return exact;
  }
  if (ASCII_ONLY.test(key)) {
    return null;
  }
  for (const [term, value] of index) {
    if (!ASCII_ONLY.test(term) && term.length >= MIN_PREFIX_LENGTH && key.startsWith(term)) {
      return value;
    }
  }
  return null;
}

export function firstMatch<T>(words: Words, index: ReadonlyMap<string, T>): T | null {
  for (const word of words) {
    const hit = matchTerm(word, index);
    if (hit !== null) {
      return hit;
    }
  }
  return null;
}

export function hasAny(words: Words, set: ReadonlySet<string>): boolean {
  return words.some((word) => set.has(lower(word)));
}

/** Parses a digit or a number word such as "do" or "dedh". Returns null otherwise. */
export function parseNumber(word: string): number | null {
  const key = lower(word);
  if (NUMBER_PATTERN.test(key)) {
    return Number(key);
  }
  return NUMBER_INDEX.get(key) ?? null;
}
