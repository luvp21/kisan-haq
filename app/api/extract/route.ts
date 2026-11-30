import { extractWithGemini, readGeminiConfig } from "../../../lib/llm/gemini";
import { redactLongDigits } from "../../../lib/privacy/redact";
import { FIELD_ORDER, type FieldKey } from "../../../lib/types";

// Read the key at request time, not at build time.
export const dynamic = "force-dynamic";

const MAX_TEXT_CHARS = 500;

interface ExtractBody {
  text: string;
  expect: FieldKey | null;
}

function parseBody(value: unknown): ExtractBody | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const body = value as Record<string, unknown>;
  if (typeof body.text !== "string") {
    return null;
  }
  const text = body.text.trim();
  if (text.length === 0 || text.length > MAX_TEXT_CHARS) {
    return null;
  }
  const named = body.expect;
  const expect = typeof named === "string" && (FIELD_ORDER as readonly string[]).includes(named)
    ? (named as FieldKey)
    : null;
  return { text, expect };
}

export async function POST(request: Request): Promise<Response> {
  const config = readGeminiConfig(process.env);
  if (config === null) {
    return Response.json({ status: "unavailable", reason: "key_not_set" }, { status: 503 });
  }
  const body = parseBody(await request.json().catch(() => null));
  if (body === null) {
    return Response.json({ status: "failed", reason: "bad_request" }, { status: 400 });
  }
  // Long digit runs are redacted before the text leaves the server.
  const result = await extractWithGemini(
    redactLongDigits(body.text),
    config,
    { now: new Date(), expect: body.expect },
  );
  return Response.json(result);
}
