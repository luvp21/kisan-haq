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
import { canListen, type ListenOutcome } from "../lib/speech/adapter";
import { promptKey, spokenPrompt } from "../lib/speech/prompt";
import { useVoiceLoop } from "./useVoiceLoop";
import { VoiceBar } from "./VoiceBar";

const INSURED_CHOICES: Insured[] = ["yes", "no", "unsure"];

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
  command: (command: Command) => void;
}

function AskView({ s, state, send, command, onSkip }: ViewProps & { onSkip: () => void }) {
  const field = state.field;
  if (field === null) {
    return null;
  }
  const canSkip = !REQUIRED_FIELDS.includes(field);
  return (
    <div className="panel-body">
      <p className="step-label">{s.fieldLabels[field]}</p>
      <h2 className="question">{s.questions[field]}</h2>
      {state.issue && <p className="notice" role="alert">{s.issues[state.issue]}</p>}
      {state.failures >= 2 && <p className="notice" role="status">{s.offerTyping}</p>}
      <FieldChoices s={s} field={field} onPick={(value) => send(answerFor(field, value))} />
      <AnswerForm s={s} onSubmit={(text) => send(extractRules(text, { now: new Date(), expect: field }))} />
      <div className="actions">
        {canSkip && <button type="button" className="btn btn-ghost" onClick={onSkip}>{s.skip}</button>}
        <button type="button" className="btn btn-ghost" onClick={() => command("repeat")}>{s.repeat}</button>
        <button type="button" className="btn btn-ghost" onClick={() => command("back")}>{s.back}</button>
      </div>
    </div>
  );
}

function ReviewView({ s, state, send, command }: ViewProps) {
  return (
    <div className="panel-body">
      <p className="step-label">{s.readbackTitle}</p>
      <ReportTable s={s} fields={state.fields} />
      <p className="question">{s.readbackQuestion}</p>
      {state.awaitingWhich && <p className="notice" role="status">{s.whichPart}</p>}
      <div className="actions">
        <button type="button" className="btn btn-ink" onClick={() => command("yes")} disabled={!isComplete(state.fields)}>
          {s.confirm}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => command("no")}>{s.change}</button>
      </div>
      <AnswerForm s={s} onSubmit={(text) => send(extractRules(text, { now: new Date(), expect: null }))} />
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

  function handleOutcome(outcome: ListenOutcome): void {
    switch (outcome.kind) {
      case "heard":
        setTranscript(outcome.transcript);
        setVoiceNotice(null);
        dispatch({
          type: "heard",
          extraction: extractRules(outcome.transcript, { now: new Date(), expect: stateRef.current.field }),
        });
        return;
      case "silence":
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
    if (!canListen()) {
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

  const view = state.phase === "review"
    ? <ReviewView s={s} state={state} send={send} command={command} />
    : <AskView s={s} state={state} send={send} command={command} onSkip={() => dispatch({ type: "skip" })} />;

  return (
    <>
      <VoiceBar
        s={s}
        status={status}
        voiceOn={voiceOn}
        canStart={canListen()}
        transcript={transcript}
        notice={voiceNotice}
        onStart={startVoice}
        onStop={() => setVoiceOn(false)}
      />
      {view}
    </>
  );
}
