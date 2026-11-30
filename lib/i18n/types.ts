import type { AreaUnit, Cause, FieldKey, Insured, Issue } from "../types";

export interface LandingStrings {
  navHow: string;
  navReport: string;
  brandAria: string;
  pill: string;
  heroTitle: string;
  heroLede: string;
  ctaStart: string;
  ctaHow: string;
  /** Contains {ai} for the AI key status. */
  heroNote: string;
  aiKeySet: string;
  aiKeyNotSet: string;
  stats: Array<{ title: string; text: string }>;
  howLabel: string;
  howTitle: string;
  howSub: string;
  steps: Array<{ title: string; text: string }>;
  reportLabel: string;
  reportTitle: string;
  reportSub: string;
  footer: string;
}

// Every language file must provide all of these keys.
export interface Strings {
  landing: LandingStrings;
  /** Locale for dates and times, e.g. "hi-IN". */
  dateLocale: string;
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
  voiceGaveUp: string;
  privacy: string;
  reportHeader: string;
  createdAt: string;
  photosTitle: string;
  photos: string[];
  windowTitle: string;
  /** Contains {h} for hours and {m} for minutes. */
  windowLeft: string;
  windowExpired: string;
  windowNoTime: string;
  pmfbyAdvice: string;
  verifyNote: string;
  printReport: string;
  shareReport: string;
  copied: string;
  shareFailed: string;
  saveFailed: string;
  reportNote: string;
  deleteData: string;
  deleteConfirm: string;
  deleted: string;
  deleteFailed: string;
  questions: Record<FieldKey, string>;
  issues: Record<Issue, string>;
  fieldLabels: Record<FieldKey, string>;
  crops: Record<string, string>;
  causes: Record<Cause, string>;
  units: Record<AreaUnit, string>;
  periods: Record<string, string>;
  insured: Record<Insured, string>;
}
