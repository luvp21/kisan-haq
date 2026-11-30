"use client";

import { useEffect, useReducer, useRef, useState, type FormEvent } from "react";
import { buildReport, type Report } from "../lib/report/build";
import { saveReport } from "../lib/report/store";
import { ReportScreen } from "./ReportScreen";
import { reportRows } from "../lib/format";
import { extractRules } from "../lib/extract/rules";
import { initialState, isComplete, reduce, type DialogState } from "../lib/dialog/machine";
import { AREA_UNITS, CAUSES, REQUIRED_FIELDS } from "../lib/types";
import type { Command, Extraction, FieldKey, Fields, Insured } from "../lib/types";
import { LANGUAGES, speechLangFor, stringsFor, type UiLang } from "../lib/i18n";
import type { Strings } from "../lib/i18n/types";
import type { ListenOutcome } from "../lib/speech/adapter";
import { voiceSupported } from "../lib/voice/session";
import { requestAiExtraction } from "../lib/llm/client";
import { promptKey, spokenPrompt } from "../lib/speech/prompt";
import { useVoiceLoop } from "./useVoiceLoop";
import { VoiceBar } from "./VoiceBar";

const INSURED_CHOICES: Insured[] = ["yes", "no", "unsure"];
// Voice stops after this many silent tries in a row, and typing is offered.
const VOICE_FAILURE_LIMIT = 2;

function answerFor(field: FieldKey, value: string): Extraction {
  return {
    fields: { [field]: value } as Partial<Fields>,
    command: null,
    target: null,
    issues: [],
  };
}

function Choices({ options, label, onPick }: {
  options: { value: string; text: string }[];
  label: string;
  onPick: (value: string) => void;
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className="chip" onClick={() => onPick(option.value)}>
          {option.text}
        </button>
      ))}
    </div>
  );
}

function AnswerForm({ s, onSubmit }: { s: Strings; onSubmit: (text: string) => void }) {
  const [text, setText] = useState("");
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(text);
    setText("");
  }
  return (
    <form className="answer-form" onSubmit={handleSubmit}>
      <input
        className="text-input"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={s.placeholder}
        aria-label={s.placeholder}
        autoComplete="off"
      />
      <button type="submit" className="btn btn-ink">{s.send}</button>
    </form>
  );
}

function FieldChoices({ s, field, onPick }: { s: Strings; field: FieldKey; onPick: (value: string) => void }) {
  if (field === "cause") {
    return <Choices label={s.questions.cause} onPick={onPick}
      options={CAUSES.map((cause) => ({ value: cause, text: s.causes[cause] }))} />;
  }
  if (field === "areaUnit") {
    return <Choices label={s.questions.areaUnit} onPick={onPick}
      options={AREA_UNITS.map((unit) => ({ value: unit, text: s.units[unit] }))} />;
  }
  if (field === "insured") {
    return <Choices label={s.questions.insured} onPick={onPick}
      options={INSURED_CHOICES.map((value) => ({ value, text: s.insured[value] }))} />;
  }
  return null;
}

function ReportTable({ s, fields }: { s: Strings; fields: Fields }) {
  return (
    <dl className="report-table">
      {reportRows(fields, s).map((row) => (
        <div className="report-row" key={row.field}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface ViewProps {
  s: Strings;
  state: DialogState;
  send: (extraction: Extraction) => void;
  submitText: (text: string, expect: FieldKey | null) => void;
  command: (command: Command) => void;
  thinking: boolean;
  /** Set when voice is on but this device has no voice for the language. */
  largeText: boolean;
}

function AskView({ s, state, send, submitText, command, onSkip, thinking, largeText }: ViewProps & { onSkip: () => void }) {
  const field = state.field;
  if (field === null) {
    return null;
  }
  const canSkip = !REQUIRED_FIELDS.includes(field);
  return (
    <div className="panel-body">
      <p className="step-label">{s.fieldLabels[field]}</p>
      <h2 className={largeText ? "question question-large" : "question"}>{s.questions[field]}</h2>
      {state.issue && <p className="notice" role="alert">{s.issues[state.issue]}</p>}
      {state.failures >= 2 && <p className="notice" role="status">{s.offerTyping}</p>}
      {thinking && <p className="notice" role="status">{s.voiceStatus.thinking}</p>}
      <FieldChoices s={s} field={field} onPick={(value) => send(answerFor(field, value))} />
      <AnswerForm s={s} onSubmit={(text) => submitText(text, field)} />
      <div className="actions">
        {canSkip && <button type="button" className="btn btn-ghost" onClick={onSkip}>{s.skip}</button>}
        <button type="button" className="btn btn-ghost" onClick={() => command("repeat")}>{s.repeat}</button>
        <button type="button" className="btn btn-ghost" onClick={() => command("back")}>{s.back}</button>
      </div>
    </div>
  );
}

function ReviewView({ s, state, submitText, command, thinking }: ViewProps) {
  return (
    <div className="panel-body">
      <p className="step-label">{s.readbackTitle}</p>
      <ReportTable s={s} fields={state.fields} />
      <p className="question">{s.readbackQuestion}</p>
      {state.awaitingWhich && <p className="notice" role="status">{s.whichPart}</p>}
      {thinking && <p className="notice" role="status">{s.voiceStatus.thinking}</p>}
      <div className="actions">
        <button type="button" className="btn btn-ink" onClick={() => command("yes")} disabled={!isComplete(state.fields)}>
          {s.confirm}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => command("no")}>{s.change}</button>
      </div>
      <AnswerForm s={s} onSubmit={(text) => submitText(text, null)} />
    </div>
  );
}

function StartPanel({ s, ui, onLanguage, onStartVoice, onStartTyping, voiceNotice }: {
  s: Strings;
  ui: UiLang;
  onLanguage: (value: UiLang) => void;
  onStartVoice: () => void;
  onStartTyping: () => void;
  voiceNotice: string | null;
}) {
  return (
    <div className="panel-body">
      <p className="intro">{s.intro}</p>
      <label className="field-label">
        {s.languageLabel}
        <select className="select" value={ui} onChange={(event) => onLanguage(event.target.value as UiLang)}>
          {LANGUAGES.map((language) => (
            <option key={language.ui} value={language.ui}>{language.label}</option>
          ))}
        </select>
      </label>
      <div className="actions">
        <button type="button" className="btn btn-ink" onClick={onStartVoice}>{s.startVoice}</button>
        <button type="button" className="btn" onClick={onStartTyping}>{s.startTyping}</button>
      </div>
      {voiceNotice !== null && <p className="notice" role="alert">{voiceNotice}</p>}
      <p className="privacy">{s.privacy}</p>
    </div>
  );
}

function newReportId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ReportFlow() {
  const [state, dispatch] = useReducer(reduce, undefined, initialState);
  const [ui, setUi] = useState<UiLang>("en");
  const [voiceOn, setVoiceOn] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [saved, setSaved] = useState(true);
  const [thinking, setThinking] = useState(false);
  // Set once the server says no key is configured, so later answers skip AI.
  const aiBlocked = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Build and save the report once, when the farmer confirms it.
  useEffect(() => {
    if (state.phase !== "done") {
      setReport(null);
      return;
    }
    const created = buildReport(state.fields, new Date(), newReportId());
    setSaved(saveReport(created));
    setReport(created);
  }, [state.phase, state.fields]);

  const s = stringsFor(ui);
  const speechLang = speechLangFor(ui);
  const voiceActive = voiceOn && (state.phase === "ask" || state.phase === "review");

  /**
   * Rules run first. The model is asked only when the rules found nothing
   * usable. A late reply is dropped if the farmer has already moved on.
   */
  async function resolveAndDispatch(text: string, extraction: Extraction, expect: FieldKey | null): Promise<void> {
    const needsAi = Object.keys(extraction.fields).length === 0
      && extraction.command === null
      && extraction.issues.length === 0;
    if (!needsAi || aiBlocked.current) {
      dispatch({ type: "heard", extraction });
      return;
    }
    setThinking(true);
    const ai = await requestAiExtraction(text, expect);
    setThinking(false);
    if (ai.status === "unavailable") {
      aiBlocked.current = true;
    }
    if (stateRef.current.field !== expect || stateRef.current.phase === "done") {
      return;
    }
    const fields = ai.status === "ok" ? ai.fields : {};
    dispatch({ type: "heard", extraction: { ...extraction, fields } });
  }

  function submitText(text: string, expect: FieldKey | null): void {
    const extraction = extractRules(text, { now: new Date(), expect });
    void resolveAndDispatch(text, extraction, expect);
  }

  function handleOutcome(outcome: ListenOutcome): void {
    switch (outcome.kind) {
      case "heard":
        setTranscript(outcome.transcript);
        setVoiceNotice(null);
        submitText(outcome.transcript, stateRef.current.field);
        return;
      case "silence":
        // Stop listening once the farmer has had two failed tries. Typing takes over.
        if (stateRef.current.failures + 1 >= VOICE_FAILURE_LIMIT) {
          setVoiceOn(false);
          setVoiceNotice(s.voiceGaveUp);
        }
        dispatch({ type: "silence" });
        return;
      case "denied":
        setVoiceOn(false);
        setVoiceNotice(s.voiceDenied);
        return;
      case "unsupported":
        setVoiceOn(false);
        setVoiceNotice(s.voiceUnsupported);
        return;
      case "error":
        setVoiceOn(false);
        setVoiceNotice(s.voiceError);
        return;
      case "cancelled":
        return;
    }
  }

  const status = useVoiceLoop({
    enabled: voiceActive,
    lang: speechLang,
    prompt: spokenPrompt(state, s),
    promptKey: promptKey(state),
    onOutcome: handleOutcome,
  });

  function startVoice(): void {
    if (!voiceSupported()) {
      setVoiceNotice(s.voiceUnsupported);
      return;
    }
    setVoiceNotice(null);
    setVoiceOn(true);
    if (state.phase === "idle") {
      dispatch({ type: "start" });
    }
  }

  function startTyping(): void {
    dispatch({ type: "start" });
  }

  const send = (extraction: Extraction) => dispatch({ type: "heard", extraction });
  const command = (value: Command) => dispatch({ type: "command", command: value });

  if (state.phase === "idle") {
    return (
      <StartPanel
        s={s}
        ui={ui}
        onLanguage={setUi}
        onStartVoice={startVoice}
        onStartTyping={startTyping}
        voiceNotice={voiceNotice}
      />
    );
  }
  if (state.phase === "done") {
    if (report === null) {
      return null;
    }
    return (
      <ReportScreen
        s={s}
        report={report}
        saved={saved}
        onRestart={() => command("restart")}
      />
    );
  }

  // Gnani speaks every supported language on the server, so no device voice check is needed.
  const largeText = false;
  const viewProps = { s, state, send, submitText, command, thinking, largeText };
  const view = state.phase === "review"
    ? <ReviewView {...viewProps} />
    : <AskView {...viewProps} onSkip={() => dispatch({ type: "skip" })} />;

  return (
    <>
      <VoiceBar
        s={s}
        status={status}
        voiceOn={voiceOn}
        canStart={voiceSupported()}
        transcript={transcript}
        notice={voiceNotice}
        onStart={startVoice}
        onStop={() => setVoiceOn(false)}
      />
      {view}
    </>
  );
}
