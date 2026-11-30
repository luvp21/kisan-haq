// Server-side Gemini extraction. Called only from app/api/extract. The key is
// read from the environment and never sent to the browser. The model only
// proposes field values; every value goes through validateLlmFields.
//
// Uses the public REST API with fetch, so no SDK dependency is needed. The
// model name is set by GEMINI_MODEL. Confirm the current ID on
// https://ai.google.dev/gemini-api/docs/models before the demo.

import { todayIst } from "../date";
import { AREA_UNITS, CAUSES } from "../types";
import type { FieldKey, Fields } from "../types";
import { CROP_TERMS, PERIOD_TERMS } from "../vocab";
import { validateLlmFields } from "./validate";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const API_ORIGIN = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 8000;

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export type AiResult =
  | { status: "ok"; fields: Partial<Fields> }
  | { status: "failed"; reason: string };

export function readGeminiConfig(env: Readonly<Record<string, string | undefined>>): GeminiConfig | null {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  const model = env.GEMINI_MODEL?.trim();
  return { apiKey, model: model ? model : DEFAULT_GEMINI_MODEL };
}

// Gemini's OpenAPI-style schema. Types are upper case, as in the REST docs.
const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    crop: { type: "STRING", nullable: true, enum: Object.keys(CROP_TERMS) },
    cause: { type: "STRING", nullable: true, enum: [...CAUSES] },
    damageDate: {
      type: "STRING",
      nullable: true,
      description: "Calendar date YYYY-MM-DD. Null unless the speaker named a day.",
    },
    damageTime: {
      type: "STRING",
      nullable: true,
      description: `HH:MM, or one of: ${Object.keys(PERIOD_TERMS).join(", ")}.`,
    },
    area: { type: "NUMBER", nullable: true },
    areaUnit: { type: "STRING", nullable: true, enum: [...AREA_UNITS] },
    village: { type: "STRING", nullable: true },
    surveyNumber: { type: "STRING", nullable: true },
    insured: { type: "STRING", nullable: true, enum: ["yes", "no", "unsure"] },
  },
};

function systemPrompt(today: string): string {
  return [
    "You extract facts from a farmer's spoken or typed account of crop damage in India.",
    "The text may mix Hindi, Gujarati and English. Keep local crop names as they are.",
    `Today is ${today} (IST). Turn words such as kal (yesterday) or parso into a calendar date.`,
    "Return a value only when the text clearly states it. Use null for anything else. Never guess.",
    "Never return identity numbers, bank details, OTPs or PINs.",
  ].join("\n");
}

function requestBody(text: string, expect: FieldKey | null, now: Date): unknown {
  return {
    systemInstruction: { parts: [{ text: systemPrompt(todayIst(now)) }] },
    contents: [
      {
        role: "user",
        parts: [{ text: `Field being asked: ${expect ?? "none"}\nText: """${text}"""` }],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0,
    },
  };
}

function candidateText(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null;
  }
  const parts = (candidates[0] as { content?: { parts?: unknown } } | null)?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    return null;
  }
  const text = (parts[0] as { text?: unknown } | null)?.text;
  return typeof text === "string" ? text : null;
}

export async function extractWithGemini(
  text: string,
  config: GeminiConfig,
  input: { now: Date; expect: FieldKey | null },
  fetchImpl: typeof fetch = fetch,
): Promise<AiResult> {
  const url = `${API_ORIGIN}/${encodeURIComponent(config.model)}:generateContent`;
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey,
      },
      body: JSON.stringify(requestBody(text, input.expect, input.now)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { status: "failed", reason: "network" };
  }
  if (!response.ok) {
    return { status: "failed", reason: `http_${response.status}` };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { status: "failed", reason: "bad_json" };
  }
  const modelText = candidateText(payload);
  if (modelText === null) {
    return { status: "failed", reason: "empty" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(modelText);
  } catch {
    return { status: "failed", reason: "bad_model_json" };
  }
  return { status: "ok", fields: validateLlmFields(parsed, input.now) };
}
