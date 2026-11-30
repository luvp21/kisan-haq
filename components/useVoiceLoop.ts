import { useEffect, useRef, useState } from "react";
import type { ListenOutcome, SpeechLang } from "../lib/speech/adapter";
import { VoiceSession } from "../lib/voice/session";

export type VoiceStatus = "idle" | "speaking" | "listening" | "thinking";

const VOICE_URL = process.env.NEXT_PUBLIC_VOICE_URL ?? "ws://localhost:8000/voice";

interface VoiceLoopOptions {
  enabled: boolean;
  lang: SpeechLang;
  prompt: string;
  /** Changes whenever the prompt should be spoken and listened for again. */
  promptKey: string;
  onOutcome: (outcome: ListenOutcome) => void;
}

/**
 * Keeps one voice session open while voice is on. Each prompt is spoken by the
 * server (Gnani TTS), then the farmer's next utterance comes back as a
 * transcript (Gnani STT behind the Pipecat VAD). The microphone is closed while
 * the app speaks.
 */
export function useVoiceLoop({ enabled, lang, prompt, promptKey, onOutcome }: VoiceLoopOptions): VoiceStatus {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [session, setSession] = useState<VoiceSession | null>(null);
  const outcomeRef = useRef(onOutcome);

  useEffect(() => {
    outcomeRef.current = onOutcome;
  }, [onOutcome]);

  // The session lives as long as voice is on.
  useEffect(() => {
    if (!enabled) {
      setStatus("idle");
      return undefined;
    }
    let active = true;
    let opened: VoiceSession | null = null;
    void VoiceSession.open(VOICE_URL, lang).then((result) => {
      if ("reason" in result) {
        if (active) {
          setStatus("idle");
          outcomeRef.current({ kind: result.reason === "denied" ? "denied" : result.reason === "unsupported" ? "unsupported" : "error" });
        }
        return;
      }
      opened = result.session;
      if (active) {
        setSession(result.session);
      } else {
        result.session.close();
      }
    });
    return () => {
      active = false;
      opened?.close();
      setSession(null);
    };
  }, [enabled, lang]);

  // One turn per prompt: speak, then listen once.
  useEffect(() => {
    if (!enabled || session === null) {
      return undefined;
    }
    let active = true;
    async function runTurn(voice: VoiceSession): Promise<void> {
      setStatus("speaking");
      const spoke = await voice.speak(prompt);
      if (!active) {
        return;
      }
      if (!spoke) {
        setStatus("idle");
        outcomeRef.current({ kind: "error" });
        return;
      }
      setStatus("listening");
      const result = await voice.listen();
      if (!active) {
        return;
      }
      setStatus("thinking");
      if (result.kind === "heard") {
        outcomeRef.current({ kind: "heard", transcript: result.text });
      } else if (result.kind === "silence") {
        outcomeRef.current({ kind: "silence" });
      } else {
        outcomeRef.current({ kind: "error" });
      }
    }
    void runTurn(session);
    return () => {
      active = false;
    };
  }, [enabled, session, prompt, promptKey]);

  return status;
}
