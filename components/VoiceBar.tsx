import type { Strings } from "../lib/i18n/types";
import type { VoiceStatus } from "./useVoiceLoop";

interface VoiceBarProps {
  s: Strings;
  status: VoiceStatus;
  voiceOn: boolean;
  canStart: boolean;
  transcript: string;
  notice: string | null;
  onStart: () => void;
  onStop: () => void;
}

export function VoiceBar({ s, status, voiceOn, canStart, transcript, notice, onStart, onStop }: VoiceBarProps) {
  return (
    <div className="voice-bar">
      <div className="voice-row">
        <span className={`voice-dot voice-${voiceOn ? status : "idle"}`} aria-hidden="true" />
        <span className="voice-status" aria-live="polite">
          {voiceOn ? s.voiceStatus[status] : s.voiceStatus.idle}
        </span>
        {voiceOn ? (
          <button type="button" className="btn btn-ghost" onClick={onStop}>{s.stopVoice}</button>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={onStart} disabled={!canStart}>
            {s.startVoice}
          </button>
        )}
      </div>
      {transcript !== "" && (
        <p className="transcript">
          <span>{s.youSaid}: </span>
          {transcript}
        </p>
      )}
      {notice !== null && <p className="notice" role="alert">{notice}</p>}
    </div>
  );
}
