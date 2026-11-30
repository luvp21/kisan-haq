import type { AreaUnit, Cause, FieldKey, Insured, Issue } from "../types";

// Every language file must provide all of these keys.
export interface Strings {
  appName: string;
  intro: string;
  start: string;
  send: string;
  skip: string;
  repeat: string;
  back: string;
  restart: string;
  confirm: string;
  change: string;
  placeholder: string;
  readbackTitle: string;
  readbackQuestion: string;
  whichPart: string;
  offerTyping: string;
  summaryTitle: string;
  summaryText: string;
  notSaid: string;
  yes: string;
  no: string;
  notSure: string;
  languageLabel: string;
  startVoice: string;
  startTyping: string;
  stopVoice: string;
  youSaid: string;
  voiceStatus: Record<"idle" | "speaking" | "listening" | "thinking", string>;
  voiceDenied: string;
  voiceUnsupported: string;
  voiceError: string;
  privacy: string;
  questions: Record<FieldKey, string>;
  issues: Record<Issue, string>;
  fieldLabels: Record<FieldKey, string>;
  crops: Record<string, string>;
  causes: Record<Cause, string>;
  units: Record<AreaUnit, string>;
  periods: Record<string, string>;
  insured: Record<Insured, string>;
}
