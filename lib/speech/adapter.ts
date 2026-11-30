// Browser speech adapter. The only module that touches the Web Speech API.
// Speech recognition and speech synthesis run in the browser. Nothing is sent
// to this app's server. The browser may send audio to its own speech provider.

export type SpeechLang = "en-IN" | "hi-IN" | "gu-IN";

export type ListenOutcome =
  | { kind: "heard"; transcript: string }
  | { kind: "silence" }
  | { kind: "denied" }
  | { kind: "unsupported" }
  | { kind: "error" }
  | { kind: "cancelled" };

export interface Listening {
  done: Promise<ListenOutcome>;
  stop: () => void;
}

interface RecognitionAlternative {
  readonly transcript: string;
}

interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly [index: number]: RecognitionAlternative;
}

interface RecognitionEventLike {
  readonly results: ArrayLike<RecognitionResultLike>;
}

interface RecognitionErrorLike {
  readonly error: string;
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}

type RecognitionConstructor = new () => RecognitionLike;

interface SpeechWindow {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
}

// If the engine never fires onend, the spoken prompt is cut after this long.
const SPEAK_TIMEOUT_MS = 15000;
const SPEAK_RATE = 0.95;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const speechWindow = window as unknown as SpeechWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

export function canListen(): boolean {
  return recognitionConstructor() !== null;
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Maps a recognition error code to what the app should do next. */
export function outcomeForError(error: string): ListenOutcome {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
    case "audio-capture":
      return { kind: "denied" };
    case "no-speech":
      return { kind: "silence" };
    case "aborted":
      return { kind: "cancelled" };
    default:
      return { kind: "error" };
  }
}

/** Listens for one utterance. Returns null when the browser cannot listen. */
export function listenOnce(lang: SpeechLang): Listening | null {
  const Constructor = recognitionConstructor();
  if (Constructor === null) {
    return null;
  }
  const recognition = new Constructor();
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  let transcript = "";
  let settled = false;
  let resolveDone: (outcome: ListenOutcome) => void = () => undefined;
  const done = new Promise<ListenOutcome>((resolve) => {
    resolveDone = resolve;
  });
  const settle = (outcome: ListenOutcome): void => {
    if (!settled) {
      settled = true;
      resolveDone(outcome);
    }
  };

  recognition.onresult = (event) => {
    transcript = Array.from(event.results)
      .map((result) => result[0]?.transcript ?? "")
      .join(" ")
      .trim();
  };
  recognition.onerror = (event) => settle(outcomeForError(event.error));
  recognition.onend = () => settle(transcript ? { kind: "heard", transcript } : { kind: "silence" });

  try {
    recognition.start();
  } catch {
    settle({ kind: "error" });
  }

  return {
    done,
    stop: () => {
      settle({ kind: "cancelled" });
      recognition.abort();
    },
  };
}

/** False only when the device reports voices and none match the language. */
export function hasVoiceFor(lang: SpeechLang): boolean {
  if (!canSpeak()) {
    return false;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    return true;
  }
  const base = lang.slice(0, 2).toLowerCase();
  return voices.some((voice) => voice.lang.toLowerCase().startsWith(base));
}

/** Speaks text and resolves when it ends, fails or times out. */
export function speak(text: string, lang: SpeechLang): Promise<void> {
  if (!canSpeak() || text.trim() === "") {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = SPEAK_RATE;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (): void => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      resolve();
    };
    timer = setTimeout(finish, SPEAK_TIMEOUT_MS);
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

export function cancelSpeech(): void {
  if (canSpeak()) {
    window.speechSynthesis.cancel();
  }
}
