"use client";

import { useReducer, useState, type FormEvent } from "react";
import { EN } from "../lib/i18n/en";
import { reportRows } from "../lib/format";
import { extractRules } from "../lib/extract/rules";
import { initialState, isComplete, reduce, type DialogState } from "../lib/dialog/machine";
import { AREA_UNITS, CAUSES, REQUIRED_FIELDS } from "../lib/types";
import type { Command, Extraction, FieldKey, Fields, Insured } from "../lib/types";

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

function AnswerForm({ placeholder, onSubmit }: {
  placeholder: string;
  onSubmit: (text: string) => void;
}) {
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
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
      />
      <button type="submit" className="btn btn-ink">{EN.send}</button>
    </form>
  );
}

function FieldChoices({ field, onPick }: { field: FieldKey; onPick: (value: string) => void }) {
  if (field === "cause") {
    return <Choices label={EN.questions.cause} onPick={onPick}
      options={CAUSES.map((cause) => ({ value: cause, text: EN.causes[cause] }))} />;
  }
  if (field === "areaUnit") {
    return <Choices label={EN.questions.areaUnit} onPick={onPick}
      options={AREA_UNITS.map((unit) => ({ value: unit, text: EN.units[unit] }))} />;
  }
  if (field === "insured") {
    return <Choices label={EN.questions.insured} onPick={onPick}
      options={INSURED_CHOICES.map((value) => ({ value, text: EN.insured[value] }))} />;
  }
  return null;
}

function AskView({ state, onHeard, onCommand, onSkip }: {
  state: DialogState;
  onHeard: (extraction: Extraction) => void;
  onCommand: (command: Command) => void;
  onSkip: () => void;
}) {
  const field = state.field;
  if (field === null) {
    return null;
  }
  const canSkip = !REQUIRED_FIELDS.includes(field);
  return (
    <div className="panel-body">
      <p className="step-label">{EN.fieldLabels[field]}</p>
      <h2 className="question">{EN.questions[field]}</h2>
      {state.issue && <p className="notice" role="alert">{EN.issues[state.issue]}</p>}
      {state.failures >= 2 && <p className="notice" role="status">{EN.offerTyping}</p>}
      <FieldChoices field={field} onPick={(value) => onHeard(answerFor(field, value))} />
      <AnswerForm placeholder={EN.placeholder} onSubmit={(text) => onHeard(extractRules(text, { now: new Date(), expect: field }))} />
      <div className="actions">
        {canSkip && <button type="button" className="btn btn-ghost" onClick={onSkip}>{EN.skip}</button>}
        <button type="button" className="btn btn-ghost" onClick={() => onCommand("repeat")}>{EN.repeat}</button>
        <button type="button" className="btn btn-ghost" onClick={() => onCommand("back")}>{EN.back}</button>
      </div>
    </div>
  );
}

function ReviewView({ state, onHeard, onCommand }: {
  state: DialogState;
  onHeard: (extraction: Extraction) => void;
  onCommand: (command: Command) => void;
}) {
  return (
    <div className="panel-body">
      <p className="step-label">{EN.readbackTitle}</p>
      <ReportTable fields={state.fields} />
      <p className="question">{EN.readbackQuestion}</p>
      {state.awaitingWhich && <p className="notice" role="status">{EN.whichPart}</p>}
      <div className="actions">
        <button type="button" className="btn btn-ink" onClick={() => onCommand("yes")} disabled={!isComplete(state.fields)}>
          {EN.confirm}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onCommand("no")}>{EN.change}</button>
      </div>
      <AnswerForm placeholder={EN.placeholder} onSubmit={(text) => onHeard(extractRules(text, { now: new Date(), expect: null }))} />
    </div>
  );
}

function ReportTable({ fields }: { fields: Fields }) {
  return (
    <dl className="report-table">
      {reportRows(fields, EN).map((row) => (
        <div className="report-row" key={row.field}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DoneView({ state, onRestart }: { state: DialogState; onRestart: () => void }) {
  return (
    <div className="panel-body">
      <p className="step-label">{EN.summaryTitle}</p>
      <h2 className="question">{EN.summaryText}</h2>
      <ReportTable fields={state.fields} />
      <div className="actions">
        <button type="button" className="btn btn-ghost" onClick={onRestart}>{EN.restart}</button>
      </div>
    </div>
  );
}

export function ReportFlow() {
  const [state, dispatch] = useReducer(reduce, undefined, initialState);

  if (state.phase === "idle") {
    return (
      <div className="panel-body">
        <p className="intro">{EN.intro}</p>
        <button type="button" className="btn btn-ink" onClick={() => dispatch({ type: "start" })}>{EN.start}</button>
      </div>
    );
  }
  if (state.phase === "done") {
    return <DoneView state={state} onRestart={() => dispatch({ type: "command", command: "restart" })} />;
  }
  if (state.phase === "review") {
    return (
      <ReviewView
        state={state}
        onHeard={(extraction) => dispatch({ type: "heard", extraction })}
        onCommand={(command) => dispatch({ type: "command", command })}
      />
    );
  }
  return (
    <AskView
      state={state}
      onHeard={(extraction) => dispatch({ type: "heard", extraction })}
      onCommand={(command) => dispatch({ type: "command", command })}
      onSkip={() => dispatch({ type: "skip" })}
    />
  );
}
