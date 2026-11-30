// Builds what the app says aloud, and the key that decides when to say it again.

import type { DialogState } from "../dialog/machine";
import { reportRows } from "../format";
import type { Strings } from "../i18n/types";

export function spokenPrompt(state: DialogState, s: Strings): string {
  if (state.phase === "ask" && state.field !== null) {
    const issue = state.issue === null ? "" : `${s.issues[state.issue]} `;
    return `${issue}${s.questions[state.field]}`;
  }
  if (state.phase === "review") {
    if (state.awaitingWhich) {
      return s.whichPart;
    }
    const rows = reportRows(state.fields, s).map((row) => `${row.label}: ${row.value}`).join(". ");
    return `${s.readbackTitle}. ${rows}. ${s.readbackQuestion}`;
  }
  return "";
}

/** Changes whenever the question or readback should be spoken again. */
export function promptKey(state: DialogState): string {
  return JSON.stringify([
    state.phase,
    state.field,
    state.nonce,
    state.failures,
    state.issue,
    state.awaitingWhich,
    state.fields,
  ]);
}
