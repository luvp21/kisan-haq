import { useEffect, useRef, useState } from "react";
import {
  canListen,
  cancelSpeech,
  listenOnce,
  speak,
  type Listening,
  type ListenOutcome,
  type SpeechLang,
} from "../lib/speech/adapter";

export type VoiceStatus = "idle" | "speaking" | "listening" | "thinking";

interface VoiceLoopOptions {
  enabled: boolean;
  lang: SpeechLang;
  prompt: string;
  /** Changes whenever the prompt should be spoken and listened for again. */
  promptKey: string;
  onOutcome: (outcome: ListenOutcome) => void;
}

/**
 * Speaks the prompt, then listens once. Never listens while speaking.
 * Each new promptKey cancels the current turn and starts a new one.
 */
export function useVoiceLoop({ enabled, lang, prompt, promptKey, onOutcome }: VoiceLoopOptions): VoiceStatus {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const outcomeRef = useRef(onOutcome);

  useEffect(() => {
    outcomeRef.current = onOutcome;
  }, [onOutcome]);

  useEffect(() => {
    if (!enabled) {
      setStatus("idle");
      return undefined;
    }
    let active = true;
    let listening: Listening | null = null;

    async function runTurn(): Promise<void> {
      setStatus("speaking");
      await speak(prompt, lang);
      if (!active) {
        return;
      }
      if (!canListen()) {
        setStatus("idle");
        outcomeRef.current({ kind: "unsupported" });
        return;
      }
      setStatus("listening");
      listening = listenOnce(lang);
      if (listening === null) {
        setStatus("idle");
        outcomeRef.current({ kind: "unsupported" });
        return;
      }
      const outcome = await listening.done;
      if (!active) {
        return;
      }
      setStatus("thinking");
      outcomeRef.current(outcome);
    }

    void runTurn();
    return () => {
      active = false;
      listening?.stop();
      cancelSpeech();
    };
  }, [enabled, lang, prompt, promptKey]);

  return status;
}
