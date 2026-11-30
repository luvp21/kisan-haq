import { EN } from "./en";
import { GU } from "./gu";
import { HI } from "./hi";
import type { Strings } from "./types";
import type { SpeechLang } from "../speech/adapter";

export type UiLang = "en" | "hi" | "gu";

export const LANGUAGES: ReadonlyArray<{ ui: UiLang; speech: SpeechLang; label: string }> = [
  { ui: "en", speech: "en-IN", label: "English" },
  { ui: "hi", speech: "hi-IN", label: "हिन्दी" },
  { ui: "gu", speech: "gu-IN", label: "ગુજરાતી" },
];

const STRINGS: Record<UiLang, Strings> = { en: EN, hi: HI, gu: GU };

export function stringsFor(ui: UiLang): Strings {
  return STRINGS[ui];
}

export function speechLangFor(ui: UiLang): SpeechLang {
  return LANGUAGES.find((language) => language.ui === ui)?.speech ?? "en-IN";
}
