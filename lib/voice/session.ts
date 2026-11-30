// Browser side of the voice pipeline (see voice/kisan_voice/protocol.py).
// The microphone is captured at 16 kHz mono and sent as PCM16. Speech from
// the server is played as it arrives. Only this file touches the audio APIs.

export const VOICE_SAMPLE_RATE = 16000;
const SPEAK_TIMEOUT_MS = 25000;
const LISTEN_TIMEOUT_MS = 12000;
const PLAYBACK_TAIL_MS = 300;
const MIC_BUFFER_SAMPLES = 2048;

export type ListenResult =
  | { kind: "heard"; text: string }
  | { kind: "silence" }
  | { kind: "error"; message: string };

export type OpenResult =
  | { ok: true; session: VoiceSession }
  | { ok: false; reason: "denied" | "unsupported" | "error" };

type ServerMessage =
  | { type: "transcript"; text: string }
  | { type: "speech_start" }
  | { type: "speech_end" }
  | { type: "tts_start"; sample_rate: number }
  | { type: "tts_stop" }
  | { type: "error"; message: string };

function parseMessage(raw: string): ServerMessage | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || typeof (value as { type?: unknown }).type !== "string") {
      return null;
    }
    return value as ServerMessage;
  } catch {
    return null;
  }
}

function float32ToPcm16(input: Float32Array): ArrayBuffer {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out.buffer;
}

function pcm16ToFloat32(buffer: ArrayBuffer): Float32Array<ArrayBuffer> {
  const ints = new Int16Array(buffer);
  const out = new Float32Array(new ArrayBuffer(ints.length * 4));
  for (let i = 0; i < ints.length; i += 1) {
    out[i] = ints[i] / 0x8000;
  }
  return out;
}

export class VoiceSession {
  private micOpen = false;
  private transcriptWaiters: Array<(message: ServerMessage) => void> = [];
  private ttsWaiters: Array<() => void> = [];
  private nextPlayTime = 0;
  private playbackEnds = 0;
  private closed = false;

  private constructor(
    private readonly ws: WebSocket,
    private readonly context: AudioContext,
    private readonly stream: MediaStream,
  ) {
    const source = context.createMediaStreamSource(stream);
    const processor = context.createScriptProcessor(MIC_BUFFER_SAMPLES, 1, 1);
    processor.onaudioprocess = (event) => {
      if (!this.micOpen || ws.readyState !== WebSocket.OPEN) {
        return;
      }
      ws.send(float32ToPcm16(event.inputBuffer.getChannelData(0)));
    };
    source.connect(processor);
    processor.connect(context.destination);
    ws.onmessage = (event) => this.onMessage(event.data);
    ws.onclose = () => this.failWaiters();
  }

  /** Opens the microphone and the WebSocket. Never throws. */
  static async open(url: string, language: string): Promise<OpenResult> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") {
      return { ok: false, reason: "unsupported" };
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (error: unknown) {
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "NotFoundError");
      return { ok: false, reason: denied ? "denied" : "error" };
    }
    const context = new AudioContext({ sampleRate: VOICE_SAMPLE_RATE });
    const ws = new WebSocket(`${url}?lang=${encodeURIComponent(language)}`);
    ws.binaryType = "arraybuffer";
    try {
      await new Promise<void>((resolve, reject) => {
        ws.onopen = () => resolve();
        ws.onerror = () => reject(new Error("websocket error"));
      });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      await context.close();
      return { ok: false, reason: "error" };
    }
    return { ok: true, session: new VoiceSession(ws, context, stream) };
  }

  /** Speaks text. Resolves after the audio has finished playing, or on error or timeout. */
  speak(text: string): Promise<boolean> {
    this.micOpen = false;
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), SPEAK_TIMEOUT_MS);
      this.ttsWaiters.push(() => {
        clearTimeout(timer);
        const waitMs = Math.max(0, (this.playbackEnds - this.context.currentTime) * 1000) + PLAYBACK_TAIL_MS;
        setTimeout(() => resolve(true), waitMs);
      });
      this.ws.send(JSON.stringify({ type: "speak", text }));
    });
  }

  /** Opens the microphone and waits for one transcript, or a timeout. */
  listen(): Promise<ListenResult> {
    this.micOpen = true;
    return new Promise<ListenResult>((resolve) => {
      const timer = setTimeout(() => finish({ kind: "silence" }), LISTEN_TIMEOUT_MS);
      const finish = (result: ListenResult) => {
        clearTimeout(timer);
        this.micOpen = false;
        resolve(result);
      };
      this.transcriptWaiters.push((message) => {
        if (message.type === "transcript") {
          finish(message.text.trim() ? { kind: "heard", text: message.text } : { kind: "silence" });
        } else if (message.type === "error") {
          finish({ kind: "error", message: message.message });
        }
      });
    });
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.micOpen = false;
    this.failWaiters();
    this.stream.getTracks().forEach((track) => track.stop());
    this.ws.close();
    void this.context.close();
  }

  private onMessage(data: unknown): void {
    if (data instanceof ArrayBuffer) {
      this.play(data);
      return;
    }
    if (typeof data !== "string") {
      return;
    }
    const message = parseMessage(data);
    if (message === null) {
      return;
    }
    if (message.type === "tts_start") {
      this.nextPlayTime = this.context.currentTime;
      this.playbackEnds = this.context.currentTime;
      return;
    }
    if (message.type === "tts_stop") {
      this.ttsWaiters.splice(0).forEach((resolve) => resolve());
      return;
    }
    if (message.type === "transcript" || message.type === "error") {
      this.transcriptWaiters.splice(0).forEach((resolve) => resolve(message));
    }
  }

  private play(buffer: ArrayBuffer): void {
    const samples = pcm16ToFloat32(buffer);
    if (samples.length === 0) {
      return;
    }
    const audio = this.context.createBuffer(1, samples.length, VOICE_SAMPLE_RATE);
    audio.copyToChannel(samples, 0);
    const source = this.context.createBufferSource();
    source.buffer = audio;
    source.connect(this.context.destination);
    const startAt = Math.max(this.context.currentTime, this.nextPlayTime);
    source.start(startAt);
    this.nextPlayTime = startAt + audio.duration;
    this.playbackEnds = this.nextPlayTime;
  }

  private failWaiters(): void {
    this.transcriptWaiters.splice(0).forEach((resolve) => resolve({ type: "error", message: "connection closed" }));
    this.ttsWaiters.splice(0).forEach((resolve) => resolve());
  }
}

/** True when this browser can capture the microphone and play audio. */
export function voiceSupported(): boolean {
  return typeof navigator !== "undefined"
    && typeof navigator.mediaDevices?.getUserMedia === "function"
    && typeof AudioContext !== "undefined";
}
