// Browser side of the AI extraction route. The response is validated again
// here, so a bad response from the server cannot change the dialog either.

import type { FieldKey, Fields } from "../types";
import { validateLlmFields } from "./validate";

export type ClientAi =
  | { status: "ok"; fields: Partial<Fields> }
  | { status: "unavailable" }
  | { status: "failed" };

export async function requestAiExtraction(text: string, expect: FieldKey | null): Promise<ClientAi> {
  try {
    const response = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, expect }),
    });
    if (response.status === 503) {
      return { status: "unavailable" };
    }
    if (!response.ok) {
      return { status: "failed" };
    }
    const payload: unknown = await response.json();
    if (typeof payload !== "object" || payload === null) {
      return { status: "failed" };
    }
    const result = payload as { status?: unknown; fields?: unknown };
    if (result.status !== "ok") {
      return { status: "failed" };
    }
    return { status: "ok", fields: validateLlmFields(result.fields, new Date()) };
  } catch {
    return { status: "failed" };
  }
}
