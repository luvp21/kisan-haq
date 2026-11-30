// Outcome and language types for the voice loop. The audio itself is handled by
// lib/voice/session.ts, which talks to the Pipecat voice server (voice/).

export type SpeechLang = "en-IN" | "hi-IN" | "gu-IN";

export type ListenOutcome =
  | { kind: "heard"; transcript: string }
  | { kind: "silence" }
  | { kind: "denied" }
  | { kind: "unsupported" }
  | { kind: "error" }
  | { kind: "cancelled" };
